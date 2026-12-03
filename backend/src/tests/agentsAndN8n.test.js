import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  USER_ROLES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { AGENT_REGISTRY } from '../agents/agentRegistry.js';
import { createAgentOrchestrator } from '../agents/agentOrchestrator.js';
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

describe('Paso 5: 16 AI Agents, RAG Grounding, AiExecutionLog & n8n Webhooks', () => {
  test('registers all 16 official agents (1-11 visible, 12-16 segundo_plano) with role filtering', () => {
    const { orchestrator } = createAgentTestOrchestrator();
    expect(AGENT_REGISTRY).toHaveLength(16);

    const buyerCatalog = orchestrator.listAgents(USER_ROLES.COMPRADOR);
    expect(buyerCatalog).toHaveLength(16);
    expect(buyerCatalog.filter((a) => a.visibility === 'visible')).toHaveLength(11);
    expect(buyerCatalog.filter((a) => a.visibility === 'segundo_plano')).toHaveLength(5);

    const agent1 = buyerCatalog.find((a) => a.agent_number === 1);
    const agent13 = buyerCatalog.find((a) => a.agent_number === 13);
    expect(agent1.enabled_for_user).toBe(true);
    expect(agent13.enabled_for_user).toBe(false);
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
    }
  });
});
