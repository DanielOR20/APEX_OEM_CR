import { z } from 'zod';
import { sequelize } from '../config/database.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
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

const updateInventorySchema = z
  .object({
    price_usd: z.coerce.number().positive('El precio en USD debe ser mayor a cero.').optional(),
    price_crc: z.coerce.number().positive().optional(),
    stock_qty: z.coerce.number().int().min(0, 'El inventario no puede ser negativo.').optional(),
    availability_type: z
      .enum([
        AVAILABILITY_TYPES.INMEDIATO_CR,
        AVAILABILITY_TYPES.PEDIDO_LOCAL,
        AVAILABILITY_TYPES.IMPORTACION,
      ])
      .optional(),
    delivery_days: z.coerce.number().int().min(0, 'Los días de entrega no pueden ser negativos.').optional(),
    warranty_days: z.coerce.number().int().min(0).optional(),
  })
  .refine(
    (d) =>
      d.price_usd !== undefined ||
      d.stock_qty !== undefined ||
      d.availability_type !== undefined ||
      d.delivery_days !== undefined ||
      d.warranty_days !== undefined,
    { message: 'Debes indicar al menos un dato para actualizar la oferta.' }
  );

const submitQuoteSchema = z.object({
  request_id: z.coerce.number().int().positive().optional(),
  oem_code_reference: z.string().trim().max(80).optional().nullable(),
  availability_type: z
    .enum([
      AVAILABILITY_TYPES.INMEDIATO_CR,
      AVAILABILITY_TYPES.PEDIDO_LOCAL,
      AVAILABILITY_TYPES.IMPORTACION,
    ])
    .optional(),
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

    async updateInventoryOffer(userId, rawOfferId, payload) {
      const offerId = parsePositiveId(rawOfferId, 'publicación OEM');
      const data = parseSchema(updateInventorySchema, payload);
      const workshop = await requireApprovedWorkshopByUser(userId);

      const existing = await operationsRepo.findInventoryItemById(offerId);
      if (!existing) {
        throw new AppError('Oferta de inventario no encontrada.', 404, 'OFFER_NOT_FOUND');
      }
      if (Number(existing.workshop_id) !== Number(workshop.id)) {
        throw new AppError(
          'Acceso denegado: no puedes modificar ofertas de otro taller.',
          403,
          'FORBIDDEN'
        );
      }

      const updates = {};
      if (data.stock_qty !== undefined) updates.stock_qty = data.stock_qty;
      if (data.availability_type !== undefined) updates.availability_type = data.availability_type;
      if (data.delivery_days !== undefined) updates.delivery_days = data.delivery_days;
      if (data.warranty_days !== undefined) updates.warranty_days = data.warranty_days;

      let triggersRemoderation = existing.moderation_status === MODERATION_STATUSES.OBSERVADO;
      if (data.price_usd !== undefined) {
        const roundedUsd = roundCurrency(data.price_usd);
        updates.price_usd = roundedUsd;
        if (data.price_crc) {
          updates.price_crc = roundCurrency(data.price_crc);
        } else {
          const conversion = await rateService.convertUsdToCrc(roundedUsd, 'venta');
          updates.price_crc = conversion.amount_crc;
        }
        const refUsd = Number(existing.oemPart?.reference_usd || 0);
        if (refUsd > 0 && Math.abs(roundedUsd - refUsd) / refUsd >= 0.4) {
          triggersRemoderation = true;
        }
      }

      if (triggersRemoderation) {
        updates.moderation_status = MODERATION_STATUSES.PENDIENTE_APROBACION;
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateInventoryItem(offerId, updates, { transaction });

        await auditRepo.logAction(
          {
            actor_id: userId,
            actor_role: 'colaborador',
            action: 'WORKSHOP_OFFER_UPDATED',
            entity_type: 'WorkshopInventory',
            entity_id: offerId,
            details: {
              workshop_id: workshop.id,
              updated_fields: Object.keys(updates),
              remoderation_triggered: triggersRemoderation,
            },
          },
          { transaction }
        );

        return updated;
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

      const [inventory, openRequests, orders, quotes, vouchers] = await Promise.all([
        operationsRepo.listInventoryByWorkshop(workshop.id),
        operationsRepo.listOpenPartRequests(),
        operationsRepo.listOrdersByWorkshop(workshop.id),
        typeof operationsRepo.listQuotesByWorkshop === 'function'
          ? operationsRepo.listQuotesByWorkshop(workshop.id)
          : [],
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

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthlyOrders = orders.filter((order) => {
        const dt = order.created_at ? new Date(order.created_at) : null;
        return !dt || Number.isNaN(dt.getTime()) || dt >= monthStart;
      });
      const monthlySalesUsd = roundCurrency(
        monthlyOrders.reduce((acc, o) => acc + (Number(o.total_usd) || 0), 0)
      );
      const monthlySalesCrc = roundCurrency(
        monthlyOrders.reduce((acc, o) => acc + (Number(o.total_crc) || 0), 0)
      );
      const pendingDispatchCount = orders.filter(
        (o) => o.status !== ORDER_STATUSES.ENTREGADA
      ).length;
      const openQuotesCount = quotes.filter((q) => q.status === QUOTE_STATUSES.ENVIADA).length;

      const pendingSettlementCrc = vouchers
        .filter((v) => v.voucher_status === 'validated')
        .reduce(
          (acc, v) =>
            acc + Number(v.settlement_amount_crc ?? workshop.loyalty_reimbursement_crc ?? 0),
          0
        );
      const settledTotalCrc = vouchers
        .filter((v) => v.voucher_status === 'settled')
        .reduce((acc, v) => acc + Number(v.settlement_amount_crc ?? 0), 0);

      const QUOTE_STATUS_LABELS = {
        [QUOTE_STATUSES.ENVIADA]: 'Enviadas',
        [QUOTE_STATUSES.ACEPTADA]: 'Aceptadas',
        [QUOTE_STATUSES.RECHAZADA]: 'Rechazadas',
      };
      const ORDER_STATUS_LABELS = {
        [ORDER_STATUSES.CONFIRMADA]: 'Confirmada',
        [ORDER_STATUSES.CONTACTO_HABILITADO]: 'Contacto Directo',
        [ORDER_STATUSES.DESPACHO_ORIGEN]: 'Despacho Origen',
        [ORDER_STATUSES.TRANSITO_AEREO]: 'Tránsito Aéreo',
        [ORDER_STATUSES.ADUANA_CR]: 'Aduana CR',
        [ORDER_STATUSES.RUTA_LOCAL]: 'Ruta Local CR',
        [ORDER_STATUSES.ENTREGADA]: 'Entregada',
      };

      const quoteBuckets = new Map();
      for (const q of Array.isArray(quotes) ? quotes : []) {
        const key = String(q.status || 'enviada');
        const current = quoteBuckets.get(key) || {
          status: key,
          label: QUOTE_STATUS_LABELS[key] || key,
          count: 0,
          total_usd: 0,
        };
        current.count += 1;
        current.total_usd = roundCurrency(current.total_usd + (Number(q.price_usd) || 0));
        quoteBuckets.set(key, current);
      }
      const quotesByStatusChart = Array.from(quoteBuckets.values()).sort((a, b) => b.count - a.count);

      const orderBuckets = new Map();
      for (const o of Array.isArray(orders) ? orders : []) {
        const key = String(o.status || 'confirmada');
        const current = orderBuckets.get(key) || {
          status: key,
          label: ORDER_STATUS_LABELS[key] || key,
          count: 0,
          total_usd: 0,
          total_crc: 0,
        };
        current.count += 1;
        current.total_usd = roundCurrency(current.total_usd + (Number(o.total_usd) || 0));
        current.total_crc = roundCurrency(current.total_crc + (Number(o.total_crc) || 0));
        orderBuckets.set(key, current);
      }
      const ordersByStatusChart = Array.from(orderBuckets.values()).sort((a, b) => b.count - a.count);

      const systemBuckets = new Map();
      for (const item of Array.isArray(inventory) ? inventory : []) {
        const stockUnits = Number(item.stock_qty ?? 0);
        if (stockUnits <= 0 || item.moderation_status === MODERATION_STATUSES.RECHAZADO) {
          continue;
        }
        const sysName = String(item.oemPart?.system_name || 'Sistema OEM').trim() || 'Sistema OEM';
        const current = systemBuckets.get(sysName) || {
          system_name: sysName,
          label: sysName,
          offers_count: 0,
          stock_units: 0,
          count: 0,
          total_value_usd: 0,
        };
        current.offers_count += 1;
        current.stock_units += stockUnits;
        current.count = current.stock_units;
        current.total_value_usd = roundCurrency(
          current.total_value_usd + (Number(item.price_usd) || 0) * stockUnits
        );
        systemBuckets.set(sysName, current);
      }
      const topInventorySystemsChart = Array.from(systemBuckets.values())
        .sort((a, b) => b.stock_units - a.stock_units || b.offers_count - a.offers_count)
        .slice(0, 8);

      return {
        workshop,
        agreement: {
          agreement_code:
            workshop.agreement_code || `APEX-CONV-${String(workshop.id).padStart(3, '0')}`,
          agreement_status: workshop.agreement_status || 'pending',
          commission_rate:
            workshop.commission_rate !== undefined && workshop.commission_rate !== null
              ? Number(workshop.commission_rate)
              : 0,
          participates_in_loyalty: Boolean(workshop.participates_in_loyalty),
          loyalty_reimbursement_crc:
            workshop.loyalty_reimbursement_crc !== undefined &&
            workshop.loyalty_reimbursement_crc !== null
              ? Number(workshop.loyalty_reimbursement_crc)
              : 0,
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
        my_quotes: quotes,
        metrics: {
          monthly_sales_usd: monthlySalesUsd,
          monthly_sales_crc: monthlySalesCrc,
          monthly_orders_count: monthlyOrders.length,
          pending_dispatch_count: pendingDispatchCount,
          open_quotes_count: openQuotesCount,
          open_requests_count: openRequests.length,
          pending_reimbursement_crc: Number(pendingSettlementCrc.toFixed(2)),
          settled_reimbursement_crc: Number(settledTotalCrc.toFixed(2)),
        },
        charts: {
          quotesByStatus: quotesByStatusChart,
          ordersByStatus: ordersByStatusChart,
          topInventorySystems: topInventorySystemsChart,
        },
      };
    },

    async submitQuote(userId, rawRequestId, payload) {
      const data = parseSchema(submitQuoteSchema, payload, 'ORIGINALITY_DECLARATION_REQUIRED');
      const requestId = parsePositiveId(rawRequestId ?? data.request_id, 'solicitud');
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
              oem_code_reference: data.oem_code_reference ?? partRequest.requested_oem_code ?? null,
              availability_type: data.availability_type ?? null,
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
export const updateInventoryOffer = (...args) => workshopService.updateInventoryOffer(...args);
export const getWorkshopDashboard = (...args) => workshopService.getWorkshopDashboard(...args);
export const submitQuote = (...args) => workshopService.submitQuote(...args);
export const getWorkshopOrders = (...args) => workshopService.getWorkshopOrders(...args);
export const getWorkshopQuotes = (...args) => workshopService.getWorkshopQuotes(...args);
