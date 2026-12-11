import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import {
  AI_EXECUTION_STATUSES,
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { createApp } from '../app.js';
import { AGENT_REGISTRY, ARCHITECTURE_LAYERS } from '../agents/agentRegistry.js';
import { createAgentOrchestrator } from '../agents/agentOrchestrator.js';
import { createLlmClient } from '../agents/llmClient.js';
import * as aiAgentsFacade from '../services/aiAgentsFacadeService.js';
import {
  loadMarkdownLegalDocuments,
  retrieveAuthorizedChunksLive,
} from '../agents/ragKnowledgeBase.js';
import { createN8nClient } from '../integrations/n8nClient.js';
import { createAdminModerationService } from '../services/adminModerationService.js';
import { createOrderAndLogisticsService } from '../services/orderAndLogisticsService.js';
import { createPrivacyService } from '../services/privacyService.js';
import { createPricingService } from '../services/pricingService.js';
import { createWishlistService } from '../services/wishlistService.js';
import {
  createN8nController,
  verifyN8nSecret,
} from '../controllers/n8nController.js';
import { errorHandler } from '../middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

function createAgentTestOrchestrator() {
  const aiLogs = [];

  const mockParts = [
    {
      id: 2,
      motorcycle_id: 1,
      model_3d_id: 1,
      mesh_node_id: 'mesh_ktm300_tps_sensor_01',
      system_name: 'Motor y Cilindro',
      oem_code: '55430038000',
      superseded_by_code: null,
      name: 'Sensor TPS',
      verification_level: 'verificado',
      reference_usd: 145.0,
      reference_crc: 74356.0,
      approved_offers_count: 1,
    },
  ];

  const pendingItems = [
    {
      id: 10,
      workshop_id: 1,
      oem_part_id: 2,
      price_usd: 260.0, // >79% sobre reference_usd=145 -> anomalía >40%
      evidence_url: null,
      moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
      oemPart: {
        id: 2,
        oem_code: '55430038000',
        name: 'Sensor TPS',
        reference_usd: 145.0,
      },
    },
  ];

  const aiRepo = {
    async logExecution(entry) {
      const created = { id: aiLogs.length + 1, ...entry };
      aiLogs.push(created);
      return created;
    },
    async listExecutionLogs() {
      return aiLogs;
    },
    async getPendingModerationItems() {
      return pendingItems;
    },
    async getAllInventoryWithParts() {
      return pendingItems;
    },
  };

  const catalogSvc = {
    async searchOemParts({ q }) {
      const term = String(q || '').toLowerCase();
      const filtered = mockParts.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.oem_code.toLowerCase().includes(term) ||
          term.includes('tps')
      );
      return { items: filtered, total: filtered.length };
    },
  };

  const catalogRepo = {
    async searchParts({ q, oem_code }) {
      const term = String(q || oem_code || '').toLowerCase();
      const filtered = mockParts.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.oem_code.toLowerCase().includes(term)
      );
      return { items: filtered, total: filtered.length };
    },
  };

  const orchestrator = createAgentOrchestrator({
    aiRepo,
    catalogRepo,
    catalogSvc,
  });

  return { orchestrator, aiLogs };
}

describe('Paso 5: 17 AI Agents, RAG Grounding, AiExecutionLog & n8n Webhooks', () => {
  test('registers all 17 official agents (1-11 and 17 visible, 12-16 segundo_plano) with role filtering', () => {
    const { orchestrator } = createAgentTestOrchestrator();
    expect(AGENT_REGISTRY).toHaveLength(17);

    const buyerCatalog = orchestrator.listAgents(USER_ROLES.COMPRADOR);
    expect(buyerCatalog).toHaveLength(17);
    expect(buyerCatalog.filter((a) => a.visibility === 'visible')).toHaveLength(12);
    expect(buyerCatalog.filter((a) => a.visibility === 'segundo_plano')).toHaveLength(5);

    const agent1 = buyerCatalog.find((a) => a.agent_number === 1);
    const agent13 = buyerCatalog.find((a) => a.agent_number === 13);
    const agent17 = buyerCatalog.find((a) => a.agent_number === 17);
    expect(agent1.enabled_for_user).toBe(true);
    expect(agent13.enabled_for_user).toBe(false);
    expect(agent17.enabled_for_user).toBe(true);
    expect(agent17.architecture_layer).toBe(1);
  });

  test('executes Agent 01 (OEM Search), redacts PII in AiExecutionLog, and records latency', async () => {
    const { orchestrator, aiLogs } = createAgentTestOrchestrator();

    const result = await orchestrator.executeAgent(
      1,
      { id: 4, role: USER_ROLES.COMPRADOR },
      { query: 'TPS contacto daniel@apexcr.com telefono +506 8844-1122' }
    );

    expect(result.agent_number).toBe(1);
    expect(result.status).toBe(AI_EXECUTION_STATUSES.EXITOSO);
    expect(result.data.candidates).toHaveLength(1);
    expect(result.data.candidates[0].oem_code).toBe('55430038000');

    expect(aiLogs).toHaveLength(1);
    expect(aiLogs[0].sanitized_input).not.toContain('daniel@apexcr.com');
    expect(aiLogs[0].sanitized_input).not.toContain('8844-1122');
    expect(aiLogs[0].sanitized_input).toContain('[EMAIL_REDACTED]');
    expect(aiLogs[0].sanitized_input).toContain('[PHONE_REDACTED]');
    expect(typeof aiLogs[0].latency_ms).toBe('number');
  });

  test('executes Agent 08 (RAG) with verifiable citation and refuses hallucination on unknown topics', async () => {
    const { orchestrator, aiLogs } = createAgentTestOrchestrator();

    const groundedResponse = await orchestrator.executeAgent(
      8,
      { id: 4, role: USER_ROLES.COMPRADOR },
      { question: 'Cuál es la política de garantía OEM y evidencia para reclamos?' }
    );

    expect(groundedResponse.data.grounded).toBe(true);
    expect(groundedResponse.sources_cited).toContain('[Fuente: Política de Garantía OEM v1.4]');
    expect(groundedResponse.summary).toContain('[Fuente: Política de Garantía OEM v1.4]');

    const ungroundedResponse = await orchestrator.executeAgent(
      8,
      { id: 4, role: USER_ROLES.COMPRADOR },
      { question: 'Receta de arroz con pollo y temperatura del horno' }
    );

    expect(ungroundedResponse.data.grounded).toBe(false);
    expect(ungroundedResponse.sources_cited).toEqual([]);
    expect(ungroundedResponse.summary).toContain('No existe evidencia autorizada');
    expect(aiLogs).toHaveLength(2);
  });

  test('executes Agent 13 (Pre-production Moderator) detecting anomalous price (>40% vs reference_usd)', async () => {
    const { orchestrator } = createAgentTestOrchestrator();

    const result = await orchestrator.executeAgent(13, { id: 1, role: USER_ROLES.ADMIN }, {});

    expect(result.agent_number).toBe(13);
    expect(result.data.high_risk_count).toBe(1);
    expect(result.data.evaluations[0].price_anomalous).toBe(true);
    expect(result.data.evaluations[0].risk_level).toBe('alto');
    expect(result.data.evaluations[0].recommendation).toBe('observar_anomalia');
  });

  test('blocks comprador with 403 when attempting admin-only Agent 10 or 13 and logs bloqueado_politica', async () => {
    const { orchestrator, aiLogs } = createAgentTestOrchestrator();

    await expect(
      orchestrator.executeAgent(10, { id: 4, role: USER_ROLES.COMPRADOR }, {})
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    await expect(
      orchestrator.executeAgent(13, { id: 4, role: USER_ROLES.COMPRADOR }, {})
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    expect(aiLogs).toHaveLength(2);
    expect(aiLogs[0].status).toBe(AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA);
    expect(aiLogs[1].status).toBe(AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA);
  });

  test('n8n webhook guard rejects missing/invalid x-n8n-secret with 401 and executes valid webhooks', async () => {
    const reqMissing = { headers: {} };
    const resMissing = createMockRes();
    verifyN8nSecret(reqMissing, resMissing, (err) => {
      errorHandler(err, reqMissing, resMissing, () => {});
    });
    expect(resMissing.statusCode).toBe(401);
    expect(resMissing.body.error.code).toBe('INVALID_N8N_SECRET');

    const auditEntries = [];
    const n8nController = createN8nController({
      bccrSyncRunner: async () => ({
        job: 'bccr_daily_sync',
        buy_rate: 506.4,
        sell_rate: 512.8,
        is_fallback: false,
      }),
      auditRepo: {
        async logAction(entry) {
          const rec = { id: auditEntries.length + 1, ...entry };
          auditEntries.push(rec);
          return rec;
        },
      },
      privacySvc: {
        async requestDataDeletion(userId, reason) {
          return {
            anonymized: true,
            deletionRequest: { id: 77, user_id: userId, reason, status: 'procesado' },
          };
        },
      },
    });

    const reqValid = { headers: { 'x-n8n-secret': env.n8n.webhookSecret } };
    let secretError = null;
    verifyN8nSecret(reqValid, createMockRes(), (err) => {
      secretError = err || null;
    });
    expect(secretError).toBeNull();

    const resBccr = createMockRes();
    await n8nController.bccrSyncWebhook(reqValid, resBccr, () => {});
    expect(resBccr.statusCode).toBe(200);
    expect(resBccr.body.data.sell_rate).toBe(512.8);

    const resNotif = createMockRes();
    await n8nController.notificationsWebhook(
      { ...reqValid, body: { event_type: 'taller_aprobado', entity_id: 1 } },
      resNotif,
      () => {}
    );
    expect(resNotif.statusCode).toBe(200);
    expect(resNotif.body.data.dispatched).toBe(true);
    expect(auditEntries).toHaveLength(1);

    const resPrivacy = createMockRes();
    await n8nController.privacyDeletionWebhook(
      {
        ...reqValid,
        body: { user_id: 4, reason: 'Solicitud vía flujo ARCO n8n.' },
      },
      resPrivacy,
      () => {}
    );
    expect(resPrivacy.statusCode).toBe(200);
    expect(resPrivacy.body.data.anonymized).toBe(true);
  });

  test('validates exported n8n workflow JSON files parse cleanly', () => {
    const workflowsDir = path.resolve(__dirname, '../../../n8n-workflows');
    const files = [
      '01_sincronizacion_diaria_bccr.json',
      '02_notificaciones_aprobacion_logistica.json',
      '03_baja_anonimizacion_ley8968.json',
    ];

    for (const fileName of files) {
      const raw = fs.readFileSync(path.join(workflowsDir, fileName), 'utf8');
      const parsed = JSON.parse(raw);
      expect(parsed.name).toBeTruthy();
      expect(Array.isArray(parsed.nodes)).toBe(true);
      expect(parsed.nodes.length).toBeGreaterThanOrEqual(3);
      expect(parsed.connections).toBeDefined();

      if (
        fileName === '02_notificaciones_aprobacion_logistica.json' ||
        fileName === '03_baja_anonimizacion_ley8968.json'
      ) {
        const triggerNode = parsed.nodes.find((n) => n.type === 'n8n-nodes-base.webhook');
        expect(triggerNode).toBeDefined();
        expect(triggerNode.parameters?.authentication).toBe('headerAuth');
        expect(triggerNode.credentials?.httpHeaderAuth?.name).toBe('x-n8n-secret');
      }
    }
  });
});

describe('Arquitectura 4 Capas y Lógica Enriquecida de los 16 Agentes', () => {
  test('expone exactamente 4 capas arquitectónicas y cubre los 16 agentes con metadata de capa', () => {
    expect(ARCHITECTURE_LAYERS).toHaveLength(4);
    for (const agent of AGENT_REGISTRY) {
      expect([1, 2, 3, 4]).toContain(agent.architecture_layer);
      expect(agent.layer_name).toBeTruthy();
      expect(agent.layer_key).toBeTruthy();
    }
  });

  test('Agentes 1-16 ejecutan dominio enriquecido (cadenas OEM, 4 dictámenes, mediana/dumping, horómetro CRM y SLA 24h/72h)', async () => {
    const nowMs = Date.now();
    const hoursAgoIso = (h) => new Date(nowMs - h * 60 * 60 * 1000).toISOString();

    const partsDb = [
      {
        id: 1,
        motorcycle_id: 10,
        oem_code: 'B2W-11311-00-00',
        superseded_by_code: 'B2W-11311-10-00',
        name: 'Cilindro OEM YZ450F (Antiguo)',
        system_name: 'Motor y Cilindro',
        mesh_node_id: 'Part1',
        verification_level: 'verificado',
        reference_usd: 420.0,
        reference_crc: 215376.0,
        approved_offers_count: 1,
      },
      {
        id: 2,
        motorcycle_id: 20,
        oem_code: 'B2W-11311-10-00',
        superseded_by_code: null,
        name: 'Cilindro OEM YZ450F Actualizado',
        system_name: 'Motor y Cilindro',
        mesh_node_id: 'Part1',
        verification_level: 'verificado',
        reference_usd: 430.0,
        reference_crc: 220504.0,
        approved_offers_count: 2,
      },
      {
        id: 3,
        motorcycle_id: 10,
        oem_code: '5TA-13440-00-00',
        superseded_by_code: null,
        name: 'Filtro Aceite OEM YZ450F',
        system_name: 'Lubricación y Motor',
        mesh_node_id: 'Part1_Filter',
        verification_level: 'verificado',
        reference_usd: 14.0,
        reference_crc: 7179.2,
        approved_offers_count: 3,
      },
    ];

    const pendingItems = [
      {
        id: 101,
        workshop_id: 1,
        oem_part_id: 1,
        price_usd: 425.0,
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        delivery_days: 9, // incoherente para inmediato_cr (>5 días)
        evidence_url: '/uploads/evidences/factura-101.jpg',
        moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
        oemPart: partsDb[0],
      },
    ];

    const allInventory = [
      {
        id: 201,
        workshop_id: 1,
        oem_part_id: 2,
        price_usd: 430.0,
        stock_qty: 4,
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: partsDb[1],
      },
      {
        id: 202,
        workshop_id: 2,
        oem_part_id: 2,
        price_usd: 440.0,
        stock_qty: 2,
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: partsDb[1],
      },
      {
        id: 203,
        workshop_id: 3,
        oem_part_id: 2,
        price_usd: 710.0, // >40% sobreprecio
        stock_qty: 1,
        availability_type: AVAILABILITY_TYPES.IMPORTACION,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: partsDb[1],
      },
      {
        id: 204,
        workshop_id: 4,
        oem_part_id: 2,
        price_usd: 190.0, // <-40% dumping_subvaloracion
        stock_qty: 3,
        availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
        moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
        oemPart: partsDb[1],
      },
    ];

    const aiLogs = [];
    const mockRateSvc = {
      async getCurrentRate() {
        return {
          sell_rate: 512.8,
          buy_rate: 506.4,
          effective_date: '2026-12-09',
          source: 'BCCR',
          is_fallback: true,
        };
      },
    };
    const orchestrator = createAgentOrchestrator({
      rateService: mockRateSvc,
      pricingSvc: createPricingService({ rateService: mockRateSvc }),
      aiRepo: {
        async logExecution(entry) {
          const rec = { id: aiLogs.length + 1, ...entry };
          aiLogs.push(rec);
          return rec;
        },
        async getUserGarageWithVehicles() {
          return [
            {
              id: 5,
              motorcycle_id: 20,
              nickname: 'YZ Pro',
              total_engine_hours: 44,
              motorcycle: { id: 20, brand: 'Yamaha', model: 'YZ450F', year: 2025 },
            },
          ];
        },
        async getOpenWarrantyClaims() {
          return [
            {
              id: 31,
              order_id: 77,
              evidence_url: '/uploads/evidences/claim-31.jpg',
              description: 'Falla prematura en sello mecánico después de 4 horas de uso.',
              created_at: hoursAgoIso(12),
              order: { created_at: hoursAgoIso(120) },
            },
          ];
        },
        async getExecutiveMetricsSummary() {
          return {
            totalVehicles: 10,
            totalParts: 60,
            approvedWorkshops: 8,
            pendingWorkshops: 2,
            totalOrders: 24,
            pendingInventory: 5,
            openClaims: 1,
          };
        },
        async getOrdersForReconciliation() {
          return [
            {
              part_price_usd: 100,
              freight_usd: 18,
              customs_usd: 29,
              delivery_usd: 8,
              total_usd: 155,
              total_crc: 79484,
            },
          ];
        },
        async getComplianceAuditSnapshot() {
          return {
            activeUsers: 10,
            anonymizedUsers: 1,
            activePolicies: 4,
            totalConsents: 40,
            pendingDeletionRequests: 0,
            retainedDeletionRequests: 1,
          };
        },
        async getPendingModerationItems() {
          return pendingItems;
        },
        async getAllInventoryWithParts() {
          return allInventory;
        },
        async getHighHourGarageEntries() {
          return {
            garageEntries: [
              {
                id: 9,
                user_id: 4,
                total_engine_hours: 46,
                user: { full_name: 'Daniel Ortega' },
                motorcycle: { brand: 'Yamaha', model: 'YZ450F', year: 2024 },
              },
            ],
            activeCrmLeads: [],
          };
        },
        async getInTransitOrdersWithEvents() {
          return [
            {
              id: 501,
              order_code: 'ORD-LOCAL-24',
              acquisition_mode: 'contacto_directo',
              status: 'en_transito',
              trackingEvents: [{ event_date: hoursAgoIso(30) }], // >= 24h y < 36h => riesgo_moderado
            },
            {
              id: 502,
              order_code: 'ORD-IMP-72',
              acquisition_mode: 'logistica_integral',
              status: 'en_transito',
              trackingEvents: [{ event_date: hoursAgoIso(120) }], // >= 72*1.5 => critico_estancado
            },
          ];
        },
      },
      catalogRepo: {
        async findOemPartById(id) {
          return partsDb.find((p) => p.id === Number(id)) || null;
        },
        async searchParts({ oem_code, q, motorcycle_id } = {}) {
          let filtered = partsDb;
          if (oem_code) {
            filtered = filtered.filter((p) => p.oem_code === oem_code);
          } else if (motorcycle_id) {
            filtered = filtered.filter((p) => p.motorcycle_id === Number(motorcycle_id));
          } else if (q) {
            const term = q.toLowerCase();
            filtered = filtered.filter(
              (p) =>
                p.name.toLowerCase().includes(term) || p.oem_code.toLowerCase().includes(term)
            );
          }
          return { items: filtered, total: filtered.length };
        },
      },
      catalogSvc: {
        async searchOemParts({ oem_code } = {}) {
          const items = oem_code ? partsDb.filter((p) => p.oem_code === oem_code) : partsDb;
          return { items, total: items.length };
        },
        async getPartDetailAndOffers(partId) {
          return {
            part: partsDb.find((p) => p.id === Number(partId)) || partsDb[1],
            offers_summary: {
              all_offers_sorted: [
                {
                  id: 1,
                  channel_type: 'local_cr',
                  comparable_total_crc: 220000,
                  comparable_total_usd: 429,
                  delivery_days: 1,
                },
                {
                  id: 2,
                  channel_type: 'importacion',
                  comparable_total_crc: 275000,
                  comparable_total_usd: 536,
                  delivery_days: 8,
                },
              ],
            },
          };
        },
      },
    });

    const buyer = { id: 4, role: USER_ROLES.COMPRADOR };
    const workshop = { id: 2, role: USER_ROLES.COLABORADOR };
    const admin = { id: 1, role: USER_ROLES.ADMIN };

    const a1 = await orchestrator.executeAgent(1, buyer, { query: 'Cilindro' });
    expect(a1.data.candidates[0].replacement_chain).toEqual(['B2W-11311-10-00']);
    expect(a1.data.availability_summary.with_superseded_chain).toBe(1);

    const a2 = await orchestrator.executeAgent(2, buyer, { oem_part_id: 1 });
    expect(a2.data.verdict).toBe('compatible_por_reemplazo_oem');

    const a3 = await orchestrator.executeAgent(3, buyer, { oem_code: '5TA-13440-00-00' });
    expect(a3.data.local_stock_summary.selected_approved_offers).toBe(3);

    const a4 = await orchestrator.executeAgent(4, buyer, { part_id: 2 });
    expect(a4.data.comparison_matrix.savings_crc).toBe(55000);
    expect(a4.data.comparison_matrix.days_saved).toBe(7);

    const a5 = await orchestrator.executeAgent(5, buyer, {
      part_name: 'Pistón forjado',
      motorcycle_id: 10,
    });
    expect(a5.data.criticality).toBe('inmoviliza_moto');

    const a6 = await orchestrator.executeAgent(6, buyer, { motorcycle_id: 10 });
    expect(a6.data.kit_parts).toHaveLength(1);
    expect(a6.data.used_fallback_catalog).toBe(false);
    expect(a6.data.estimated_savings_crc).toBeGreaterThan(0);

    const a7 = await orchestrator.executeAgent(7, workshop, {
      oem_code: 'B2W-11311-00-00',
      price_usd: 700,
      availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
      delivery_days: 8,
    });
    expect(a7.data.price_warning_over_40pct).toBe(true);
    expect(a7.data.delivery_coherent).toBe(false);
    expect(a7.data.ready_for_moderation).toBe(false);

    const a8 = await orchestrator.executeAgent(8, buyer, {
      question: 'Cómo presento un reclamo por garantía de pieza dañada?',
    });
    expect(a8.data.escalation_suggestion?.target_agent).toBe(9);

    const a9 = await orchestrator.executeAgent(9, buyer, { claim_id: 31 });
    expect(a9.data.auto_closed).toBe(false);
    expect(a9.data.analyzed_claims[0].within_warranty_window).toBe(true);

    const a10 = await orchestrator.executeAgent(10, admin, {});
    expect(a10.data.workshop_approval_rate_pct).toBe(80);
    expect(a10.data.operational_bottleneck).toBe('moderacion_inventario');

    const a11 = await orchestrator.executeAgent(11, admin, {});
    expect(a11.data.reconciliation.estimated_platform_margin_usd).toBe(8);
    expect(a11.data.reconciliation.workshop_settlement_usd).toBe(92);

    const cycle = await orchestrator.runBackgroundCycle(admin, {});
    expect(cycle.executed_count).toBe(5);
    const byNum = Object.fromEntries(cycle.results.map((r) => [r.agent_number, r]));

    expect(byNum[12].data.compliance_score).toBe(100);
    expect(byNum[13].data.evaluations[0].obsolete_oem_warning).toBe(true);
    expect(byNum[13].data.evaluations[0].delivery_coherent).toBe(false);
    expect(byNum[14].data.overpriced_count).toBe(1);
    expect(byNum[14].data.dumping_count).toBe(1);
    expect(byNum[14].data.part_medians[2]).toBe(435);
    expect(byNum[15].data.garage_alerts_count).toBe(1);
    expect(byNum[15].data.garage_maintenance_opportunities[0].target_pipeline_stage).toBe(
      'postventa_horometro'
    );
    expect(byNum[16].data.moderate_risk_count).toBe(1);
    expect(byNum[16].data.critical_stalled_count).toBe(1);
    expect(byNum[16].data.sla_policy).toEqual({ local_cr_hours: 24, importacion_hours: 72 });
  });

  test('Recomendador de Deseos y Compra Complementaria (módulo 17): calcula recomendaciones complementarias en MySQL, descuento 12% >= 3 pedidos y RBAC /wishlist/recommendations', async () => {
    const catalogPool = [
      {
        id: 301,
        motorcycle_id: 10,
        oem_code: 'B2W-11311-00-00',
        name: 'Cilindro Nikasil YZ450F',
        system_name: 'Motor, Cilindro y Pistón',
        reference_usd: 420.0,
        image_url: '/images/parts/cylinders/cylinders-01.png',
        motorcycle: { id: 10, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
        workshopOffers: [],
      },
      {
        id: 302,
        motorcycle_id: 10,
        oem_code: 'B2W-11181-00-00',
        name: 'Empaque de Culata y Cilindro OEM',
        system_name: 'Empaques y Sellado',
        reference_usd: 50.0,
        image_url: '/images/parts/gaskets/gaskets-01.jpg',
        motorcycle: { id: 10, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
        workshopOffers: [
          {
            id: 901,
            price_usd: 50.0,
            stock_qty: 3,
            availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: { id: 1, business_name: 'MotoASAP' },
          },
        ],
      },
      {
        id: 303,
        motorcycle_id: 10,
        oem_code: '5TA-13440-00-00',
        name: 'Filtro de Aceite OEM Racing',
        system_name: 'Lubricación y Filtro OEM',
        reference_usd: 20.0,
        image_url: '/images/parts/filters/filters-01.jpg',
        motorcycle: { id: 10, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
        workshopOffers: [],
      },
    ];

    const buildWishlistSvcForOrdersCount = (ordersCount) => {
      const orders = Array.from({ length: ordersCount }, (_, i) => ({
        id: i + 1,
        buyer_id: 4,
        status: 'entregada',
        oem_part_id: 301,
        oemPart: catalogPool[0],
        items: [{ oem_part_id: 301, oemPart: catalogPool[0] }],
      }));

      return createWishlistService({
        wishlistRepo: {
          listByUser: jest.fn(async () => [
            {
              id: 77,
              user_id: 4,
              oem_part_id: 301,
              oemPart: catalogPool[0],
            },
          ]),
        },
        rateService: {
          getCurrentRate: jest.fn(async () => ({ sell_rate: 500.0, buy_rate: 492.0, source: 'BCCR' })),
        },
        models: {
          Order: { findAll: jest.fn(async () => orders) },
          OrderItem: {},
          WishlistAlert: {},
          UserGarage: {
            findAll: jest.fn(async () => [
              {
                id: 5,
                user_id: 4,
                motorcycle_id: 10,
                motorcycle: { id: 10, brand: 'Yamaha', model: 'YZ450F', year: 2024 },
              },
            ]),
          },
          OemPart: {
            findAll: jest.fn(async () => catalogPool.filter((p) => p.id !== 301)),
          },
          WorkshopInventory: {},
          MotorcycleCatalog: {},
          Workshop: {},
        },
      });
    };

    const twoOrdersSvc = buildWishlistSvcForOrdersCount(2);
    const recTwo = await twoOrdersSvc.getComplementaryRecommendations(4, { limit: 4 });
    expect(recTwo.totalOrders).toBe(2);
    expect(recTwo.discountEligible).toBe(false);
    expect(recTwo.discountPercent).toBe(0);
    expect(recTwo.ordersRemainingForDiscount).toBe(1);
    expect(recTwo.progressMessage).toContain('descuento automático por cliente frecuente');
    expect(recTwo.progressMessage).not.toMatch(/amazon|Agente #17|Recomendaciones IA/i);
    expect(recTwo.recommendations.length).toBeGreaterThan(0);
    expect(recTwo.recommendations.every((r) => r.oem_part_id !== 301)).toBe(true);
    expect(recTwo.recommendations[0].discounted_usd).toBe(50);

    const fourOrdersSvc = buildWishlistSvcForOrdersCount(4);
    const recFour = await fourOrdersSvc.getComplementaryRecommendations(4, { limit: 4 });
    expect(recFour.totalOrders).toBe(4);
    expect(recFour.discountEligible).toBe(true);
    expect(recFour.discountPercent).toBe(12);
    expect(recFour.progressMessage).toContain('Descuento automático por cliente frecuente (3+ pedidos)');
    expect(recFour.progressMessage).not.toMatch(/amazon|Agente #17|Recomendaciones IA/i);
    expect(recFour.recommendations[0].reference_usd).toBe(50);
    expect(recFour.recommendations[0].discounted_usd).toBe(44);
    expect(recFour.recommendations[0].savings_usd).toBe(6);
    expect(recFour.recommendations[0].savings_crc).toBe(3000);
    expect(recFour.sources_cited).toContain('oem_parts');

    const aiLogs = [];
    const orchestrator = createAgentOrchestrator({
      wishlistSvc: fourOrdersSvc,
      aiRepo: {
        logExecution: jest.fn(async (e) => {
          const rec = { id: aiLogs.length + 1, ...e };
          aiLogs.push(rec);
          return rec;
        }),
        findDemoBuyerUser: jest.fn(async () => ({ id: 4 })),
      },
    });

    const a17Admin = await orchestrator.executeAgent(17, { id: 1, role: USER_ROLES.ADMIN }, {});
    expect(a17Admin.agent_number).toBe(17);
    expect(a17Admin.summary).toContain('Recomendador de Deseos y Compra Complementaria');
    expect(a17Admin.summary).not.toMatch(/amazon|Agente #17/i);
    expect(a17Admin.data.discountEligible).toBe(true);
    expect(a17Admin.data.totalOrders).toBe(4);

    const app = createApp();
    const unauth = await request(app).get('/api/v1/wishlist/recommendations');
    expect(unauth.statusCode).toBe(401);

    const adminToken = jwt.sign(
      { id: 1, email: 'admin@apexcr.com', role: USER_ROLES.ADMIN, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );
    const forbidden = await request(app)
      .get('/api/v1/wishlist/recommendations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forbidden.statusCode).toBe(403);
  });

  test('Previene IDOR en Agentes #2 y #17: comprador ignora input.user_id y fuerza actorUser.id', async () => {
    const requestedGarageUserIds = [];
    const requestedRecUserIds = [];

    const orchestrator = createAgentOrchestrator({
      catalogRepo: {
        async findOemPartById(id) {
          return {
            id: Number(id),
            oem_code: '5TA-11311-00-00',
            name: 'Cilindro OEM',
            motorcycle_id: 10,
          };
        },
        async searchParts() {
          return { items: [{ id: 1, oem_code: '5TA-11311-00-00', name: 'Cilindro OEM', motorcycle_id: 10 }] };
        },
      },
      aiRepo: {
        async getUserGarageWithVehicles(userId) {
          requestedGarageUserIds.push(userId);
          return [{ motorcycle_id: 10, motorcycle: { brand: 'Yamaha', model: 'YZ450F', year: 2024 } }];
        },
        async logExecution(entry) {
          return entry;
        },
        async findDemoBuyerUser() {
          return { id: 999 };
        },
      },
      wishlistSvc: {
        async getComplementaryRecommendations(userId) {
          requestedRecUserIds.push(userId);
          return {
            totalOrders: 1,
            discountEligible: false,
            discountPercent: 0,
            ordersRemainingForDiscount: 2,
            recommendations: [],
            sources_cited: ['orders'],
          };
        },
      },
    });

    await orchestrator.executeAgent(
      2,
      { id: 4, role: USER_ROLES.COMPRADOR },
      { oem_code: '5TA-11311-00-00', user_id: 999 }
    );
    expect(requestedGarageUserIds).toEqual([4]);

    await orchestrator.executeAgent(
      17,
      { id: 4, role: USER_ROLES.COMPRADOR },
      { user_id: 999 }
    );
    expect(requestedRecUserIds).toEqual([4]);

    // Admin sí puede consultar un user_id específico para auditoría/soporte
    await orchestrator.executeAgent(
      17,
      { id: 1, role: USER_ROLES.ADMIN },
      { user_id: 77 }
    );
    expect(requestedRecUserIds).toEqual([4, 77]);
  });

  test('env.ai.provider usa openrouter por defecto y llmClient.generateGroundedAgentAnalysis envía structuredSystemData sanitizado', async () => {
    if (!process.env.AI_PROVIDER) {
      expect(env.ai.provider).toBe('openrouter');
    }

    const postedCalls = [];
    const mockHttp = {
      async post(url, body, opts) {
        postedCalls.push({ url, body, opts });
        return {
          data: {
            choices: [
              {
                message: {
                  content: 'Análisis fundamentado: Cilindro 5TA-11311-00-00 disponible por $210 USD.',
                },
              },
            ],
          },
        };
      },
    };

    const client = createLlmClient({
      httpClient: mockHttp,
      aiConfig: {
        provider: 'openrouter',
        openrouterApiKey: 'sk-or-test-key-123456',
        deepseekApiKey: '',
        openaiApiKey: '',
      },
      allowNetworkInTest: true,
    });

    const res = await client.generateGroundedAgentAnalysis({
      agentName: 'Buscador Inteligente OEM',
      layerName: 'Capa 1 · Descubrimiento',
      userQuery: 'Cilindro 5TA-11311-00-00 correo juan@apexcr.com',
      structuredSystemData: {
        oem_code: '5TA-11311-00-00',
        price_usd: 210,
        national_id: '1-1111-1111',
        exact_address: 'Curridabat, 200m este',
        email: 'secreto@apexcr.com',
      },
      deterministicSummary: '1 repuesto encontrado: 5TA-11311-00-00.',
      citations: ['OemPart (Sequelize)'],
    });

    expect(res.ok).toBe(true);
    expect(res.provider).toBe('openrouter');
    expect(postedCalls).toHaveLength(1);
    expect(postedCalls[0].url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(postedCalls[0].opts.headers.Authorization).toBe('Bearer sk-or-test-key-123456');

    const promptText = postedCalls[0].body.messages[1].content;
    expect(promptText).toContain('structuredSystemData');
    expect(promptText).toContain('5TA-11311-00-00');
    expect(promptText).not.toContain('1-1111-1111');
    expect(promptText).not.toContain('Curridabat, 200m este');
    expect(promptText).not.toContain('juan@apexcr.com');

    // En NODE_ENV=test sin allowNetworkInTest no llama red externa y retorna respaldo determinista
    const testGuardedClient = createLlmClient({
      httpClient: mockHttp,
      aiConfig: { provider: 'openrouter', openrouterApiKey: 'sk-or-test-key-123456' },
      allowNetworkInTest: false,
    });
    const fallbackTestRes = await testGuardedClient.generateGroundedAgentAnalysis({
      agentName: 'Buscador Inteligente OEM',
      deterministicSummary: 'Resumen determinista local.',
    });
    expect(fallbackTestRes.usedFallback).toBe(true);
    expect(fallbackTestRes.provider).toBe('deterministic_local');
    expect(fallbackTestRes.text).toBe('Resumen determinista local.');
  });

  test('RAG indexa dinámicamente LegalPolicy de BD y archivos Markdown de docs/legal/', async () => {
    const markdownDocs = loadMarkdownLegalDocuments();
    expect(
      markdownDocs.some((d) => d.docTitle.includes('politica_privacidad_ley8968.md'))
    ).toBe(true);
    expect(
      markdownDocs.some((d) => d.docTitle.includes('terminos_condiciones_ia.md'))
    ).toBe(true);

    const mockPolicyModel = {
      async findAll() {
        return [
          {
            id: 99,
            policy_type: 'privacidad',
            version: 'v9.9-live',
            title: 'Política Dinámica BD Ley 8968',
            content:
              'La conservación contable mínima en MySQL es 5 años y OpenRouter recibe datos sin PII tras redacción automática.',
            is_active: true,
          },
        ];
      },
    };

    const liveRag = await retrieveAuthorizedChunksLive(
      'conservacion contable OpenRouter PII Ley 8968',
      { topK: 4, minScore: 0.15, policyModel: mockPolicyModel }
    );
    expect(liveRag.found).toBe(true);
    expect(
      liveRag.citations.some(
        (c) =>
          c.source === 'LegalPolicy_MySQL' &&
          c.title === 'Política Dinámica BD Ley 8968' &&
          c.version === 'v9.9-live'
      )
    ).toBe(true);

    // Respaldo seguro cuando BD no responde
    const offlineRag = await retrieveAuthorizedChunksLive('supervision humana agentes OpenRouter', {
      topK: 3,
      minScore: 0.15,
      policyModel: {
        async findAll() {
          throw new Error('DB_UNAVAILABLE');
        },
      },
    });
    expect(offlineRag.found).toBe(true);
    expect(offlineRag.citations.length).toBeGreaterThan(0);
    expect(offlineRag.citations[0]).toEqual(
      expect.objectContaining({
        source: expect.any(String),
        title: expect.any(String),
        version: expect.any(String),
      })
    );
  });

  test('n8nClient y servicios disparan webhooks 02 y 03 con x-n8n-secret sin bloquear ante fallo de red', async () => {
    const dispatches = [];
    const auditLogs = [];
    const mockHttp = {
      async post(url, payload, config) {
        if (url.includes('failing-endpoint')) {
          throw new Error('ETIMEDOUT');
        }
        dispatches.push({ url, payload, headers: config.headers });
        return { status: 200, data: { received: true } };
      },
    };

    const n8nSvc = createN8nClient({
      httpClient: mockHttp,
      n8nConfig: {
        webhookSecret: 'sec_test_n8n_2026',
        logisticsWebhookUrl: 'https://n8n.mock.cr/webhook/apex-oem-events',
        privacyDeletionWebhookUrl: 'https://n8n.mock.cr/webhook/apex-ley8968-baja',
        timeoutMs: 3000,
      },
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
          return entry;
        },
      },
    });

    const modSvc = createAdminModerationService({
      operationsRepo: {
        async findWorkshopById() {
          return { id: 12, business_name: 'Taller Escazú MX' };
        },
        async updateWorkshopReview(id, patch) {
          return { id, ...patch };
        },
        async findInventoryItemById() {
          return { id: 33, oem_part_id: 5, workshop_id: 12, moderation_status: 'pendiente_aprobacion' };
        },
        async updateInventoryModeration(id, patch) {
          return { id, ...patch };
        },
      },
      auditRepo: { async logAction(e) { auditLogs.push(e); return e; } },
      rateService: { async getCurrentRate() { return { sell_rate: 512.8 }; } },
      n8nSvc,
      runInTransaction: async (cb) => cb({}),
    });

    await modSvc.reviewWorkshop(1, 12, WORKSHOP_APPROVAL_STATUSES.APROBADO, 'Aprobado');
    await modSvc.moderateInventoryItem(1, 33, MODERATION_STATUSES.APROBADO_PRODUCCION, 'OK');

    const orderSvc = createOrderAndLogisticsService({
      operationsRepo: {
        async findOrderWithTracking() {
          return {
            id: 50,
            order_code: 'APEX-2026-0050',
            buyer_id: 4,
            status: ORDER_STATUSES.CONFIRMADA,
            workshop: { user_id: 3 },
          };
        },
        async createTrackingEvent(data) { return { id: 1, ...data }; },
        async updateOrderFields() {},
      },
      auditRepo: { async logAction(e) { auditLogs.push(e); return e; } },
      n8nSvc,
      runInTransaction: async (cb) => cb({}),
    });

    await orderSvc.addTrackingMilestone({ id: 1, role: USER_ROLES.ADMIN }, 50, {
      milestone: ORDER_STATUSES.DESPACHO_ORIGEN,
      description: 'Despachado desde Miami',
      location: 'Miami FL',
    });

    const privSvc = createPrivacyService({
      userRepo: {
        async findById() {
          return {
            id: 4,
            full_name: 'Ana Mora',
            email: 'ana@apexcr.com',
            role: USER_ROLES.COMPRADOR,
            status: USER_STATUSES.ACTIVO,
          };
        },
        async anonymizePersonalData() {
          return { id: 4, status: USER_STATUSES.ANONIMIZADO };
        },
      },
      legalRepo: {
        async getUserRetentionSummary() {
          return { activeTransitOrdersCount: 0, openWarrantyClaimsCount: 0, totalOrdersCount: 0 };
        },
        async createDeletionRequest(d) { return { id: 91, ...d }; },
      },
      auditRepo: { async logAction(e) { auditLogs.push(e); return e; } },
      emailClient: { async sendEmail() { return { ok: true }; } },
      n8nSvc,
      requirePasswordVerification: false,
      runInTransaction: async (cb) => cb({}),
    });

    await privSvc.requestDataDeletion(4, { reason: 'Solicitud de supresión ARCO completa.' });

    // Esperar microtasks no bloqueantes de webhooks y auditoría
    await new Promise((r) => setTimeout(r, 25));

    expect(dispatches.length).toBe(4);
    expect(dispatches[0].headers['x-n8n-secret']).toBe('sec_test_n8n_2026');
    expect(dispatches[0].payload.event_type).toBe('taller_aprobado');
    expect(dispatches[1].payload.event_type).toBe('repuesto_publicado');
    expect(dispatches[2].payload.event_type).toBe('hito_logistico');
    expect(dispatches[3].url).toBe('https://n8n.mock.cr/webhook/apex-ley8968-baja');
    expect(dispatches[3].payload.user_id).toBe(4);

    // Si n8n falla por timeout de red, triggerAccountDeletionWorkflow devuelve ok=false sin lanzar excepción
    const failingN8n = createN8nClient({
      httpClient: mockHttp,
      n8nConfig: {
        webhookSecret: 'sec_test_n8n_2026',
        privacyDeletionWebhookUrl: 'https://failing-endpoint.mock/webhook',
      },
      auditRepo: { async logAction(e) { auditLogs.push(e); return e; } },
    });
    const warnSpy = console.warn;
    console.warn = () => {};
    try {
      const failRes = await failingN8n.triggerAccountDeletionWorkflow({
        user_id: 4,
        reason: 'Prueba resiliencia',
      });
      expect(failRes.ok).toBe(false);
    } finally {
      console.warn = warnSpy;
    }
  });

  test('agentes declaran execution_mode razonamiento_llm_con_datos, fachada expone registro/orquestador y LLM parsea decisión JSON', async () => {
    expect(
      AGENT_REGISTRY.every(
        (a) =>
          a.execution_mode === 'razonamiento_llm_con_datos' &&
          a.engine === 'razonamiento_llm_con_datos'
      )
    ).toBe(true);

    expect(aiAgentsFacade.AGENT_REGISTRY).toBe(AGENT_REGISTRY);
    expect(typeof aiAgentsFacade.createAgentOrchestrator).toBe('function');
    expect(typeof aiAgentsFacade.generateGroundedAgentAnalysis).toBe('function');

    const jsonMockHttp = {
      async post() {
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    clasificacion: 'alerta_riesgo_operativo',
                    prioridad: 'alta',
                    recomendaciones_accionables: [
                      'Solicitar factura OEM verificada antes de aprobar oferta',
                      'Comparar precio contra mediana histórica de talleres',
                    ],
                    confianza: 0.94,
                    analisis_tecnico:
                      'Oferta con sobreprecio de 79% sobre referencia USD requiere revisión administrativa.',
                  }),
                },
              },
            ],
          },
        };
      },
    };

    const jsonClient = createLlmClient({
      httpClient: jsonMockHttp,
      aiConfig: { provider: 'openrouter', openrouterApiKey: 'sk-or-json-test' },
      allowNetworkInTest: true,
    });

    const jsonRes = await jsonClient.generateGroundedAgentAnalysis({
      agentNumber: 13,
      agentName: 'Moderador Automático de Originalidad y Publicaciones',
      structuredSystemData: { high_risk_count: 1 },
      deterministicSummary: 'Resumen base.',
      citations: ['WorkshopInventory'],
    });

    expect(jsonRes.ok).toBe(true);
    expect(jsonRes.execution_mode).toBe('razonamiento_llm_con_datos');
    expect(jsonRes.decision).toMatchObject({
      clasificacion: 'alerta_riesgo_operativo',
      prioridad: 'alta',
      confianza: 0.94,
    });
    expect(jsonRes.decision.recomendaciones_accionables).toHaveLength(2);
    expect(jsonRes.text).toContain('sobreprecio de 79%');

    // En NODE_ENV=test sin red genera respaldo determinista estructurado completo
    const fallbackClient = createLlmClient({
      httpClient: jsonMockHttp,
      aiConfig: { provider: 'openrouter', openrouterApiKey: 'sk-or-json-test' },
      allowNetworkInTest: false,
    });
    const fb = await fallbackClient.generateGroundedAgentAnalysis({
      agentNumber: 3,
      agentName: 'Diagnóstico Horómetro',
      structuredSystemData: {
        urgent_services: [{ task_title: 'Cambio de aceite y filtro' }],
      },
      deterministicSummary: 'Servicio vencido a las 15h.',
      citations: ['MotorHourReading'],
    });
    expect(fb.usedFallback).toBe(true);
    expect(fb.decision.clasificacion).toBe('mantenimiento_preventivo_urgente');
    expect(fb.decision.prioridad).toBe('alta');
    expect(fb.decision.recomendaciones_accionables.length).toBeGreaterThan(0);
  });

  test('persistPriorityAlert registra AI_AGENT_PRIORITY_ALERT en AuditLog y devuelve action_applied cuando prioridad es alta o critica', async () => {
    const priorityAlerts = [];
    const customOrchestrator = createAgentOrchestrator({
      aiRepo: {
        async logExecution(entry) {
          return { id: 501, ...entry };
        },
        async getPendingModerationItems() {
          return [
            {
              id: 88,
              workshop_id: 2,
              oem_part_id: 10,
              price_usd: 390,
              evidence_url: null,
              moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
              oemPart: { id: 10, oem_code: '5TA-11311-00-00', name: 'Cilindro', reference_usd: 200 },
            },
          ];
        },
      },
      auditRepo: {
        async logAction(entry) {
          const saved = { id: 700 + priorityAlerts.length, ...entry };
          priorityAlerts.push(saved);
          return saved;
        },
      },
    });

    const alertRes = await customOrchestrator.executeAgent(
      13,
      { id: 1, role: USER_ROLES.ADMIN },
      {}
    );
    expect(alertRes.decision.prioridad).toBe('alta');
    expect(alertRes.action_applied).toEqual({
      persisted: true,
      type: 'PRIORITY_ALERT_CREATED',
      alert_id: 700,
    });
    expect(priorityAlerts).toHaveLength(1);
    expect(priorityAlerts[0].action).toBe('AI_AGENT_PRIORITY_ALERT');
    expect(priorityAlerts[0].details.clasificacion).toBe('alerta_riesgo_operativo');
    expect(priorityAlerts[0].details.prioridad).toBe('alta');
    expect(priorityAlerts[0].details.recomendaciones_accionables.length).toBeGreaterThan(0);

    // Agentes especializados validan rol antes de ejecutarse
    const guardedSvc = aiAgentsFacade.createAiAgentService({
      models: { AiExecutionLog: { create: async (e) => e } },
      auditRepo: { async logAction(e) { return { id: 1, ...e }; } },
    });
    await expect(
      guardedSvc.executeSpecializedAgent(
        { id: 9, role: 'invitado_no_valido' },
        { agent_key: 'compatibility', oem_code: '5TA-11311-00-00' }
      )
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});
