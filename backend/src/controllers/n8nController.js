import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parseSchema } from '../middlewares/validateMiddleware.js';
import { runDailyBccrSync } from '../jobs/bccrSyncJob.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { privacyService } from '../services/privacyService.js';

const notificationWebhookSchema = z.object({
  event_type: z.enum(['taller_aprobado', 'repuesto_publicado', 'hito_logistico']),
  entity_id: z.union([z.string().min(1), z.number().int().positive()]),
  recipient_channel: z.string().trim().default('email_interno'),
  message: z.string().trim().max(500).optional(),
});

const privacyDeletionWebhookSchema = z.object({
  user_id: z.coerce.number().int().positive('Debes especificar un user_id válido.'),
  reason: z.string().trim().min(5).max(1000),
});

function timingSafeCompare(provided, expected) {
  if (!provided || !expected) return false;
  const bufA = Buffer.from(String(provided), 'utf8');
  const bufB = Buffer.from(String(expected), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyN8nSecret(req, _res, next) {
  const providedSecret = req.headers?.['x-n8n-secret'];
  if (!timingSafeCompare(providedSecret, env.n8n.webhookSecret)) {
    return next(
      new AppError(
        'Acceso denegado: cabecera x-n8n-secret faltante o inválida.',
        401,
        'INVALID_N8N_SECRET'
      )
    );
  }
  return next();
}

export function createN8nController({
  bccrSyncRunner = runDailyBccrSync,
  auditRepo = auditRepository,
  privacySvc = privacyService,
} = {}) {
  return {
    async bccrSyncWebhook(_req, res, next) {
      try {
        const result = await bccrSyncRunner({
          actor: { id: null, role: 'n8n_workflow_01' },
        });
        return res.status(200).json({
          success: true,
          workflow: '01_sincronizacion_diaria_bccr',
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },

    async notificationsWebhook(req, res, next) {
      try {
        const data = parseSchema(notificationWebhookSchema, req.body);

        const defaultMessages = {
          taller_aprobado: `Tu perfil de taller (#${data.entity_id}) fue aprobado en APEX OEM CR.`,
          repuesto_publicado: `Tu publicación de repuesto OEM (#${data.entity_id}) fue aprobada a producción.`,
          hito_logistico: `Actualización de hito logístico registrada para la orden #${data.entity_id}.`,
        };

        const formattedMessage = data.message || defaultMessages[data.event_type];

        const auditRecord = await auditRepo.logAction({
          actor_id: null,
          actor_role: 'n8n_workflow_02',
          action: 'N8N_NOTIFICATION_DISPATCHED',
          entity_type: 'NotificationEvent',
          entity_id: data.entity_id,
          details: {
            event_type: data.event_type,
            recipient_channel: data.recipient_channel,
            message_preview: formattedMessage,
          },
        });

        return res.status(200).json({
          success: true,
          workflow: '02_notificaciones_aprobacion_logistica',
          data: {
            dispatched: true,
            event_type: data.event_type,
            entity_id: data.entity_id,
            recipient_channel: data.recipient_channel,
            formatted_message: formattedMessage,
            audit_log_id: auditRecord?.id ?? null,
          },
        });
      } catch (error) {
        return next(error);
      }
    },

    async privacyDeletionWebhook(req, res, next) {
      try {
        const data = parseSchema(privacyDeletionWebhookSchema, req.body);
        const result = await privacySvc.requestDataDeletion(data.user_id, data.reason, {
          id: null,
          role: 'n8n_workflow_03',
        });
        return res.status(200).json({
          success: true,
          workflow: '03_baja_anonimizacion_ley8968',
          data: result,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}

const defaultN8nController = createN8nController();
export const bccrSyncWebhook = (...args) => defaultN8nController.bccrSyncWebhook(...args);
export const notificationsWebhook = (...args) =>
  defaultN8nController.notificationsWebhook(...args);
export const privacyDeletionWebhook = (...args) =>
  defaultN8nController.privacyDeletionWebhook(...args);
