import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import { Op } from 'sequelize';
import { env } from '../config/env.js';
import { ORDER_STATUSES, PART_REQUEST_STATUSES, USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { createApp } from '../app.js';
import { models, sequelize } from '../models/index.js';
import * as migCrmLeads from '../migrations/202612080001-create-crm-leads.js';
import { buildCrmKpiSummary, createCrmService, crmService } from '../services/crmService.js';
import { seedCrmLeads } from '../seeders/initialSeed.js';

function signRoleToken(id, role) {
  return jwt.sign(
    { id, email: `${role}@apexcr.com`, role, status: USER_STATUSES.ACTIVO },
    env.jwt.secret,
    { expiresIn: '1h' }
  );
}

describe('Módulo CRM y Postventa MX/Enduro', () => {
  const originalWebhookUrl = process.env.CRM_WEBHOOK_URL;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalWebhookUrl === undefined) {
      delete process.env.CRM_WEBHOOK_URL;
    } else {
      process.env.CRM_WEBHOOK_URL = originalWebhookUrl;
    }
  });

  afterAll(async () => {
    await sequelize.close().catch(() => {});
  });

  test('migración 202612080001 crea crm_leads de forma idempotente verificando showAllTables()', async () => {
    const createTable = jest.fn(async () => {});
    const addIndex = jest.fn(async () => {});

    await migCrmLeads.up({
      queryInterface: {
        showAllTables: jest.fn(async () => ['users', 'orders']),
        createTable,
        addIndex,
      },
      Sequelize: sequelize.Sequelize,
    });

    expect(createTable).toHaveBeenCalledTimes(1);
    expect(createTable.mock.calls[0][0]).toBe('crm_leads');
    expect(createTable.mock.calls[0][1].pipeline_stage).toBeDefined();
    expect(createTable.mock.calls[0][1].user_id.onDelete).toBe('SET NULL');
    expect(addIndex).toHaveBeenCalledTimes(3);

    createTable.mockClear();
    addIndex.mockClear();

    await migCrmLeads.up({
      queryInterface: {
        showAllTables: jest.fn(async () => [{ Tables_in_apex_oem_cr: 'crm_leads' }]),
        createTable,
        addIndex,
      },
      Sequelize: sequelize.Sequelize,
    });

    expect(createTable).not.toHaveBeenCalled();
    expect(addIndex).not.toHaveBeenCalled();
  });

  test('seedCrmLeads siembra al menos 12 oportunidades CRM reales de forma idempotente', async () => {
    jest.spyOn(models.CrmLead, 'count').mockResolvedValueOnce(0).mockResolvedValueOnce(14);
    jest.spyOn(models.User, 'findAll').mockResolvedValueOnce([
      { id: 4, email: 'daniel@apexcr.com', full_name: 'Daniel Ortega', phone: '+506 8845-2210' },
      { id: 2, email: 'taller@motoasap.cr', full_name: 'MotoASAP Performance CR', phone: '+506 2272-4500' },
      { id: 3, email: 'ventas@endurocr.cr', full_name: 'Enduro & MX Parts Escazú', phone: '+506 2289-7100' },
    ]);
    const bulkSpy = jest
      .spyOn(models.CrmLead, 'bulkCreate')
      .mockImplementation(async (rows) => rows.map((row, idx) => ({ id: idx + 1, ...row })));

    const firstRun = await seedCrmLeads();
    expect(firstRun.seeded).toBe(true);
    expect(firstRun.totalCrmLeads).toBeGreaterThanOrEqual(12);
    expect(bulkSpy).toHaveBeenCalledTimes(1);
    expect(bulkSpy.mock.calls[0][0].length).toBeGreaterThanOrEqual(12);

    const secondRun = await seedCrmLeads();
    expect(secondRun.seeded).toBe(false);
    expect(secondRun.totalCrmLeads).toBe(14);
  });

  test('RBAC HTTP: bloquea 401 sin JWT, 403 a comprador y permite 200/201 a admin y super_admin en /api/v1/admin/crm', async () => {
    const app = createApp();
    const buyerToken = signRoleToken(4, USER_ROLES.COMPRADOR);
    const adminToken = signRoleToken(1, USER_ROLES.ADMIN);
    const superAdminToken = signRoleToken(99, 'super_admin');

    const unauth = await request(app).get('/api/v1/admin/crm');
    expect(unauth.statusCode).toBe(401);

    const forbiddenList = await request(app)
      .get('/api/v1/admin/crm')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(forbiddenList.statusCode).toBe(403);
    expect(forbiddenList.body.error.code).toBe('FORBIDDEN');

    const forbiddenSync = await request(app)
      .post('/api/v1/admin/crm/sync-from-garage')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(forbiddenSync.statusCode).toBe(403);

    const sampleLead = {
      id: 1,
      user_id: 4,
      contact_name: 'Daniel Ortega',
      contact_phone: '+506 8845-2210',
      customer_type: 'rider',
      motorcycle_summary: 'Yamaha YZ450F (2024) · 48h motor',
      pipeline_stage: 'postventa_horometro',
      priority: 'alta',
      estimated_value_usd: 465,
      next_action: 'Ofrecer Kit Top-End 40h',
      notes: 'Alerta horómetro',
    };

    jest.spyOn(crmService, 'listLeadsWithKpi').mockResolvedValue({
      items: [sampleLead],
      kpi: buildCrmKpiSummary([
        sampleLead,
        { pipeline_stage: 'cerrado_ganado', estimated_value_usd: 500, priority: 'media' },
      ]),
    });

    const adminList = await request(app)
      .get('/api/v1/admin/crm?pipeline_stage=postventa_horometro')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.statusCode).toBe(200);
    expect(adminList.body.success).toBe(true);
    expect(adminList.body.data.items).toHaveLength(1);
    expect(adminList.body.data.kpi.pipeline_total_usd).toBe(465);
    expect(adminList.body.data.kpi.hourmeter_alerts_count).toBe(1);
    expect(adminList.body.data.kpi.closing_rate_pct).toBe(50);

    const superAdminList = await request(app)
      .get('/api/v1/admin/crm')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(superAdminList.statusCode).toBe(200);

    jest.spyOn(crmService, 'createLead').mockResolvedValueOnce({
      id: 15,
      contact_name: 'Luis Rojas',
      motorcycle_summary: 'KTM 350 EXC-F (2024) · 32h motor',
      pipeline_stage: 'nuevo',
      estimated_value_usd: 320,
      next_action: 'Enviar cotización kit válvulas OEM',
    });

    const createRes = await request(app)
      .post('/api/v1/admin/crm')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contact_name: 'Luis Rojas',
        contact_phone: '+506 8801-4433',
        motorcycle_summary: 'KTM 350 EXC-F (2024) · 32h motor',
        pipeline_stage: 'nuevo',
        estimated_value_usd: 320,
        next_action: 'Enviar cotización kit válvulas OEM',
      });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.data.id).toBe(15);

    jest.spyOn(crmService, 'updateLead').mockResolvedValueOnce({
      lead: { ...sampleLead, pipeline_stage: 'cerrado_ganado' },
      webhook: { triggered: false, reason: 'not_configured' },
    });

    const patchRes = await request(app)
      .patch('/api/v1/admin/crm/1')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pipeline_stage: 'cerrado_ganado', notes: 'Pedido pagado con SINPE' });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.body.data.pipeline_stage).toBe('cerrado_ganado');

    jest.spyOn(crmService, 'syncFromGarage').mockResolvedValueOnce({
      created_count: 2,
      skipped_duplicates: 1,
      created_leads: [],
      scanned: { garage_high_hours: 1, hourmeter_devices: 1, part_requests: 1, orders: 0 },
    });

    const syncRes = await request(app)
      .post('/api/v1/admin/crm/sync-from-garage')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.body.data.created_count).toBe(2);
  });

  test('crmService maneja filtros KPI, PATCH con webhook silencioso (timeout/error) y syncFromGarage sin duplicados', async () => {
    const store = [
      {
        id: 1,
        user_id: 4,
        contact_name: 'Daniel Ortega',
        contact_phone: '+506 8845-2210',
        customer_type: 'rider',
        motorcycle_summary: 'Yamaha YZ450F (2024) · 48h motor',
        pipeline_stage: 'nuevo',
        priority: 'alta',
        estimated_value_usd: 465,
        next_action: 'Ofrecer Kit Top-End 40h',
        notes: 'Inicial',
      },
      {
        id: 2,
        user_id: null,
        contact_name: 'MotoASAP Performance CR',
        contact_phone: '+506 2272-4500',
        customer_type: 'workshop',
        motorcycle_summary: 'Flota 4+1 Curridabat',
        pipeline_stage: 'cerrado_ganado',
        priority: 'media',
        estimated_value_usd: 800,
        next_action: 'Confirmar despacho',
        notes: 'Ganado',
      },
    ];

    let nextId = 3;
    const auditLogs = [];

    const mockCrmLeadModel = {
      findAll: jest.fn(async ({ where } = {}) => {
        if (!where) {
          return store;
        }
        return store.filter((row) => {
          if (where.pipeline_stage && row.pipeline_stage !== where.pipeline_stage) return false;
          if (where[Op.or]) {
            const rawLike = String(where[Op.or][0].contact_name[Op.like] || '').replace(/%/g, '').toLowerCase();
            const haystack = `${row.contact_name} ${row.motorcycle_summary} ${row.next_action} ${row.notes}`.toLowerCase();
            if (!haystack.includes(rawLike)) return false;
          }
          return true;
        });
      }),
      findByPk: jest.fn(async (id) => {
        const rec = store.find((item) => item.id === Number(id));
        if (!rec) return null;
        return {
          ...rec,
          async update(updates) {
            Object.assign(rec, updates);
            Object.assign(this, updates);
            return this;
          },
        };
      }),
      create: jest.fn(async (data) => {
        const created = { id: nextId++, ...data };
        store.push(created);
        return created;
      }),
    };

    const failingWebhookFetch = jest.fn(async () => {
      throw new Error('ECONNREFUSED external webhook');
    });

    const service = createCrmService({
      CrmLeadModel: mockCrmLeadModel,
      UserModel: { findByPk: jest.fn(async (id) => ({ id })) },
      UserGarageModel: {
        findAll: jest.fn(async () => [
          {
            id: 21,
            total_engine_hours: 44.5,
            user: {
              id: 10,
              full_name: 'Piloto Guanacaste',
              email: 'guana@apexcr.com',
              phone: '+506 8700-1122',
              role: 'comprador',
            },
            motorcycle: { id: 9, brand: 'KTM', model: '300 EXC', year: 2024 },
          },
        ]),
      },
      HourMeterDeviceModel: { findAll: jest.fn(async () => []) },
      PartRequestModel: {
        findAll: jest.fn(async () => [
          {
            id: 77,
            requested_oem_code: 'B2W-11311-00-00',
            part_name: 'Cilindro OEM YZ450F',
            status: PART_REQUEST_STATUSES.ABIERTA,
            urgency: 'inmediata',
            buyer: {
              id: 11,
              full_name: 'Carlos Cartago',
              email: 'carlos@cartago.cr',
              phone: '+506 8811-2233',
            },
            motorcycle: { id: 1, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
          },
        ]),
      },
      OrderModel: {
        findAll: jest.fn(async () => [
          {
            id: 88,
            order_code: 'ORD-CR-8801',
            status: ORDER_STATUSES.ENTREGADA,
            total_usd: 390,
            buyer: {
              id: 12,
              full_name: 'Ana Escazú',
              email: 'ana@escazu.cr',
              phone: '+506 8333-4455',
            },
          },
        ]),
      },
      AuditLogModel: {
        create: jest.fn(async (entry) => {
          auditLogs.push(entry);
          return entry;
        }),
      },
      sequelizeInstance: {
        transaction: async (cb) => cb({ id: 'tx-1' }),
      },
      fetchImpl: failingWebhookFetch,
    });

    const listRes = await service.listLeadsWithKpi({ q: 'Yamaha' });
    expect(listRes.items).toHaveLength(1);
    expect(listRes.kpi.total_leads).toBe(2);
    expect(listRes.kpi.pipeline_total_usd).toBe(465);
    expect(listRes.kpi.closed_won_count).toBe(1);
    expect(listRes.kpi.closing_rate_pct).toBe(50);

    process.env.CRM_WEBHOOK_URL = 'https://webhook.example.invalid/crm';
    const updated = await service.updateLead(1, 1, {
      pipeline_stage: 'seguimiento_whatsapp',
      notes: 'Mensaje enviado por WhatsApp CR',
    });
    expect(updated.lead.pipeline_stage).toBe('seguimiento_whatsapp');
    expect(updated.webhook).toEqual({
      triggered: false,
      reason: 'silent_timeout_or_network_error',
    });
    expect(failingWebhookFetch).toHaveBeenCalledTimes(1);

    const firstSync = await service.syncFromGarage(1);
    expect(firstSync.created_count).toBe(3);
    expect(firstSync.skipped_duplicates).toBe(0);

    const secondSync = await service.syncFromGarage(1);
    expect(secondSync.created_count).toBe(0);
    expect(secondSync.skipped_duplicates).toBe(3);
    expect(auditLogs.length).toBeGreaterThanOrEqual(3);
  });
});
