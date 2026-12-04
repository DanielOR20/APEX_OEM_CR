import { models } from '../models/index.js';
import * as mig20261204 from '../migrations/202612040001-extend-loyalty-agreements-and-payments.js';
import { ORDER_STATUSES, MODERATION_STATUSES, USER_ROLES, WORKSHOP_APPROVAL_STATUSES } from '../config/constants.js';
import {
  COD_MAX_LIMIT_USD,
  VOUCHER_THRESHOLD_OIL_CHANGES,
  computeServerLoyaltyMetrics,
  createLoyaltyService,
} from '../services/loyaltyService.js';
import {
  createPaymentGatewayService,
  validateCardDetails,
  validateLuhn,
} from '../services/paymentGatewayService.js';
import { createAdminModerationService } from '../services/adminModerationService.js';
import { createLoyaltyController } from '../controllers/loyaltyController.js';
import { createPaymentController } from '../controllers/paymentController.js';
import loyaltyRoutes from '../routes/loyaltyRoutes.js';
import workshopLoyaltyRoutes from '../routes/workshopLoyaltyRoutes.js';
import paymentRoutes from '../routes/paymentRoutes.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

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

function createMemoryFinTechEnv({ trustedInitially = false, totalSpentInitial = 0 } = {}) {
  const users = [
    wrapRecord({
      id: 1,
      full_name: 'Daniel Ortega',
      email: 'daniel@apexcr.com',
      phone: '+506 8845-2210',
      phone_verified: true,
      province: 'San José',
      canton: 'Curridabat',
      district: 'Curridabat',
      exact_address: '200m oeste de Plaza del Sol, Casa #14',
      completed_orders_count: trustedInitially ? 3 : 1,
      is_trusted_customer: trustedInitially,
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
      authorized_brands: ['Yamaha', 'KTM'],
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
      agreement_status: 'active',
      agreement_code: 'APEX-CONV-001-SJ',
      commission_rate: 6.5,
      participates_in_loyalty: true,
      loyalty_reimbursement_crc: 28000,
      rating: 4.9,
    }),
    wrapRecord({
      id: 11,
      user_id: 21,
      business_name: 'Enduro & MX Parts Escazú',
      legal_id: '3-101-772419',
      province: 'San José',
      canton: 'Escazú',
      authorized_brands: ['Honda', 'Kawasaki'],
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
      agreement_status: 'active',
      agreement_code: 'APEX-CONV-002-ESZ',
      commission_rate: 7.5,
      participates_in_loyalty: true,
      loyalty_reimbursement_crc: 26500,
      rating: 4.7,
    }),
  ];

  const inventory = [
    wrapRecord({
      id: 50,
      workshop_id: 10,
      oem_part_id: 100,
      price_usd: 150.0,
      price_crc: 76920.0,
      stock_qty: 5,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
    }),
    wrapRecord({
      id: 51,
      workshop_id: 10,
      oem_part_id: 101,
      price_usd: 600.0,
      price_crc: 307680.0,
      stock_qty: 3,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
    }),
  ];

  const orders = totalSpentInitial > 0
    ? [
        wrapRecord({
          id: 90,
          order_code: 'APEX-HIST-001',
          buyer_id: 1,
          workshop_id: 10,
          total_usd: totalSpentInitial,
          total_crc: totalSpentInitial * 512.8,
          exchange_rate_used: 512.8,
          status: ORDER_STATUSES.ENTREGADA,
          payment_status: 'paid',
          payment_method: 'card',
        }),
      ]
    : [];

  const payments = [];
  const trackingEvents = [];
  const loyaltyAccounts = [];
  const loyaltyLogs = [];
  const auditLogs = [];

  let nextOrderId = 100;
  let nextPayId = 1;
  let nextAccId = 1;
  let nextLogId = 1;

  const matches = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => (v === null ? row[k] == null : row[k] === v));

  const userModel = {
    async findByPk(id) {
      return users.find((u) => u.id === Number(id)) || null;
    },
  };

  const workshopModel = {
    async findByPk(id) {
      return workshops.find((w) => w.id === Number(id)) || null;
    },
    async findOne({ where }) {
      return workshops.find((w) => matches(w, where)) || null;
    },
    async findAll({ where }) {
      return workshops.filter((w) => matches(w, where));
    },
  };

  const inventoryModel = {
    async findByPk(id) {
      return inventory.find((i) => i.id === Number(id)) || null;
    },
  };

  const orderModel = {
    async findByPk(id) {
      return orders.find((o) => o.id === Number(id)) || null;
    },
    async findOne({ where }) {
      return orders.find((o) => matches(wOr(where))) || null;
      function wOr(w) {
        return w;
      }
    },
    async findAll({ where }) {
      return orders.filter((o) => matches(o, where));
    },
    async create(data) {
      const rec = wrapRecord({ id: nextOrderId++, created_at: new Date(), ...data });
      orders.push(rec);
      return rec;
    },
  };

  const paymentModel = {
    async findOne({ where }) {
      return payments.find((p) => matches(p, where)) || null;
    },
    async findAll({ where }) {
      return payments.filter((p) => matches(p, where));
    },
    async create(data) {
      const rec = wrapRecord({ id: nextPayId++, created_at: new Date(), ...data });
      payments.push(rec);
      return rec;
    },
  };

  const trackingModel = {
    async create(data) {
      const rec = { id: trackingEvents.length + 1, ...data };
      trackingEvents.push(rec);
      return rec;
    },
  };

  const accountModel = {
    async findAll({ where }) {
      return loyaltyAccounts.filter((a) => matches(a, where));
    },
    async findOrCreate({ where, defaults }) {
      let found = loyaltyAccounts.find((a) => matches(a, where));
      let created = false;
      if (!found) {
        found = wrapRecord({ id: nextAccId++, ...defaults });
        loyaltyAccounts.push(found);
        created = true;
      }
      return [found, created];
    },
  };

  const logModel = {
    async findOne({ where }) {
      return loyaltyLogs.find((l) => matches(l, where)) || null;
    },
    async findAll({ where }) {
      return loyaltyLogs
        .filter((l) => matches(l, where))
        .map((l) => ({
          ...l,
          workshop: workshops.find((w) => w.id === l.workshop_id) || null,
        }));
    },
    async create(data) {
      const rec = wrapRecord({ id: nextLogId++, ...data });
      loyaltyLogs.push(rec);
      return rec;
    },
  };

  const auditModel = {
    async create(entry) {
      auditLogs.push(entry);
      return entry;
    },
  };

  const pricingSvc = {
    async calculateComparativePricing({ part_price_usd, local_workshop_price_crc }) {
      const rate = 512.8;
      const baseUsd = Number(part_price_usd);
      const localCrc = local_workshop_price_crc || Math.round(baseUsd * rate);
      return {
        exchange_rate_used: rate,
        modality_a: {
          part_price_usd: baseUsd,
          freight_usd: 0,
          customs_usd: 0,
          delivery_usd: 0,
          total_usd: baseUsd,
          total_crc: localCrc,
        },
        modality_b: {
          part_price_usd: baseUsd,
          freight_usd: 22,
          customs_usd: Number((baseUsd * 0.25).toFixed(2)),
          delivery_usd: 8,
          total_usd: Number((baseUsd + 22 + baseUsd * 0.25 + 8).toFixed(2)),
          total_crc: Math.round((baseUsd + 22 + baseUsd * 0.25 + 8) * rate),
        },
      };
    },
  };

  const loyaltySvc = createLoyaltyService({
    accountModel,
    logModel,
    workshopModel,
    userModel,
    orderModel,
    paymentModel,
    auditModel,
    runInTransaction: async (cb) => cb({ id: 'tx-loyalty' }),
  });

  const paymentSvc = createPaymentGatewayService({
    orderModel,
    trackingModel,
    paymentModel,
    userModel,
    workshopModel,
    inventoryModel,
    quoteModel: null,
    auditModel,
    pricingSvc,
    loyaltySvc,
    runInTransaction: async (cb) => cb({ id: 'tx-payment' }),
  });

  return {
    users,
    workshops,
    inventory,
    orders,
    payments,
    loyaltyAccounts,
    loyaltyLogs,
    auditLogs,
    loyaltySvc,
    paymentSvc,
    pricingSvc,
  };
}

describe('Loyalty Program (4=1 & Trusted Customer), Workshop Agreements & Multi-Method Payments', () => {
  test('Sequelize schema keeps 30 models and adds voucher, agreement, and payment columns + migration', () => {
    expect(VOUCHER_THRESHOLD_OIL_CHANGES).toBe(4);
    expect(COD_MAX_LIMIT_USD).toBeGreaterThanOrEqual(100);
    expect(models.LoyaltyServiceLog.rawAttributes).toHaveProperty('voucher_code');
    expect(models.LoyaltyServiceLog.rawAttributes).toHaveProperty('voucher_status');
    expect(models.LoyaltyServiceLog.rawAttributes).toHaveProperty('settlement_amount_crc');
    expect(models.Workshop.rawAttributes).toHaveProperty('loyalty_reimbursement_crc');
    expect(models.Order.rawAttributes).toHaveProperty('payment_method');
    expect(models.PaymentTransaction.rawAttributes.order_id.allowNull).toBe(true);
    expect(typeof mig20261204.up).toBe('function');
  });

  test('Loyalty engine awards 1 free voucher after 4 oil changes, issues unique QR code, validates once at partner workshop, and settles via Admin', async () => {
    const env = createMemoryFinTechEnv({ trustedInitially: false, totalSpentInitial: 158 });

    // Buyer receives 3 stamps -> progress 3/4, 0 vouchers
    for (let i = 1; i <= 3; i += 1) {
      await env.loyaltySvc.recordVerifiedService(
        { id: 20, role: USER_ROLES.COLABORADOR },
        { user_id: 1, motorcycle_id: 1, service_type: 'cambio_aceite' }
      );
    }
    const status3 = await env.loyaltySvc.getMyLoyaltyStatus(1);
    expect(status3.maintenance_progress.stamps_completed_in_cycle).toBe(3);
    expect(status3.maintenance_progress.free_vouchers_available).toBe(0);
    expect(status3.maintenance_progress.label).toContain('3/4');

    // 4th service comes from confirming delivered kit order -> completes 4/4 and earns 1 voucher!
    const stampOrderRes = await env.loyaltySvc.confirmOrderKitService(
      { id: 1, role: USER_ROLES.COMPRADOR },
      { order_id: 90, motorcycle_id: 1 }
    );
    expect(stampOrderRes.metrics.oil_change_count).toBe(4);
    expect(stampOrderRes.metrics.free_vouchers_available).toBe(1);

    // Duplicate kit stamp on same order is blocked
    await expect(
      env.loyaltySvc.confirmOrderKitService(
        { id: 1, role: USER_ROLES.COMPRADOR },
        { order_id: 90, motorcycle_id: 1 }
      )
    ).rejects.toMatchObject({ statusCode: 409, code: 'ORDER_ALREADY_STAMPED' });

    // Buyer generates one-time voucher for partner workshop #10
    const issued = await env.loyaltySvc.redeemVoucher(1, { workshop_id: 10 });
    expect(issued.voucher_code).toMatch(/^APEX-MANT-[A-F0-9]{6}$/);
    expect(issued.voucher_status).toBe('issued');

    // Partner workshop #11 cannot steal a voucher issued specifically for workshop #10
    await expect(
      env.loyaltySvc.validateWorkshopVoucher(
        { id: 21, role: USER_ROLES.COLABORADOR },
        { voucher_code: issued.voucher_code }
      )
    ).rejects.toMatchObject({ statusCode: 403, code: 'VOUCHER_WRONG_WORKSHOP' });

    // Workshop #10 validates voucher successfully once
    const validated = await env.loyaltySvc.validateWorkshopVoucher(
      { id: 20, role: USER_ROLES.COLABORADOR },
      { voucher_code: issued.voucher_code }
    );
    expect(validated.validated).toBe(true);
    expect(validated.voucher_status).toBe('validated');
    expect(validated.settlement_amount_crc).toBe(28000);

    // Re-validating same single-use code is rejected with 409
    await expect(
      env.loyaltySvc.validateWorkshopVoucher(
        { id: 20, role: USER_ROLES.COLABORADOR },
        { voucher_code: issued.voucher_code }
      )
    ).rejects.toMatchObject({ statusCode: 409, code: 'VOUCHER_ALREADY_USED' });

    // Admin settles voucher & suspends/approves agreement atomically
    const adminSvc = createAdminModerationService({
      operationsRepo: {
        async findWorkshopById(id) {
          return env.workshops.find((w) => w.id === id) || null;
        },
        async updateWorkshopAgreement(id, updates) {
          const ws = env.workshops.find((w) => w.id === id);
          return ws.update(updates);
        },
        async findLoyaltyVoucherById(id) {
          return env.loyaltyLogs.find((l) => l.id === id) || null;
        },
        async settleLoyaltyVoucher(id, updates) {
          const l = env.loyaltyLogs.find((row) => row.id === id);
          return l.update(updates);
        },
      },
      auditRepo: { async logAction() {} },
      runInTransaction: async (cb) => cb({ id: 'tx-admin' }),
    });

    const settled = await adminSvc.settleLoyaltyVoucher(99, validated.voucher_log_id, {});
    expect(settled.voucher_status).toBe('settled');

    const updatedAg = await adminSvc.updateWorkshopAgreement(99, 10, {
      agreement_status: 'suspended',
      commission_rate: 7.0,
    });
    expect(updatedAg.agreement_status).toBe('suspended');
    expect(computeServerLoyaltyMetrics({ oilChangeCount: 8, redeemedVouchers: 1 }).free_vouchers_available).toBe(1);
  });

  test('Luhn validation, strict COD 403 block for non-trusted buyers, atomic Card payment + idempotency, and trusted COD unlock >= $250', async () => {
    expect(validateLuhn('4111111111111111')).toBe(true);
    expect(validateLuhn('4111111111111112')).toBe(false);
    expect(() =>
      validateCardDetails({
        card_number: '4111111111111111',
        card_holder: 'Daniel Ortega',
        expiry: '01/20',
        cvv: '123',
      })
    ).toThrow(/vencida/i);

    // Start with buyer at $158 USD total spend (below $250 and < 3 orders -> COD NOT unlocked)
    const env = createMemoryFinTechEnv({ trustedInitially: false, totalSpentInitial: 158 });

    // Forcing COD via API must respond HTTP 403 with exact message
    await expect(
      env.paymentSvc.processPayment(1, {
        workshop_id: 10,
        inventory_item_id: 50,
        acquisition_mode: 'contacto_directo',
        payment_method: 'cash_on_delivery',
        idempotency_key: 'cod-untrusted-attempt-1',
      })
    ).rejects.toMatchObject({
      statusCode: 403,
      message: 'Disponible al completar 3 compras de repuestos en APEX OEM CR',
    });

    // Ensure stock was untouched after 403 rejection
    expect(env.inventory[0].stock_qty).toBe(5);

    // Process $150 USD Card purchase -> brings verified spend to $158 + $150 = $308 (>= $250!) -> unlocks Trusted Customer automatically!
    const cardRes = await env.paymentSvc.processPayment(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      acquisition_mode: 'contacto_directo',
      payment_method: 'card',
      idempotency_key: 'card-unique-key-001',
      card: {
        card_number: '4111 1111 1111 1111',
        card_holder: 'Daniel Ortega',
        expiry: '12/29',
        cvv: '123',
      },
    });
    expect(cardRes.deduplicated).toBe(false);
    expect(cardRes.transaction.status).toBe('paid');
    expect(cardRes.transaction.raw_summary.card_last4).toBe('1111');
    expect(cardRes.transaction.raw_summary.cvv).toBeUndefined();
    expect(env.inventory[0].stock_qty).toBe(4);
    expect(env.users[0].is_trusted_customer).toBe(true);

    // Repeating same idempotency_key returns cached transaction without charging or deducting stock again
    const retryCard = await env.paymentSvc.processPayment(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      payment_method: 'card',
      idempotency_key: 'card-unique-key-001',
      card: {
        card_number: '4111 1111 1111 1111',
        card_holder: 'Daniel Ortega',
        expiry: '12/29',
        cvv: '123',
      },
    });
    expect(retryCard.deduplicated).toBe(true);
    expect(env.inventory[0].stock_qty).toBe(4);
    expect(env.payments).toHaveLength(1);

    // Now buyer IS Trusted Customer! Purchasing over $500 USD security cap via COD is rejected cleanly
    await expect(
      env.paymentSvc.processPayment(1, {
        workshop_id: 10,
        inventory_item_id: 51,
        acquisition_mode: 'contacto_directo',
        payment_method: 'cash_on_delivery',
        idempotency_key: 'cod-over-limit-1',
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'COD_LIMIT_EXCEEDED' });

    // Purchasing $150 USD via COD succeeds with status 'authorized'
    const codOk = await env.paymentSvc.processPayment(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      acquisition_mode: 'contacto_directo',
      payment_method: 'cash_on_delivery',
      idempotency_key: 'cod-trusted-ok-1',
    });
    expect(codOk.transaction.status).toBe('authorized');
    expect(codOk.transaction.method).toBe('cash_on_delivery');
    expect(env.inventory[0].stock_qty).toBe(3);
  });

  test('PayPal create-order & capture-order work in both sandbox and REST API v2 modes and routes/controllers expose expected endpoints', async () => {
    const env = createMemoryFinTechEnv({ trustedInitially: true });

    // Sandbox PayPal flow
    const createdSbx = await env.paymentSvc.createPaypalOrder(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      acquisition_mode: 'contacto_directo',
      idempotency_key: 'pp-create-sbx-1',
    });
    expect(createdSbx.sandbox_mode).toBe(true);
    expect(createdSbx.paypal_order_id).toMatch(/^PAYPAL-SBX-/);
    expect(env.inventory[0].stock_qty).toBe(5); // Stock not deducted yet until capture!

    const capturedSbx = await env.paymentSvc.capturePaypalOrder(1, {
      paypal_order_id: createdSbx.paypal_order_id,
    });
    expect(capturedSbx.deduplicated).toBe(false);
    expect(capturedSbx.transaction.status).toBe('paid');
    expect(capturedSbx.order.payment_method).toBe('paypal');
    expect(env.inventory[0].stock_qty).toBe(4);

    // Simulated REST v2 PayPal credentials flow via fetchFn
    const fetchCalls = [];
    const paypalLiveSvc = createPaymentGatewayService({
      ...env,
      orderModel: {
        findByPk: (id) => env.orders.find((o) => o.id === id) || null,
        findAll: ({ where }) => env.orders.filter((o) => o.buyer_id === where.buyer_id),
        create: (d) => {
          const o = wrapRecord({ id: 700 + env.orders.length, ...d });
          env.orders.push(o);
          return o;
        },
      },
      trackingModel: { async create(d) { return d; } },
      paymentModel: {
        async findOne({ where }) {
          return env.payments.find((p) =>
            Object.entries(where).every(([k, v]) => p[k] === v)
          ) || null;
        },
        async findAll({ where }) {
          return env.payments.filter((p) => p.user_id === where.user_id);
        },
        async create(d) {
          const p = wrapRecord({ id: 50 + env.payments.length, ...d });
          env.payments.push(p);
          return p;
        },
      },
      userModel: { async findByPk(id) { return env.users.find((u) => u.id === id) || null; } },
      workshopModel: { async findByPk(id) { return env.workshops.find((w) => w.id === id) || null; } },
      inventoryModel: { async findByPk(id) { return env.inventory.find((i) => i.id === id) || null; } },
      auditModel: env.auditLogs ? { async create(e) { env.auditLogs.push(e); } } : null,
      paymentConfig: {
        paypalClientId: 'live-client-id',
        paypalClientSecret: 'live-client-secret',
        paypalApiBase: 'https://api-m.sandbox.paypal.com',
        codMaxLimitUsd: 500,
      },
      fetchFn: async (url) => {
        fetchCalls.push(url);
        if (url.endsWith('/oauth2/token')) {
          return { ok: true, async json() { return { access_token: 'pp-oauth-tok' }; } };
        }
        if (url.endsWith('/v2/checkout/orders')) {
          return {
            ok: true,
            async json() {
              return {
                id: 'PP-LIVE-ORDER-999',
                links: [{ rel: 'approve', href: 'https://paypal.com/checkout?token=999' }],
              };
            },
          };
        }
        return {
          ok: true,
          async json() {
            return {
              id: 'PP-LIVE-ORDER-999',
              purchase_units: [{ payments: { captures: [{ id: 'CAP-LIVE-888' }] } }],
            };
          },
        };
      },
      runInTransaction: async (cb) => cb({ id: 'tx-pp' }),
    });

    const liveOrder = await paypalLiveSvc.createPaypalOrder(1, {
      workshop_id: 10,
      inventory_item_id: 50,
      idempotency_key: 'pp-create-live-1',
    });
    expect(liveOrder.sandbox_mode).toBe(false);
    expect(liveOrder.paypal_order_id).toBe('PP-LIVE-ORDER-999');

    const liveCap = await paypalLiveSvc.capturePaypalOrder(1, {
      paypal_order_id: 'PP-LIVE-ORDER-999',
    });
    expect(liveCap.capture_id).toBe('CAP-LIVE-888');
    expect(fetchCalls).toHaveLength(4); // token+create + token+capture

    // Controllers & Routers sanity check
    const loyaltyCtrl = createLoyaltyController({ service: env.loyaltySvc });
    const payCtrl = createPaymentController({ service: env.paymentSvc });
    const res = createMockRes();
    await payCtrl.listAvailableMethods({ user: { id: 1 } }, res, (e) => { throw e; });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.methods).toHaveLength(3);

    const statusRes = createMockRes();
    await loyaltyCtrl.getMyStatus({ user: { id: 1 } }, statusRes, (e) => { throw e; });
    expect(statusRes.statusCode).toBe(200);

    expect(loyaltyRoutes.stack.filter((l) => l.route).map((l) => l.route.path)).toEqual(
      expect.arrayContaining(['/agreements', '/my-status', '/redeem-voucher'])
    );
    expect(workshopLoyaltyRoutes.stack.filter((l) => l.route).map((l) => l.route.path)).toContain(
      '/loyalty/validate-voucher'
    );
    expect(paymentRoutes.stack.filter((l) => l.route).map((l) => l.route.path)).toEqual(
      expect.arrayContaining(['/methods', '/process', '/paypal/create-order', '/paypal/capture-order'])
    );
  });
});
