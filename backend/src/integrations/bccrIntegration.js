import axios from 'axios';
import { env } from '../config/env.js';

const BCCR_BUY_INDICATOR = '317';
const BCCR_SELL_INDICATOR = '318';
const MAX_ATTEMPTS = 2;

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNABORTED',
  'ETIMEDOUT',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ERR_NETWORK',
]);

export function getCostaRicaDateStrings(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const isoDate = formatter.format(date);
  const [year, month, day] = isoDate.split('-');
  return {
    isoDate,
    ddmmyyyy: `${day}/${month}/${year}`,
  };
}

/**
 * Decodifica entidades XML comunes (BCCR suele envolver la respuesta en <string>&lt;...&gt;</string>)
 * y extrae el último NUM_VALOR y DES_FECHA presentes.
 */
export function parseBccrXml(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') {
    return { ok: false, reason: 'Respuesta XML vacía o inválida del BCCR.' };
  }

  const decoded = xmlText
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

  const valueMatches = [...decoded.matchAll(/<NUM_VALOR>\s*([^<]+?)\s*<\/NUM_VALOR>/gi)];
  if (valueMatches.length === 0) {
    return { ok: false, reason: 'No se encontró la etiqueta <NUM_VALOR> en el XML del BCCR.' };
  }

  const rawNumeric = valueMatches[valueMatches.length - 1][1].replace(',', '.').trim();
  const value = Number.parseFloat(rawNumeric);
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, reason: `Valor numérico inválido en <NUM_VALOR>: "${rawNumeric}".` };
  }

  const dateMatches = [...decoded.matchAll(/<DES_FECHA>\s*([^<]+?)\s*<\/DES_FECHA>/gi)];
  let effectiveDate = null;
  if (dateMatches.length > 0) {
    const rawDate = dateMatches[dateMatches.length - 1][1].trim();
    const isoMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      effectiveDate = isoMatch[1];
    }
  }

  return {
    ok: true,
    value: Math.round((value + Number.EPSILON) * 10000) / 10000,
    effectiveDate,
  };
}

function isTransientNetworkError(error) {
  if (!error) return false;
  if (TRANSIENT_ERROR_CODES.has(error.code)) return true;
  if (!error.response) return true;
  return error.response.status >= 500;
}

export function createBccrIntegration({
  httpClient = axios,
  config = env.integrations.bccr,
  nowProvider = () => new Date(),
} = {}) {
  async function requestIndicatorWithRetry(indicatorCode, dateRange) {
    let attempts = 0;
    let lastError = null;

    while (attempts < MAX_ATTEMPTS) {
      attempts += 1;
      try {
        const response = await httpClient.get(config.apiUrl, {
          params: {
            Indicador: indicatorCode,
            FechaInicio: dateRange.ddmmyyyy,
            FechaFinal: dateRange.ddmmyyyy,
            Nombre: config.nombre,
            SubNiveles: 'N',
            CorreoElectronico: config.email,
            Token: config.token,
          },
          timeout: config.timeoutMs,
          responseType: 'text',
        });

        const parsed = parseBccrXml(response.data);
        if (!parsed.ok) {
          return { ok: false, reason: parsed.reason, attempts };
        }

        return {
          ok: true,
          value: parsed.value,
          effectiveDate: parsed.effectiveDate || dateRange.isoDate,
          attempts,
        };
      } catch (error) {
        lastError = error;
        if (!isTransientNetworkError(error) || attempts >= MAX_ATTEMPTS) {
          break;
        }
      }
    }

    const reason =
      lastError?.code === 'ECONNABORTED' || lastError?.code === 'ETIMEDOUT'
        ? `Timeout tras ${config.timeoutMs}ms consultando BCCR.`
        : lastError?.message || 'Error de red consultando el servicio BCCR.';

    return { ok: false, reason, attempts };
  }

  return {
    async fetchOfficialRates() {
      const startedAt = Date.now();

      if (!config.token || !config.token.trim() || !config.email || !config.email.trim()) {
        return {
          ok: false,
          fallbackRequired: true,
          reason: 'Credenciales BCCR (BCCR_TOKEN y BCCR_EMAIL) no configuradas.',
          latencyMs: Date.now() - startedAt,
          attempts: 0,
        };
      }

      const dateRange = getCostaRicaDateStrings(nowProvider());
      const [buyResult, sellResult] = await Promise.all([
        requestIndicatorWithRetry(BCCR_BUY_INDICATOR, dateRange),
        requestIndicatorWithRetry(BCCR_SELL_INDICATOR, dateRange),
      ]);

      const latencyMs = Date.now() - startedAt;
      const totalAttempts = Math.max(buyResult.attempts || 0, sellResult.attempts || 0);

      if (!buyResult.ok || !sellResult.ok) {
        return {
          ok: false,
          fallbackRequired: true,
          reason: !buyResult.ok ? buyResult.reason : sellResult.reason,
          latencyMs,
          attempts: totalAttempts,
        };
      }

      return {
        ok: true,
        fallbackRequired: false,
        buyRate: buyResult.value,
        sellRate: sellResult.value,
        effectiveDate: sellResult.effectiveDate || buyResult.effectiveDate || dateRange.isoDate,
        source: 'BCCR',
        latencyMs,
        attempts: totalAttempts,
      };
    },
  };
}

export const bccrIntegration = createBccrIntegration();
export default bccrIntegration;
