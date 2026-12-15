import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import { n8nClient } from '../integrations/n8nClient.js';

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
    is_trusted_customer: z.boolean().optional(),
    trust_note: z.string().trim().max(300).optional().nullable(),
  })
  .refine(
    (data) =>
      data.role !== undefined ||
      data.status !== undefined ||
      data.is_trusted_customer !== undefined,
    {
      message: 'Debes indicar al menos un nuevo rol, estado o nivel de confianza.',
    }
  );

const publishPolicySchema = z.object({
  policy_type: z.enum(Object.values(LEGAL_POLICY_TYPES)),
  version: z.string().trim().min(2).max(30),
  title: z.string().trim().min(5).max(200),
  content: z.string().trim().min(20),
});

const updateWorkshopAgreementSchema = z.object({
  agreement_status: z.enum(['active', 'pending', 'suspended']),
  agreement_code: z.string().trim().max(60).optional().nullable(),
  commission_rate: z.coerce.number().min(0).max(35).optional(),
  loyalty_reimbursement_crc: z.coerce.number().min(0).max(500000).optional(),
  participates_in_loyalty: z.boolean().optional(),
  admin_notes: z.string().trim().max(1000).optional().nullable(),
});

const settleVoucherSchema = z.object({
  settlement_amount_crc: z.coerce.number().positive().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PART_PHOTOS_MANIFEST_PATH = path.resolve(__dirname, '../config/partPhotosManifest.json');
const CURATED_IMAGE_URL_REGEX =
  /^\/images\/parts\/[a-z0-9-]+\/[a-z0-9._/-]+\.(jpg|jpeg|png|webp)$/i;
const UPLOADED_PART_IMAGE_REGEX =
  /^\/uploads\/parts\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

function isSafeExternalPartImageUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || clean.length > 500 || clean.includes('..') || /[<>"'\s]/.test(clean)) {
    return false;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const CURATED_CATEGORY_LABELS = Object.freeze({
  expo: 'Expo Destacadas (18)',
  cylinders: 'Cilindros y Culatas',
  pistons: 'Pistones y Anillos',
  crankshafts: 'Cigüeñales y Bielas',
  valves: 'Válvulas y Levas',
  clutch: 'Embrague',
  drivetrain: 'Transmisión y Arrastre',
  filters: 'Filtros',
  efi: 'Inyección EFI / TPS',
  carburetors: 'Carburadores',
  cooling: 'Refrigeración y Bomba de Agua',
  fork: 'Horquilla y Retenes',
  shock: 'Amortiguador y Bieleta',
  'brakes-disc': 'Frenos (Discos y Pastillas)',
  'brakes-caliper': 'Caliper y Bombas',
  exhaust: 'Sistema de Escape',
  electrical: 'Eléctrico y Estatores',
  gaskets: 'Empaques y Sellos',
  wheels: 'Ruedas y Bujes',
});

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createAdminModerationService({
  operationsRepo = operationsRepository,
  auditRepo = auditRepository,
  rateService = exchangeRateService,
  n8nSvc = n8nClient,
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

      const result = await runInTransaction(async (transaction) => {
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

      if (
        data.decision === WORKSHOP_APPROVAL_STATUSES.APROBADO &&
        n8nSvc &&
        typeof n8nSvc.triggerLogisticsAndApprovalWorkflow === 'function'
      ) {
        void n8nSvc
          .triggerLogisticsAndApprovalWorkflow({
            event_type: 'taller_aprobado',
            entity_id: workshopId,
            recipient_channel: 'email_interno',
            details: { business_name: existing.business_name },
            actor: { id: adminId, role: USER_ROLES.ADMIN },
          })
          .catch(() => {});
      }

      return result;
    },

    async getPendingInventory() {
      const items = await operationsRepo.listPendingInventory();
      if (!Array.isArray(items) || items.length === 0) {
        return items;
      }

      const partIds = items.map((item) => item.oem_part_id).filter(Boolean);
      const summaryRows =
        typeof operationsRepo.findOffersSummaryByOemPartIds === 'function'
          ? await operationsRepo.findOffersSummaryByOemPartIds(partIds)
          : [];

      const byPart = new Map();
      for (const row of summaryRows) {
        const key = Number(row.oem_part_id);
        if (!byPart.has(key)) byPart.set(key, []);
        byPart.get(key).push(row);
      }

      return items.map((item) => {
        const plain = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
        const refUsd = Number(plain.oemPart?.reference_usd || 0);
        const priceUsd = Number(plain.price_usd || 0);
        const deviationPct =
          refUsd > 0 ? Math.round((Math.abs(priceUsd - refUsd) / refUsd) * 1000) / 10 : 0;
        const related = byPart.get(Number(plain.oem_part_id)) || [];
        const otherOffers = related.filter((r) => Number(r.id) !== Number(plain.id));
        const sameWorkshopDuplicates = otherOffers.filter(
          (r) => Number(r.workshop_id) === Number(plain.workshop_id)
        ).length;

        return {
          ...plain,
          price_deviation_pct: deviationPct,
          is_price_anomaly: refUsd > 0 && deviationPct >= 40,
          duplicate_offers_count: otherOffers.length,
          same_workshop_duplicates: sameWorkshopDuplicates,
        };
      });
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

      const result = await runInTransaction(async (transaction) => {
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

      if (
        data.decision === MODERATION_STATUSES.APROBADO_PRODUCCION &&
        n8nSvc &&
        typeof n8nSvc.triggerLogisticsAndApprovalWorkflow === 'function'
      ) {
        void n8nSvc
          .triggerLogisticsAndApprovalWorkflow({
            event_type: 'repuesto_publicado',
            entity_id: itemId,
            recipient_channel: 'email_interno',
            details: {
              oem_part_id: existing.oem_part_id,
              workshop_id: existing.workshop_id,
            },
            actor: { id: adminId, role: USER_ROLES.ADMIN },
          })
          .catch(() => {});
      }

      return result;
    },

    async getAdminOverview() {
      const [metrics, exchangeRate] = await Promise.all([
        operationsRepo.getAdminOverviewMetrics(),
        rateService.getCurrentRate(),
      ]);

      const rawCharts = metrics?.charts || {};
      return {
        ...metrics,
        charts: {
          ordersByStatus: Array.isArray(rawCharts.ordersByStatus) ? rawCharts.ordersByStatus : [],
          partsBySystem: Array.isArray(rawCharts.partsBySystem) ? rawCharts.partsBySystem : [],
          usersByRole: Array.isArray(rawCharts.usersByRole) ? rawCharts.usersByRole : [],
          recentOrdersTrend: Array.isArray(rawCharts.recentOrdersTrend)
            ? rawCharts.recentOrdersTrend
            : [],
        },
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
      const previousTrusted = Boolean(targetUser.is_trusted_customer);

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateUserRoleAndStatus(targetUserId, data, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action:
              data.is_trusted_customer !== undefined &&
              data.role === undefined &&
              data.status === undefined
                ? 'ADMIN_USER_TRUST_UPDATED'
                : 'ADMIN_USER_ROLE_STATUS_UPDATED',
            entity_type: 'User',
            entity_id: targetUserId,
            details: {
              previous_role: previousRole,
              new_role: updated.role,
              previous_status: previousStatus,
              new_status: updated.status,
              previous_trusted: previousTrusted,
              new_trusted: Boolean(updated.is_trusted_customer),
              ...(data.trust_note ? { trust_note: data.trust_note } : {}),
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

    async listAgreementsAndSettlements() {
      const [workshops, vouchers] = await Promise.all([
        operationsRepo.listAllWorkshopsWithAgreements(),
        operationsRepo.listAllLoyaltyVouchers(),
      ]);
      return {
        workshops,
        vouchers,
        summary: {
          active_agreements: workshops.filter((w) => w.agreement_status === 'active').length,
          pending_agreements: workshops.filter((w) => w.agreement_status === 'pending').length,
          suspended_agreements: workshops.filter((w) => w.agreement_status === 'suspended').length,
          pending_settlements_count: vouchers.filter((v) => v.voucher_status === 'validated').length,
          settled_total_crc: vouchers
            .filter((v) => v.voucher_status === 'settled')
            .reduce((sum, v) => sum + Number(v.settlement_amount_crc || 0), 0),
        },
      };
    },

    async updateWorkshopAgreement(adminId, rawWorkshopId, payload) {
      const workshopId = parsePositiveId(rawWorkshopId, 'taller');
      const data = parseSchema(updateWorkshopAgreementSchema, payload);
      const existing = await operationsRepo.findWorkshopById(workshopId);
      if (!existing) {
        throw new AppError('Taller no encontrado.', 404, 'WORKSHOP_NOT_FOUND');
      }

      const nextCode =
        data.agreement_code?.trim() ||
        existing.agreement_code ||
        `APEX-CONV-${String(workshopId).padStart(3, '0')}`;

      return runInTransaction(async (transaction) => {
        const updates = {
          agreement_status: data.agreement_status,
          agreement_code: nextCode,
          ...(data.commission_rate !== undefined ? { commission_rate: data.commission_rate } : {}),
          ...(data.loyalty_reimbursement_crc !== undefined
            ? { loyalty_reimbursement_crc: data.loyalty_reimbursement_crc }
            : {}),
          ...(data.participates_in_loyalty !== undefined
            ? { participates_in_loyalty: data.participates_in_loyalty }
            : {}),
          ...(data.admin_notes !== undefined ? { admin_notes: data.admin_notes } : {}),
          ...(data.agreement_status === 'active' && !existing.agreement_signed_at
            ? { agreement_signed_at: new Date() }
            : {}),
        };

        const updated = await operationsRepo.updateWorkshopAgreement(workshopId, updates, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_WORKSHOP_AGREEMENT_UPDATED',
            entity_type: 'Workshop',
            entity_id: workshopId,
            details: updates,
          },
          { transaction }
        );

        return updated;
      });
    },

    async settleLoyaltyVoucher(adminId, rawVoucherLogId, payload = {}) {
      const voucherId = parsePositiveId(rawVoucherLogId, 'cupón');
      const data = parseSchema(settleVoucherSchema, payload);
      const voucher = await operationsRepo.findLoyaltyVoucherById(voucherId);
      if (!voucher || !voucher.voucher_code) {
        throw new AppError('Cupón de lealtad no encontrado.', 404, 'VOUCHER_NOT_FOUND');
      }
      if (voucher.voucher_status === 'settled') {
        throw new AppError('Este cupón ya fue liquidado al taller.', 409, 'VOUCHER_ALREADY_SETTLED');
      }
      if (voucher.voucher_status !== 'validated') {
        throw new AppError(
          'Solo se pueden liquidar cupones previamente validados por el taller en convenio.',
          409,
          'VOUCHER_NOT_VALIDATED'
        );
      }

      const amountCrc = Number(
        data.settlement_amount_crc || voucher.settlement_amount_crc || 25000
      );

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.settleLoyaltyVoucher(
          voucherId,
          {
            voucher_status: 'settled',
            settled_by_admin_id: adminId,
            settled_at: new Date(),
            settlement_amount_crc: amountCrc,
            notes: data.notes
              ? `${voucher.notes ? `${voucher.notes} | ` : ''}Liquidado por Admin: ${data.notes}`
              : voucher.notes,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_LOYALTY_VOUCHER_SETTLED',
            entity_type: 'LoyaltyServiceLog',
            entity_id: voucherId,
            details: {
              voucher_code: voucher.voucher_code,
              workshop_id: voucher.workshop_id,
              settlement_amount_crc: amountCrc,
            },
          },
          { transaction }
        );

        return updated;
      });
    },

    async listCuratedCatalogImages() {
      let manifest = { categories: {} };
      try {
        manifest = JSON.parse(readFileSync(PART_PHOTOS_MANIFEST_PATH, 'utf8'));
      } catch {
        manifest = { categories: {} };
      }

      const expoPhotos = Array.from({ length: 18 }, (_, idx) => {
        const numStr = String(idx + 1).padStart(2, '0');
        return {
          path: `/images/parts/expo/pieza-${numStr}.jpg`,
          title: `Pieza Expo Destacada #${numStr}`,
          category: 'expo',
          categoryLabel: CURATED_CATEGORY_LABELS.expo,
        };
      });

      const categories = {
        expo: {
          key: 'expo',
          label: CURATED_CATEGORY_LABELS.expo,
          photos: expoPhotos,
        },
      };

      const allImages = [...expoPhotos];
      const rawCategories = manifest?.categories || {};

      for (const [catKey, catVal] of Object.entries(rawCategories)) {
        const categoryLabel = CURATED_CATEGORY_LABELS[catKey] || catKey;
        const photos = (Array.isArray(catVal?.photos) ? catVal.photos : [])
          .filter((p) => p?.path && CURATED_IMAGE_URL_REGEX.test(String(p.path).trim()))
          .map((p, idx) => ({
            path: String(p.path).trim(),
            title: p.title || `${categoryLabel} #${idx + 1}`,
            category: catKey,
            categoryLabel,
          }));

        categories[catKey] = {
          key: catKey,
          label: categoryLabel,
          photos,
        };
        allImages.push(...photos);
      }

      return {
        categories,
        allImages,
      };
    },

    async updateOemPartImage(adminUserId, rawPartId, rawImageUrl) {
      const partId = parsePositiveId(rawPartId, 'repuesto OEM');
      const candidateUrl =
        typeof rawImageUrl === 'object' && rawImageUrl !== null
          ? rawImageUrl.image_url
          : rawImageUrl;
      const cleanUrl = String(candidateUrl || '').trim();

      if (
        !cleanUrl ||
        cleanUrl.includes('..') ||
        !CURATED_IMAGE_URL_REGEX.test(cleanUrl)
      ) {
        throw new AppError(
          'La ruta de imagen debe pertenecer a /images/parts/<categoria>/<archivo>.(jpg|jpeg|png|webp).',
          400,
          'INVALID_PART_IMAGE_URL'
        );
      }

      const existing = await operationsRepo.findOemPartById(partId);
      if (!existing) {
        throw new AppError('Repuesto OEM no encontrado en el catálogo.', 404, 'PART_NOT_FOUND');
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateOemPartImage(partId, cleanUrl, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: adminUserId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_CATALOG_PART_IMAGE_UPDATED',
            entity_type: 'OemPart',
            entity_id: partId,
            details: {
              oem_code: existing.oem_code,
              previous_image_url: existing.image_url || null,
              new_image_url: cleanUrl,
            },
          },
          { transaction }
        );

        return updated;
      });
    },

    async updateOemPartImageFlexible(
      adminUserId,
      rawPartId,
      { imageUrl, uploadedFile = null } = {}
    ) {
      const partId = parsePositiveId(rawPartId, 'repuesto OEM');

      let resolvedImageUrl = '';
      if (uploadedFile?.filename) {
        resolvedImageUrl = `/uploads/parts/${uploadedFile.filename}`;
      } else {
        const cleanUrl = String(imageUrl || '').trim();
        if (
          !cleanUrl ||
          cleanUrl.includes('..') ||
          (!CURATED_IMAGE_URL_REGEX.test(cleanUrl) &&
            !UPLOADED_PART_IMAGE_REGEX.test(cleanUrl) &&
            !isSafeExternalPartImageUrl(cleanUrl))
        ) {
          throw new AppError(
            'La imagen debe ser una URL HTTPS segura, un archivo subido (/uploads/parts/...) o una ruta curada (/images/parts/...).',
            400,
            'INVALID_PART_IMAGE_URL'
          );
        }
        resolvedImageUrl = cleanUrl;
      }

      const existing = await operationsRepo.findOemPartById(partId);
      if (!existing) {
        throw new AppError('Repuesto OEM no encontrado en el catálogo.', 404, 'PART_NOT_FOUND');
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateOemPartImage(partId, resolvedImageUrl, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: adminUserId,
            actor_role: USER_ROLES.ADMIN,
            action: 'ADMIN_CATALOG_PART_IMAGE_UPDATED',
            entity_type: 'OemPart',
            entity_id: partId,
            details: {
              oem_code: existing.oem_code,
              previous_image_url: existing.image_url || null,
              new_image_url: resolvedImageUrl,
              source: uploadedFile?.filename ? 'upload' : 'url',
            },
          },
          { transaction }
        );

        return updated;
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
export const listCuratedCatalogImages = (...args) =>
  adminModerationService.listCuratedCatalogImages(...args);
export const updateOemPartImage = (...args) =>
  adminModerationService.updateOemPartImage(...args);
export const updateOemPartImageFlexible = (...args) =>
  adminModerationService.updateOemPartImageFlexible(...args);
