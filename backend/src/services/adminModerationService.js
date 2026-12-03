import { z } from 'zod';
import { sequelize } from '../config/database.js';
import {
  LEGAL_POLICY_TYPES,
  MODERATION_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import { operationsRepository } from '../repositories/operationsRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { exchangeRateService } from './exchangeRateService.js';

const reviewWorkshopSchema = z.object({
  decision: z.enum([
    WORKSHOP_APPROVAL_STATUSES.APROBADO,
    WORKSHOP_APPROVAL_STATUSES.RECHAZADO,
    WORKSHOP_APPROVAL_STATUSES.SUBSANAR,
  ]),
  notes: z.string().trim().max(1000).optional().nullable(),
  hacienda_verified: z.boolean().optional(),
});

const moderateInventorySchema = z.object({
  decision: z.enum([
    MODERATION_STATUSES.APROBADO_PRODUCCION,
    MODERATION_STATUSES.OBSERVADO,
    MODERATION_STATUSES.RECHAZADO,
  ]),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const updateUserRoleStatusSchema = z
  .object({
    role: z.enum(Object.values(USER_ROLES)).optional(),
    status: z.enum(Object.values(USER_STATUSES)).optional(),
  })
  .refine((data) => data.role !== undefined || data.status !== undefined, {
    message: 'Debes indicar al menos un nuevo rol o estado para actualizar.',
  });

const publishPolicySchema = z.object({
  policy_type: z.enum(Object.values(LEGAL_POLICY_TYPES)),
  version: z.string().trim().min(2).max(30),
  title: z.string().trim().min(5).max(200),
  content: z.string().trim().min(20),
});

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createAdminModerationService({
  operationsRepo = operationsRepository,
  auditRepo = auditRepository,
  rateService = exchangeRateService,
  runInTransaction = defaultRunInTransaction,
} = {}) {
  return {
    async getPendingWorkshops() {
      return operationsRepo.listPendingWorkshops();
    },

    async reviewWorkshop(adminId, rawWorkshopId, decision, notes = null, haciendaVerified) {
      const workshopId = parsePositiveId(rawWorkshopId, 'taller');
      const data = parseSchema(reviewWorkshopSchema, {
        decision,
        notes,
        hacienda_verified: haciendaVerified,
      });

      const existing = await operationsRepo.findWorkshopById(workshopId);
      if (!existing) {
        throw new AppError('Taller no encontrado.', 404, 'WORKSHOP_NOT_FOUND');
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateWorkshopReview(
          workshopId,
          {
            approval_status: data.decision,
            admin_notes: data.notes ?? null,
            hacienda_verified: data.hacienda_verified,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_WORKSHOP_REVIEWED',
            entity_type: 'Workshop',
            entity_id: workshopId,
            details: {
              decision: data.decision,
              notes: data.notes ?? null,
            },
          },
          { transaction }
        );

        return updated;
      });
    },

    async getPendingInventory() {
      return operationsRepo.listPendingInventory();
    },

    async moderateInventoryItem(adminId, rawItemId, decision, notes = null) {
      const itemId = parsePositiveId(rawItemId, 'publicación de inventario');
      const data = parseSchema(moderateInventorySchema, { decision, notes });

      const existing = await operationsRepo.findInventoryItemById(itemId);
      if (!existing) {
        throw new AppError(
          'Publicación de inventario no encontrada.',
          404,
          'INVENTORY_ITEM_NOT_FOUND'
        );
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateInventoryModeration(
          itemId,
          {
            moderation_status: data.decision,
            moderation_notes: data.notes ?? null,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_INVENTORY_MODERATED',
            entity_type: 'WorkshopInventory',
            entity_id: itemId,
            details: {
              previous_status: existing.moderation_status,
              new_status: data.decision,
              notes: data.notes ?? null,
            },
          },
          { transaction }
        );

        return updated;
      });
    },

    async getAdminOverview() {
      const [metrics, exchangeRate] = await Promise.all([
        operationsRepo.getAdminOverviewMetrics(),
        rateService.getCurrentRate(),
      ]);

      return {
        ...metrics,
        exchange_rate: exchangeRate,
      };
    },

    async listUsers() {
      return operationsRepo.listAllUsers();
    },

    async updateUserRoleAndStatus(adminId, rawTargetUserId, payload) {
      const targetUserId = parsePositiveId(rawTargetUserId, 'usuario');
      const data = parseSchema(updateUserRoleStatusSchema, payload);

      const targetUser = await operationsRepo.findUserByIdSafe(targetUserId);
      if (!targetUser) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }

      if (Number(targetUserId) === Number(adminId)) {
        const downgradingRole = data.role !== undefined && data.role !== USER_ROLES.ADMIN;
        const disablingSelf =
          data.status !== undefined && data.status !== USER_STATUSES.ACTIVO;
        if (downgradingRole || disablingSelf) {
          throw new AppError(
            'Operación bloqueada: un administrador no puede degradar su propio rol ni desactivar su propia cuenta.',
            403,
            'SELF_ROLE_DOWNGRADE_FORBIDDEN'
          );
        }
      }

      const previousRole = targetUser.role;
      const previousStatus = targetUser.status;

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateUserRoleAndStatus(targetUserId, data, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_USER_ROLE_STATUS_UPDATED',
            entity_type: 'User',
            entity_id: targetUserId,
            details: {
              previous_role: previousRole,
              new_role: updated.role,
              previous_status: previousStatus,
              new_status: updated.status,
            },
          },
          { transaction }
        );

        return updated;
      });
    },

    async listAllOrders() {
      return operationsRepo.listAllOrders();
    },

    async listAllClaims() {
      return operationsRepo.listAllClaims();
    },

    async publishLegalPolicy(adminId, payload) {
      const data = parseSchema(publishPolicySchema, payload);

      return runInTransaction(async (transaction) => {
        const policy = await operationsRepo.publishNewLegalPolicy(data, { transaction });

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_LEGAL_POLICY_PUBLISHED',
            entity_type: 'LegalPolicy',
            entity_id: policy.id,
            details: {
              policy_type: policy.policy_type,
              version: policy.version,
            },
          },
          { transaction }
        );

        return policy;
      });
    },
  };
}

export const adminModerationService = createAdminModerationService();
export const getPendingWorkshops = (...args) => adminModerationService.getPendingWorkshops(...args);
export const reviewWorkshop = (...args) => adminModerationService.reviewWorkshop(...args);
export const getPendingInventory = (...args) => adminModerationService.getPendingInventory(...args);
export const moderateInventoryItem = (...args) =>
  adminModerationService.moderateInventoryItem(...args);
export const getAdminOverview = (...args) => adminModerationService.getAdminOverview(...args);
export const listUsers = (...args) => adminModerationService.listUsers(...args);
export const updateUserRoleAndStatus = (...args) =>
  adminModerationService.updateUserRoleAndStatus(...args);
export const listAllOrders = (...args) => adminModerationService.listAllOrders(...args);
export const listAllClaims = (...args) => adminModerationService.listAllClaims(...args);
export const publishLegalPolicy = (...args) => adminModerationService.publishLegalPolicy(...args);
