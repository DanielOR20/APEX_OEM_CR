import { AppError } from '../middlewares/errorHandler.js';
import { haciendaIntegration } from '../integrations/haciendaIntegration.js';
import { integrationRepository } from '../repositories/integrationRepository.js';

const HACIENDA_DISCLAIMER =
  'Coincidencia tributaria pública; la aprobación comercial requiere revisión documental del Administrador.';

function maskTaxId(normalizedId) {
  if (!normalizedId || normalizedId.length < 4) return '***';
  return `${normalizedId.slice(0, 2)}******${normalizedId.slice(-2)}`;
}

export function createHaciendaService({
  haciendaClient = haciendaIntegration,
  integrationRepo = integrationRepository,
} = {}) {
  return {
    async verifyTaxpayerId(legalId, actorUser = null) {
      const validation = haciendaClient.validateTaxId(legalId);
      if (!validation.valid) {
        throw new AppError(validation.reason, 400, 'INVALID_TAX_ID_FORMAT');
      }

      const lookup = await haciendaClient.lookupTaxpayer(validation.normalizedId);

      if (!lookup.ok && lookup.unavailable) {
        await integrationRepo.logExternalIntegration({
          actor_id: actorUser?.id ?? null,
          actor_role: actorUser?.role ?? 'system',
          provider: 'HACIENDA',
          status: 'error',
          latency_ms: lookup.latencyMs,
          entity_id: maskTaxId(validation.normalizedId),
          summary: {
            id_type: validation.idType,
            status_code: lookup.statusCode,
            reason: lookup.reason,
          },
        });

        throw new AppError(
          lookup.reason || 'Servicio de Ministerio de Hacienda no disponible.',
          503,
          'HACIENDA_UNAVAILABLE'
        );
      }

      const situacionNorm = String(lookup.situacionEstado || '').trim().toLowerCase();
      const activeTaxpayer = Boolean(
        lookup.found && (situacionNorm === 'inscrito' || situacionNorm === 'activo')
      );

      await integrationRepo.logExternalIntegration({
        actor_id: actorUser?.id ?? null,
        actor_role: actorUser?.role ?? 'system',
        provider: 'HACIENDA',
        status: lookup.found ? 'exitoso' : 'no_encontrado',
        latency_ms: lookup.latencyMs,
        entity_id: maskTaxId(validation.normalizedId),
        summary: {
          id_type: validation.idType,
          found: lookup.found,
          active_taxpayer: activeTaxpayer,
          status_code: lookup.statusCode,
        },
      });

      return {
        validFormat: true,
        found: lookup.found,
        activeTaxpayer,
        businessName: lookup.found ? lookup.nombre : null,
        taxRegime: lookup.found ? lookup.regimen : null,
        tipoIdentificacion: lookup.found ? lookup.tipoIdentificacion : null,
        situacionEstado: lookup.found ? lookup.situacionEstado : null,
        actividades: lookup.found ? lookup.actividades : [],
        disclaimer: HACIENDA_DISCLAIMER,
      };
    },
  };
}

export const haciendaService = createHaciendaService();
export const verifyTaxpayerId = (...args) => haciendaService.verifyTaxpayerId(...args);
