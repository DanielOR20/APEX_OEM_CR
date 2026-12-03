import { jest } from '@jest/globals';
import request from 'supertest';
import {
  LEGAL_POLICY_TYPES,
  MODERATION_STATUSES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { sequelize } from '../config/database.js';

// Almacenes en memoria para simular persistencia ORM sin requerir MySQL activo
const stores = {
  users: [],
  consents: [],
  revokedTokens: new Set(),
  auditLogs: [],
  aiLogs: [],
  policies: [
    {
      id: 1,
      policy_type: LEGAL_POLICY_TYPES.PRIVACIDAD,
      version: 'v2.1',
      title: 'Política de Privacidad Ley N.° 8968',
      is_active: true,
    },
    {
      id: 2,
      policy_type: LEGAL_POLICY_TYPES.TERMINOS,
      version: 'v2.0',
      title: 'Términos y Condiciones',
      is_active: true,
    },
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
  parts: [
    {
      id: 1,
      motorcycle_id: 1,
      model_3d_id: 1,
      mesh_node_id: 'mesh_ktm300_tps_sensor_01',
      system_name: 'Motor y Cilindro',
      oem_code: '55430038000',
      superseded_by_code: null,
      name: 'Sensor TPS',
      description: 'Sensor TPS original KTM.',
      verification_level: 'verificado',
      reference_usd: 145.0,
      motorcycle: { id: 1, brand: 'KTM', model: '300 EXC TPI', year: 2024 },
      workshopOffers: [
        {
          id: 1,
          price_usd: 158.0,
          price_crc: 81022.4,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
          workshop: {
            id: 1,
            business_name: 'MotoASAP Performance CR',
            approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
          },
        },
      ],
    },
  ],
};

function sanitizeUserRecord(user) {
  if (!user) return null;
  const { password_hash: _ph, ...safe } = user;
  return safe;
}

await jest.unstable_mockModule('../repositories/userRepository.js', () => ({
  sanitizeUser: sanitizeUserRecord,
  userRepository: {
    async findByEmail(email, { includePassword = false } = {}) {
      const found = stores.users.find((u) => u.email === String(email).trim().toLowerCase());
      if (!found) return null;
      return includePassword ? { ...found } : sanitizeUserRecord(found);
    },
    async findById(id, { includeConsents = false } = {}) {
      const found = stores.users.find((u) => u.id === Number(id));
      if (!found) return null;
      const safe = sanitizeUserRecord(found);
      if (includeConsents) {
        safe.consents = stores.consents
          .filter((c) => c.user_id === safe.id)
          .map((c) => ({
            ...c,
            policy: stores.policies.find((p) => p.id === c.policy_id) || null,
          }));
      }
      return safe;
    },
    async createUser(data) {
      const created = {
        id: stores.users.length + 1,
        ...data,
        email: String(data.email).trim().toLowerCase(),
        status: data.status || USER_STATUSES.ACTIVO,
        created_at: new Date(),
      };
      stores.users.push(created);
      return sanitizeUserRecord(created);
    },
    async revokeToken({ token_jti }) {
      stores.revokedTokens.add(token_jti);
      return { token_jti };
    },
    async isTokenRevoked(tokenJti) {
      return stores.revokedTokens.has(tokenJti);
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
      const rec = { id: stores.auditLogs.length + 1, ...entry };
      stores.auditLogs.push(rec);
      return rec;
    },
  },
}));

await jest.unstable_mockModule('../repositories/catalogRepository.js', () => ({
  catalogRepository: {
    async searchParts({ q, oem_code } = {}) {
      const term = String(q || oem_code || '').toLowerCase();
      const items = stores.parts.filter(
        (p) =>
          !term ||
          p.name.toLowerCase().includes(term) ||
          p.oem_code.toLowerCase().includes(term) ||
          term.includes('tps')
      );
      return { items, total: items.length, page: 1, limit: 25 };
    },
  },
}));

await jest.unstable_mockModule('../repositories/integrationRepository.js', () => ({
  integrationRepository: {
    async getLatestValidExchangeRate() {
      return stores.rates[stores.rates.length - 1] || null;
    },
    async saveExchangeRate(entry) {
      const rec = { id: stores.rates.length + 1, ...entry, updated_at: new Date() };
      stores.rates.push(rec);
      return rec;
    },
    async logExternalIntegration(entry) {
      const rec = { id: stores.auditLogs.length + 1, ...entry };
      stores.auditLogs.push(rec);
      return rec;
    },
  },
}));

await jest.unstable_mockModule('../repositories/aiRepository.js', () => ({
  aiRepository: {
    async logExecution(entry) {
      const rec = { id: stores.aiLogs.length + 1, ...entry };
      stores.aiLogs.push(rec);
      return rec;
    },
    async listExecutionLogs() {
      return stores.aiLogs;
    },
  },
}));

const { app } = await import('../app.js');

describe('Paso 7: End-to-End HTTP Flows via Supertest over Express App', () => {
  let buyerToken = null;
  let transactionSpy;

  beforeAll(() => {
    transactionSpy = jest
      .spyOn(sequelize, 'transaction')
      .mockImplementation(async (callback) => callback(null));
  });

  afterAll(async () => {
    transactionSpy?.mockRestore();
    await sequelize.close();
  });

  test('Flujo 1: blocks registration without Ley 8968 consent (400), registers with consent (201), and reads /auth/me (200)', async () => {
    const blockedRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        full_name: 'Daniel Ortega',
        email: 'daniel.e2e@apexcr.com',
        phone: '+506 8845-2210',
        password: 'Comprador1234!',
        accepted_privacy_policy: false,
        accepted_terms: true,
      });

    expect(blockedRes.status).toBe(400);
    expect(blockedRes.body.success).toBe(false);
    expect(blockedRes.body.error.code).toBe('CONSENT_REQUIRED');

    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        full_name: 'Daniel Ortega',
        email: 'daniel.e2e@apexcr.com',
        phone: '+506 8845-2210',
        password: 'Comprador1234!',
        accepted_privacy_policy: true,
        accepted_terms: true,
      });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.success).toBe(true);
    expect(registerRes.body.data.token).toBeTruthy();
    expect(registerRes.body.data.user.email).toBe('daniel.e2e@apexcr.com');
    expect(registerRes.body.data.user.password_hash).toBeUndefined();

    buyerToken = registerRes.body.data.token;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.success).toBe(true);
    expect(meRes.body.data.email).toBe('daniel.e2e@apexcr.com');
    expect(meRes.body.data.consents).toHaveLength(2);
  });

  test('Flujo 2: enforces 401 without JWT and 403 RBAC when comprador hits GET /api/v1/admin/overview', async () => {
    const unauthRes = await request(app).get('/api/v1/admin/overview');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.success).toBe(false);

    const forbiddenRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.success).toBe(false);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
  });

  test('Flujo 3: executes Agent 01 over HTTP (200) and guards n8n BCCR webhook with x-n8n-secret (401 / 200)', async () => {
    const agentRes = await request(app)
      .post('/api/v1/ai/agents/1/execute')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ query: 'Sensor TPS 55430038000' });

    expect(agentRes.status).toBe(200);
    expect(agentRes.body.success).toBe(true);
    expect(agentRes.body.data.agent_number).toBe(1);
    expect(agentRes.body.data.data.candidates[0].oem_code).toBe('55430038000');
    expect(stores.aiLogs.some((l) => l.agent_number === 1)).toBe(true);

    // Webhook n8n sin secreto -> 401
    const n8nUnauthorized = await request(app)
      .post('/api/v1/n8n/webhooks/bccr-sync')
      .send({});

    expect(n8nUnauthorized.status).toBe(401);
    expect(n8nUnauthorized.body.error.code).toBe('INVALID_N8N_SECRET');

    // Webhook n8n con secreto válido -> 200 (usa fallback seguro cuando BCCR_TOKEN está vacío)
    const n8nAuthorized = await request(app)
      .post('/api/v1/n8n/webhooks/bccr-sync')
      .set('x-n8n-secret', env.n8n.webhookSecret)
      .send({});

    expect(n8nAuthorized.status).toBe(200);
    expect(n8nAuthorized.body.success).toBe(true);
    expect(n8nAuthorized.body.data.sell_rate).toBe(512.8);
    expect(n8nAuthorized.body.data.is_fallback).toBe(true);
  });
});
