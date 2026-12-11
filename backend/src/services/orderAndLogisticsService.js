import crypto from 'node:crypto';
import { z } from 'zod';
import { sequelize } from '../config/database.js';
import {
  ACQUISITION_MODES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_URGENCIES,
  QUOTE_STATUSES,
  USER_ROLES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import { assertSafeEvidenceOrExternalUrl } from '../utils/ssrfGuard.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { operationsRepository } from '../repositories/operationsRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { integrationRepository } from '../repositories/integrationRepository.js';
import { gmailClient, renderOrderConfirmationHtml } from '../integrations/gmailClient.js';
import { n8nClient } from '../integrations/n8nClient.js';
import { loyaltyService } from './loyaltyService.js';
import { pricingService } from './pricingService.js';
import { roundCurrency } from './exchangeRateService.js';
import { evaluateMaintenancePlansWear } from './motorHours/motorHoursValidationService.js';

const createPartRequestSchema = z.object({
  motorcycle_id: z.coerce.number().int().positive('Debes indicar la motocicleta.'),
  requested_oem_code: z.string().trim().max(80).optional().nullable(),
  part_name: z.string().trim().min(2).max(180),
  description: z.string().trim().optional().nullable(),
  urgency: z
    .enum([PART_REQUEST_URGENCIES.INMEDIATA, PART_REQUEST_URGENCIES.IMPORTACION])
    .default(PART_REQUEST_URGENCIES.INMEDIATA),
  evidence_url: z.string().trim().max(500).optional().nullable(),
});

const createOrderSchema = z.object({
  workshop_id: z.coerce.number().int().positive('Debes especificar el taller.'),
  oem_part_id: z.coerce.number().int().positive().optional().nullable(),
  inventory_item_id: z.coerce.number().int().positive().optional().nullable(),
  quote_id: z.coerce.number().int().positive().optional().nullable(),
  acquisition_mode: z.enum([
    ACQUISITION_MODES.CONTACTO_DIRECTO,
    ACQUISITION_MODES.LOGISTICA_INTEGRAL,
  ]),
  quantity: z.coerce.number().int().positive('La cantidad debe ser al menos 1.').default(1),
  part_price_usd: z.coerce.number().positive().optional(),
  weight_kg: z.coerce.number().positive().default(1.5),
  delivery_zone: z.enum(['gam', 'nacional']).default('gam'),
});

const addMilestoneSchema = z.object({
  milestone: z.enum([
    ORDER_STATUSES.DESPACHO_ORIGEN,
    ORDER_STATUSES.TRANSITO_AEREO,
    ORDER_STATUSES.ADUANA_CR,
    ORDER_STATUSES.RUTA_LOCAL,
    ORDER_STATUSES.ENTREGADA,
  ]),
  description: z.string().trim().min(3).max(500),
  location: z.string().trim().min(2).max(150),
  tracking_number: z.string().trim().max(80).optional().nullable(),
  carrier_name: z.string().trim().max(100).optional().nullable(),
});

const MILESTONE_DISPLAY_TITLES = Object.freeze({
  [ORDER_STATUSES.CONFIRMADA]: 'Orden confirmada y en preparación',
  [ORDER_STATUSES.CONTACTO_HABILITADO]: 'Orden confirmada en taller autorizado CR',
  [ORDER_STATUSES.DESPACHO_ORIGEN]: 'Orden despachada y lista para envío',
  [ORDER_STATUSES.TRANSITO_AEREO]: 'En tránsito aéreo internacional',
  [ORDER_STATUSES.ADUANA_CR]: 'En revisión aduanal en Costa Rica',
  [ORDER_STATUSES.RUTA_LOCAL]: 'Despachada en ruta de entrega',
  [ORDER_STATUSES.ENTREGADA]: 'Orden entregada al comprador',
});

const createClaimSchema = z.object({
  order_id: z.coerce.number().int().positive('Debes indicar la orden asociada.'),
  reason: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(2000),
  evidence_url: z.string().trim().max(500).optional().nullable(),
});

const resolveClaimSchema = z.object({
  status: z.enum([
    WARRANTY_STATUSES.EN_REVISION,
    WARRANTY_STATUSES.APROBADO_REPOSICION,
    WARRANTY_STATUSES.REEMBOLSADO,
    WARRANTY_STATUSES.CERRADO,
  ]),
  resolution_notes: z.string().trim().min(5).max(2000),
});

function generateOrderCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APEX-${datePart}-${randomSuffix}`;
}

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

export function createOrderAndLogisticsService({
  operationsRepo = operationsRepository,
  catalogRepo = catalogRepository,
  auditRepo = auditRepository,
  integrationRepo = integrationRepository,
  comparatorPricingService = pricingService,
  loyaltySvc = loyaltyService,
  emailClient = gmailClient,
  n8nSvc = n8nClient,
  runInTransaction = defaultRunInTransaction,
} = {}) {
  return {
    async createPartRequest(buyerId, payload) {
      const data = parseSchema(createPartRequestSchema, payload);
      const safeEvidenceUrl = assertSafeEvidenceOrExternalUrl(data.evidence_url);
      const vehicle = await catalogRepo.findVehicleById(data.motorcycle_id);
      if (!vehicle) {
        throw new AppError('Motocicleta no encontrada en el catálogo.', 404, 'VEHICLE_NOT_FOUND');
      }

      return runInTransaction(async (transaction) => {
        const request = await operationsRepo.createPartRequest(
          {
            buyer_id: buyerId,
            motorcycle_id: data.motorcycle_id,
            requested_oem_code: data.requested_oem_code ?? null,
            part_name: data.part_name,
            description: data.description ?? null,
            urgency: data.urgency,
            evidence_url: safeEvidenceUrl,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: buyerId,
            actor_role: USER_ROLES.COMPRADOR,
            action: 'PART_REQUEST_CREATED',
            entity_type: 'PartRequest',
            entity_id: request.id,
            details: {
              motorcycle_id: data.motorcycle_id,
              urgency: data.urgency,
            },
          },
          { transaction }
        );

        return request;
      });
    },

    async createOrder(buyerId, payload) {
      const data = parseSchema(createOrderSchema, payload);

      const workshop = await operationsRepo.findWorkshopById(data.workshop_id);
      if (!workshop) {
        throw new AppError('Taller no encontrado.', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (workshop.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO) {
        throw new AppError(
          'El taller seleccionado aún no cuenta con aprobación comercial.',
          403,
          'WORKSHOP_NOT_APPROVED'
        );
      }

      const orderResult = await runInTransaction(async (transaction) => {
        let resolvedPartId = data.oem_part_id ?? null;
        let resolvedBasePriceUsd = data.part_price_usd ?? null;
        let resolvedLocalCrcPrice;
        let lockedInventoryItem = null;

        if (data.inventory_item_id) {
          lockedInventoryItem = operationsRepo.findInventoryItemByIdForUpdate
            ? await operationsRepo.findInventoryItemByIdForUpdate(data.inventory_item_id, {
                transaction,
              })
            : await operationsRepo.findInventoryItemById(data.inventory_item_id, { transaction });

          if (!lockedInventoryItem) {
            throw new AppError(
              'Oferta de inventario no encontrada.',
              404,
              'INVENTORY_ITEM_NOT_FOUND'
            );
          }
          if (lockedInventoryItem.workshop_id !== data.workshop_id) {
            throw new AppError(
              'La oferta seleccionada no pertenece al taller especificado.',
              400,
              'WORKSHOP_OFFER_MISMATCH'
            );
          }
          if (lockedInventoryItem.moderation_status !== MODERATION_STATUSES.APROBADO_PRODUCCION) {
            throw new AppError(
              'La oferta aún no ha sido aprobada para producción.',
              403,
              'INVENTORY_NOT_APPROVED'
            );
          }
          if (Number(lockedInventoryItem.stock_qty) < data.quantity) {
            throw new AppError(
              `Stock insuficiente en el taller (disponible: ${lockedInventoryItem.stock_qty}, solicitado: ${data.quantity}).`,
              409,
              'INSUFFICIENT_STOCK'
            );
          }

          resolvedPartId = lockedInventoryItem.oem_part_id;
          resolvedBasePriceUsd = Number(lockedInventoryItem.price_usd) * data.quantity;
          resolvedLocalCrcPrice = lockedInventoryItem.price_crc
            ? Number(lockedInventoryItem.price_crc) * data.quantity
            : undefined;
        } else if (data.quote_id) {
          const quote = await operationsRepo.findQuoteById(data.quote_id, { transaction });
          if (!quote) {
            throw new AppError('Cotización no encontrada.', 404, 'QUOTE_NOT_FOUND');
          }
          if (quote.workshop_id !== data.workshop_id) {
            throw new AppError(
              'La cotización no corresponde al taller indicado.',
              400,
              'QUOTE_WORKSHOP_MISMATCH'
            );
          }
          resolvedBasePriceUsd = Number(quote.price_usd) * data.quantity;
          resolvedLocalCrcPrice = quote.price_crc
            ? Number(quote.price_crc) * data.quantity
            : undefined;
        } else if (resolvedBasePriceUsd) {
          resolvedBasePriceUsd = Number(resolvedBasePriceUsd) * data.quantity;
        }

        if (!resolvedBasePriceUsd || resolvedBasePriceUsd <= 0) {
          throw new AppError(
            'Debe proporcionarse una oferta aprobada, cotización válida o part_price_usd mayor a cero.',
            400,
            'MISSING_BASE_PRICE'
          );
        }

        const pricing = await comparatorPricingService.calculateComparativePricing({
          part_price_usd: resolvedBasePriceUsd,
          local_workshop_price_crc:
            data.acquisition_mode === ACQUISITION_MODES.CONTACTO_DIRECTO
              ? resolvedLocalCrcPrice
              : undefined,
          weight_kg: data.weight_kg * data.quantity,
          delivery_zone: data.delivery_zone,
        });

        if (lockedInventoryItem) {
          if (operationsRepo.decrementInventoryStock) {
            const decremented = await operationsRepo.decrementInventoryStock(
              lockedInventoryItem.id,
              data.quantity,
              { transaction }
            );
            if (decremented === false) {
              throw new AppError(
                'Stock insuficiente al confirmar la transacción de compra.',
                409,
                'INSUFFICIENT_STOCK'
              );
            }
          }
        }

        const isDirect = data.acquisition_mode === ACQUISITION_MODES.CONTACTO_DIRECTO;
        const selectedModality = isDirect ? pricing.modality_a : pricing.modality_b;
        const initialStatus = isDirect
          ? ORDER_STATUSES.CONTACTO_HABILITADO
          : ORDER_STATUSES.CONFIRMADA;

        const order = await operationsRepo.createOrder(
          {
            order_code: generateOrderCode(),
            buyer_id: buyerId,
            workshop_id: data.workshop_id,
            oem_part_id: resolvedPartId,
            quote_id: data.quote_id ?? null,
            acquisition_mode: data.acquisition_mode,
            part_price_usd: selectedModality.part_price_usd,
            freight_usd: selectedModality.freight_usd,
            customs_usd: selectedModality.customs_usd,
            delivery_usd: selectedModality.delivery_usd,
            total_usd: selectedModality.total_usd,
            total_crc: selectedModality.total_crc,
            exchange_rate_used: pricing.exchange_rate_used,
            status: initialStatus,
          },
          { transaction }
        );

        const initialEvent = await operationsRepo.createTrackingEvent(
          {
            order_id: order.id,
            milestone: initialStatus,
            description: isDirect
              ? 'Contacto directo habilitado con taller autorizado en Costa Rica.'
              : 'Orden confirmada bajo Logística Integral Puerta a Puerta.',
            location: isDirect ? `${workshop.canton}, ${workshop.province}` : 'Plataforma APEX OEM CR',
            updated_by: buyerId,
            event_date: new Date(),
          },
          { transaction }
        );

        if (data.quote_id) {
          await operationsRepo.markQuoteAccepted(data.quote_id, { transaction });
        }

        await auditRepo.logAction(
          {
            actor_id: buyerId,
            actor_role: USER_ROLES.COMPRADOR,
            action: 'ORDER_CREATED',
            entity_type: 'Order',
            entity_id: order.id,
            details: {
              order_code: order.order_code,
              acquisition_mode: data.acquisition_mode,
              quantity: data.quantity,
              inventory_item_id: data.inventory_item_id ?? null,
              total_usd: selectedModality.total_usd,
              total_crc: selectedModality.total_crc,
            },
          },
          { transaction }
        );

        const plainOrder = typeof order.toJSON === 'function' ? order.toJSON() : { ...order };
        return {
          ...plainOrder,
          quantity: data.quantity,
          trackingEvents: [initialEvent],
          pricing_breakdown: pricing,
          _mailContext: {
            partName: lockedInventoryItem?.oemPart?.name || 'Repuesto OEM Verificado',
            oemCode: lockedInventoryItem?.oemPart?.oem_code || 'OEM-CR',
            workshopName: workshop.business_name,
          },
        };
      });

      const mailCtx = orderResult._mailContext || {};
      delete orderResult._mailContext;

      if (emailClient && typeof emailClient.sendEmail === 'function') {
        try {
          const buyer = operationsRepo.findUserBasicById
            ? await operationsRepo.findUserBasicById(buyerId).catch(() => null)
            : null;
          const buyerEmail = buyer?.email || null;
          if (buyerEmail) {
            const html = renderOrderConfirmationHtml({
              orderCode: orderResult.order_code,
              buyerName: buyer?.full_name || 'Cliente APEX',
              partName: mailCtx.partName,
              oemCode: mailCtx.oemCode,
              workshopName: mailCtx.workshopName,
              acquisitionMode: orderResult.acquisition_mode,
              totalUsd: orderResult.total_usd,
              totalCrc: orderResult.total_crc,
              exchangeRate: orderResult.exchange_rate_used,
            });
            const mailRes = await emailClient.sendEmail({
              to: buyerEmail,
              subject: `Confirmación de Orden ${orderResult.order_code} · APEX OEM CR`,
              html,
            });
            if (integrationRepo && typeof integrationRepo.logExternalIntegration === 'function') {
              await integrationRepo
                .logExternalIntegration({
                  actor_id: buyerId,
                  actor_role: USER_ROLES.COMPRADOR,
                  provider: 'GMAIL',
                  status: mailRes?.ok ? 'exitoso' : 'error',
                  latency_ms: mailRes?.latency_ms || 0,
                  entity_id: String(orderResult.id || orderResult.order_code),
                  summary: {
                    order_code: orderResult.order_code,
                    to: buyerEmail,
                    simulated: Boolean(mailRes?.simulated),
                  },
                })
                .catch(() => {});
            }
          }
        } catch {
          // Notificación Gmail no bloqueante: nunca revierte una orden confirmada
        }
      }

      return orderResult;
    },

    async addTrackingMilestone(actorUser, rawOrderId, payload) {
      const orderId = parsePositiveId(rawOrderId, 'orden');
      const data = parseSchema(addMilestoneSchema, payload);

      const order = await operationsRepo.findOrderWithTracking(orderId);
      if (!order) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }

      const isAdmin = actorUser.role === USER_ROLES.ADMIN;
      const isAssignedWorkshop =
        actorUser.role === USER_ROLES.COLABORADOR &&
        order.workshop?.user_id === actorUser.id;

      if (!isAdmin && !isAssignedWorkshop) {
        throw new AppError(
          'Acceso denegado: no tienes permisos para actualizar hitos logísticos de esta orden.',
          403,
          'FORBIDDEN'
        );
      }

      const milestoneResult = await runInTransaction(async (transaction) => {
        const event = await operationsRepo.createTrackingEvent(
          {
            order_id: order.id,
            milestone: data.milestone,
            status: data.milestone,
            title: MILESTONE_DISPLAY_TITLES[data.milestone] || 'Actualización de envío',
            description: data.description,
            location: data.location,
            updated_by: actorUser.id,
            event_date: new Date(),
          },
          { transaction }
        );

        const wasAlreadyDelivered = order.status === ORDER_STATUSES.ENTREGADA;
        const orderPatch = {
          status: data.milestone,
          ...(data.tracking_number ? { tracking_number: data.tracking_number } : {}),
          ...(data.carrier_name ? { carrier_name: data.carrier_name } : {}),
          ...(data.milestone === ORDER_STATUSES.ENTREGADA ? { delivered_at: new Date() } : {}),
        };
        if (typeof operationsRepo.updateOrderFields === 'function') {
          await operationsRepo.updateOrderFields(order.id, orderPatch, { transaction });
        } else {
          await operationsRepo.updateOrderStatus(order.id, data.milestone, { transaction });
        }

        let trustProgress = null;
        if (
          !wasAlreadyDelivered &&
          data.milestone === ORDER_STATUSES.ENTREGADA &&
          typeof operationsRepo.incrementBuyerCompletedOrderCount === 'function'
        ) {
          trustProgress = await operationsRepo.incrementBuyerCompletedOrderCount(order.buyer_id, {
            transaction,
          });
        }

        await auditRepo.logAction(
          {
            actor_id: actorUser.id,
            actor_role: actorUser.role,
            action: 'ORDER_TRACKING_MILESTONE_ADDED',
            entity_type: 'Order',
            entity_id: order.id,
            details: {
              milestone: data.milestone,
              location: data.location,
              tracking_number: data.tracking_number || order.tracking_number || null,
              ...(trustProgress ? { buyer_trust_progress: trustProgress } : {}),
            },
          },
          { transaction }
        );

        return {
          order_id: order.id,
          new_status: data.milestone,
          tracking_number: data.tracking_number || order.tracking_number || null,
          carrier_name: data.carrier_name || order.carrier_name || null,
          event,
          ...(trustProgress ? { buyer_trust_progress: trustProgress } : {}),
        };
      });

      if (n8nSvc && typeof n8nSvc.triggerLogisticsAndApprovalWorkflow === 'function') {
        void n8nSvc
          .triggerLogisticsAndApprovalWorkflow({
            event_type: 'hito_logistico',
            entity_id: order.id,
            recipient_channel: 'email_interno',
            milestone: data.milestone,
            details: {
              order_code: order.order_code,
              location: data.location,
              tracking_number: data.tracking_number || order.tracking_number || null,
            },
            actor: { id: actorUser.id, role: actorUser.role },
          })
          .catch(() => {});
      }

      return milestoneResult;
    },

    async confirmOrderDelivery(buyerId, rawOrderId) {
      const orderId = parsePositiveId(rawOrderId, 'orden');
      const order = await operationsRepo.findOrderWithTracking(orderId);
      if (!order) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }
      if (Number(order.buyer_id) !== Number(buyerId)) {
        throw new AppError(
          'Acceso denegado: solo el comprador titular puede confirmar la recepción de esta orden.',
          403,
          'FORBIDDEN'
        );
      }
      if (order.status === ORDER_STATUSES.ENTREGADA) {
        throw new AppError(
          'Esta orden ya fue confirmada como entregada.',
          409,
          'ORDER_ALREADY_DELIVERED'
        );
      }

      const dispatchableStatuses = new Set([
        ORDER_STATUSES.DESPACHO_ORIGEN,
        ORDER_STATUSES.TRANSITO_AEREO,
        ORDER_STATUSES.ADUANA_CR,
        ORDER_STATUSES.RUTA_LOCAL,
        ORDER_STATUSES.CONTACTO_HABILITADO,
      ]);
      if (!dispatchableStatuses.has(order.status)) {
        throw new AppError(
          'Tu orden aún está en preparación. Podrás confirmar la entrega una vez sea despachada.',
          409,
          'ORDER_NOT_DISPATCHED'
        );
      }

      return runInTransaction(async (transaction) => {
        const deliveryPatch = {
          status: ORDER_STATUSES.ENTREGADA,
          delivered_at: new Date(),
          delivery_confirmed_by_buyer: true,
          ...(order.payment_method === 'cash_on_delivery' ? { payment_status: 'paid' } : {}),
        };

        if (typeof operationsRepo.updateOrderFields === 'function') {
          await operationsRepo.updateOrderFields(order.id, deliveryPatch, { transaction });
        } else {
          await operationsRepo.updateOrderStatus(order.id, ORDER_STATUSES.ENTREGADA, {
            transaction,
          });
        }

        if (
          order.payment_method === 'cash_on_delivery' &&
          typeof operationsRepo.markCodPaymentsPaid === 'function'
        ) {
          await operationsRepo.markCodPaymentsPaid(order.id, { transaction });
        }

        const deliveredEvent = await operationsRepo.createTrackingEvent(
          {
            order_id: order.id,
            milestone: ORDER_STATUSES.ENTREGADA,
            status: 'delivered',
            title: 'Entrega confirmada por el comprador',
            description:
              'El comprador confirmó la recepción conforme del repuesto OEM en Costa Rica.',
            location: 'Dirección de entrega del comprador',
            updated_by: buyerId,
            event_date: new Date(),
          },
          { transaction }
        );

        let trustProgress = null;
        if (loyaltySvc && typeof loyaltySvc.syncCustomerTrustStatus === 'function') {
          trustProgress = await loyaltySvc.syncCustomerTrustStatus(buyerId, {
            transaction,
            orderDeliveredNow: true,
          });
        } else if (typeof operationsRepo.incrementBuyerCompletedOrderCount === 'function') {
          trustProgress = await operationsRepo.incrementBuyerCompletedOrderCount(buyerId, {
            transaction,
          });
        }

        let loyaltyUpdate = null;
        if (loyaltySvc && typeof loyaltySvc.creditLoyaltyStampFromOrder === 'function') {
          const motoId = order.oemPart?.motorcycle?.id || null;
          loyaltyUpdate = await loyaltySvc.creditLoyaltyStampFromOrder(buyerId, order, {
            transaction,
            motorcycleId: motoId,
          });
        }

        await auditRepo.logAction(
          {
            actor_id: buyerId,
            actor_role: USER_ROLES.COMPRADOR,
            action: 'ORDER_DELIVERY_CONFIRMED_BY_BUYER',
            entity_type: 'Order',
            entity_id: order.id,
            details: {
              order_code: order.order_code,
              previous_status: order.status,
              new_status: ORDER_STATUSES.ENTREGADA,
              trust_progress: trustProgress,
            },
          },
          { transaction }
        );

        return {
          order_id: order.id,
          order_code: order.order_code,
          new_status: ORDER_STATUSES.ENTREGADA,
          delivered_at: deliveryPatch.delivered_at,
          event: deliveredEvent,
          trust_progress: trustProgress,
          loyalty_metrics: loyaltyUpdate?.metrics || null,
        };
      });
    },

    async getOrderTracking(actorUser, rawOrderId) {
      const orderId = parsePositiveId(rawOrderId, 'orden');
      const order = await operationsRepo.findOrderWithTracking(orderId);
      if (!order) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }

      const isPrivileged =
        actorUser.role === USER_ROLES.ADMIN || actorUser.role === USER_ROLES.AUDITOR;
      const isBuyerOwner =
        actorUser.role === USER_ROLES.COMPRADOR && order.buyer_id === actorUser.id;
      const isWorkshopOwner =
        actorUser.role === USER_ROLES.COLABORADOR && order.workshop?.user_id === actorUser.id;

      if (!isPrivileged && !isBuyerOwner && !isWorkshopOwner) {
        throw new AppError(
          'Acceso denegado: no puedes consultar el tracking de una orden ajena.',
          403,
          'FORBIDDEN'
        );
      }

      return order;
    },

    async createWarrantyClaim(buyerId, payload) {
      const data = parseSchema(createClaimSchema, payload);
      const safeEvidenceUrl = assertSafeEvidenceOrExternalUrl(data.evidence_url);
      const order = await operationsRepo.findOrderWithTracking(data.order_id);
      if (!order) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }
      if (order.buyer_id !== buyerId) {
        throw new AppError(
          'Acceso denegado: solo el comprador titular puede abrir un reclamo de garantía.',
          403,
          'FORBIDDEN'
        );
      }

      return runInTransaction(async (transaction) => {
        const claim = await operationsRepo.createWarrantyClaim(
          {
            order_id: order.id,
            buyer_id: buyerId,
            workshop_id: order.workshop_id,
            reason: data.reason,
            description: data.description,
            evidence_url: safeEvidenceUrl,
            status: WARRANTY_STATUSES.ABIERTO,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: buyerId,
            actor_role: USER_ROLES.COMPRADOR,
            action: 'WARRANTY_CLAIM_CREATED',
            entity_type: 'WarrantyClaim',
            entity_id: claim.id,
            details: { order_id: order.id, reason: data.reason },
          },
          { transaction }
        );

        return claim;
      });
    },

    async resolveWarrantyClaim(adminId, rawClaimId, payload) {
      const claimId = parsePositiveId(rawClaimId, 'reclamo de garantía');
      const data = parseSchema(resolveClaimSchema, payload);

      const claim = await operationsRepo.findWarrantyClaimById(claimId);
      if (!claim) {
        throw new AppError('Reclamo de garantía no encontrado.', 404, 'WARRANTY_CLAIM_NOT_FOUND');
      }

      return runInTransaction(async (transaction) => {
        const updated = await operationsRepo.updateWarrantyClaim(
          claimId,
          {
            status: data.status,
            resolution_notes: data.resolution_notes,
          },
          { transaction }
        );

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: USER_ROLES.ADMIN,
            action: 'WARRANTY_CLAIM_RESOLVED',
            entity_type: 'WarrantyClaim',
            entity_id: claimId,
            details: { status: data.status },
          },
          { transaction }
        );

        return updated;
      });
    },

    async getBuyerOrders(buyerId) {
      const orders = await operationsRepo.listOrdersByBuyer(buyerId);
      return orders.map((raw) => {
        const order = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
        const events = order.trackingEvents || [];
        const latestMilestone = events.length > 0 ? events[events.length - 1] : null;
        return {
          ...order,
          latest_milestone: latestMilestone,
        };
      });
    },

    async getBuyerDashboard(buyerId) {
      const [rawOrders, garageMaintenance] = await Promise.all([
        operationsRepo.listOrdersByBuyer(buyerId),
        typeof operationsRepo.listBuyerGarageWithMaintenancePlans === 'function'
          ? operationsRepo.listBuyerGarageWithMaintenancePlans(buyerId)
          : { garageEntries: [], maintenancePlans: [] },
      ]);

      const orders = (Array.isArray(rawOrders) ? rawOrders : []).map((raw) => {
        const order = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
        const events = order.trackingEvents || [];
        const latestMilestone = events.length > 0 ? events[events.length - 1] : null;
        return {
          ...order,
          latest_milestone: latestMilestone,
        };
      });

      const ORDER_STATUS_LABELS = {
        [ORDER_STATUSES.CONFIRMADA]: 'Confirmada',
        [ORDER_STATUSES.CONTACTO_HABILITADO]: 'Contacto Directo',
        [ORDER_STATUSES.DESPACHO_ORIGEN]: 'Despacho Origen',
        [ORDER_STATUSES.TRANSITO_AEREO]: 'Tránsito Aéreo',
        [ORDER_STATUSES.ADUANA_CR]: 'Aduana CR',
        [ORDER_STATUSES.RUTA_LOCAL]: 'Ruta Local CR',
        [ORDER_STATUSES.ENTREGADA]: 'Entregada',
      };

      const statusBuckets = new Map();
      const systemBuckets = new Map();
      let totalSpentUsd = 0;
      let totalSpentCrc = 0;

      for (const order of orders) {
        const statusKey = String(order.status || 'confirmada');
        const orderUsd = Number(order.total_usd || 0);
        const orderCrc = Number(order.total_crc || 0);
        if (statusKey !== 'cancelada') {
          totalSpentUsd += orderUsd;
          totalSpentCrc += orderCrc;
        }

        const stCurrent = statusBuckets.get(statusKey) || {
          status: statusKey,
          label: ORDER_STATUS_LABELS[statusKey] || statusKey,
          count: 0,
          total_usd: 0,
          total_crc: 0,
        };
        stCurrent.count += 1;
        stCurrent.total_usd = roundCurrency(stCurrent.total_usd + orderUsd);
        stCurrent.total_crc = roundCurrency(stCurrent.total_crc + orderCrc);
        statusBuckets.set(statusKey, stCurrent);

        if (statusKey !== 'cancelada') {
          const items = Array.isArray(order.items) ? order.items : [];
          if (items.length > 0) {
            for (const item of items) {
              const sysName =
                String(
                  item.oemPart?.system_name || order.oemPart?.system_name || 'Repuestos OEM'
                ).trim() || 'Repuestos OEM';
              const cur = systemBuckets.get(sysName) || {
                system_name: sysName,
                label: sysName,
                total_usd: 0,
                total_crc: 0,
                items_count: 0,
              };
              cur.total_usd = roundCurrency(cur.total_usd + Number(item.subtotal_usd || 0));
              cur.total_crc = roundCurrency(cur.total_crc + Number(item.subtotal_crc || 0));
              cur.items_count += Number(item.quantity || 1);
              systemBuckets.set(sysName, cur);
            }
          } else {
            const sysName =
              String(order.oemPart?.system_name || 'Repuestos OEM').trim() || 'Repuestos OEM';
            const cur = systemBuckets.get(sysName) || {
              system_name: sysName,
              label: sysName,
              total_usd: 0,
              total_crc: 0,
              items_count: 0,
            };
            cur.total_usd = roundCurrency(cur.total_usd + orderUsd);
            cur.total_crc = roundCurrency(cur.total_crc + orderCrc);
            cur.items_count += 1;
            systemBuckets.set(sysName, cur);
          }
        }
      }

      const garageEntries = Array.isArray(garageMaintenance?.garageEntries)
        ? garageMaintenance.garageEntries
        : [];
      const rawPlans = Array.isArray(garageMaintenance?.maintenancePlans)
        ? garageMaintenance.maintenancePlans
        : [];

      const progressRows = [];
      for (const rawEntry of garageEntries) {
        const entry = typeof rawEntry.toJSON === 'function' ? rawEntry.toJSON() : { ...rawEntry };
        const motoId = Number(entry.motorcycle_id);
        const userPlans = rawPlans.filter(
          (p) => Number(p.motorcycle_id) === motoId && Number(p.user_id) === Number(buyerId)
        );
        const templatePlans = rawPlans.filter(
          (p) => Number(p.motorcycle_id) === motoId && (p.user_id === null || p.user_id === undefined)
        );
        const applicablePlans = userPlans.length > 0 ? userPlans : templatePlans;
        if (applicablePlans.length === 0) continue;

        const evaluated = evaluateMaintenancePlansWear(
          applicablePlans,
          Number(entry.total_engine_hours || 0)
        );
        const bikeName = entry.motorcycle?.brand
          ? `${entry.motorcycle.brand} ${entry.motorcycle.model || ''} ${entry.motorcycle.year || ''}`.trim()
          : `Moto #${motoId}`;
        const bikeLabel = entry.nickname ? `${entry.nickname} (${bikeName})` : bikeName;

        for (const plan of evaluated.plans || []) {
          progressRows.push({
            garage_entry_id: entry.id,
            motorcycle_id: motoId,
            motorcycle_label: bikeLabel,
            total_engine_hours: Number(entry.total_engine_hours || 0),
            task_title: plan.task_title,
            system_name: plan.system_name,
            label: `${plan.task_title} · ${bikeName}`,
            progress_pct: plan.progress_pct,
            hours_used: plan.hours_used,
            interval_hours: plan.interval_hours,
            hours_remaining: plan.hours_remaining,
            overdue_hours: plan.overdue_hours,
            alert_level: plan.alert_level,
          });
        }
      }

      const garageMaintenanceProgress = progressRows
        .sort((a, b) => b.progress_pct - a.progress_pct)
        .slice(0, 8);

      return {
        orders,
        garage_count: garageEntries.length,
        metrics: {
          total_orders: orders.length,
          active_orders: orders.filter(
            (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
          ).length,
          total_spent_usd: roundCurrency(totalSpentUsd),
          total_spent_crc: roundCurrency(totalSpentCrc),
        },
        charts: {
          ordersByStatus: Array.from(statusBuckets.values()).sort((a, b) => b.count - a.count),
          spendingBySystem: Array.from(systemBuckets.values())
            .sort((a, b) => b.total_usd - a.total_usd)
            .slice(0, 8),
          garageMaintenanceProgress,
        },
      };
    },

    async getBuyerPartRequests(buyerId) {
      return operationsRepo.listPartRequestsByBuyer(buyerId);
    },

    async getBuyerClaims(buyerId) {
      return operationsRepo.listWarrantyClaimsByBuyer(buyerId);
    },

    async acceptWorkshopQuote(buyerId, rawQuoteId, payload = {}) {
      const quoteId = parsePositiveId(rawQuoteId, 'cotización');
      const acceptSchema = z.object({
        acquisition_mode: z
          .enum([ACQUISITION_MODES.CONTACTO_DIRECTO, ACQUISITION_MODES.LOGISTICA_INTEGRAL])
          .default(ACQUISITION_MODES.CONTACTO_DIRECTO),
        weight_kg: z.coerce.number().positive().default(1.5),
        delivery_zone: z.enum(['gam', 'nacional']).default('gam'),
      });
      const data = parseSchema(acceptSchema, payload);

      const quote = await operationsRepo.findQuoteById(quoteId);
      if (!quote) {
        throw new AppError('Cotización no encontrada.', 404, 'QUOTE_NOT_FOUND');
      }

      const partRequest =
        quote.partRequest || (await operationsRepo.findPartRequestById(quote.request_id));
      if (!partRequest) {
        throw new AppError('Solicitud asociada no encontrada.', 404, 'PART_REQUEST_NOT_FOUND');
      }

      if (partRequest.buyer_id !== buyerId) {
        throw new AppError(
          'Acceso denegado: solo el comprador titular de la solicitud puede aceptar esta cotización.',
          403,
          'FORBIDDEN'
        );
      }

      if (quote.status !== QUOTE_STATUSES.ENVIADA) {
        throw new AppError(
          `Esta cotización ya se encuentra en estado "${quote.status}" y no puede aceptarse nuevamente.`,
          409,
          'QUOTE_NOT_AVAILABLE'
        );
      }

      const pricing = await comparatorPricingService.calculateComparativePricing({
        part_price_usd: Number(quote.price_usd),
        local_workshop_price_crc:
          data.acquisition_mode === ACQUISITION_MODES.CONTACTO_DIRECTO
            ? Number(quote.price_crc)
            : undefined,
        weight_kg: data.weight_kg,
        delivery_zone: data.delivery_zone,
      });

      const isDirect = data.acquisition_mode === ACQUISITION_MODES.CONTACTO_DIRECTO;
      const selectedModality = isDirect ? pricing.modality_a : pricing.modality_b;
      const initialStatus = isDirect
        ? ORDER_STATUSES.CONTACTO_HABILITADO
        : ORDER_STATUSES.CONFIRMADA;

      return runInTransaction(async (transaction) => {
        const order = await operationsRepo.createOrder(
          {
            order_code: generateOrderCode(),
            buyer_id: buyerId,
            workshop_id: quote.workshop_id,
            oem_part_id: null,
            quote_id: quote.id,
            acquisition_mode: data.acquisition_mode,
            part_price_usd: selectedModality.part_price_usd,
            freight_usd: selectedModality.freight_usd,
            customs_usd: selectedModality.customs_usd,
            delivery_usd: selectedModality.delivery_usd,
            total_usd: selectedModality.total_usd,
            total_crc: selectedModality.total_crc,
            exchange_rate_used: pricing.exchange_rate_used,
            status: initialStatus,
          },
          { transaction }
        );

        const initialEvent = await operationsRepo.createTrackingEvent(
          {
            order_id: order.id,
            milestone: initialStatus,
            description: isDirect
              ? 'Cotización aceptada: contacto directo habilitado con el taller.'
              : 'Cotización aceptada bajo Logística Integral Puerta a Puerta.',
            location: quote.workshop?.canton
              ? `${quote.workshop.canton}, ${quote.workshop.province}`
              : 'Plataforma APEX OEM CR',
            updated_by: buyerId,
            event_date: new Date(),
          },
          { transaction }
        );

        await operationsRepo.markQuoteAccepted(quote.id, { transaction });
        await operationsRepo.closeRequestAndRejectOtherQuotes(partRequest.id, quote.id, {
          transaction,
        });

        await auditRepo.logAction(
          {
            actor_id: buyerId,
            actor_role: USER_ROLES.COMPRADOR,
            action: 'QUOTE_ACCEPTED_ORDER_CREATED',
            entity_type: 'Order',
            entity_id: order.id,
            details: {
              quote_id: quote.id,
              request_id: partRequest.id,
              acquisition_mode: data.acquisition_mode,
              total_usd: selectedModality.total_usd,
            },
          },
          { transaction }
        );

        const plainOrder = typeof order.toJSON === 'function' ? order.toJSON() : { ...order };
        return {
          ...plainOrder,
          accepted_quote_id: quote.id,
          trackingEvents: [initialEvent],
          pricing_breakdown: pricing,
        };
      });
    },

    async getOrderReceipt(actorUser, rawOrderId) {
      const orderId = parsePositiveId(rawOrderId, 'orden');
      const rawOrder = operationsRepo.findOrderReceiptDetails
        ? await operationsRepo.findOrderReceiptDetails(orderId)
        : await operationsRepo.findOrderWithTracking(orderId);

      if (!rawOrder) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }

      const order = typeof rawOrder.toJSON === 'function' ? rawOrder.toJSON() : { ...rawOrder };

      const isPrivileged =
        actorUser.role === USER_ROLES.ADMIN || actorUser.role === USER_ROLES.AUDITOR;
      const isBuyerOwner =
        actorUser.role === USER_ROLES.COMPRADOR && order.buyer_id === actorUser.id;
      const isWorkshopOwner =
        actorUser.role === USER_ROLES.COLABORADOR && order.workshop?.user_id === actorUser.id;

      if (!isPrivileged && !isBuyerOwner && !isWorkshopOwner) {
        throw new AppError(
          'Acceso denegado: no tienes permisos para generar el comprobante de una orden ajena.',
          403,
          'FORBIDDEN'
        );
      }

      const canonicalReceiptData = {
        order_id: order.id,
        order_code: order.order_code,
        buyer_id: order.buyer_id,
        workshop_id: order.workshop_id,
        workshop_legal_id: order.workshop?.legal_id || null,
        acquisition_mode: order.acquisition_mode,
        part_price_usd: Number(order.part_price_usd),
        freight_usd: Number(order.freight_usd),
        customs_usd: Number(order.customs_usd),
        delivery_usd: Number(order.delivery_usd),
        total_usd: Number(order.total_usd),
        total_crc: Number(order.total_crc),
        exchange_rate_used: Number(order.exchange_rate_used),
      };

      const verificationHash = crypto
        .createHash('sha256')
        .update(JSON.stringify(canonicalReceiptData))
        .digest('hex');

      return {
        receipt_version: '1.0',
        document_title: 'Comprobante Digital Oficial APEX OEM CR',
        order_id: order.id,
        order_code: order.order_code,
        status: order.status,
        payment_method: order.payment_method ?? null,
        payment_status: order.payment_status ?? null,
        acquisition_mode: order.acquisition_mode,
        created_at: order.created_at ?? null,
        buyer: {
          id: order.buyer?.id ?? order.buyer_id,
          full_name: order.buyer?.full_name ?? null,
          email: order.buyer?.email ?? null,
        },
        workshop_fiscal: {
          id: order.workshop?.id ?? order.workshop_id,
          business_name: order.workshop?.business_name ?? null,
          legal_id: order.workshop?.legal_id ?? null,
          province: order.workshop?.province ?? null,
          canton: order.workshop?.canton ?? null,
          address: order.workshop?.address ?? null,
        },
        oem_part: order.oemPart || null,
        order_items: Array.isArray(order.items) ? order.items : [],
        tracking_number: order.tracking_number ?? null,
        carrier_name: order.carrier_name ?? null,
        delivery_address_snapshot: order.delivery_address_snapshot ?? null,
        financial_breakdown: {
          part_price_usd: canonicalReceiptData.part_price_usd,
          freight_usd: canonicalReceiptData.freight_usd,
          customs_usd: canonicalReceiptData.customs_usd,
          delivery_usd: canonicalReceiptData.delivery_usd,
          total_usd: canonicalReceiptData.total_usd,
          total_crc: canonicalReceiptData.total_crc,
          exchange_rate_used: canonicalReceiptData.exchange_rate_used,
        },
        tracking_events_count: Array.isArray(order.trackingEvents)
          ? order.trackingEvents.length
          : 0,
        verification_algorithm: 'SHA-256',
        verification_hash: verificationHash,
      };
    },
  };
}

export const orderAndLogisticsService = createOrderAndLogisticsService();
export const createPartRequest = (...args) =>
  orderAndLogisticsService.createPartRequest(...args);
export const createOrder = (...args) => orderAndLogisticsService.createOrder(...args);
export const addTrackingMilestone = (...args) =>
  orderAndLogisticsService.addTrackingMilestone(...args);
export const getOrderTracking = (...args) => orderAndLogisticsService.getOrderTracking(...args);
export const createWarrantyClaim = (...args) =>
  orderAndLogisticsService.createWarrantyClaim(...args);
export const resolveWarrantyClaim = (...args) =>
  orderAndLogisticsService.resolveWarrantyClaim(...args);
export const getBuyerOrders = (...args) => orderAndLogisticsService.getBuyerOrders(...args);
export const getBuyerDashboard = (...args) => orderAndLogisticsService.getBuyerDashboard(...args);
export const getBuyerPartRequests = (...args) =>
  orderAndLogisticsService.getBuyerPartRequests(...args);
export const getBuyerClaims = (...args) => orderAndLogisticsService.getBuyerClaims(...args);
export const acceptWorkshopQuote = (...args) =>
  orderAndLogisticsService.acceptWorkshopQuote(...args);
export const getOrderReceipt = (...args) => orderAndLogisticsService.getOrderReceipt(...args);
export const confirmOrderDelivery = (...args) =>
  orderAndLogisticsService.confirmOrderDelivery(...args);
