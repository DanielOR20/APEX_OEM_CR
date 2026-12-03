import {
  DATA_DELETION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from '../config/constants.js';
import { createPrivacyService } from '../services/privacyService.js';

function createPrivacyTestContext({ orders = [], warrantyClaims = [] } = {}) {
  const users = [
    {
      id: 4,
      full_name: 'Daniel Mora',
      email: 'daniel@apexcr.com',
      phone: '+506 8844-1122',
      role: USER_ROLES.COMPRADOR,
      status: USER_STATUSES.ACTIVO,
    },
  ];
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
    runInTransaction: async (cb) => cb(null),
  });

  return { service, users, garages, orders, deletionRequests, auditLogs };
}

describe('Privacy Service (Ley N.° 8968 - ARCO & Anonymization)', () => {
  test('anonymizes user PII while preserving historical accounting orders and logging AuditLog', async () => {
    const historicalOrders = [
      { id: 10, order_code: 'APEX-2026-0010', buyer_id: 4, total_usd: 158.0, status: ORDER_STATUSES.ENTREGADA },
    ];
    const { service, users, garages, orders, deletionRequests, auditLogs } =
      createPrivacyTestContext({ orders: historicalOrders });

    const result = await service.requestDataDeletion(
      4,
      'Solicito supresión definitiva de mis datos personales según Ley 8968.'
    );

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

    // Trazabilidad inmutable en AuditLog
    expect(deletionRequests).toHaveLength(1);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('USER_DATA_ANONYMIZED');
    expect(auditLogs[0].details.preserved_accounting_orders).toBe(1);
    expect(auditLogs[0].details.ley_8968_arco).toBe(true);
  });

  test('retains request in retenido_legal when user has orders actively in transit', async () => {
    const activeOrders = [
      { id: 11, order_code: 'APEX-2026-0011', buyer_id: 4, total_usd: 565.0, status: ORDER_STATUSES.TRANSITO_AEREO },
    ];
    const { service, users, deletionRequests, auditLogs } = createPrivacyTestContext({
      orders: activeOrders,
    });

    const result = await service.requestDataDeletion(
      4,
      'Deseo cancelar mi cuenta aunque tengo un pedido pendiente.'
    );

    expect(result.anonymized).toBe(false);
    expect(result.deletionRequest.status).toBe(DATA_DELETION_STATUSES.RETENIDO_LEGAL);
    expect(users[0].status).toBe(USER_STATUSES.ACTIVO);
    expect(users[0].email).toBe('daniel@apexcr.com');
    expect(deletionRequests).toHaveLength(1);
    expect(auditLogs[0].action).toBe('DATA_DELETION_RETAINED_LEGAL');
  });

  test('masks PII in getDeletionRequestsForAudit for admin and auditor review', async () => {
    const activeOrders = [
      { id: 12, order_code: 'APEX-2026-0012', buyer_id: 4, total_usd: 200.0, status: ORDER_STATUSES.ADUANA_CR },
    ];
    const { service } = createPrivacyTestContext({ orders: activeOrders });

    await service.requestDataDeletion(4, 'Revisión de retención legal y enmascarado.');
    const auditList = await service.getDeletionRequestsForAudit();

    expect(auditList).toHaveLength(1);
    expect(auditList[0].user.full_name_masked).toBe('D*** M***');
    expect(auditList[0].user.email_masked).toBe('da***@apexcr.com');
    expect(auditList[0].user.phone).toBeUndefined();
  });
});
