import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import request from 'supertest';
import {
  DATA_DELETION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { app } from '../app.js';
import { sequelize } from '../models/index.js';
import { userRepository } from '../repositories/userRepository.js';
import { createPrivacyService } from '../services/privacyService.js';

const TEST_USER_PASSWORD = 'Comprador1234!';
const TEST_USER_HASH = bcrypt.hashSync(TEST_USER_PASSWORD, 10);

function createPrivacyTestContext({ orders = [], warrantyClaims = [], emailShouldFail = false } = {}) {
  const users = [
    {
      id: 4,
      full_name: 'Daniel Mora',
      email: 'daniel@apexcr.com',
      phone: '+506 8844-1122',
      password_hash: TEST_USER_HASH,
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
    },
  ];
  const sentEmails = [];
  const garages = [
    {
      id: 1,
      user_id: 4,
      motorcycle_id: 1,
      nickname: 'Mi KTM 300',
      vin_optional: 'VBKXWA207RM300124',
    },
  ];
  const deletionRequests = [];
  const auditLogs = [];

  const userRepo = {
    async findById(id) {
      return users.find((u) => u.id === id) || null;
    },
    async anonymizePersonalData(userId) {
      const user = users.find((u) => u.id === userId);
      if (!user) return null;
      user.full_name = `Usuario Anonimizado #${userId}`;
      user.email = `anon_${userId}@anonimizado.apexcr.local`;
      user.phone = null;
      user.status = USER_STATUSES.ANONIMIZADO;

      for (const entry of garages) {
        if (entry.user_id === userId) {
          entry.nickname = null;
          entry.vin_optional = null;
        }
      }

      return { ...user };
    },
  };

  const legalRepo = {
    async getActivePolicies() {
      return [
        { id: 1, policy_type: 'privacidad', version: 'v2.1', is_active: true },
        { id: 2, policy_type: 'terminos', version: 'v2.0', is_active: true },
      ];
    },
    async getUserRetentionSummary(userId) {
      const activeStatuses = [
        ORDER_STATUSES.CONFIRMADA,
        ORDER_STATUSES.DESPACHO_ORIGEN,
        ORDER_STATUSES.TRANSITO_AEREO,
        ORDER_STATUSES.ADUANA_CR,
        ORDER_STATUSES.RUTA_LOCAL,
      ];
      const userOrders = orders.filter((o) => o.buyer_id === userId);
      const activeTransitOrdersCount = userOrders.filter((o) =>
        activeStatuses.includes(o.status)
      ).length;
      const openWarrantyClaimsCount = warrantyClaims.filter(
        (w) => w.buyer_id === userId && ['abierto', 'en_revision'].includes(w.status)
      ).length;

      return {
        activeTransitOrdersCount,
        totalOrdersCount: userOrders.length,
        openWarrantyClaimsCount,
      };
    },
    async createDeletionRequest(data) {
      const record = { id: deletionRequests.length + 1, ...data };
      deletionRequests.push(record);
      return record;
    },
    async listDeletionRequests() {
      return deletionRequests.map((req) => ({
        ...req,
        user: users.find((u) => u.id === req.user_id) || null,
      }));
    },
  };

  const auditRepo = {
    async logAction(entry) {
      const created = { id: auditLogs.length + 1, ...entry };
      auditLogs.push(created);
      return created;
    },
  };

  const service = createPrivacyService({
    userRepo,
    legalRepo,
    auditRepo,
    emailClient: {
      async sendEmail(msg) {
        if (emailShouldFail) {
          throw new Error('SMTP mock error');
        }
        sentEmails.push(msg);
        return { ok: true, provider: 'mock_gmail' };
      },
    },
    runInTransaction: async (cb) => cb(null),
  });

  return { service, users, garages, orders, deletionRequests, auditLogs, sentEmails };
}

describe('Privacy Service (Ley N.° 8968 - ARCO & Anonymization)', () => {
  afterAll(async () => {
    await sequelize.close().catch(() => {});
  });

  test('rechaza con 401 INVALID_PASSWORD si falta o no coincide la contraseña actual en baja de cuenta', async () => {
    const { service, users, deletionRequests, sentEmails } = createPrivacyTestContext();

    await expect(
      service.requestDataDeletion(4, {
        reason: 'Solicito eliminación definitiva de mi cuenta.',
      })
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_PASSWORD' });

    await expect(
      service.requestDataDeletion(4, {
        reason: 'Solicito eliminación definitiva de mi cuenta.',
        password: 'ClaveIncorrecta99',
      })
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_PASSWORD' });

    expect(users[0].status).toBe(USER_STATUSES.ACTIVO);
    expect(deletionRequests).toHaveLength(0);
    expect(sentEmails).toHaveLength(0);

    const findSpy = jest.spyOn(userRepository, 'findById').mockResolvedValueOnce({
      id: 4,
      email: 'daniel@apexcr.com',
      password_hash: TEST_USER_HASH,
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
    });
    try {
      const buyerToken = jwt.sign(
        { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
        env.jwt.secret,
        { expiresIn: '1h' }
      );
      const httpBad = await request(app)
        .post('/api/v1/privacy/deletion-request')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ reason: 'Quiero darme de baja ahora.', password: 'WrongPassword!' });

      expect(httpBad.status).toBe(401);
      expect(httpBad.body.error.code).toBe('INVALID_PASSWORD');
    } finally {
      findSpy.mockRestore();
    }
  });

  test('anonymizes user PII while preserving historical accounting orders, logs AuditLog, and sends email before anonymizing', async () => {
    const historicalOrders = [
      { id: 10, order_code: 'APEX-2026-0010', buyer_id: 4, total_usd: 158.0, status: ORDER_STATUSES.ENTREGADA },
    ];
    const { service, users, garages, orders, deletionRequests, auditLogs, sentEmails } =
      createPrivacyTestContext({ orders: historicalOrders });

    const result = await service.requestDataDeletion(4, {
      reason: 'Solicito supresión definitiva de mis datos personales según Ley 8968.',
      password: TEST_USER_PASSWORD,
    });

    expect(result.anonymized).toBe(true);
    expect(result.deletionRequest.status).toBe(DATA_DELETION_STATUSES.PROCESADO);

    // PII anonimizado correctamente
    expect(users[0].full_name).toBe('Usuario Anonimizado #4');
    expect(users[0].email).toBe('anon_4@anonimizado.apexcr.local');
    expect(users[0].phone).toBeNull();
    expect(users[0].status).toBe(USER_STATUSES.ANONIMIZADO);
    expect(garages[0].vin_optional).toBeNull();

    // Registros contables preservados con integridad referencial
    expect(orders).toHaveLength(1);
    expect(orders[0].buyer_id).toBe(4);
    expect(orders[0].total_usd).toBe(158.0);

    // Trazabilidad inmutable en AuditLog y correo enviado al email original antes de anonimizar
    expect(deletionRequests).toHaveLength(1);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('USER_DATA_ANONYMIZED');
    expect(auditLogs[0].details.preserved_accounting_orders).toBe(1);
    expect(auditLogs[0].details.ley_8968_arco).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe('daniel@apexcr.com');
    expect(sentEmails[0].html).toContain('Ley N.° 8968');
  });

  test('retains request in retenido_legal when user has orders actively in transit and notifies by email', async () => {
    const activeOrders = [
      { id: 11, order_code: 'APEX-2026-0011', buyer_id: 4, total_usd: 565.0, status: ORDER_STATUSES.TRANSITO_AEREO },
    ];
    const { service, users, deletionRequests, auditLogs, sentEmails } = createPrivacyTestContext({
      orders: activeOrders,
    });

    const result = await service.requestDataDeletion(4, {
      reason: 'Deseo cancelar mi cuenta aunque tengo un pedido pendiente.',
      password: TEST_USER_PASSWORD,
    });

    expect(result.anonymized).toBe(false);
    expect(result.deletionRequest.status).toBe(DATA_DELETION_STATUSES.RETENIDO_LEGAL);
    expect(users[0].status).toBe(USER_STATUSES.ACTIVO);
    expect(users[0].email).toBe('daniel@apexcr.com');
    expect(deletionRequests).toHaveLength(1);
    expect(auditLogs[0].action).toBe('DATA_DELETION_RETAINED_LEGAL');
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe('daniel@apexcr.com');
    expect(sentEmails[0].subject).toContain('Retención Legal');
  });

  test('masks PII in getDeletionRequestsForAudit for admin and auditor review', async () => {
    const activeOrders = [
      { id: 12, order_code: 'APEX-2026-0012', buyer_id: 4, total_usd: 200.0, status: ORDER_STATUSES.ADUANA_CR },
    ];
    const { service } = createPrivacyTestContext({ orders: activeOrders });

    await service.requestDataDeletion(4, {
      reason: 'Revisión de retención legal y enmascarado.',
      password: TEST_USER_PASSWORD,
    });
    const auditList = await service.getDeletionRequestsForAudit();

    expect(auditList).toHaveLength(1);
    expect(auditList[0].user.full_name_masked).toBe('D*** M***');
    expect(auditList[0].user.email_masked).toBe('da***@apexcr.com');
    expect(auditList[0].user.phone).toBeUndefined();
  });
});
