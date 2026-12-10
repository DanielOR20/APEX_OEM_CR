import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import { env } from '../config/env.js';
import {
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { createApp } from '../app.js';
import { models, sequelize } from '../models/index.js';
import { operationsRepository } from '../repositories/operationsRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { createWorkshopService } from '../services/workshopService.js';
import { createOrderAndLogisticsService, orderAndLogisticsService } from '../services/orderAndLogisticsService.js';
import { createAuditService } from '../services/auditService.js';

function signToken(id, role) {
  return jwt.sign(
    { id, email: `${role}@apexcr.com`, role, status: USER_STATUSES.ACTIVO },
    env.jwt.secret,
    { expiresIn: '1h' }
  );
}

describe('Analítica Sequelize Real (0 % Datos Quemados) para Dashboards por Rol', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await sequelize.close().catch(() => {});
  });

  test('operationsRepository.getAdminOverviewMetrics calcula charts reales y retorna [] / 0 cuando no hay registros', async () => {
    jest.spyOn(models.User, 'findAll').mockResolvedValueOnce([
      { role: USER_ROLES.COMPRADOR, count: '12' },
      { role: USER_ROLES.COLABORADOR, count: '4' },
      { role: USER_ROLES.ADMIN, count: '2' },
      { role: USER_ROLES.AUDITOR, count: '1' },
    ]);
    jest.spyOn(models.Workshop, 'count').mockResolvedValueOnce(1).mockResolvedValueOnce(4);
    jest.spyOn(models.WorkshopInventory, 'count').mockResolvedValueOnce(3).mockResolvedValueOnce(45);
    jest.spyOn(models.Order, 'count').mockResolvedValueOnce(9).mockResolvedValueOnce(4);
    jest.spyOn(models.WarrantyClaim, 'count').mockResolvedValueOnce(2);
    jest.spyOn(models.AiExecutionLog, 'count').mockResolvedValueOnce(21);

    jest.spyOn(models.Order, 'findAll').mockImplementation(async (opts = {}) => {
      if (opts?.group?.includes('status')) {
        return [
          { status: ORDER_STATUSES.ENTREGADA, count: '5' },
          { status: ORDER_STATUSES.TRANSITO_AEREO, count: '4' },
        ];
      }
      return [
        { date: '2026-12-09', count: '2', total_usd: '310.50', total_crc: '159224.40' },
        { date: '2026-12-08', count: '1', total_usd: '120.00', total_crc: '61536.00' },
      ];
    });

    jest.spyOn(models.OemPart, 'findAll').mockResolvedValueOnce([
      { system_name: 'Motor y Cilindro', count: '300' },
      { system_name: 'Sistema de Frenos', count: '190' },
    ]);

    const overview = await operationsRepository.getAdminOverviewMetrics();
    expect(overview.users_by_role).toEqual({
      comprador: 12,
      colaborador: 4,
      admin: 2,
      auditor: 1,
    });
    expect(overview.charts.ordersByStatus).toHaveLength(2);
    expect(overview.charts.ordersByStatus[0].count).toBe(5);
    expect(overview.charts.partsBySystem[0].system_name).toBe('Motor y Cilindro');
    expect(overview.charts.usersByRole).toHaveLength(4);
    expect(overview.charts.recentOrdersTrend).toHaveLength(2);
    expect(overview.charts.recentOrdersTrend[0].date).toBe('2026-12-08');
    expect(overview.charts.recentOrdersTrend[1].total_usd).toBe(310.5);

    // Base vacía -> 0 y [] sin datos inventados
    jest.spyOn(models.User, 'findAll').mockResolvedValueOnce([]);
    jest.spyOn(models.Workshop, 'count').mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    jest.spyOn(models.WorkshopInventory, 'count').mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    jest.spyOn(models.Order, 'count').mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    jest.spyOn(models.WarrantyClaim, 'count').mockResolvedValueOnce(0);
    jest.spyOn(models.AiExecutionLog, 'count').mockResolvedValueOnce(0);
    jest.spyOn(models.Order, 'findAll').mockResolvedValue([]);
    jest.spyOn(models.OemPart, 'findAll').mockResolvedValueOnce([]);

    const emptyOverview = await operationsRepository.getAdminOverviewMetrics();
    expect(emptyOverview.orders.total).toBe(0);
    expect(emptyOverview.charts.ordersByStatus).toEqual([]);
    expect(emptyOverview.charts.partsBySystem).toEqual([]);
    expect(emptyOverview.charts.usersByRole).toEqual([]);
    expect(emptyOverview.charts.recentOrdersTrend).toEqual([]);
  });

  test('workshopService.getWorkshopDashboard genera charts reales de cotizaciones, órdenes y sistemas sin fallbacks falsos', async () => {
    const workshopSvc = createWorkshopService({
      operationsRepo: {
        async findWorkshopByUserId() {
          return {
            id: 15,
            user_id: 22,
            business_name: 'Taller Enduro CR',
            approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
            agreement_status: 'active',
            commission_rate: 0,
            loyalty_reimbursement_crc: 0,
          };
        },
        async listInventoryByWorkshop() {
          return [
            {
              id: 1,
              stock_qty: 6,
              price_usd: 45,
              moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
              oemPart: { system_name: 'Motor y Cilindro' },
            },
            {
              id: 2,
              stock_qty: 4,
              price_usd: 30,
              moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
              oemPart: { system_name: 'Sistema de Frenos' },
            },
            {
              id: 3,
              stock_qty: 0,
              price_usd: 20,
              moderation_status: MODERATION_STATUSES.RECHAZADO,
              oemPart: { system_name: 'Sistema de Escape' },
            },
          ];
        },
        async listOpenPartRequests() {
          return [{ id: 1, status: PART_REQUEST_STATUSES.ABIERTA }];
        },
        async listOrdersByWorkshop() {
          return [
            { id: 1, status: ORDER_STATUSES.CONFIRMADA, total_usd: 90, total_crc: 46000, created_at: new Date() },
            { id: 2, status: ORDER_STATUSES.ENTREGADA, total_usd: 110, total_crc: 56000, created_at: new Date() },
          ];
        },
        async listQuotesByWorkshop() {
          return [
            { id: 1, status: QUOTE_STATUSES.ENVIADA, price_usd: 80 },
            { id: 2, status: QUOTE_STATUSES.ACEPTADA, price_usd: 120 },
          ];
        },
        async listWorkshopLoyaltyVouchers() {
          return [];
        },
      },
      catalogRepo: {},
      auditRepo: {},
      rateService: {},
    });

    const dash = await workshopSvc.getWorkshopDashboard(22);
    expect(dash.agreement.commission_rate).toBe(0);
    expect(dash.agreement.loyalty_reimbursement_crc).toBe(0);
    expect(dash.charts.quotesByStatus).toHaveLength(2);
    expect(dash.charts.ordersByStatus).toHaveLength(2);
    expect(dash.charts.topInventorySystems).toHaveLength(2);
    expect(dash.charts.topInventorySystems[0].system_name).toBe('Motor y Cilindro');
    expect(dash.charts.topInventorySystems[0].stock_units).toBe(6);
  });

  test('auditRepository.getIntegritySnapshot agrega eventsByAction, aiExecutionsByAgent y dailyActivityTrend reales', async () => {
    jest.spyOn(models.PaymentTransaction, 'findAll').mockResolvedValueOnce([]);
    jest.spyOn(models.MotorHourReading, 'findAll').mockResolvedValueOnce([]);
    jest.spyOn(models.MotorHourReading, 'count').mockResolvedValueOnce(10).mockResolvedValueOnce(1);
    jest.spyOn(models.LoyaltyServiceLog, 'findAll').mockResolvedValueOnce([]);

    jest.spyOn(models.AiExecutionLog, 'findAll').mockImplementation(async (opts = {}) => {
      if (opts?.group) {
        return [
          {
            agent_number: 1,
            agent_name: 'Compatibilidad OEM',
            status: AI_EXECUTION_STATUSES.EXITOSO,
            count: '8',
          },
          {
            agent_number: 1,
            agent_name: 'Compatibilidad OEM',
            status: AI_EXECUTION_STATUSES.ERROR,
            count: '2',
          },
        ];
      }
      return [];
    });

    jest.spyOn(models.AuditLog, 'findAll').mockImplementation(async (opts = {}) => {
      if (opts?.group?.includes('action')) {
        return [
          { action: 'ORDER_CREATED', count: '14' },
          { action: 'LOGIN_SUCCESS', count: '9' },
        ];
      }
      return [
        { date: '2026-12-09', count: '11' },
        { date: '2026-12-08', count: '5' },
      ];
    });

    const rawSnap = await auditRepository.getIntegritySnapshot({ limit: 20 });
    expect(rawSnap.charts.eventsByAction).toEqual([
      { action: 'ORDER_CREATED', label: 'ORDER_CREATED', count: 14 },
      { action: 'LOGIN_SUCCESS', label: 'LOGIN_SUCCESS', count: 9 },
    ]);
    expect(rawSnap.charts.aiExecutionsByAgent[0]).toMatchObject({
      agent_number: 1,
      success: 8,
      error: 2,
      total: 10,
      success_rate_pct: 80,
    });
    expect(rawSnap.charts.dailyActivityTrend[0].date).toBe('2026-12-08');

    const auditSvc = createAuditService({
      auditRepo: {
        async getIntegritySnapshot() {
          return { read_only: true, summary: {}, payment_transactions: [] };
        },
      },
    });
    const fallbackSafe = await auditSvc.getSystemIntegritySnapshot();
    expect(fallbackSafe.charts).toEqual({
      eventsByAction: [],
      aiExecutionsByAgent: [],
      dailyActivityTrend: [],
    });
  });

  test('orderAndLogisticsService.getBuyerDashboard y GET /api/v1/orders/my-dashboard devuelven charts reales y cumplen RBAC', async () => {
    const buyerSvc = createOrderAndLogisticsService({
      operationsRepo: {
        async listOrdersByBuyer() {
          return [
            {
              id: 1,
              order_code: 'APEX-001',
              status: ORDER_STATUSES.ENTREGADA,
              total_usd: 150,
              total_crc: 76920,
              trackingEvents: [],
              items: [
                {
                  quantity: 1,
                  subtotal_usd: 150,
                  subtotal_crc: 76920,
                  oemPart: { system_name: 'Motor y Cilindro' },
                },
              ],
            },
            {
              id: 2,
              order_code: 'APEX-002',
              status: ORDER_STATUSES.RUTA_LOCAL,
              total_usd: 60,
              total_crc: 30768,
              trackingEvents: [],
              oemPart: { system_name: 'Sistema de Frenos' },
              items: [],
            },
          ];
        },
        async listBuyerGarageWithMaintenancePlans() {
          return {
            garageEntries: [
              {
                id: 5,
                motorcycle_id: 10,
                nickname: 'Mi YZ450F',
                total_engine_hours: 12,
                motorcycle: { id: 10, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
              },
            ],
            maintenancePlans: [
              {
                id: 99,
                motorcycle_id: 10,
                user_id: 4,
                task_title: 'Cambio de aceite motor 4T',
                system_name: 'Sistema de Lubricación',
                interval_hours: 15,
                last_service_hours: 0,
                warning_threshold_pct: 85,
              },
            ],
          };
        },
      },
      catalogRepo: {},
      auditRepo: {},
    });

    const dash = await buyerSvc.getBuyerDashboard(4);
    expect(dash.metrics.total_orders).toBe(2);
    expect(dash.metrics.active_orders).toBe(1);
    expect(dash.charts.ordersByStatus).toHaveLength(2);
    expect(dash.charts.spendingBySystem[0].system_name).toBe('Motor y Cilindro');
    expect(dash.charts.spendingBySystem[0].total_usd).toBe(150);
    expect(dash.charts.garageMaintenanceProgress).toHaveLength(1);
    expect(dash.charts.garageMaintenanceProgress[0].progress_pct).toBe(80);

    // HTTP RBAC
    const app = createApp();
    const unauth = await request(app).get('/api/v1/orders/my-dashboard');
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/v1/orders/my-dashboard')
      .set('Authorization', `Bearer ${signToken(2, USER_ROLES.COLABORADOR)}`);
    expect(forbidden.status).toBe(403);

    jest.spyOn(orderAndLogisticsService, 'getBuyerDashboard').mockResolvedValueOnce(dash);
    const okRes = await request(app)
      .get('/api/v1/orders/my-dashboard')
      .set('Authorization', `Bearer ${signToken(4, USER_ROLES.COMPRADOR)}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.charts.spendingBySystem).toHaveLength(2);
  });
});
