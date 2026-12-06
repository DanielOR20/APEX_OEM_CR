import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { app } from '../app.js';
import { sequelize } from '../models/index.js';
import { createWorkshopService } from '../services/workshopService.js';
import { createAdminModerationService } from '../services/adminModerationService.js';
import { createAuditService } from '../services/auditService.js';
import workshopLoyaltyRoutes from '../routes/workshopLoyaltyRoutes.js';
import workshopRoutes from '../routes/workshopRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';
import auditRoutes from '../routes/auditRoutes.js';

function signToken(id, role) {
  return jwt.sign(
    { id, email: `${role}@apexcr.com`, role, status: USER_STATUSES.ACTIVO },
    env.jwt.secret,
    { expiresIn: '1h' }
  );
}

describe('Portales Taller, Administración y Auditoría Solo Lectura', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('routes expose /workshop/offers, /workshop/quotes, /admin/offers/:id/moderate, /admin/users/:id/trust, and /audit/integrity', () => {
    const hasWsPostOffer = workshopLoyaltyRoutes.stack.some(
      (l) => l.route?.path === '/offers' && l.route?.methods?.post
    );
    const hasWsPatchOffer = workshopLoyaltyRoutes.stack.some(
      (l) => l.route?.path === '/offers/:id' && l.route?.methods?.patch
    );
    const hasWsPostQuote = workshopLoyaltyRoutes.stack.some(
      (l) => l.route?.path === '/quotes' && l.route?.methods?.post
    );
    const hasWsMePatchInv = workshopRoutes.stack.some(
      (l) => l.route?.path === '/me/inventory/:id' && l.route?.methods?.patch
    );
    const hasAdminOfferModerate = adminRoutes.stack.some(
      (l) => l.route?.path === '/offers/:id/moderate' && l.route?.methods?.patch
    );
    const hasAdminUserTrust = adminRoutes.stack.some(
      (l) => l.route?.path === '/users/:id/trust' && l.route?.methods?.patch
    );
    const hasAuditIntegrity = auditRoutes.stack.some(
      (l) => l.route?.path === '/integrity' && l.route?.methods?.get
    );

    expect(hasWsPostOffer).toBe(true);
    expect(hasWsPatchOffer).toBe(true);
    expect(hasWsPostQuote).toBe(true);
    expect(hasWsMePatchInv).toBe(true);
    expect(hasAdminOfferModerate).toBe(true);
    expect(hasAdminUserTrust).toBe(true);
    expect(hasAuditIntegrity).toBe(true);
  });

  test('Workshop service calculates monthly metrics USD/CRC, updates offer price/stock with ownership & anomaly guard, and submits quotes', async () => {
    const now = new Date();
    const auditLogs = [];
    const offers = [
      {
        id: 101,
        workshop_id: 10,
        oem_part_id: 50,
        price_usd: 40,
        price_crc: 20400,
        stock_qty: 5,
        delivery_days: 1,
        warranty_days: 60,
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: { id: 50, oem_code: '5TJ-11631-00', reference_usd: 42 },
      },
      {
        id: 102,
        workshop_id: 99,
        oem_part_id: 51,
        price_usd: 30,
        stock_qty: 2,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: { id: 51, reference_usd: 30 },
      },
    ];
    const quotes = [
      { id: 1, workshop_id: 10, request_id: 200, status: QUOTE_STATUSES.ENVIADA },
    ];

    const workshopSvc = createWorkshopService({
      operationsRepo: {
        async findWorkshopByUserId(uid) {
          if (Number(uid) === 20) {
            return {
              id: 10,
              user_id: 20,
              business_name: 'MotoASAP Performance CR',
              approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
              agreement_status: 'active',
              agreement_code: 'APEX-CONV-010',
              commission_rate: 8,
              loyalty_reimbursement_crc: 25000,
              participates_in_loyalty: true,
            };
          }
          return null;
        },
        async listInventoryByWorkshop() {
          return offers.filter((o) => o.workshop_id === 10);
        },
        async listOpenPartRequests() {
          return [{ id: 201, status: PART_REQUEST_STATUSES.ABIERTA, part_name: 'Kit Pistón' }];
        },
        async listOrdersByWorkshop() {
          return [
            {
              id: 1,
              order_code: 'APEX-2026-001',
              status: ORDER_STATUSES.CONFIRMADA,
              total_usd: 100,
              total_crc: 51000,
              created_at: now,
            },
            {
              id: 2,
              order_code: 'APEX-2026-002',
              status: ORDER_STATUSES.ENTREGADA,
              total_usd: 50,
              total_crc: 25500,
              created_at: now,
            },
          ];
        },
        async listQuotesByWorkshop() {
          return quotes;
        },
        async listWorkshopLoyaltyVouchers() {
          return [
            { id: 1, voucher_code: 'APEX-MANT-01', voucher_status: 'validated', settlement_amount_crc: 25000 },
            { id: 2, voucher_code: 'APEX-MANT-02', voucher_status: 'settled', settlement_amount_crc: 25000 },
          ];
        },
        async findInventoryItemById(id) {
          return offers.find((o) => o.id === Number(id)) || null;
        },
        async updateInventoryItem(id, updates) {
          const idx = offers.findIndex((o) => o.id === Number(id));
          offers[idx] = { ...offers[idx], ...updates };
          return offers[idx];
        },
        async findPartRequestById(id) {
          return id === 201
            ? { id: 201, status: PART_REQUEST_STATUSES.ABIERTA, requested_oem_code: '1DX-11631-00' }
            : null;
        },
        async createWorkshopQuote(data) {
          const created = { id: quotes.length + 1, ...data, status: QUOTE_STATUSES.ENVIADA };
          quotes.push(created);
          return created;
        },
      },
      catalogRepo: {},
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
        },
      },
      rateService: {
        async convertUsdToCrc(usd) {
          return { amount_crc: Number(usd) * 510 };
        },
      },
      runInTransaction: async (cb) => cb({ id: 'tx-ws' }),
    });

    const dashboard = await workshopSvc.getWorkshopDashboard(20);
    expect(dashboard.metrics.monthly_sales_usd).toBe(150);
    expect(dashboard.metrics.monthly_sales_crc).toBe(76500);
    expect(dashboard.metrics.pending_dispatch_count).toBe(1);
    expect(dashboard.metrics.open_quotes_count).toBe(1);
    expect(dashboard.metrics.pending_reimbursement_crc).toBe(25000);
    expect(dashboard.metrics.settled_reimbursement_crc).toBe(25000);

    // Ownership guard blocks editing another workshop's offer
    await expect(
      workshopSvc.updateInventoryOffer(20, 102, { stock_qty: 8 })
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    // Reasonable update keeps approved status
    const updatedNormal = await workshopSvc.updateInventoryOffer(20, 101, {
      price_usd: 44,
      stock_qty: 9,
      delivery_days: 2,
    });
    expect(updatedNormal.price_usd).toBe(44);
    expect(updatedNormal.price_crc).toBe(22440);
    expect(updatedNormal.stock_qty).toBe(9);
    expect(updatedNormal.moderation_status).toBe(MODERATION_STATUSES.APROBADO_PRODUCCION);

    // Price outlier (>40% deviation vs reference_usd 42) moves offer back to moderation queue
    const updatedAnomaly = await workshopSvc.updateInventoryOffer(20, 101, {
      price_usd: 95,
    });
    expect(updatedAnomaly.moderation_status).toBe(MODERATION_STATUSES.PENDIENTE_APROBACION);

    // Submit quote from body request_id
    const newQuote = await workshopSvc.submitQuote(20, undefined, {
      request_id: 201,
      oem_code_reference: '1DX-11631-00',
      availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
      price_usd: 118,
      delivery_days: 2,
      warranty_days: 60,
      originality_declared: true,
    });
    expect(newQuote.request_id).toBe(201);
    expect(auditLogs.some((a) => a.action === 'WORKSHOP_OFFER_UPDATED')).toBe(true);
    expect(auditLogs.some((a) => a.action === 'WORKSHOP_QUOTE_SUBMITTED')).toBe(true);
  });

  test('Admin service flags price deviations & duplicates, verifies Cliente de Confianza manually, and settles agreements/vouchers', async () => {
    const auditLogs = [];
    const buyer = {
      id: 7,
      full_name: 'Piloto Verificado',
      email: 'piloto@apexcr.com',
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
      is_trusted_customer: false,
    };
    const vouchers = [
      {
        id: 12,
        voucher_code: 'APEX-MANT-XYZ9',
        workshop_id: 10,
        voucher_status: 'validated',
        settlement_amount_crc: 25000,
      },
    ];

    const adminSvc = createAdminModerationService({
      operationsRepo: {
        async listPendingInventory() {
          return [
            {
              id: 301,
              workshop_id: 10,
              oem_part_id: 50,
              price_usd: 90,
              moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
              oemPart: { id: 50, oem_code: '5TJ-11631-00', reference_usd: 50 },
              workshop: { id: 10, business_name: 'MotoASAP' },
            },
          ];
        },
        async findOffersSummaryByOemPartIds() {
          return [
            { id: 301, workshop_id: 10, oem_part_id: 50, moderation_status: 'pendiente_aprobacion' },
            { id: 302, workshop_id: 10, oem_part_id: 50, moderation_status: 'aprobado_produccion' },
          ];
        },
        async findUserByIdSafe(id) {
          return Number(id) === 7 ? { ...buyer } : null;
        },
        async updateUserRoleAndStatus(id, data) {
          if (Number(id) !== 7) return null;
          Object.assign(buyer, data);
          return buyer;
        },
        async findLoyaltyVoucherById(id) {
          return vouchers.find((v) => v.id === Number(id)) || null;
        },
        async settleLoyaltyVoucher(id, updates) {
          Object.assign(vouchers[0], updates);
          return vouchers[0];
        },
      },
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
        },
      },
      rateService: { async getCurrentRate() { return { sell_rate: 510 }; } },
      runInTransaction: async (cb) => cb({ id: 'tx-admin' }),
    });

    const pending = await adminSvc.getPendingInventory();
    expect(pending[0].price_deviation_pct).toBe(80);
    expect(pending[0].is_price_anomaly).toBe(true);
    expect(pending[0].duplicate_offers_count).toBe(1);
    expect(pending[0].same_workshop_duplicates).toBe(1);

    const trustedUser = await adminSvc.updateUserRoleAndStatus(1, 7, {
      is_trusted_customer: true,
      trust_note: 'Verificación presencial comprobada',
    });
    expect(trustedUser.is_trusted_customer).toBe(true);
    expect(auditLogs.some((a) => a.action === 'ADMIN_USER_TRUST_UPDATED')).toBe(true);

    const settled = await adminSvc.settleLoyaltyVoucher(1, 12, {
      settlement_amount_crc: 25000,
    });
    expect(settled.voucher_status).toBe('settled');
    expect(auditLogs.some((a) => a.action === 'ADMIN_LOYALTY_VOUCHER_SETTLED')).toBe(true);
  });

  test('Auditor integrity endpoint enforces strict RBAC over HTTP (401/403 for non-auditors) and service returns sanitized snapshot', async () => {
    const unauth = await request(app).get('/api/v1/audit/integrity');
    expect(unauth.status).toBe(401);

    const buyerForbidden = await request(app)
      .get('/api/v1/audit/integrity')
      .set('Authorization', `Bearer ${signToken(10, USER_ROLES.COMPRADOR)}`);
    expect(buyerForbidden.status).toBe(403);

    const workshopForbidden = await request(app)
      .get('/api/v1/audit/integrity')
      .set('Authorization', `Bearer ${signToken(11, USER_ROLES.COLABORADOR)}`);
    expect(workshopForbidden.status).toBe(403);

    const auditSvc = createAuditService({
      auditRepo: {
        async getIntegritySnapshot() {
          return {
            read_only: true,
            summary: {
              payment_transactions_count: 1,
              telemetry_verified_count: 4,
              telemetry_flagged_count: 1,
              loyalty_records_count: 1,
              sanitized_ai_logs_count: 1,
            },
            payment_transactions: [{ id: 1, method: 'card', status: 'paid' }],
            telemetry_anomalies: [{ id: 8, status: 'flagged_anomaly' }],
            loyalty_redemptions: [{ id: 2, voucher_code: 'APEX-MANT-01', voucher_status: 'settled' }],
            sanitized_ai_logs: [{ id: 5, agent_name: 'Moderación', output_summary: 'OK [correo-protegido]' }],
          };
        },
      },
    });

    const snap = await auditSvc.getSystemIntegritySnapshot();
    expect(snap.read_only).toBe(true);
    expect(snap.payment_transactions).toHaveLength(1);
    expect(snap.telemetry_anomalies[0].status).toBe('flagged_anomaly');
    expect(snap.loyalty_redemptions[0].voucher_code).toBe('APEX-MANT-01');
    expect(snap.sanitized_ai_logs[0].sanitized_input).toBeUndefined();

    const piiAuditSvc = createAuditService({
      auditRepo: {
        async listAuditLogs() {
          return {
            items: [
              {
                id: 99,
                action: 'USER_REGISTERED_GOOGLE',
                actor_role: 'comprador',
                entity_type: 'User',
                entity_id: '5',
                created_at: new Date(),
                actor: { id: 5, full_name: 'Ana', email: 'ana.rider@gmail.com', role: 'comprador' },
                details: {
                  email: 'ana.rider@gmail.com',
                  phone: '+506 8899-1122',
                  exact_address: 'Casa #4 frente al parque',
                },
              },
            ],
            total: 1,
            page: 1,
            limit: 50,
          };
        },
        async exportAuditLogs() {
          return [
            {
              id: 99,
              created_at: new Date(),
              actor_id: 5,
              actor_role: 'comprador',
              action: 'USER_REGISTERED_GOOGLE',
              entity_type: 'User',
              entity_id: '5',
              details: { email: 'ana.rider@gmail.com', phone: '+506 8899-1122' },
            },
          ];
        },
      },
    });

    const redactedLogs = await piiAuditSvc.getAuditLogs();
    expect(redactedLogs.items[0].actor.email).toBe('an***@gmail.com');
    expect(redactedLogs.items[0].details.email).toBe('an***@gmail.com');
    expect(redactedLogs.items[0].details.phone).toBe('[PII_PROTEGIDO]');
    expect(redactedLogs.items[0].details.exact_address).toBe('[PII_PROTEGIDO]');

    const exported = await piiAuditSvc.exportAuditLogsCsv();
    expect(exported.csvContent).not.toContain('ana.rider@gmail.com');
    expect(exported.csvContent).not.toContain('8899-1122');
  });
});
