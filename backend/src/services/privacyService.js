import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { sequelize } from '../config/database.js';
import { DATA_DELETION_STATUSES, USER_STATUSES } from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { userRepository } from '../repositories/userRepository.js';
import { legalRepository } from '../repositories/legalRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import {
  gmailClient,
  renderAccountDeletionConfirmationHtml,
} from '../integrations/gmailClient.js';
import { n8nClient } from '../integrations/n8nClient.js';

const deletionReasonSchema = z.object({
  reason: z
    .string({ message: 'El motivo de la solicitud de baja es requerido.' })
    .trim()
    .min(5, 'El motivo debe tener al menos 5 caracteres.')
    .max(1000, 'El motivo no puede exceder 1000 caracteres.'),
  password: z.string().optional(),
});

function maskEmail(email) {
  if (!email || typeof email !== 'string') return null;
  if (email.endsWith('@anonimizado.apexcr.local')) return email;

  const [localPart, domain] = email.split('@');
  if (!domain) return '***';
  const visible = localPart.slice(0, 2);
  return `${visible}***@${domain}`;
}

function maskFullName(fullName) {
  if (!fullName || typeof fullName !== 'string') return null;
  if (fullName.startsWith('Usuario Anonimizado #')) return fullName;

  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0]}***`)
    .join(' ');
}

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createPrivacyService({
  userRepo = userRepository,
  legalRepo = legalRepository,
  auditRepo = auditRepository,
  emailClient = gmailClient,
  n8nSvc = n8nClient,
  requirePasswordVerification = true,
  runInTransaction = defaultRunInTransaction,
} = {}) {
  return {
    async getActivePolicies() {
      return legalRepo.getActivePolicies();
    },

    async requestDataDeletion(userId, payloadOrReason, actor = null) {
      const isPayloadObject = payloadOrReason !== null && typeof payloadOrReason === 'object';
      const rawReason = isPayloadObject ? payloadOrReason.reason : payloadOrReason;
      const rawPassword = isPayloadObject ? payloadOrReason.password : actor?.password;

      const parsed = deletionReasonSchema.safeParse({
        reason: rawReason,
        password: typeof rawPassword === 'string' ? rawPassword : undefined,
      });
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        }));
        throw new AppError(
          issues[0]?.message || 'Motivo de solicitud inválido.',
          400,
          'VALIDATION_ERROR',
          issues
        );
      }

      const user = await userRepo.findById(userId, { includePassword: true });
      if (!user) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      if (user.status === USER_STATUSES.ANONIMIZADO) {
        throw new AppError(
          'Los datos personales de esta cuenta ya fueron anonimizados previamente.',
          409,
          'ALREADY_ANONYMIZED'
        );
      }

      const isAuthorizedSystemWorkflow = actor?.role === 'n8n_workflow_03';
      if (requirePasswordVerification && !isAuthorizedSystemWorkflow) {
        const providedPassword = parsed.data.password ?? '';
        if (!providedPassword) {
          throw new AppError(
            'Debes confirmar tu contraseña actual para solicitar la baja de cuenta.',
            401,
            'INVALID_PASSWORD'
          );
        }
        if (!user.password_hash) {
          throw new AppError(
            'La contraseña actual es incorrecta o no verificable.',
            401,
            'INVALID_PASSWORD'
          );
        }
        const passwordValid = await bcrypt.compare(providedPassword, user.password_hash);
        if (!passwordValid) {
          throw new AppError(
            'La contraseña actual ingresada es incorrecta.',
            401,
            'INVALID_PASSWORD'
          );
        }
      }

      const originalEmail = user.email;
      const originalFullName = user.full_name;
      const retentionSummary = await legalRepo.getUserRetentionSummary(userId);
      const hasBlockingObligations =
        retentionSummary.activeTransitOrdersCount > 0 ||
        retentionSummary.openWarrantyClaimsCount > 0;

      const outcome = hasBlockingObligations
        ? await runInTransaction(async (transaction) => {
            const deletionRequest = await legalRepo.createDeletionRequest(
              {
                user_id: userId,
                reason: parsed.data.reason,
                status: DATA_DELETION_STATUSES.RETENIDO_LEGAL,
                processed_by: actor?.id ?? userId,
                resolution_notes:
                  'Retenido temporalmente por existir órdenes en tránsito o reclamos de garantía abiertos.',
                processed_at: new Date(),
              },
              { transaction }
            );

            await auditRepo.logAction(
              {
                actor_id: actor?.id ?? userId,
                actor_role: actor?.role ?? user.role,
                action: 'DATA_DELETION_RETAINED_LEGAL',
                entity_type: 'DataDeletionRequest',
                entity_id: deletionRequest.id,
                details: {
                  user_id: userId,
                  retention_summary: retentionSummary,
                },
              },
              { transaction }
            );

            return {
              deletionRequest,
              anonymized: false,
              retentionSummary,
              message:
                'Solicitud registrada en estado retenido_legal mientras existan órdenes en tránsito o reclamos de garantía abiertos.',
            };
          })
        : await runInTransaction(async (transaction) => {
            const resolutionNotes =
              retentionSummary.totalOrdersCount > 0
                ? `PII anonimizado bajo Ley N.° 8968 (ARCO). Se conserva integridad referencial de ${retentionSummary.totalOrdersCount} registro(s) contable(s) sin datos personales.`
                : 'PII anonimizado bajo Ley N.° 8968 (derecho de supresión/cancelación ARCO).';

            const deletionRequest = await legalRepo.createDeletionRequest(
              {
                user_id: userId,
                reason: parsed.data.reason,
                status: DATA_DELETION_STATUSES.PROCESADO,
                processed_by: actor?.id ?? userId,
                resolution_notes: resolutionNotes,
                processed_at: new Date(),
              },
              { transaction }
            );

            const anonymizedUser = await userRepo.anonymizePersonalData(userId, { transaction });

            await auditRepo.logAction(
              {
                actor_id: actor?.id ?? userId,
                actor_role: actor?.role ?? user.role,
                action: 'USER_DATA_ANONYMIZED',
                entity_type: 'User',
                entity_id: userId,
                details: {
                  deletion_request_id: deletionRequest.id,
                  preserved_accounting_orders: retentionSummary.totalOrdersCount,
                  ley_8968_arco: true,
                },
              },
              { transaction }
            );

            return {
              deletionRequest,
              anonymized: true,
              user: anonymizedUser,
              retentionSummary,
              message:
                'Datos personales anonimizados conforme a la Ley N.° 8968 conservando la integridad referencial contable.',
            };
          });

      if (
        originalEmail &&
        !String(originalEmail).endsWith('@anonimizado.apexcr.local') &&
        emailClient &&
        typeof emailClient.sendEmail === 'function'
      ) {
        try {
          const html = renderAccountDeletionConfirmationHtml({
            fullName: originalFullName || 'Titular de Datos',
            email: originalEmail,
            status: outcome.deletionRequest?.status || DATA_DELETION_STATUSES.PROCESADO,
            anonymized: Boolean(outcome.anonymized),
            requestId: outcome.deletionRequest?.id || 'ARCO-CR',
            retentionSummary,
          });
          const mailRes = await emailClient.sendEmail({
            to: originalEmail,
            subject: outcome.anonymized
              ? 'APEX OEM CR · Confirmación de Baja y Anonimización (Ley N.° 8968)'
              : 'APEX OEM CR · Registro de Solicitud de Baja ARCO (Retención Legal)',
            html,
          });
          if (!mailRes?.ok) {
            throw new Error(mailRes?.reason || 'Fallo enviando notificación ARCO.');
          }
        } catch (mailError) {
          console.error(
            `[Privacy ARCO Email] Error enviando confirmación a ${maskEmail(originalEmail)}: ${mailError?.message || 'Error de correo'}`
          );
        }
      }

      if (
        actor?.role !== 'n8n_workflow_03' &&
        n8nSvc &&
        typeof n8nSvc.triggerAccountDeletionWorkflow === 'function'
      ) {
        void n8nSvc
          .triggerAccountDeletionWorkflow({
            user_id: userId,
            reason: parsed.data.reason,
            deletion_request_id: outcome.deletionRequest?.id ?? null,
            status: outcome.deletionRequest?.status ?? null,
            anonymized: Boolean(outcome.anonymized),
            actor: actor ?? { id: userId, role: user.role },
          })
          .catch(() => {});
      }

      return outcome;
    },

    async getDeletionRequestsForAudit() {
      const requests = await legalRepo.listDeletionRequests();

      return requests.map((item) => {
        const plain = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
        if (plain.user) {
          plain.user = {
            id: plain.user.id,
            full_name_masked: maskFullName(plain.user.full_name),
            email_masked: maskEmail(plain.user.email),
            status: plain.user.status,
          };
        }
        return plain;
      });
    },
  };
}

export const privacyService = createPrivacyService();
export const getActivePolicies = (...args) => privacyService.getActivePolicies(...args);
export const requestDataDeletion = (...args) => privacyService.requestDataDeletion(...args);
export const getDeletionRequestsForAudit = (...args) =>
  privacyService.getDeletionRequestsForAudit(...args);
