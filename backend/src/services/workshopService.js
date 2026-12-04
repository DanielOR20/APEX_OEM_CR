import { z } from 'zod';
import { sequelize } from '../config/database.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  PART_REQUEST_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import { assertSafeEvidenceOrExternalUrl } from '../utils/ssrfGuard.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { operationsRepository } from '../repositories/operationsRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';

const publishInventorySchema = z.object({
  oem_part_id: z.coerce.number().int().positive('Debes indicar el repuesto OEM.'),
  price_usd: z.coerce.number().positive('El precio en USD debe ser mayor a cero.'),
  price_crc: z.coerce.number().positive().optional(),
  stock_qty: z.coerce.number().int().min(0, 'El inventario no puede ser negativo.'),
  availability_type: z.enum([
    AVAILABILITY_TYPES.INMEDIATO_CR,
    AVAILABILITY_TYPES.PEDIDO_LOCAL,
    AVAILABILITY_TYPES.IMPORTACION,
  ]),
  delivery_days: z.coerce.number().int().min(0, 'Los días de entrega no pueden ser negativos.'),
  warranty_days: z.coerce.number().int().min(0).default(30),
  evidence_url: z.string().trim().max(500).optional().nullable(),
});

const submitQuoteSchema = z.object({
  price_usd: z.coerce.number().positive('El precio cotizado en USD debe ser mayor a cero.'),
  price_crc: z.coerce.number().positive().optional(),
  delivery_days: z.coerce.number().int().min(0),
  warranty_days: z.coerce.number().int().min(0).default(30),
  originality_declared: z
    .boolean({ message: 'Debes declarar la originalidad OEM del repuesto.' })
    .refine((val) => val === true, {
      message: 'Es obligatorio declarar que el repuesto cotizado es OEM original.',
    }),
});

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createWorkshopService({
  operationsRepo = operationsRepository,
  catalogRepo = catalogRepository,
  auditRepo = auditRepository,
  rateService = exchangeRateService,
  runInTransaction = defaultRunInTransaction,
} = {}) {
  async function requireApprovedWorkshopByUser(userId, transaction) {
    const workshop = await operationsRepo.findWorkshopByUserId(userId, { transaction });
    if (!workshop) {
      throw new AppError(
        'No existe un perfil de taller asociado a esta cuenta.',
        404,
        'WORKSHOP_NOT_FOUND'
      );
    }

    if (workshop.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO) {
      throw new AppError(
        `Tu taller se encuentra en estado "${workshop.approval_status}" y requiere aprobación administrativa para operar.`,
        403,
        'WORKSHOP_NOT_APPROVED'
      );
    }

    return workshop;
  }

  return {
    async publishInventoryItem(userId, payload) {
      const data = parseSchema(publishInventorySchema, payload);
      const safeEvidenceUrl = assertSafeEvidenceOrExternalUrl(data.evidence_url);
      const workshop = await requireApprovedWorkshopByUser(userId);

      const part = await catalogRepo.findOemPartById(data.oem_part_id);
      if (!part) {
        throw new AppError('El repuesto OEM especificado no existe.', 404, 'PART_NOT_FOUND');
      }

      let priceCrc = data.price_crc ? roundCurrency(data.price_crc) : null;
      if (!priceCrc) {
        const conversion = await rateService.convertUsdToCrc(data.price_usd, 'venta');
        priceCrc = conversion.amount_crc;
      }

      return runInTransaction(async (transaction) => {
        const createdItem = await operationsRepo.createInventoryItem(
          {
            workshop_id: workshop.id,
            oem_part_id: data.oem_part_id,
            price_usd: roundCurrency(data.price_usd),
            price_crc: priceCrc,
            stock_qty: data.stock_qty,
            availability_type: data.availability_type,
            delivery_days: data.delivery_days,
            warranty_days: data.warranty_days,
            evidence_url: safeEvidenceUrl,
            moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: userId,
            actor_role: 'colaborador',
            action: 'WORKSHOP_INVENTORY_SUBMITTED',
            entity_type: 'WorkshopInventory',
            entity_id: createdItem.id,
            details: {
              workshop_id: workshop.id,
              oem_part_id: data.oem_part_id,
              moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
            },
          },
          { transaction }
        );

        return createdItem;
      });
    },

    async getWorkshopDashboard(userId) {
      const workshop = await operationsRepo.findWorkshopByUserId(userId);
      if (!workshop) {
        throw new AppError(
          'No existe un perfil de taller asociado a esta cuenta.',
          404,
          'WORKSHOP_NOT_FOUND'
        );
      }

      const [inventory, openRequests, orders, vouchers] = await Promise.all([
        operationsRepo.listInventoryByWorkshop(workshop.id),
        operationsRepo.listOpenPartRequests(),
        operationsRepo.listOrdersByWorkshop(workshop.id),
        typeof operationsRepo.listWorkshopLoyaltyVouchers === 'function'
          ? operationsRepo.listWorkshopLoyaltyVouchers(workshop.id)
          : [],
      ]);

      const inventoryByStatus = {
        pendiente_aprobacion: [],
        aprobado_produccion: [],
        observado: [],
        rechazado: [],
      };

      for (const item of inventory) {
        const key = item.moderation_status;
        if (inventoryByStatus[key]) {
          inventoryByStatus[key].push(item);
        }
      }

      const pendingSettlementCrc = vouchers
        .filter((v) => v.voucher_status === 'validated')
        .reduce((acc, v) => acc + Number(v.settlement_amount_crc || workshop.loyalty_reimbursement_crc || 25000), 0);
      const settledTotalCrc = vouchers
        .filter((v) => v.voucher_status === 'settled')
        .reduce((acc, v) => acc + Number(v.settlement_amount_crc || 0), 0);

      return {
        workshop,
        agreement: {
          agreement_code: workshop.agreement_code || `APEX-CONV-${String(workshop.id).padStart(3, '0')}`,
          agreement_status: workshop.agreement_status || 'pending',
          commission_rate: Number(workshop.commission_rate || 8),
          participates_in_loyalty: Boolean(workshop.participates_in_loyalty),
          loyalty_reimbursement_crc: Number(workshop.loyalty_reimbursement_crc || 25000),
          agreement_signed_at: workshop.agreement_signed_at || null,
        },
        voucher_settlements: {
          items: vouchers,
          pending_settlement_crc: Number(pendingSettlementCrc.toFixed(2)),
          settled_total_crc: Number(settledTotalCrc.toFixed(2)),
          validated_count: vouchers.filter((v) => v.voucher_status === 'validated').length,
          settled_count: vouchers.filter((v) => v.voucher_status === 'settled').length,
        },
        inventory_by_status: inventoryByStatus,
        open_part_requests: openRequests,
        assigned_orders: orders,
      };
    },

    async submitQuote(userId, rawRequestId, payload) {
      const requestId = parsePositiveId(rawRequestId, 'solicitud');
      const data = parseSchema(submitQuoteSchema, payload, 'ORIGINALITY_DECLARATION_REQUIRED');
      const workshop = await requireApprovedWorkshopByUser(userId);

      const partRequest = await operationsRepo.findPartRequestById(requestId);
      if (!partRequest) {
        throw new AppError('Solicitud de repuesto no encontrada.', 404, 'PART_REQUEST_NOT_FOUND');
      }

      if (partRequest.status === PART_REQUEST_STATUSES.CERRADA) {
        throw new AppError(
          'Esta solicitud ya se encuentra cerrada y no admite nuevas cotizaciones.',
          409,
          'PART_REQUEST_CLOSED'
        );
      }

      let priceCrc = data.price_crc ? roundCurrency(data.price_crc) : null;
      if (!priceCrc) {
        const conversion = await rateService.convertUsdToCrc(data.price_usd, 'venta');
        priceCrc = conversion.amount_crc;
      }

      return runInTransaction(async (transaction) => {
        const quote = await operationsRepo.createWorkshopQuote(
          {
            request_id: requestId,
            workshop_id: workshop.id,
            price_usd: roundCurrency(data.price_usd),
            price_crc: priceCrc,
            delivery_days: data.delivery_days,
            warranty_days: data.warranty_days,
            originality_declared: true,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: userId,
            actor_role: 'colaborador',
            action: 'WORKSHOP_QUOTE_SUBMITTED',
            entity_type: 'WorkshopQuote',
            entity_id: quote.id,
            details: {
              request_id: requestId,
              workshop_id: workshop.id,
              price_usd: quote.price_usd,
            },
          },
          { transaction }
        );

        return quote;
      });
    },

    async getWorkshopOrders(userId) {
      const workshop = await operationsRepo.findWorkshopByUserId(userId);
      if (!workshop) {
        throw new AppError(
          'No existe un perfil de taller asociado a esta cuenta.',
          404,
          'WORKSHOP_NOT_FOUND'
        );
      }
      return operationsRepo.listOrdersByWorkshop(workshop.id);
    },

    async getWorkshopQuotes(userId) {
      const workshop = await operationsRepo.findWorkshopByUserId(userId);
      if (!workshop) {
        throw new AppError(
          'No existe un perfil de taller asociado a esta cuenta.',
          404,
          'WORKSHOP_NOT_FOUND'
        );
      }
      return operationsRepo.listQuotesByWorkshop(workshop.id);
    },
  };
}

export const workshopService = createWorkshopService();
export const publishInventoryItem = (...args) => workshopService.publishInventoryItem(...args);
export const getWorkshopDashboard = (...args) => workshopService.getWorkshopDashboard(...args);
export const submitQuote = (...args) => workshopService.submitQuote(...args);
export const getWorkshopOrders = (...args) => workshopService.getWorkshopOrders(...args);
export const getWorkshopQuotes = (...args) => workshopService.getWorkshopQuotes(...args);
