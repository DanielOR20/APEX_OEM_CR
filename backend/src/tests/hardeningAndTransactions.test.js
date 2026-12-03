import { jest } from '@jest/globals';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import {
  ACQUISITION_MODES,
  AVAILABILITY_TYPES,
  LEGAL_POLICY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { sequelize } from '../config/database.js';

const stores = {
  users: [],
  consents: [],
  revokedTokens: new Set(),
  passwordResetTokens: [],
  workshops: [
    {
      id: 1,
      user_id: 3,
      business_name: 'MotoASAP Performance CR',
      legal_id: '3-101-845920',
      province: 'San José',
      canton: 'Curridabat',
      address: '200m este de Plaza del Sol',
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
    },
  ],
  inventory: [
    {
      id: 10,
      workshop_id: 1,
      oem_part_id: 1,
      price_usd: 158.0,
      price_crc: 81022.4,
      stock_qty: 2,
      availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
      delivery_days: 1,
      warranty_days: 60,
      moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
    },
  ],
  orders: [],
  trackingEvents: [],
  auditLogs: [],
  policies: [
    { id: 1, policy_type: LEGAL_POLICY_TYPES.PRIVACIDAD, version: 'v2.1', is_active: true },
    { id: 2, policy_type: LEGAL_POLICY_TYPES.TERMINOS, version: 'v2.0', is_active: true },
  ],
  rates: [
    {
      id: 1,
      currency: 'USD',
      buy_rate: 506.4,
      sell_rate: 512.8,
      effective_date: '2026-11-30',
      source: 'BCCR',
      status: 'seed',
      updated_at: new Date(),
    },
  ],
};

function sanitize(u) {
  if (!u) return null;
  const { password_hash: _ph, ...safe } = u;
  return safe;
}

await jest.unstable_mockModule('../repositories/userRepository.js', () => ({
  sanitizeUser: sanitize,
  userRepository: {
    async findByEmail(email, { includePassword = false } = {}) {
      const found = stores.users.find((u) => u.email === String(email).trim().toLowerCase());
      if (!found) return null;
      return includePassword ? { ...found } : sanitize(found);
    },
    async findById(id) {
      const found = stores.users.find((u) => u.id === Number(id));
      return found ? sanitize(found) : null;
    },
    async createUser(data) {
      const rec = {
        id: stores.users.length + 1,
        ...data,
        email: String(data.email).trim().toLowerCase(),
        status: data.status || USER_STATUSES.ACTIVO,
        created_at: new Date(),
      };
      stores.users.push(rec);
      return sanitize(rec);
    },
    async updatePasswordHash(userId, passwordHash) {
      const u = stores.users.find((x) => x.id === Number(userId));
      if (!u) return null;
      u.password_hash = passwordHash;
      return sanitize(u);
    },
    async revokeToken({ token_jti }) {
      stores.revokedTokens.add(token_jti);
      return { token_jti };
    },
    async isTokenRevoked(tokenJti) {
      return stores.revokedTokens.has(tokenJti);
    },
    async createPasswordResetToken({ user_id, code_hash, expires_at }) {
      for (const t of stores.passwordResetTokens) {
        if (t.user_id === user_id) t.used = true;
      }
      const rec = {
        id: stores.passwordResetTokens.length + 1,
        user_id,
        code_hash,
        expires_at,
        used: false,
      };
      stores.passwordResetTokens.push(rec);
      return rec;
    },
    async findValidPasswordResetToken(userId) {
      const now = Date.now();
      const valid = stores.passwordResetTokens
        .filter(
          (t) =>
            t.user_id === Number(userId) &&
            !t.used &&
            new Date(t.expires_at).getTime() > now
        )
        .sort((a, b) => b.id - a.id);
      return valid[0] || null;
    },
    async markPasswordResetTokenUsed(tokenId) {
      const t = stores.passwordResetTokens.find((x) => x.id === Number(tokenId));
      if (t) t.used = true;
      return t || null;
    },
  },
}));

await jest.unstable_mockModule('../repositories/legalRepository.js', () => ({
  legalRepository: {
    async getActivePolicies({ policyTypes } = {}) {
      return stores.policies.filter(
        (p) => p.is_active && (!policyTypes || policyTypes.includes(p.policy_type))
      );
    },
    async recordConsent(data) {
      const rec = { id: stores.consents.length + 1, ...data };
      stores.consents.push(rec);
      return rec;
    },
    async getUserConsents(userId) {
      return stores.consents.filter((c) => c.user_id === Number(userId));
    },
  },
}));

await jest.unstable_mockModule('../repositories/auditRepository.js', () => ({
  auditRepository: {
    async logAction(entry) {
      const rec = { id: stores.auditLogs.length + 1, created_at: new Date(), ...entry };
      stores.auditLogs.push(rec);
      return rec;
    },
    async listAuditLogs() {
      return { items: stores.auditLogs, total: stores.auditLogs.length, page: 1, limit: 50 };
    },
    async exportAuditLogs() {
      return stores.auditLogs;
    },
  },
}));

await jest.unstable_mockModule('../repositories/integrationRepository.js', () => ({
  integrationRepository: {
    async getLatestValidExchangeRate() {
      return stores.rates[stores.rates.length - 1];
    },
    async saveExchangeRate(entry) {
      const rec = { id: stores.rates.length + 1, ...entry, updated_at: new Date() };
      stores.rates.push(rec);
      return rec;
    },
    async logExternalIntegration(entry) {
      stores.auditLogs.push({ id: stores.auditLogs.length + 1, created_at: new Date(), ...entry });
      return entry;
    },
  },
}));

await jest.unstable_mockModule('../repositories/operationsRepository.js', () => ({
  operationsRepository: {
    async findWorkshopById(id) {
      return stores.workshops.find((w) => w.id === Number(id)) || null;
    },
    async findInventoryItemByIdForUpdate(id) {
      const item = stores.inventory.find((i) => i.id === Number(id));
      return item ? { ...item } : null;
    },
    async findInventoryItemById(id) {
      const item = stores.inventory.find((i) => i.id === Number(id));
      return item ? { ...item } : null;
    },
    async decrementInventoryStock(id, quantity) {
      const item = stores.inventory.find((i) => i.id === Number(id));
      if (!item || Number(item.stock_qty) < Number(quantity)) return false;
      item.stock_qty = Number(item.stock_qty) - Number(quantity);
      return item;
    },
    async createOrder(data) {
      const order = { id: stores.orders.length + 1, created_at: new Date(), ...data };
      stores.orders.push(order);
      return order;
    },
    async createTrackingEvent(data) {
      const ev = { id: stores.trackingEvents.length + 1, ...data };
      stores.trackingEvents.push(ev);
      return ev;
    },
    async findOrderWithTracking(orderId) {
      const order = stores.orders.find((o) => o.id === Number(orderId));
      if (!order) return null;
      return {
        ...order,
        buyer: sanitize(stores.users.find((u) => u.id === order.buyer_id)),
        workshop: stores.workshops.find((w) => w.id === order.workshop_id) || null,
        oemPart: { id: 1, oem_code: '55430038000', name: 'Sensor TPS', system_name: 'Motor' },
        trackingEvents: stores.trackingEvents.filter((e) => e.order_id === order.id),
      };
    },
    async findOrderReceiptDetails(orderId) {
      return this.findOrderWithTracking(orderId);
    },
  },
}));

const { app } = await import('../app.js');

describe('Paso 8: OWASP Hardening, RevokedToken Logout, Password Reset, Atomic Stock, SHA-256 Receipt & CSV Audit', () => {
  let transactionSpy;
  let buyerToken;
  let buyerId;

  beforeAll(() => {
    transactionSpy = jest
      .spyOn(sequelize, 'transaction')
      .mockImplementation(async (callback) => callback(null));
  });

  afterAll(async () => {
    transactionSpy?.mockRestore();
    await sequelize.close();
  });

  test('revokes JWT on POST /api/v1/auth/logout and rejects subsequent reuse with 401', async () => {
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        full_name: 'Daniel Hardening',
        email: 'daniel.paso8@apexcr.com',
        phone: '+506 8845-9900',
        password: 'InitialPassword1',
        accepted_privacy_policy: true,
        accepted_terms: true,
      });

    expect(registerRes.status).toBe(201);
    buyerToken = registerRes.body.data.token;
    buyerId = registerRes.body.data.user.id;

    // Token válido antes de logout
    const meBefore = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(meBefore.status).toBe(200);

    // Logout real -> guarda jti en RevokedToken
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.logged_out).toBe(true);

    // Reutilizar el mismo token debe devolver 401 TOKEN_REVOKED
    const meAfter = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(meAfter.status).toBe(401);
    expect(meAfter.body.error.code).toBe('TOKEN_REVOKED');
  });

  test('completes forgot-password -> reset-password -> login with new password and blocks code reuse', async () => {
    let capturedCode = null;
    const originalHash = bcrypt.hash.bind(bcrypt);
    const hashSpy = jest
      .spyOn(bcrypt, 'hash')
      .mockImplementation(async (plain, rounds) => {
        if (/^\d{6}$/.test(String(plain))) {
          capturedCode = String(plain);
        }
        return originalHash(plain, rounds);
      });

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'daniel.paso8@apexcr.com' });

    hashSpy.mockRestore();

    expect(forgotRes.status).toBe(200);
    expect(capturedCode).toMatch(/^\d{6}$/);

    // Email inexistente devuelve respuesta neutra idéntica (anti-enumeración)
    const forgotUnknown = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'noexiste@apexcr.com' });
    expect(forgotUnknown.status).toBe(200);
    expect(forgotUnknown.body.data.message).toBe(forgotRes.body.data.message);

    // Restablecimiento de contraseña con el código temporal
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        email: 'daniel.paso8@apexcr.com',
        code: capturedCode,
        new_password: 'NewPassword2026',
      });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.reset).toBe(true);

    // Reutilizar el mismo código falla (400)
    const reuseRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        email: 'daniel.paso8@apexcr.com',
        code: capturedCode,
        new_password: 'AnotherPassword1',
      });
    expect(reuseRes.status).toBe(400);

    // Contraseña anterior falla (401); contraseña nueva inicia sesión (200)
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'daniel.paso8@apexcr.com', password: 'InitialPassword1' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'daniel.paso8@apexcr.com', password: 'NewPassword2026' });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.token).toBeTruthy();

    buyerToken = newLogin.body.data.token;
  });

  test('atomically decrements stock in createOrder and returns 409 Conflict when stock is insufficient', async () => {
    // Stock inicial = 2
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        workshop_id: 1,
        inventory_item_id: 10,
        acquisition_mode: ACQUISITION_MODES.CONTACTO_DIRECTO,
        quantity: 2,
      });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.status).toBe(ORDER_STATUSES.CONTACTO_HABILITADO);
    expect(orderRes.body.data.total_usd).toBe(316); // 158 * 2
    expect(stores.inventory[0].stock_qty).toBe(0);

    // Intentar comprar otra unidad cuando stock_qty es 0 -> 409 Conflict y no crea orden
    const oversellRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        workshop_id: 1,
        inventory_item_id: 10,
        acquisition_mode: ACQUISITION_MODES.CONTACTO_DIRECTO,
        quantity: 1,
      });

    expect(oversellRes.status).toBe(409);
    expect(oversellRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(stores.orders).toHaveLength(1);
    expect(stores.inventory[0].stock_qty).toBe(0);
  });

  test('generates verifiable SHA-256 receipt, exports audit CSV, and serves OpenAPI Swagger docs', async () => {
    const orderId = stores.orders[0].id;

    // Comprador dueño accede al recibo verificable
    const receiptRes = await request(app)
      .get(`/api/v1/orders/${orderId}/receipt`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(receiptRes.status).toBe(200);
    expect(receiptRes.body.data.order_code).toBe(stores.orders[0].order_code);
    expect(receiptRes.body.data.workshop_fiscal.legal_id).toBe('3-101-845920');
    expect(receiptRes.body.data.verification_algorithm).toBe('SHA-256');
    expect(receiptRes.body.data.verification_hash).toMatch(/^[a-f0-9]{64}$/);

    // Otro comprador no puede acceder -> 403
    const otherBuyerToken = jwt.sign(
      { id: buyerId + 99, email: 'otro@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h', jwtid: crypto.randomUUID() }
    );
    const forbiddenReceipt = await request(app)
      .get(`/api/v1/orders/${orderId}/receipt`)
      .set('Authorization', `Bearer ${otherBuyerToken}`);
    expect(forbiddenReceipt.status).toBe(403);

    // Exportación CSV auditoría: comprador -> 403; auditor -> 200 text/csv
    const csvForbidden = await request(app)
      .get('/api/v1/audit/export/csv')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(csvForbidden.status).toBe(403);

    const auditorToken = jwt.sign(
      { id: 2, email: 'auditor@apexcr.com', role: USER_ROLES.AUDITOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h', jwtid: crypto.randomUUID() }
    );

    const auditLogsRes = await request(app)
      .get('/api/v1/audit/logs')
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(auditLogsRes.status).toBe(200);
    expect(auditLogsRes.body.data.items.length).toBeGreaterThan(0);

    const csvRes = await request(app)
      .get('/api/v1/audit/export/csv')
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('id,created_at,actor_id,actor_role,action,entity_type,entity_id,details');
    expect(csvRes.text).toContain('ORDER_CREATED');

    // OpenAPI / Swagger JSON y UI disponibles
    const docsJsonRes = await request(app).get('/api/docs.json');
    expect(docsJsonRes.status).toBe(200);
    expect(docsJsonRes.body.openapi).toBe('3.0.3');
    expect(docsJsonRes.body.paths['/auth/logout']).toBeDefined();
    expect(docsJsonRes.body.paths['/orders/{id}/receipt']).toBeDefined();

    const docsUiRes = await request(app).get('/api/docs/');
    expect(docsUiRes.status).toBe(200);
    expect(docsUiRes.text).toContain('Swagger UI');
  });
});
