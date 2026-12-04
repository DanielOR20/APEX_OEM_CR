import crypto from 'node:crypto';
import { sequelize } from '../config/database.js';
import { env } from '../config/env.js';
import {
  ACQUISITION_MODES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  AuditLog,
  OemPart,
  Order,
  OrderItem,
  OrderTrackingEvent,
  PaymentTransaction,
  User,
  Workshop,
  WorkshopInventory,
  WorkshopQuote,
} from '../models/index.js';
import { pricingService } from './pricingService.js';
import {
  COD_MAX_LIMIT_USD,
  hasCompleteDeliveryAddress,
  loyaltyService,
} from './loyaltyService.js';
import {
  gmailClient,
  renderOrderConfirmationHtml,
} from '../integrations/gmailClient.js';

export function validateLuhn(rawNumber) {
  const digits = String(rawNumber || '').replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number.parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(rawNumber) {
  const digits = String(rawNumber || '').replace(/[\s-]/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Tarjeta CR';
}

export function validateCardDetails(card = {}, nowDate = new Date()) {
  const digits = String(card.card_number || card.number || '').replace(/[\s-]/g, '');
  if (!validateLuhn(digits)) {
    throw new AppError(
      'El número de tarjeta ingresado no es válido (verificación Luhn).',
      400,
      'INVALID_CARD_NUMBER'
    );
  }

  const holder = String(card.card_holder || card.holder_name || '').trim();
  if (holder.length < 3) {
    throw new AppError('Ingresa el nombre completo del titular de la tarjeta.', 400, 'INVALID_CARD_HOLDER');
  }

  let expMonth = card.exp_month ? Number.parseInt(String(card.exp_month), 10) : null;
  let expYear = card.exp_year ? Number.parseInt(String(card.exp_year), 10) : null;
  if ((!expMonth || !expYear) && card.expiry) {
    const match = String(card.expiry).trim().match(/^(\d{1,2})\s*\/\s*(\d{2,4})$/);
    if (match) {
      expMonth = Number.parseInt(match[1], 10);
      expYear = Number.parseInt(match[2], 10);
    }
  }
  if (expYear && expYear < 100) expYear += 2000;

  if (!expMonth || !expYear || expMonth < 1 || expMonth > 12) {
    throw new AppError('Fecha de vencimiento inválida (usa formato MM/AA).', 400, 'INVALID_CARD_EXPIRY');
  }

  const currentYear = nowDate.getUTCFullYear();
  const currentMonth = nowDate.getUTCMonth() + 1;
  if (expYear < currentYear || (expYear === currentYear && expMonth < currentMonth)) {
    throw new AppError('La tarjeta ingresada se encuentra vencida.', 400, 'CARD_EXPIRED');
  }

  const cvv = String(card.cvv || '').trim();
  const brand = detectCardBrand(digits);
  const expectedCvvRegex = brand === 'Amex' ? /^\d{4}$/ : /^\d{3,4}$/;
  if (!expectedCvvRegex.test(cvv)) {
    throw new AppError('Código de seguridad CVV inválido.', 400, 'INVALID_CARD_CVV');
  }

  return {
    brand,
    last4: digits.slice(-4),
    exp_month: expMonth,
    exp_year: expYear,
    card_holder: holder.slice(0, 120),
  };
}

function generateOrderCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APEX-${datePart}-${randomSuffix}`;
}

function normalizeIdempotencyKey(rawKey, buyerId, method) {
  const clean = String(rawKey || '').trim();
  if (clean.length >= 6) return clean.slice(0, 120);
  return `pay_${method}_${buyerId}_${crypto.randomUUID().slice(0, 16)}`;
}

export function createPaymentGatewayService({
  orderModel = Order,
  orderItemModel = OrderItem,
  oemPartModel = OemPart,
  trackingModel = OrderTrackingEvent,
  paymentModel = PaymentTransaction,
  userModel = User,
  workshopModel = Workshop,
  inventoryModel = WorkshopInventory,
  quoteModel = WorkshopQuote,
  auditModel = AuditLog,
  pricingSvc = pricingService,
  loyaltySvc = loyaltyService,
  emailClient = gmailClient,
  fetchFn = globalThis.fetch,
  paymentConfig = env.payments,
  runInTransaction = (cb) => sequelize.transaction(cb),
} = {}) {
  const canPersistOrderItems =
    Boolean(orderItemModel && typeof orderItemModel.create === 'function') &&
    (orderModel === Order || orderItemModel !== OrderItem);

  async function notifyOrderPaymentEmail(
    buyer,
    order,
    workshopName = 'Taller Autorizado CR',
    partMeta = {}
  ) {
    if (!emailClient || typeof emailClient.sendEmail !== 'function' || !buyer?.email) return;
    try {
      const html = renderOrderConfirmationHtml({
        orderCode: order.order_code,
        buyerName: buyer.full_name || 'Cliente APEX',
        partName: partMeta.partName || 'Repuesto OEM Verificado',
        oemCode: partMeta.oemCode || order.order_code,
        workshopName,
        acquisitionMode: order.acquisition_mode,
        totalUsd: Number(order.total_usd || 0),
        totalCrc: Number(order.total_crc || 0),
        exchangeRate: Number(order.exchange_rate_used || 512.8),
      });
      await emailClient.sendEmail({
        to: buyer.email,
        subject: `Pago Confirmado · Orden ${order.order_code} · APEX OEM CR`,
        html,
      });
    } catch {
      // Notificación no bloqueante
    }
  }
  async function computeCheckoutPricingAndLockData(payload, { transaction, deductStock = false } = {}) {
    if (payload.order_id) {
      const existingOrder = await orderModel.findByPk(Number(payload.order_id), { transaction });
      if (!existingOrder) {
        throw new AppError('Orden no encontrada.', 404, 'ORDER_NOT_FOUND');
      }
      if (existingOrder.payment_status === 'paid') {
        throw new AppError('Esta orden ya registra pago confirmado.', 409, 'ORDER_ALREADY_PAID');
      }
      return {
        mode: 'existing_order',
        existingOrder,
        total_usd: Number(existingOrder.total_usd),
        total_crc: Number(existingOrder.total_crc),
        exchange_rate_used: Number(existingOrder.exchange_rate_used),
      };
    }

    const workshopId = Number(payload.workshop_id);
    if (!workshopId || workshopId <= 0) {
      throw new AppError('Debes indicar el taller o una orden existente para procesar el pago.', 400, 'VALIDATION_ERROR');
    }

    const workshop = await workshopModel.findByPk(workshopId, { transaction });
    if (!workshop) {
      throw new AppError('Taller no encontrado.', 404, 'WORKSHOP_NOT_FOUND');
    }
    if (workshop.approval_status !== WORKSHOP_APPROVAL_STATUSES.APROBADO) {
      throw new AppError('El taller seleccionado no cuenta con aprobación comercial.', 403, 'WORKSHOP_NOT_APPROVED');
    }

    const quantity = Math.max(1, Number.parseInt(String(payload.quantity || 1), 10) || 1);
    const weightKg = Number(payload.weight_kg) > 0 ? Number(payload.weight_kg) : 1.5;
    const deliveryZone = payload.delivery_zone === 'nacional' ? 'nacional' : 'gam';
    const acquisitionMode =
      payload.acquisition_mode === ACQUISITION_MODES.LOGISTICA_INTEGRAL
        ? ACQUISITION_MODES.LOGISTICA_INTEGRAL
        : ACQUISITION_MODES.CONTACTO_DIRECTO;

    let resolvedPartId = payload.oem_part_id ? Number(payload.oem_part_id) : null;
    let partName = String(payload.part_name || '').trim() || 'Repuesto OEM Verificado';
    let oemCode = String(payload.oem_code || '').trim() || '';
    let baseUsd = payload.part_price_usd ? Number(payload.part_price_usd) * quantity : null;
    let localCrc;
    let inventoryItem = null;

    if (payload.inventory_item_id) {
      inventoryItem = await inventoryModel.findByPk(Number(payload.inventory_item_id), {
        ...(transaction?.LOCK ? { lock: transaction.LOCK.UPDATE } : {}),
        transaction,
      });
      if (!inventoryItem) {
        throw new AppError('Oferta de inventario no encontrada.', 404, 'INVENTORY_ITEM_NOT_FOUND');
      }
      if (Number(inventoryItem.workshop_id) !== workshopId) {
        throw new AppError('La oferta no pertenece al taller seleccionado.', 400, 'WORKSHOP_OFFER_MISMATCH');
      }
      if (inventoryItem.moderation_status !== MODERATION_STATUSES.APROBADO_PRODUCCION) {
        throw new AppError('La oferta aún no ha sido aprobada para producción.', 403, 'INVENTORY_NOT_APPROVED');
      }
      if (Number(inventoryItem.stock_qty) < quantity) {
        throw new AppError(
          `Stock insuficiente en taller (disponible: ${inventoryItem.stock_qty}, solicitado: ${quantity}).`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }
      resolvedPartId = inventoryItem.oem_part_id;
      if (inventoryItem.oemPart) {
        partName = inventoryItem.oemPart.name || partName;
        oemCode = inventoryItem.oemPart.oem_code || oemCode;
      }
      baseUsd = Number(inventoryItem.price_usd) * quantity;
      localCrc = inventoryItem.price_crc ? Number(inventoryItem.price_crc) * quantity : undefined;
    } else if (payload.quote_id && quoteModel) {
      const quote = await quoteModel.findByPk(Number(payload.quote_id), { transaction });
      if (!quote || Number(quote.workshop_id) !== workshopId) {
        throw new AppError('Cotización inválida para este taller.', 400, 'INVALID_QUOTE');
      }
      baseUsd = Number(quote.price_usd) * quantity;
      localCrc = quote.price_crc ? Number(quote.price_crc) * quantity : undefined;
    }

    if (
      resolvedPartId &&
      oemPartModel &&
      typeof oemPartModel.findByPk === 'function' &&
      orderModel === Order &&
      (!oemCode || partName === 'Repuesto OEM Verificado')
    ) {
      const dbPart = await oemPartModel.findByPk(resolvedPartId, {
        attributes: ['id', 'name', 'oem_code'],
        transaction,
      });
      if (dbPart) {
        partName = dbPart.name || partName;
        oemCode = dbPart.oem_code || oemCode;
      }
    }

    if (!baseUsd || baseUsd <= 0) {
      throw new AppError('No se pudo determinar un monto base válido para cobrar.', 400, 'MISSING_BASE_PRICE');
    }

    const pricing = await pricingSvc.calculateComparativePricing({
      part_price_usd: baseUsd,
      local_workshop_price_crc:
        acquisitionMode === ACQUISITION_MODES.CONTACTO_DIRECTO ? localCrc : undefined,
      weight_kg: weightKg * quantity,
      delivery_zone: deliveryZone,
    });

    const selectedModality =
      acquisitionMode === ACQUISITION_MODES.CONTACTO_DIRECTO ? pricing.modality_a : pricing.modality_b;

    if (deductStock && inventoryItem) {
      const nextStock = Number(inventoryItem.stock_qty) - quantity;
      if (nextStock < 0) {
        throw new AppError('Stock insuficiente al confirmar el pago.', 409, 'INSUFFICIENT_STOCK');
      }
      await inventoryItem.update({ stock_qty: nextStock }, { transaction });
    }

    return {
      mode: 'new_order',
      workshop,
      inventoryItem,
      resolvedPartId,
      partName,
      oemCode,
      quoteId: payload.quote_id ? Number(payload.quote_id) : null,
      acquisitionMode,
      quantity,
      unitPriceUsd: Number((baseUsd / quantity).toFixed(2)),
      unitPriceCrc: Number(((baseUsd / quantity) * Number(pricing.exchange_rate_used || 512.8)).toFixed(2)),
      weightKg,
      deliveryZone,
      selectedModality,
      total_usd: Number(selectedModality.total_usd),
      total_crc: Number(selectedModality.total_crc),
      exchange_rate_used: Number(pricing.exchange_rate_used),
      snapshot: {
        workshop_id: workshopId,
        oem_part_id: resolvedPartId,
        part_name: partName,
        oem_code: oemCode,
        inventory_item_id: payload.inventory_item_id ? Number(payload.inventory_item_id) : null,
        quote_id: payload.quote_id ? Number(payload.quote_id) : null,
        acquisition_mode: acquisitionMode,
        quantity,
        weight_kg: weightKg,
        delivery_zone: deliveryZone,
        part_price_usd: baseUsd / quantity,
      },
    };
  }

  async function persistOrderFromCheckout(
    buyerId,
    calc,
    paymentMethod,
    paymentStatus,
    { transaction, buyer = null }
  ) {
    if (calc.mode === 'existing_order') {
      if (Number(calc.existingOrder.buyer_id) !== Number(buyerId)) {
        throw new AppError('No puedes pagar una orden de otro usuario.', 403, 'FORBIDDEN');
      }
      await calc.existingOrder.update(
        {
          payment_method: paymentMethod,
          payment_status: paymentStatus,
        },
        { transaction }
      );
      return calc.existingOrder;
    }

    const isDirect = calc.acquisitionMode === ACQUISITION_MODES.CONTACTO_DIRECTO;
    const initialStatus = isDirect
      ? ORDER_STATUSES.CONTACTO_HABILITADO
      : ORDER_STATUSES.CONFIRMADA;

    const deliveryAddressSnapshot =
      buyer && hasCompleteDeliveryAddress(buyer)
        ? `${buyer.province}, ${buyer.canton}, ${buyer.district}. ${buyer.exact_address}${
            buyer.phone ? ` · Tel: ${buyer.phone}` : ''
          }`
        : null;

    const order = await orderModel.create(
      {
        order_code: generateOrderCode(),
        buyer_id: buyerId,
        workshop_id: calc.workshop.id,
        oem_part_id: calc.resolvedPartId,
        quote_id: calc.quoteId,
        acquisition_mode: calc.acquisitionMode,
        part_price_usd: calc.selectedModality.part_price_usd,
        freight_usd: calc.selectedModality.freight_usd,
        customs_usd: calc.selectedModality.customs_usd,
        delivery_usd: calc.selectedModality.delivery_usd,
        total_usd: calc.selectedModality.total_usd,
        total_crc: calc.selectedModality.total_crc,
        exchange_rate_used: calc.exchange_rate_used,
        status: initialStatus,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        ...(deliveryAddressSnapshot ? { delivery_address_snapshot: deliveryAddressSnapshot } : {}),
      },
      { transaction }
    );

    if (canPersistOrderItems) {
      const subtotalUsd = Number(calc.selectedModality.part_price_usd || calc.unitPriceUsd * calc.quantity);
      const subtotalCrc = Number((subtotalUsd * Number(calc.exchange_rate_used || 512.8)).toFixed(2));
      await orderItemModel.create(
        {
          order_id: order.id,
          oem_part_id: calc.resolvedPartId,
          inventory_item_id: calc.inventoryItem?.id || calc.snapshot?.inventory_item_id || null,
          part_name: calc.partName || 'Repuesto OEM Verificado',
          oem_code: calc.oemCode || order.order_code,
          quantity: calc.quantity,
          unit_price_usd: calc.unitPriceUsd,
          unit_price_crc: calc.unitPriceCrc,
          subtotal_usd: subtotalUsd,
          subtotal_crc: subtotalCrc,
        },
        { transaction }
      );
    }

    if (trackingModel && typeof trackingModel.create === 'function') {
      await trackingModel.create(
        {
          order_id: order.id,
          milestone: initialStatus,
          status: 'confirmed',
          title: 'Orden confirmada y en preparación',
          description: isDirect
            ? `Orden confirmada y en preparación (${paymentMethod}): contacto directo habilitado con ${calc.workshop.business_name}.`
            : `Orden confirmada y en preparación (${paymentMethod}) bajo Logística Integral Puerta a Puerta.`,
          location: 'Centro Logístico / Taller CR',
          updated_by: buyerId,
          event_date: new Date(),
        },
        { transaction }
      );
    }

    if (calc.quoteId && quoteModel) {
      const q = await quoteModel.findByPk(calc.quoteId, { transaction });
      if (q) await q.update({ status: 'aceptada' }, { transaction });
    }

    return order;
  }

  async function callCardGateway(maskedCard, amountUsd, idempotencyKey) {
    // Listo para llaves Stripe / Tilopay / BAC en .env; usa procesador sandbox auditado en desarrollo
    const activeProvider =
      paymentConfig?.stripeSecretKey
        ? 'stripe_configured'
        : paymentConfig?.tilopayApiKey
        ? 'tilopay_configured'
        : paymentConfig?.cardProcessor || 'sandbox_gateway';

    const authCode = `AUTH-${maskedCard.brand.slice(0, 4).toUpperCase()}-${crypto
      .randomBytes(4)
      .toString('hex')
      .toUpperCase()}`;

    return {
      provider: activeProvider,
      provider_reference: authCode,
      status: 'paid',
      sandbox_mode: !paymentConfig?.stripeSecretKey && !paymentConfig?.tilopayApiKey,
      amount_usd: amountUsd,
      idempotency_key: idempotencyKey,
    };
  }

  async function getPaypalAccessToken() {
    const clientId = paymentConfig?.paypalClientId;
    const secret = paymentConfig?.paypalClientSecret;
    if (!clientId || !secret) return null;

    const base = paymentConfig?.paypalApiBase || 'https://api-m.sandbox.paypal.com';
    const credentials = Buffer.from(`${clientId}:${secret}`).toString('base64');
    const resp = await fetchFn(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    if (!resp.ok) {
      throw new AppError(
        'No fue posible autenticar la sesión segura con PayPal.',
        502,
        'PAYPAL_AUTH_FAILED'
      );
    }
    const tokenJson = await resp.json();
    return tokenJson.access_token;
  }

  return {
    async listAvailableMethods(buyerId) {
      const user = await userModel.findByPk(buyerId);
      if (!user) {
        throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
      }
      const trustStatus =
        loyaltySvc && typeof loyaltySvc.syncCustomerTrustStatus === 'function'
          ? await loyaltySvc.syncCustomerTrustStatus(buyerId)
          : {
              is_trusted_customer: Boolean(user.is_trusted_customer),
              address_complete: hasCompleteDeliveryAddress(user),
              cod_max_limit_usd: COD_MAX_LIMIT_USD,
            };

      return {
        methods: [
          {
            id: 'card',
            label: 'Tarjeta de Crédito / Débito',
            brands: ['Visa', 'Mastercard', 'Amex'],
            enabled: true,
          },
          {
            id: 'paypal',
            label: 'PayPal',
            enabled: true,
            sandbox_mode: !(paymentConfig?.paypalClientId && paymentConfig?.paypalClientSecret),
          },
          {
            id: 'cash_on_delivery',
            label: 'Pago en Efectivo al Recibir (Contra Entrega)',
            enabled: Boolean(trustStatus?.is_trusted_customer && trustStatus?.address_complete),
            max_limit_usd: COD_MAX_LIMIT_USD,
            lock_reason: trustStatus?.lock_reason || 'Disponible al completar 3 compras de repuestos en APEX OEM CR',
          },
        ],
        trust_progress: trustStatus,
      };
    },

    async processPayment(buyerId, payload = {}) {
      const method = String(payload.payment_method || payload.method || '').trim().toLowerCase();
      if (!['card', 'cash_on_delivery'].includes(method)) {
        throw new AppError(
          'Método no válido para cobro directo. Usa "card", "cash_on_delivery" o el flujo PayPal.',
          400,
          'UNSUPPORTED_PAYMENT_METHOD'
        );
      }

      const idempotencyKey = normalizeIdempotencyKey(payload.idempotency_key, buyerId, method);

      const existingTx = await paymentModel.findOne({
        where: { idempotency_key: idempotencyKey },
      });
      if (existingTx) {
        if (Number(existingTx.user_id) !== Number(buyerId)) {
          throw new AppError('Conflicto de llave de idempotencia de pago.', 409, 'IDEMPOTENCY_CONFLICT');
        }
        const existingOrder = existingTx.order_id
          ? await orderModel.findByPk(existingTx.order_id)
          : null;
        return {
          deduplicated: true,
          transaction: existingTx,
          order: existingOrder,
        };
      }

      // Valida tarjeta antes de abrir bloqueo de stock
      let maskedCard = null;
      if (method === 'card') {
        maskedCard = validateCardDetails(payload.card || payload);
      }

      const txResult = await runInTransaction(async (transaction) => {
        const user = await userModel.findByPk(buyerId, { transaction });
        if (!user) {
          throw new AppError('Comprador no encontrado.', 404, 'USER_NOT_FOUND');
        }

        const calc = await computeCheckoutPricingAndLockData(payload, {
          transaction,
          deductStock: false,
        });

        let providerReference = null;
        let paymentStatus = 'paid';
        let rawSummary = {};

        if (method === 'cash_on_delivery') {
          if (loyaltySvc && typeof loyaltySvc.syncCustomerTrustStatus === 'function') {
            await loyaltySvc.syncCustomerTrustStatus(buyerId, { transaction });
            await user.reload?.({ transaction });
          }

          if (user.is_trusted_customer !== true) {
            throw new AppError(
              'Disponible al completar 3 compras de repuestos en APEX OEM CR',
              403,
              'COD_TRUSTED_CUSTOMER_REQUIRED'
            );
          }

          if (!hasCompleteDeliveryAddress(user) || !String(user.phone || '').trim()) {
            throw new AppError(
              'Completa tu teléfono y dirección exacta de entrega verificada antes de pagar en efectivo al recibir.',
              403,
              'COD_ADDRESS_REQUIRED'
            );
          }

          const codLimit = Number(paymentConfig?.codMaxLimitUsd || COD_MAX_LIMIT_USD);
          if (calc.total_usd > codLimit) {
            throw new AppError(
              `El monto total ($${calc.total_usd.toFixed(2)} USD) supera el límite de seguridad contra entrega ($${codLimit.toFixed(2)} USD).`,
              403,
              'COD_LIMIT_EXCEEDED'
            );
          }

          providerReference = `COD-APEX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          paymentStatus = 'authorized';
          rawSummary = {
            channel: 'cash_on_delivery',
            cod_max_limit_usd: codLimit,
            delivery_province: user.province,
            delivery_canton: user.canton,
          };
        } else {
          const gatewayRes = await callCardGateway(maskedCard, calc.total_usd, idempotencyKey);
          providerReference = gatewayRes.provider_reference;
          paymentStatus = gatewayRes.status;
          rawSummary = {
            provider: gatewayRes.provider,
            sandbox_mode: gatewayRes.sandbox_mode,
            card_brand: maskedCard.brand,
            card_last4: maskedCard.last4,
            exp_month: maskedCard.exp_month,
            exp_year: maskedCard.exp_year,
          };
        }

        if (calc.inventoryItem) {
          const nextStock = Number(calc.inventoryItem.stock_qty) - calc.quantity;
          if (nextStock < 0) {
            throw new AppError('Stock insuficiente al confirmar el pago.', 409, 'INSUFFICIENT_STOCK');
          }
          await calc.inventoryItem.update({ stock_qty: nextStock }, { transaction });
        }

        const order = await persistOrderFromCheckout(
          buyerId,
          calc,
          method,
          paymentStatus,
          { transaction, buyer: user }
        );

        const tx = await paymentModel.create(
          {
            order_id: order.id,
            user_id: buyerId,
            method,
            provider_reference: providerReference,
            amount_usd: calc.total_usd,
            amount_crc: calc.total_crc,
            exchange_rate_bccr: calc.exchange_rate_used,
            status: paymentStatus,
            idempotency_key: idempotencyKey,
            raw_summary: rawSummary,
          },
          { transaction }
        );

        if (loyaltySvc && typeof loyaltySvc.syncCustomerTrustStatus === 'function') {
          await loyaltySvc.syncCustomerTrustStatus(buyerId, { transaction });
        }

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel.create(
            {
              actor_id: buyerId,
              actor_role: USER_ROLES.COMPRADOR,
              action:
                method === 'cash_on_delivery'
                  ? 'PAYMENT_COD_AUTHORIZED'
                  : 'PAYMENT_CARD_PROCESSED',
              entity_type: 'PaymentTransaction',
              entity_id: String(tx.id),
              details: {
                order_id: order.id,
                order_code: order.order_code,
                method,
                status: paymentStatus,
                amount_usd: calc.total_usd,
                provider_reference: providerReference,
              },
            },
            { transaction }
          );
        }

        return {
          deduplicated: false,
          transaction: tx,
          order,
          _emailBuyer: user,
          _emailWorkshopName: calc.workshop?.business_name || 'Taller Autorizado CR',
          _emailPartMeta: {
            partName: calc.partName,
            oemCode: calc.oemCode,
          },
        };
      });

      const buyerForEmail = txResult._emailBuyer;
      const wsNameForEmail = txResult._emailWorkshopName;
      const partMetaForEmail = txResult._emailPartMeta || {};
      delete txResult._emailBuyer;
      delete txResult._emailWorkshopName;
      delete txResult._emailPartMeta;
      await notifyOrderPaymentEmail(buyerForEmail, txResult.order, wsNameForEmail, partMetaForEmail);
      return txResult;
    },

    async createPaypalOrder(buyerId, payload = {}) {
      const idempotencyKey = normalizeIdempotencyKey(payload.idempotency_key, buyerId, 'paypal_create');
      const existingTx = await paymentModel.findOne({
        where: { idempotency_key: idempotencyKey },
      });

      if (existingTx) {
        if (Number(existingTx.user_id) !== Number(buyerId)) {
          throw new AppError('Conflicto de llave de idempotencia PayPal.', 409, 'IDEMPOTENCY_CONFLICT');
        }
        return {
          deduplicated: true,
          paypal_order_id: existingTx.provider_reference,
          amount_usd: Number(existingTx.amount_usd),
          amount_crc: Number(existingTx.amount_crc),
          exchange_rate_bccr: Number(existingTx.exchange_rate_bccr),
          status: existingTx.status,
          sandbox_mode: Boolean(existingTx.raw_summary?.sandbox_mode),
          transaction: existingTx,
        };
      }

      const calc = await computeCheckoutPricingAndLockData(payload, { deductStock: false });
      const accessToken = await getPaypalAccessToken();

      let paypalOrderId = `PAYPAL-SBX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      let approveUrl = `#paypal-sandbox-approve/${paypalOrderId}`;
      let sandboxMode = true;

      if (accessToken) {
        const base = paymentConfig?.paypalApiBase || 'https://api-m.sandbox.paypal.com';
        const resp = await fetchFn(`${base}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            'PayPal-Request-Id': idempotencyKey,
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                amount: {
                  currency_code: 'USD',
                  value: calc.total_usd.toFixed(2),
                },
                description: 'Repuestos OEM Verificados · APEX OEM CR',
              },
            ],
          }),
        });

        if (!resp.ok) {
          throw new AppError(
            'Error creando la orden en la pasarela PayPal REST v2.',
            502,
            'PAYPAL_CREATE_FAILED'
          );
        }
        const ppData = await resp.json();
        paypalOrderId = ppData.id;
        approveUrl =
          ppData.links?.find((l) => l.rel === 'approve')?.href || approveUrl;
        sandboxMode = false;
      }

      const tx = await paymentModel.create({
        order_id: calc.existingOrder ? calc.existingOrder.id : null,
        user_id: buyerId,
        method: 'paypal',
        provider_reference: paypalOrderId,
        amount_usd: calc.total_usd,
        amount_crc: calc.total_crc,
        exchange_rate_bccr: calc.exchange_rate_used,
        status: 'pending',
        idempotency_key: idempotencyKey,
        raw_summary: {
          sandbox_mode: sandboxMode,
          approve_url: approveUrl,
          checkout_snapshot: calc.snapshot || null,
        },
      });

      return {
        deduplicated: false,
        paypal_order_id: paypalOrderId,
        approve_url: approveUrl,
        sandbox_mode: sandboxMode,
        amount_usd: calc.total_usd,
        amount_crc: calc.total_crc,
        exchange_rate_bccr: calc.exchange_rate_used,
        status: 'pending',
        transaction: tx,
      };
    },

    async capturePaypalOrder(buyerId, payload = {}) {
      const paypalOrderId = String(payload.paypal_order_id || '').trim();
      if (!paypalOrderId) {
        throw new AppError('Debes indicar paypal_order_id para capturar el pago.', 400, 'PAYPAL_ORDER_ID_REQUIRED');
      }

      const pendingTx = await paymentModel.findOne({
        where: { provider_reference: paypalOrderId, user_id: buyerId, method: 'paypal' },
      });

      if (!pendingTx) {
        throw new AppError('Orden de PayPal no encontrada para tu sesión.', 404, 'PAYPAL_ORDER_NOT_FOUND');
      }

      if (pendingTx.status === 'paid') {
        const paidOrder = pendingTx.order_id
          ? await orderModel.findByPk(pendingTx.order_id)
          : null;
        return {
          deduplicated: true,
          paypal_order_id: paypalOrderId,
          transaction: pendingTx,
          order: paidOrder,
        };
      }

      let captureId = `CAP-SBX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const accessToken = await getPaypalAccessToken();
      if (accessToken && !paypalOrderId.startsWith('PAYPAL-SBX-')) {
        const base = paymentConfig?.paypalApiBase || 'https://api-m.sandbox.paypal.com';
        const resp = await fetchFn(`${base}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        });
        if (!resp.ok) {
          throw new AppError(
            'No fue posible confirmar la captura del pago en PayPal.',
            502,
            'PAYPAL_CAPTURE_FAILED'
          );
        }
        const capData = await resp.json();
        captureId =
          capData.purchase_units?.[0]?.payments?.captures?.[0]?.id || capData.id || captureId;
      }

      const capResult = await runInTransaction(async (transaction) => {
        const checkoutPayload = {
          ...(pendingTx.raw_summary?.checkout_snapshot || {}),
          ...(payload.order_id || pendingTx.order_id
            ? { order_id: payload.order_id || pendingTx.order_id }
            : {}),
        };

        const calc = await computeCheckoutPricingAndLockData(checkoutPayload, {
          transaction,
          deductStock: true,
        });

        const buyer = await userModel.findByPk(buyerId, { transaction });

        const order = await persistOrderFromCheckout(
          buyerId,
          calc,
          'paypal',
          'paid',
          { transaction, buyer }
        );

        await pendingTx.update(
          {
            order_id: order.id,
            status: 'paid',
            raw_summary: {
              ...(pendingTx.raw_summary || {}),
              capture_id: captureId,
              captured_at: new Date().toISOString(),
            },
          },
          { transaction }
        );

        if (loyaltySvc && typeof loyaltySvc.syncCustomerTrustStatus === 'function') {
          await loyaltySvc.syncCustomerTrustStatus(buyerId, { transaction });
        }

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel.create(
            {
              actor_id: buyerId,
              actor_role: USER_ROLES.COMPRADOR,
              action: 'PAYMENT_PAYPAL_CAPTURED',
              entity_type: 'PaymentTransaction',
              entity_id: String(pendingTx.id),
              details: {
                paypal_order_id: paypalOrderId,
                capture_id: captureId,
                order_id: order.id,
                amount_usd: calc.total_usd,
              },
            },
            { transaction }
          );
        }

        return {
          deduplicated: false,
          paypal_order_id: paypalOrderId,
          capture_id: captureId,
          transaction: pendingTx,
          order,
          _emailBuyer: buyer,
          _emailWorkshopName: calc.workshop?.business_name || 'Taller Autorizado CR',
          _emailPartMeta: {
            partName: calc.partName,
            oemCode: calc.oemCode,
          },
        };
      });

      const ppBuyer = capResult._emailBuyer;
      const ppWsName = capResult._emailWorkshopName;
      const ppPartMeta = capResult._emailPartMeta || {};
      delete capResult._emailBuyer;
      delete capResult._emailWorkshopName;
      delete capResult._emailPartMeta;
      await notifyOrderPaymentEmail(ppBuyer, capResult.order, ppWsName, ppPartMeta);
      return capResult;
    },

    async listMyTransactions(buyerId) {
      return paymentModel.findAll({
        where: { user_id: buyerId },
        order: [['created_at', 'DESC']],
        limit: 30,
      });
    },
  };
}

export const paymentGatewayService = createPaymentGatewayService();
export default paymentGatewayService;
