import axios from 'axios';
import { env } from '../config/env.js';
import { auditRepository } from '../repositories/auditRepository.js';

function resolveWebhookUrl(explicitEnvKey, explicitConfigUrl, pathSlug, baseConfigUrl) {
  const direct = String(explicitConfigUrl || process.env[explicitEnvKey] || '').trim();
  if (direct) return direct;

  const base = String(
    baseConfigUrl || process.env.N8N_WEBHOOK_BASE_URL || process.env.N8N_BASE_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');
  if (!base) return null;

  return `${base}/webhook/${pathSlug}`;
}

export function createN8nClient({
  httpClient = axios,
  n8nConfig = env.n8n,
  auditRepo = auditRepository,
} = {}) {
  async function dispatchWebhook({
    workflowCode,
    targetUrl,
    payload,
    actor = null,
    entityType = 'N8nWorkflow',
    entityId = null,
  }) {
    if (!targetUrl) {
      return {
        ok: false,
        skipped: true,
        workflow: workflowCode,
        reason: 'URL de webhook n8n no configurada en entorno.',
      };
    }

    const secret = String(n8nConfig?.webhookSecret || process.env.N8N_WEBHOOK_SECRET || '').trim();
    const timeoutMs = Number(n8nConfig?.timeoutMs || 5000);
    const startedAt = Date.now();

    try {
      const response = await httpClient.post(targetUrl, payload, {
        headers: {
          'Content-Type': 'application/json',
          'x-n8n-secret': secret,
        },
        timeout: timeoutMs,
      });

      const result = {
        ok: true,
        skipped: false,
        workflow: workflowCode,
        status: response?.status ?? 200,
        latency_ms: Date.now() - startedAt,
        data: response?.data ?? null,
      };

      if (auditRepo && typeof auditRepo.logAction === 'function') {
        await auditRepo
          .logAction({
            actor_id: actor?.id ?? null,
            actor_role: actor?.role ?? 'system',
            action: 'N8N_WEBHOOK_DISPATCHED',
            entity_type: entityType,
            entity_id: entityId !== null && entityId !== undefined ? String(entityId) : null,
            details: {
              workflow: workflowCode,
              status: result.status,
              latency_ms: result.latency_ms,
            },
          })
          .catch(() => {});
      }

      return result;
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      console.warn(
        `[n8n] Error disparando ${workflowCode} hacia ${targetUrl}: ${error?.message || 'error desconocido'}`
      );

      if (auditRepo && typeof auditRepo.logAction === 'function') {
        await auditRepo
          .logAction({
            actor_id: actor?.id ?? null,
            actor_role: actor?.role ?? 'system',
            action: 'N8N_WEBHOOK_FAILED',
            entity_type: entityType,
            entity_id: entityId !== null && entityId !== undefined ? String(entityId) : null,
            details: {
              workflow: workflowCode,
              reason: String(error?.message || 'network_error').slice(0, 240),
              latency_ms: latencyMs,
            },
          })
          .catch(() => {});
      }

      return {
        ok: false,
        skipped: false,
        workflow: workflowCode,
        latency_ms: latencyMs,
        reason: error?.message || 'Error conectando con webhook n8n.',
      };
    }
  }

  return {
    async triggerLogisticsAndApprovalWorkflow({
      event_type,
      entity_id,
      recipient_channel = 'email_interno',
      milestone = null,
      details = {},
      actor = null,
    }) {
      const targetUrl = resolveWebhookUrl(
        'N8N_WEBHOOK_LOGISTICS_URL',
        n8nConfig?.logisticsWebhookUrl,
        'apex-oem-events',
        n8nConfig?.baseUrl
      );

      return dispatchWebhook({
        workflowCode: '02_notificaciones_aprobacion_logistica',
        targetUrl,
        payload: {
          event_type,
          entity_id,
          recipient_channel,
          ...(milestone ? { milestone } : {}),
          details,
          triggered_at: new Date().toISOString(),
        },
        actor,
        entityType: 'N8nWorkflow02',
        entityId: entity_id,
      });
    },

    async triggerAccountDeletionWorkflow({
      user_id,
      reason,
      deletion_request_id = null,
      status = null,
      anonymized = false,
      actor = null,
    }) {
      const targetUrl = resolveWebhookUrl(
        'N8N_WEBHOOK_PRIVACY_DELETION_URL',
        n8nConfig?.privacyDeletionWebhookUrl,
        'apex-ley8968-baja',
        n8nConfig?.baseUrl
      );

      return dispatchWebhook({
        workflowCode: '03_baja_anonimizacion_ley8968',
        targetUrl,
        payload: {
          user_id,
          reason,
          deletion_request_id,
          status,
          anonymized,
          triggered_at: new Date().toISOString(),
        },
        actor,
        entityType: 'N8nWorkflow03',
        entityId: deletion_request_id ?? user_id,
      });
    },
  };
}

export const n8nClient = createN8nClient();
export default n8nClient;
