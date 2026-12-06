import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import {
  ACQUISITION_MODES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { app } from '../app.js';
import { models, sequelize } from '../models/index.js';
import { createPaymentGatewayService } from '../services/paymentGatewayService.js';
import { createOrderAndLogisticsService } from '../services/orderAndLogisticsService.js';
import { createOrderService, orderService } from '../services/orderService.js';
import { createLoyaltyService } from '../services/loyaltyService.js';
import * as migOrderItemsTracking from '../migrations/202612040004-add-order-items-and-tracking-columns.js';
import paymentRoutes from '../routes/paymentRoutes.js';
import orderRoutes from '../routes/orderRoutes.js';

function wrapRecord(rec) {
  return Object.assign(rec, {
    toJSON() {
      const out = {};
      for (const [k, v] of Object.entries(this)) {
        if (typeof v !== 'function') out[k] = v;
      }
      return out;
    },
    async update(patch = {}) {
      Object.assign(rec, patch, { updated_at: new Date() });
      return rec;
    },
    async reload() {
      return rec;
    },
  });
}

describe('Flujo Completo Checkout Multi-Método, OrderItem y Confirmación de Entrega', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('Sequelize schema and migration define OrderItem, Order tracking columns, and routes expose /payments/card/charge and /orders/:id/confirm-delivery', () => {
    expect(models.OrderItem).toBeDefined();
    expect(models.Order.rawAttributes.tracking_number).toBeDefined();
    expect(models.Order.rawAttributes.carrier_name).toBeDefined();
    expect(models.Order.rawAttributes.delivered_at).toBeDefined();
    expect(models.Order.rawAttributes.delivery_confirmed_by_buyer).toBeDefined();
    expect(models.OrderTrackingEvent.rawAttributes.status).toBeDefined();
    expect(models.OrderTrackingEvent.rawAttributes.title).toBeDefined();
    expect(typeof migOrderItemsTracking.up).toBe('function');

    const hasCardChargeRoute = paymentRoutes.stack.some(
      (layer) => layer.route?.path === '/card/charge' && layer.route?.methods?.post
    );
    expect(hasCardChargeRoute).toBe(true);

    const hasConfirmDeliveryRoute = orderRoutes.stack.some(
      (layer) => layer.route?.path === '/:id/confirm-delivery' && layer.route?.methods?.post
    );
    expect(hasConfirmDeliveryRoute).toBe(true);
  });

  test('processPayment atomically deducts stock, creates Order + OrderItem + PaymentTransaction + confirmed tracking event, and fires Gmail receipt', async () => {
    const users = [
      wrapRecord({
        id: 1,
        full_name: 'Daniel Rojas Quesada',
        email: 'daniel@apexcr.com',
        phone: '+506 8845-2210',
        phone_verified: true,
        province: 'San José',
        canton: 'Curridabat',
        district: 'Curridabat',
        exact_address: '200m este de Plaza del Sol',
        completed_orders_count: 2,
        is_trusted_customer: false,
        role: USER_ROLES.COMPRADOR,
      }),
    ];

    const workshops = [
      wrapRecord({
        id: 10,
        user_id: 20,
        business_name: 'MotoASAP Performance CR',
        legal_id: '3-101-845920',
        province: 'San José',
        canton: 'Curridabat',
        approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        agreement_status: 'active',
        participates_in_loyalty: true,
      }),
    ];

    const inventory = [
      wrapRecord({
        id: 50,
        workshop_id: 10,
        oem_part_id: 77,
        price_usd: 45.0,
        price_crc: 23076.0,
        stock_qty: 2,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: {
          id: 77,
          name: 'Kit Pistón Forjado Std',
          oem_code: 'B2W-11631-00',
        },
      }),
    ];

    const orders = [
      wrapRecord({ id: 901, buyer_id: 1, total_usd: 50, status: ORDER_STATUSES.ENTREGADA }),
      wrapRecord({ id: 902, buyer_id: 1, total_usd: 50, status: ORDER_STATUSES.ENTREGADA }),
    ];
    const orderItems = [];
    const trackingEvents = [];
    const paymentTxs = [];
    const loyaltyAccounts = [];
    const loyaltyLogs = [];
    const sentEmails = [];

    const orderModelMock = {
      async create(payload) {
        const rec = wrapRecord({ id: orders.length + 1, ...payload });
        orders.push(rec);
        return rec;
      },
      async findByPk(id) {
        return orders.find((o) => o.id === Number(id)) || null;
      },
      async findAll({ where } = {}) {
        return orders.filter((o) => (!where?.buyer_id || o.buyer_id === where.buyer_id));
      },
    };

    const orderItemModelMock = {
      async create(payload) {
        const rec = wrapRecord({ id: orderItems.length + 1, ...payload });
        orderItems.push(rec);
        return rec;
      },
    };

    const trackingModelMock = {
      async create(payload) {
        const rec = wrapRecord({ id: trackingEvents.length + 1, ...payload });
        trackingEvents.push(rec);
        return rec;
      },
    };

    const paymentModelMock = {
      async findOne({ where } = {}) {
        return paymentTxs.find((t) =>
          (where?.idempotency_key ? t.idempotency_key === where.idempotency_key : true) &&
          (where?.provider_reference ? t.provider_reference === where.provider_reference : true)
        ) || null;
      },
      async findAll({ where } = {}) {
        return paymentTxs.filter((t) => (!where?.user_id || t.user_id === where.user_id) && (!where?.status || t.status === where.status));
      },
      async create(payload) {
        const rec = wrapRecord({ id: paymentTxs.length + 1, ...payload });
        paymentTxs.push(rec);
        return rec;
      },
    };

    const loyaltySvc = createLoyaltyService({
      accountModel: {
        async findAll() {
          return loyaltyAccounts;
        },
        async findOrCreate({ where, defaults }) {
          let found = loyaltyAccounts.find(
            (a) => a.user_id === where.user_id && a.motorcycle_id === where.motorcycle_id
          );
          if (!found) {
            found = wrapRecord({ id: loyaltyAccounts.length + 1, ...defaults });
            loyaltyAccounts.push(found);
          }
          return [found, false];
        },
      },
      logModel: {
        async findOne({ where } = {}) {
          return loyaltyLogs.find(
            (l) => l.user_id === where?.user_id && l.order_id === where?.order_id
          ) || null;
        },
        async findAll() {
          return loyaltyLogs;
        },
        async create(payload) {
          const rec = wrapRecord({ id: loyaltyLogs.length + 1, ...payload });
          loyaltyLogs.push(rec);
          return rec;
        },
      },
      workshopModel: {
        async findAll() { return workshops; },
        async findByPk(id) { return workshops.find((w) => w.id === Number(id)) || null; },
      },
      userModel: {
        async findByPk(id) { return users.find((u) => u.id === Number(id)) || null; },
      },
      orderModel: orderModelMock,
      paymentModel: paymentModelMock,
      auditModel: { async create() {} },
      runInTransaction: async (cb) => cb({ id: 'tx-loy' }),
    });

    const paymentSvc = createPaymentGatewayService({
      orderModel: orderModelMock,
      orderItemModel: orderItemModelMock,
      trackingModel: trackingModelMock,
      paymentModel: paymentModelMock,
      userModel: { async findByPk(id) { return users.find((u) => u.id === Number(id)) || null; } },
      workshopModel: { async findByPk(id) { return workshops.find((w) => w.id === Number(id)) || null; } },
      inventoryModel: { async findByPk(id) { return inventory.find((i) => i.id === Number(id)) || null; } },
      quoteModel: null,
      auditModel: { async create() {} },
      pricingSvc: {
        async calculateComparativePricing({ part_price_usd }) {
          return {
            exchange_rate_used: 512.8,
            modality_a: {
              part_price_usd,
              freight_usd: 0,
              customs_usd: 0,
              delivery_usd: 8,
              total_usd: part_price_usd + 8,
              total_crc: Math.round((part_price_usd + 8) * 512.8 * 100) / 100,
            },
            modality_b: {
              part_price_usd,
              freight_usd: 28,
              customs_usd: 15,
              delivery_usd: 8,
              total_usd: part_price_usd + 51,
              total_crc: Math.round((part_price_usd + 51) * 512.8 * 100) / 100,
            },
          };
        },
      },
      loyaltySvc,
      emailClient: {
        async sendEmail(msg) {
          sentEmails.push(msg);
          return { ok: true, provider: 'mock' };
        },
      },
      runInTransaction: async (cb) => cb({ id: 'tx-pay', LOCK: { UPDATE: 'UPDATE' } }),
    });

    // Overselling fails atomically before modifying stock or creating order
    await expect(
      paymentSvc.processPayment(1, {
        workshop_id: 10,
        inventory_item_id: 50,
        quantity: 5,
        acquisition_mode: ACQUISITION_MODES.LOGISTICA_INTEGRAL,
        payment_method: 'card',
        idempotency_key: 'overstock-key-01',
        card: { card_number: '4111111111111111', card_holder: 'Daniel Rojas', expiry: '12/29', cvv: '123' },
      })
    ).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_STOCK' });
    expect(inventory[0].stock_qty).toBe(2);
    expect(orders).toHaveLength(2);

    // Valid card charge deducts 1 stock, persists Order + OrderItem + Tracking + Email
    const chargeRes = await paymentSvc.processPayment(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      quantity: 1,
      acquisition_mode: ACQUISITION_MODES.LOGISTICA_INTEGRAL,
      payment_method: 'card',
      idempotency_key: 'card-charge-ok-01',
      card: { card_number: '4111111111111111', card_holder: 'Daniel Rojas', expiry: '12/29', cvv: '123' },
    });

    expect(chargeRes.order.status).toBe(ORDER_STATUSES.CONFIRMADA);
    expect(inventory[0].stock_qty).toBe(1);
    expect(orderItems).toHaveLength(1);
    expect(orderItems[0]).toMatchObject({
      order_id: chargeRes.order.id,
      oem_code: 'B2W-11631-00',
      quantity: 1,
    });
    expect(trackingEvents[0]).toMatchObject({
      status: 'confirmed',
      title: 'Orden confirmada y en preparación',
      location: 'Centro Logístico / Taller CR',
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe('daniel@apexcr.com');

    // Logistics service workflow: cannot confirm delivery while 'confirmada', then workshop assigns carrier & dispatches -> buyer confirms delivery -> unlocks Trusted Customer (3rd delivered order!) + credits loyalty stamp!
    const orderLogisticsSvc = createOrderAndLogisticsService({
      operationsRepo: {
        async findOrderWithTracking(id) {
          const found = orders.find((o) => o.id === Number(id));
          return found ? { ...found, workshop: workshops[0], oemPart: { id: 77, motorcycle: { id: 7 } } } : null;
        },
        async createTrackingEvent(ev) {
          const rec = wrapRecord({ id: trackingEvents.length + 1, ...ev });
          trackingEvents.push(rec);
          return rec;
        },
        async updateOrderFields(id, fields) {
          const ord = orders.find((o) => o.id === Number(id));
          return ord ? ord.update(fields) : null;
        },
        async updateOrderStatus(id, st) {
          const ord = orders.find((o) => o.id === Number(id));
          return ord ? ord.update({ status: st }) : null;
        },
      },
      auditRepo: { async logAction() {} },
      loyaltySvc,
      runInTransaction: async (cb) => cb({ id: 'tx-ord' }),
    });

    await expect(
      orderLogisticsSvc.confirmOrderDelivery(1, chargeRes.order.id)
    ).rejects.toMatchObject({ statusCode: 409, code: 'ORDER_NOT_DISPATCHED' });

    // Workshop dispatches with carrier + tracking number
    const dispatchRes = await orderLogisticsSvc.addTrackingMilestone(
      { id: 20, role: USER_ROLES.COLABORADOR },
      chargeRes.order.id,
      {
        milestone: ORDER_STATUSES.RUTA_LOCAL,
        location: 'San José, CR',
        description: 'Paquete despachado con mensajería.',
        carrier_name: 'Correos CR',
        tracking_number: 'CR-APEX-50021',
      }
    );
    expect(dispatchRes.tracking_number).toBe('CR-APEX-50021');
    expect(orders[2].carrier_name).toBe('Correos CR');
    expect(orders[2].status).toBe(ORDER_STATUSES.RUTA_LOCAL);

    // Buyer confirms delivery -> delivered + completed_orders_count = 3 -> is_trusted_customer = true + loyalty stamp credited!
    const confirmRes = await orderLogisticsSvc.confirmOrderDelivery(1, chargeRes.order.id);
    expect(confirmRes.new_status).toBe(ORDER_STATUSES.ENTREGADA);
    expect(orders[2].delivery_confirmed_by_buyer).toBe(true);
    expect(users[0].completed_orders_count).toBe(3);
    expect(users[0].is_trusted_customer).toBe(true);
    expect(confirmRes.loyalty_metrics.oil_change_count).toBe(1);
    expect(confirmRes.loyalty_metrics.stamps_completed_in_cycle).toBe(1);

    // Duplicate delivery confirmation blocked cleanly
    await expect(
      orderLogisticsSvc.confirmOrderDelivery(1, chargeRes.order.id)
    ).rejects.toMatchObject({ statusCode: 409, code: 'ORDER_ALREADY_DELIVERED' });
  });

  test('POST /api/v1/payments/card/charge enforces Luhn check and JWT authentication over HTTP', async () => {
    const unauth = await request(app).post('/api/v1/payments/card/charge').send({});
    expect(unauth.status).toBe(401);

    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const invalidCard = await request(app)
      .post('/api/v1/payments/card/charge')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        workshop_id: 1,
        inventory_item_id: 1,
        card: {
          card_number: '4111111111111112',
          card_holder: 'Daniel Rojas',
          expiry: '12/29',
          cvv: '123',
        },
      });
    expect(invalidCard.status).toBe(400);
    expect(invalidCard.body.error.code).toBe('INVALID_CARD_NUMBER');
  });

  test('orderService facade exposes atomic checkout/delivery actions and syncCustomerTrustStatus increments baseline count on order delivery', async () => {
    expect(typeof orderService.processPayment).toBe('function');
    expect(typeof orderService.confirmOrderDelivery).toBe('function');
    expect(typeof orderService.chargeCardOrder).toBe('function');
    expect(typeof orderService.createPaypalOrder).toBe('function');
    expect(typeof orderService.capturePaypalOrder).toBe('function');

    const customSvc = createOrderService();
    expect(typeof customSvc.getOrderReceipt).toBe('function');

    const buyer = wrapRecord({
      id: 77,
      phone: '+506 8800-1122',
      phone_verified: true,
      province: 'San José',
      canton: 'Escazú',
      district: 'San Rafael',
      exact_address: 'Del cruce 200m norte',
      completed_orders_count: 1,
      is_trusted_customer: false,
      role: USER_ROLES.COMPRADOR,
    });

    const singleOrder = [wrapRecord({ id: 500, buyer_id: 77, total_usd: 40, status: ORDER_STATUSES.ENTREGADA })];
    const loyaltySvc = createLoyaltyService({
      userModel: { async findByPk() { return buyer; } },
      orderModel: { async findAll() { return singleOrder; } },
      paymentModel: { async findAll() { return []; } },
      auditModel: { async create() {} },
      runInTransaction: async (cb) => cb({ id: 'tx-sync' }),
    });

    const trustRes = await loyaltySvc.syncCustomerTrustStatus(77, { orderDeliveredNow: true });
    expect(trustRes.completed_orders_count).toBe(2);
    expect(buyer.completed_orders_count).toBe(2);
    expect(buyer.is_trusted_customer).toBe(false);
  });
});
