import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import { Op } from 'sequelize';
import { env } from '../config/env.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { createApp } from '../app.js';
import { models, sequelize } from '../models/index.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { auditService, createAuditService } from '../services/auditService.js';

function signToken(id, role) {
  return jwt.sign(
    { id, email: `${role}@apexcr.com`, role, status: USER_STATUSES.ACTIVO },
    env.jwt.secret,
    { expiresIn: '1h' }
  );
}

describe('Reporte Automatizado de Trazabilidad OEM (Sequelize, CSV BOM y RBAC)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await sequelize.close().catch(() => {});
  });

  test('arma cadena completa OEM -> Taller/Evidencia -> Órdenes/Hitos -> Garantías/Auditoría y calcula traceability_score_pct determinista', async () => {
    const svc = createAuditService({
      rateService: {
        async getCurrentRate() {
          return { sell_rate: 512.8, source: 'BCCR' };
        },
      },
      auditRepo: {
        async fetchPartsTraceabilityDataset() {
          return {
            availableSystems: ['Motor y Cilindro', 'Sistema de Frenos'],
            parts: [
              {
                id: 10,
                oem_code: '5TA-11311-00-00',
                superseded_by_code: '5TA-11311-10-00',
                name: 'Cilindro Completo Yamaha YZ250F',
                system_name: 'Motor y Cilindro',
                verification_level: 'verificado',
                reference_usd: 320,
                mesh_node_id: 'Part1',
                motorcycle: { id: 1, brand: 'Yamaha', model: 'YZ250F', year: 2024, engine_cc: 250 },
              },
              {
                id: 11,
                oem_code: 'B2W-2581T-00-00',
                superseded_by_code: null,
                name: 'Disco de Freno Delantero',
                system_name: 'Sistema de Frenos',
                verification_level: 'orientativo',
                reference_usd: 85,
                mesh_node_id: 'Part11',
                motorcycle: { id: 1, brand: 'Yamaha', model: 'YZ250F', year: 2024, engine_cc: 250 },
              },
            ],
            successorParts: [
              {
                id: 15,
                oem_code: '5TA-11311-10-00',
                name: 'Cilindro Actualizado Yamaha YZ250F',
                system_name: 'Motor y Cilindro',
                verification_level: 'verificado',
                motorcycle: { id: 1, brand: 'Yamaha', model: 'YZ250F', year: 2026, engine_cc: 250 },
              },
            ],
            offers: [
              {
                id: 40,
                oem_part_id: 10,
                workshop_id: 2,
                moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
                availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
                delivery_days: 1,
                stock_qty: 3,
                price_usd: 330,
                price_crc: 169224,
                evidence_url: '/uploads/evidences/factura-yamaha-01.pdf',
                workshop: {
                  id: 2,
                  business_name: 'MotoASAP Performance CR',
                  province: 'San José',
                  canton: 'Curridabat',
                  approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
                  agreement_status: 'active',
                },
              },
              {
                id: 41,
                oem_part_id: 11,
                workshop_id: 3,
                moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
                availability_type: AVAILABILITY_TYPES.IMPORTACION,
                delivery_days: 9,
                stock_qty: 1,
                price_usd: 90,
                evidence_url: null,
                workshop: {
                  id: 3,
                  business_name: 'Taller En Revisión',
                  province: 'Alajuela',
                  approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
                },
              },
            ],
            orderItems: [
              {
                id: 101,
                oem_part_id: 10,
                quantity: 1,
                order: {
                  id: 500,
                  order_code: 'APEX-20261209-AAA1',
                  status: ORDER_STATUSES.ENTREGADA,
                  total_usd: 330,
                  total_crc: 169224,
                  created_at: '2026-12-08T14:00:00.000Z',
                  workshop: { id: 2, business_name: 'MotoASAP Performance CR', province: 'San José' },
                  trackingEvents: [
                    {
                      id: 2,
                      milestone: ORDER_STATUSES.ENTREGADA,
                      location: 'San José',
                      description: 'Entregado al piloto',
                      event_date: '2026-12-09T10:00:00.000Z',
                    },
                    {
                      id: 1,
                      milestone: ORDER_STATUSES.CONFIRMADA,
                      location: 'Curridabat',
                      description: 'Orden confirmada',
                      event_date: '2026-12-08T14:05:00.000Z',
                    },
                  ],
                  warrantyClaims: [
                    {
                      id: 77,
                      reason: 'Empaque adicional requerido',
                      description: 'Consulta preventiva de garantía',
                      status: WARRANTY_STATUSES.ABIERTO,
                      created_at: '2026-12-09T12:00:00.000Z',
                    },
                  ],
                },
              },
            ],
            directOrders: [],
            auditLogs: [
              {
                id: 88,
                actor_id: 1,
                actor_role: USER_ROLES.ADMIN,
                action: 'ADMIN_INVENTORY_MODERATED',
                entity_type: 'WorkshopInventory',
                entity_id: '40',
                created_at: '2026-12-08T11:00:00.000Z',
                actor: { id: 1, full_name: 'Admin CR', email: 'admin.secret@apexcr.com', role: 'admin' },
                details: { email: 'admin.secret@apexcr.com', status: 'aprobado_produccion' },
              },
            ],
          };
        },
      },
    });

    const report = await svc.getAutomatedPartsTraceabilityReport({ oem_code: '5TA', limit: 12 });
    expect(report.read_only).toBe(true);
    expect(report.available_systems).toEqual(['Motor y Cilindro', 'Sistema de Frenos']);
    expect(report.summary.total_traced_parts).toBe(2);
    expect(report.summary.verified_oem_count).toBe(1);
    expect(report.summary.with_evidence_count).toBe(1);
    expect(report.summary.total_linked_orders).toBe(1);
    expect(report.summary.open_warranty_claims).toBe(1);
    expect(report.summary.avg_traceability_score_pct).toBe(50);
    expect(report.summary.exchange_rate_used).toBe(512.8);

    const tracedPart = report.items[0];
    expect(tracedPart.traceability_score_pct).toBe(100);
    expect(tracedPart.successor_part?.oem_code).toBe('5TA-11311-10-00');
    expect(tracedPart.reference_crc).toBe(164096);
    expect(tracedPart.supply_offers[0].has_valid_evidence).toBe(true);
    expect(tracedPart.orders[0].milestones[0].milestone).toBe(ORDER_STATUSES.CONFIRMADA);
    expect(tracedPart.orders[0].milestones[1].milestone).toBe(ORDER_STATUSES.ENTREGADA);
    expect(tracedPart.warranty_claims).toHaveLength(1);
    expect(tracedPart.audit_logs[0].details.email).toBe('ad***@apexcr.com');

    const untracedPart = report.items[1];
    expect(untracedPart.traceability_score_pct).toBe(0);

    // Exportación CSV con UTF-8 BOM y columnas de trazabilidad
    const csvRes = await svc.exportPartsTraceabilityCsv({ oem_code: '5TA' });
    expect(csvRes.filename).toMatch(/^apex-oem-cr-trazabilidad-.*\.csv$/);
    expect(csvRes.total_rows).toBe(2);
    expect(csvRes.csvContent.startsWith('\uFEFF')).toBe(true);
    expect(csvRes.csvContent).toContain('5TA-11311-00-00');
    expect(csvRes.csvContent).toContain('APEX-20261209-AAA1');
  });

  test('auditRepository.fetchPartsTraceabilityDataset prioriza piezas activas en MySQL cuando no hay filtros', async () => {
    jest.spyOn(models.OemPart, 'findAll').mockImplementation(async (opts = {}) => {
      if (opts?.group?.includes('system_name')) {
        return [{ system_name: 'Motor y Cilindro' }];
      }
      if (opts?.where?.superseded_by_code) {
        return [];
      }
      if (opts?.where?.id && opts.where.id[Op.in]) {
        return [
          {
            id: 99,
            oem_code: '5TA-11311-00-00',
            name: 'Cilindro YZ250F',
            system_name: 'Motor y Cilindro',
            verification_level: 'verificado',
          },
        ];
      }
      return [];
    });
    jest.spyOn(models.OrderItem, 'findAll').mockResolvedValueOnce([{ oem_part_id: 99 }]).mockResolvedValueOnce([]);
    jest.spyOn(models.Order, 'findAll').mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    jest.spyOn(models.WorkshopInventory, 'findAll').mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    jest.spyOn(models.AuditLog, 'findAll').mockResolvedValueOnce([]);

    const dataset = await auditRepository.fetchPartsTraceabilityDataset({ limit: 5 });
    expect(dataset.availableSystems).toEqual(['Motor y Cilindro']);
    expect(dataset.parts).toHaveLength(1);
    expect(dataset.parts[0].oem_code).toBe('5TA-11311-00-00');
  });

  test('endpoints HTTP /api/v1/audit/parts-traceability y /export/csv aplican RBAC (401/403/200)', async () => {
    const app = createApp();

    const unauth = await request(app).get('/api/v1/audit/parts-traceability');
    expect(unauth.statusCode).toBe(401);

    const buyerForbidden = await request(app)
      .get('/api/v1/audit/parts-traceability')
      .set('Authorization', `Bearer ${signToken(4, USER_ROLES.COMPRADOR)}`);
    expect(buyerForbidden.statusCode).toBe(403);

    const workshopForbidden = await request(app)
      .get('/api/v1/audit/parts-traceability/export/csv')
      .set('Authorization', `Bearer ${signToken(2, USER_ROLES.COLABORADOR)}`);
    expect(workshopForbidden.statusCode).toBe(403);

    const sampleReport = {
      read_only: true,
      available_systems: ['Motor y Cilindro'],
      summary: {
        total_traced_parts: 1,
        verified_oem_count: 1,
        with_evidence_count: 1,
        total_linked_orders: 1,
        open_warranty_claims: 0,
        avg_traceability_score_pct: 100,
        exchange_rate_used: 512.8,
        generated_at: '2026-12-10T10:00:00.000Z',
      },
      items: [{ id: 10, oem_code: '5TA-11311-00-00', traceability_score_pct: 100 }],
    };

    jest.spyOn(auditService, 'getAutomatedPartsTraceabilityReport').mockResolvedValueOnce(sampleReport);
    const auditorOk = await request(app)
      .get('/api/v1/audit/parts-traceability?oem_code=5TA')
      .set('Authorization', `Bearer ${signToken(9, USER_ROLES.AUDITOR)}`);
    expect(auditorOk.statusCode).toBe(200);
    expect(auditorOk.body.success).toBe(true);
    expect(auditorOk.body.data.summary.avg_traceability_score_pct).toBe(100);

    jest.spyOn(auditService, 'exportPartsTraceabilityCsv').mockResolvedValueOnce({
      filename: 'apex-oem-cr-trazabilidad-2026-12-10.csv',
      total_rows: 1,
      csvContent: '\uFEFFpart_id,oem_code\r\n10,5TA-11311-00-00',
    });
    const adminCsvOk = await request(app)
      .get('/api/v1/audit/parts-traceability/export/csv')
      .set('Authorization', `Bearer ${signToken(1, USER_ROLES.ADMIN)}`);
    expect(adminCsvOk.statusCode).toBe(200);
    expect(adminCsvOk.headers['content-type']).toMatch(/text\/csv/);
    expect(adminCsvOk.text).toContain('5TA-11311-00-00');
  });
});
