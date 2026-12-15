import { AppError } from '../middlewares/errorHandler.js';
import { bccrIntegration } from '../integrations/bccrIntegration.js';
import { integrationRepository } from '../repositories/integrationRepository.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function normalizeRateRecord(record, extra = {}) {
  const plain = typeof record.toJSON === 'function' ? record.toJSON() : { ...record };
  return {
    id: plain.id ?? null,
    currency: plain.currency || 'USD',
    buy_rate: Number(plain.buy_rate),
    sell_rate: Number(plain.sell_rate),
    effective_date: plain.effective_date,
    source: plain.source || 'BCCR',
    status: plain.status,
    created_at: plain.created_at ?? null,
    updated_at: plain.updated_at ?? null,
    is_fallback: Boolean(extra.is_fallback),
    warning: extra.warning ?? null,
    latency_ms: extra.latency_ms ?? null,
  };
}

function isOlderThan24Hours(rateRecord, nowMs) {
  if (!rateRecord) return true;
  const referenceTimestamp = rateRecord.updated_at || rateRecord.created_at;
  if (referenceTimestamp) {
    const parsedTime = new Date(referenceTimestamp).getTime();
    if (!Number.isNaN(parsedTime)) {
      return nowMs - parsedTime > TWENTY_FOUR_HOURS_MS;
    }
  }
  if (rateRecord.effective_date) {
    const effectiveMs = new Date(`${rateRecord.effective_date}T23:59:59-06:00`).getTime();
    if (!Number.isNaN(effectiveMs)) {
      return nowMs - effectiveMs > TWENTY_FOUR_HOURS_MS;
    }
  }
  return true;
}

export function createExchangeRateService({
  bccrClient = bccrIntegration,
  integrationRepo = integrationRepository,
  nowMsProvider = () => Date.now(),
} = {}) {
  async function syncBccrRate(actor = null) {
    const result = await bccrClient.fetchOfficialRates();

    if (result.ok) {
      const rateSource = result.source || 'BCCR';
      const saved = await integrationRepo.saveExchangeRate({
        currency: 'USD',
        buy_rate: result.buyRate,
        sell_rate: result.sellRate,
        effective_date: result.effectiveDate,
        source: rateSource,
        status: 'exitoso',
      });

      await integrationRepo.logExternalIntegration({
        actor_id: actor?.id ?? null,
        actor_role: actor?.role ?? 'system',
        provider: rateSource,
        status: 'exitoso',
        latency_ms: result.latencyMs,
        entity_id: saved.id ?? result.effectiveDate,
        summary: {
          source: rateSource,
          effective_date: result.effectiveDate,
          buy_rate: result.buyRate,
          sell_rate: result.sellRate,
          attempts: result.attempts,
        },
      });

      return normalizeRateRecord(saved, {
        is_fallback: false,
        warning: null,
        latency_ms: result.latencyMs,
      });
    }

    const lastValid = await integrationRepo.getLatestValidExchangeRate('USD');

    await integrationRepo.logExternalIntegration({
      actor_id: actor?.id ?? null,
      actor_role: actor?.role ?? 'system',
      provider: 'BCCR',
      status: 'fallback',
      latency_ms: result.latencyMs ?? 0,
      entity_id: lastValid?.id ?? null,
      summary: {
        reason: result.reason,
        fallback_found: Boolean(lastValid),
        fallback_effective_date: lastValid?.effective_date ?? null,
      },
    });

    if (!lastValid) {
      throw new AppError(
        'No se pudo obtener el tipo de cambio del BCCR y no existe un registro histórico de respaldo.',
        503,
        'EXCHANGE_RATE_UNAVAILABLE'
      );
    }

    return normalizeRateRecord(lastValid, {
      is_fallback: true,
      warning: `Usando último tipo de cambio válido (${lastValid.effective_date}) por indisponibilidad BCCR: ${result.reason}`,
      latency_ms: result.latencyMs ?? 0,
    });
  }

  async function getCurrentRate() {
    const latest = await integrationRepo.getLatestValidExchangeRate('USD');

    if (!latest || isOlderThan24Hours(latest, nowMsProvider())) {
      return syncBccrRate();
    }

    return normalizeRateRecord(latest, {
      is_fallback: false,
      warning: null,
    });
  }

  async function getRateHistory({ limit = 30, currency = 'USD' } = {}) {
    const safeLimit = Math.min(Math.max(Number.parseInt(String(limit ?? 30), 10) || 30, 1), 180);
    const rows =
      typeof integrationRepo.getExchangeRateHistory === 'function'
        ? await integrationRepo.getExchangeRateHistory({ currency, limit: safeLimit })
        : [];
    return (rows || []).map((row) => normalizeRateRecord(row));
  }

  async function convertUsdToCrc(amountUsd, rateType = 'venta') {
    const numericAmount = Number(amountUsd);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      throw new AppError(
        'El monto en USD debe ser un número válido mayor o igual a cero.',
        400,
        'INVALID_AMOUNT'
      );
    }

    if (rateType !== 'compra' && rateType !== 'venta') {
      throw new AppError(
        'El tipo de cambio debe ser "compra" o "venta".',
        400,
        'INVALID_RATE_TYPE'
      );
    }

    const currentRate = await getCurrentRate();
    const exchangeRateUsed =
      rateType === 'compra' ? currentRate.buy_rate : currentRate.sell_rate;

    return {
      amount_usd: roundCurrency(numericAmount),
      rate_type: rateType,
      exchange_rate_used: exchangeRateUsed,
      amount_crc: roundCurrency(numericAmount * exchangeRateUsed),
      effective_date: currentRate.effective_date,
      source: currentRate.source,
      is_fallback: currentRate.is_fallback,
      warning: currentRate.warning,
    };
  }

  return {
    syncBccrRate,
    getCurrentRate,
    getRateHistory,
    convertUsdToCrc,
  };
}

export const exchangeRateService = createExchangeRateService();
export const syncBccrRate = (...args) => exchangeRateService.syncBccrRate(...args);
export const getCurrentRate = (...args) => exchangeRateService.getCurrentRate(...args);
export const getRateHistory = (...args) => exchangeRateService.getRateHistory(...args);
export const convertUsdToCrc = (...args) => exchangeRateService.convertUsdToCrc(...args);
