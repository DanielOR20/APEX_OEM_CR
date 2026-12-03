import axios from 'axios';
import { env } from '../config/env.js';

const TAX_ID_PATTERN = /^(?:\d{9}|\d{10})$/;

/**
 * Normaliza y valida formato de cédula física (9 dígitos) o jurídica (10 dígitos) de Costa Rica.
 */
export function validateTaxId(rawId) {
  if (rawId === null || rawId === undefined) {
    return {
      valid: false,
      normalizedId: '',
      reason: 'La identificación tributaria es requerida.',
    };
  }

  const normalizedId = String(rawId).replace(/[\s-]/g, '').trim();
  if (!TAX_ID_PATTERN.test(normalizedId)) {
    return {
      valid: false,
      normalizedId,
      reason:
        'Formato de identificación inválido: debe contener exactamente 9 dígitos (cédula física) o 10 dígitos (cédula jurídica).',
    };
  }

  return {
    valid: true,
    normalizedId,
    idType: normalizedId.length === 9 ? 'fisica' : 'juridica',
  };
}

export function createHaciendaIntegration({
  httpClient = axios,
  config = env.integrations.hacienda,
} = {}) {
  return {
    validateTaxId,

    async lookupTaxpayer(rawId) {
      const validation = validateTaxId(rawId);
      if (!validation.valid) {
        return {
          ok: false,
          validFormat: false,
          found: false,
          statusCode: 400,
          reason: validation.reason,
          latencyMs: 0,
        };
      }

      const startedAt = Date.now();
      try {
        const response = await httpClient.get(config.apiUrl, {
          params: { identificacion: validation.normalizedId },
          timeout: config.timeoutMs,
        });

        const latencyMs = Date.now() - startedAt;
        const data = response?.data ?? {};

        const actividades = Array.isArray(data.actividades)
          ? data.actividades.map((act) => ({
              codigo: act?.codigo ?? null,
              descripcion: act?.descripcion ?? null,
              estado: act?.estado ?? null,
            }))
          : [];

        return {
          ok: true,
          validFormat: true,
          found: true,
          statusCode: response?.status || 200,
          normalizedId: validation.normalizedId,
          idType: validation.idType,
          nombre: data.nombre || null,
          tipoIdentificacion: data.tipoIdentificacion || null,
          regimen: data.regimen?.descripcion || data.regimen || null,
          situacionEstado: data.situacion?.estado || null,
          actividades,
          latencyMs,
        };
      } catch (error) {
        const latencyMs = Date.now() - startedAt;
        const statusCode = error?.response?.status;

        if (statusCode === 404) {
          return {
            ok: true,
            validFormat: true,
            found: false,
            statusCode: 404,
            normalizedId: validation.normalizedId,
            idType: validation.idType,
            reason: 'Contribuyente no encontrado en el registro de Situación Tributaria de Hacienda.',
            latencyMs,
          };
        }

        const reason =
          error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT'
            ? `Timeout tras ${config.timeoutMs}ms consultando Ministerio de Hacienda.`
            : 'Servicio público de Ministerio de Hacienda temporalmente no disponible.';

        return {
          ok: false,
          validFormat: true,
          found: false,
          unavailable: true,
          statusCode: statusCode || 503,
          normalizedId: validation.normalizedId,
          reason,
          latencyMs,
        };
      }
    },
  };
}

export const haciendaIntegration = createHaciendaIntegration();
export default haciendaIntegration;
