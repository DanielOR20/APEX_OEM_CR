import {
  ACQUISITION_MODES,
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { validateUploadFile } from '../middlewares/uploadMiddleware.js';
import { createWishlistService } from '../services/wishlistService.js';
import { createCatalogService } from '../services/catalogService.js';
import { createOrderAndLogisticsService } from '../services/orderAndLogisticsService.js';
import { createAdminModerationService } from '../services/adminModerationService.js';
import { createExchangeRateService } from '../services/exchangeRateService.js';
import { createPricingService } from '../services/pricingService.js';
import { createLlmClient } from '../agents/llmClient.js';

function createRateAndPricing() {
  const rateService = createExchangeRateService({
    bccrClient: { async fetchOfficialRates() { return { ok: false, reason: 'mock' }; } },
    integrationRepo: {
      async getLatestValidExchangeRate() {
        return {
          id: 1,
          currency: 'USD',
          buy_rate: 506.4,
          sell_rate: 512.8,
          effective_date: '2026-11-30',
          source: 'BCCR',
          status: 'seed',
          updated_at: new Date(),
        };
      },
      async saveExchangeRate(r) { return r; },
      async logExternalIntegration() { return {}; },
    },
  });
  const pricingService = createPricingService({ rateService });
  return { rateService, pricingService };
}

describe('Paso 6: Uploads, Wishlist, MaintenanceKits, Quote Acceptance, Admin Governance & LLM Fallback', () => {
  test('uploadMiddleware validates .glb and .png and rejects .exe / .js executables', () => {
    expect(
      validateUploadFile(
        { originalname: 'ktm-cylinder.glb', mimetype: 'model/gltf-binary' },
        'model3d'
      ).ok
    ).toBe(true);

    expect(
      validateUploadFile(
        { originalname: 'ktm-cylinder.glb', mimetype: 'application/octet-stream' },
        'model3d'
      ).ok
    ).toBe(true);

    expect(
      validateUploadFile(
        { originalname: 'factura-oem.png', mimetype: 'image/png' },
        'evidence'
      ).ok
    ).toBe(true);

    const exeRejected = validateUploadFile(
      { originalname: 'malware.exe', mimetype: 'application/octet-stream' },
      'evidence'
    );
    expect(exeRejected.ok).toBe(false);

    const jsRejected = validateUploadFile(
      { originalname: 'payload.js', mimetype: 'application/javascript' },
      'model3d'
    );
    expect(jsRejected.ok).toBe(false);
  });

  test('WishlistAlert tracks price/local availability with ownership check and MaintenanceKit calculates USD/CRC deterministically', async () => {
    const { rateService, pricingService } = createRateAndPricing();

    const parts = [
      {
        id: 10,
        oem_code: '5D3-13440-09-00',
        name: 'Filtro de Aceite',
        system_name: 'Lubricación',
        reference_usd: 14.5,
        workshopOffers: [
          {
            id: 1,
            price_usd: 16.5,
            stock_qty: 18,
            availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: { id: 1, business_name: 'Taller MotoASAP' },
          },
        ],
      },
      {
        id: 11,
        oem_code: '5TA-11311-00-00',
        name: 'Cilindro Nikasil',
        system_name: 'Motor',
        reference_usd: 540.0,
        workshopOffers: [],
      },
    ];

    const wishlistAlerts = [];
    const wishlistRepo = {
      async listByUser(userId) {
        return wishlistAlerts
          .filter((a) => a.user_id === userId)
          .map((a) => ({ ...a, oemPart: parts.find((p) => p.id === a.oem_part_id) }));
      },
      async saveAlert(data) {
        const rec = { id: wishlistAlerts.length + 1, ...data };
        wishlistAlerts.push(rec);
        return rec;
      },
      async removeByOwner(id, userId) {
        const idx = wishlistAlerts.findIndex((a) => a.id === id);
        if (idx < 0) return { found: false, forbidden: false, deleted: false };
        if (wishlistAlerts[idx].user_id !== userId) {
          return { found: true, forbidden: true, deleted: false };
        }
        wishlistAlerts.splice(idx, 1);
        return { found: true, forbidden: false, deleted: true };
      },
    };

    const kits = [
      {
        id: 1,
        motorcycle_id: 2,
        name: 'Kit Servicio Yamaha YZ250F',
        interval_label: 'Cada 10 horas',
        oem_part_ids: [10, 11],
        is_active: true,
      },
    ];

    const catalogRepo = {
      async findOemPartById(id) {
        return parts.find((p) => p.id === Number(id)) || null;
      },
      async listMaintenanceKits() {
        return kits;
      },
      async findOemPartsByIds(ids) {
        return parts.filter((p) => ids.includes(p.id));
      },
    };

    const wishlistSvc = createWishlistService({ wishlistRepo, catalogRepo, rateService });
    const catalogSvc = createCatalogService({
      catalogRepo,
      rateService,
      comparatorPricingService: pricingService,
    });

    const createdAlert = await wishlistSvc.saveWishlistAlert(4, {
      oem_part_id: 10,
      target_price_usd: 18,
      notify_local_stock: true,
    });
    expect(createdAlert.id).toBe(1);

    const buyerWishlist = await wishlistSvc.getUserWishlist(4);
    expect(buyerWishlist).toHaveLength(1);
    expect(buyerWishlist[0].current_best_usd).toBe(16.5);
    expect(buyerWishlist[0].current_best_crc).toBe(8461.2); // 16.5 * 512.80
    expect(buyerWishlist[0].has_local_stock).toBe(true);
    expect(buyerWishlist[0].price_alert_met).toBe(true);

    // Otro usuario no puede borrar la alerta del usuario 4
    await expect(wishlistSvc.deleteWishlistAlert(99, createdAlert.id)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // Expansión y cálculo determinista de MaintenanceKit
    // Base = 16.50 (oferta aprobada) + 540.00 (reference_usd) = 556.50 USD
    // Local CRC = 556.50 * 512.80 = 285373.20 CRC
    const expandedKits = await catalogSvc.listMaintenanceKits();
    expect(expandedKits).toHaveLength(1);
    expect(expandedKits[0].parts_count).toBe(2);
    expect(expandedKits[0].total_base_usd).toBe(556.5);
    expect(expandedKits[0].local_total_crc).toBe(285373.2);
    expect(expandedKits[0].logistics_total_usd).toBeGreaterThan(556.5);
  });

  test('acceptWorkshopQuote converts WorkshopQuote into Order, closes PartRequest, and creates initial tracking milestone', async () => {
    const { pricingService } = createRateAndPricing();

    const partRequest = {
      id: 50,
      buyer_id: 4,
      motorcycle_id: 1,
      part_name: 'Radiador Derecho OEM',
      status: PART_REQUEST_STATUSES.COTIZADA,
    };
    const quotes = [
      {
        id: 200,
        request_id: 50,
        workshop_id: 1,
        price_usd: 180,
        price_crc: 92304,
        delivery_days: 3,
        warranty_days: 60,
        originality_declared: true,
        status: QUOTE_STATUSES.ENVIADA,
        workshop: {
          id: 1,
          business_name: 'Taller MotoASAP',
          province: 'San José',
          canton: 'Curridabat',
          approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
        },
        partRequest,
      },
      {
        id: 201,
        request_id: 50,
        workshop_id: 2,
        price_usd: 210,
        price_crc: 107688,
        status: QUOTE_STATUSES.ENVIADA,
      },
    ];
    const orders = [];
    const trackingEvents = [];
    const auditLogs = [];

    const operationsRepo = {
      async findQuoteById(id) {
        return quotes.find((q) => q.id === Number(id)) || null;
      },
      async findPartRequestById(id) {
        return id === 50 ? partRequest : null;
      },
      async createOrder(data) {
        const order = { id: orders.length + 1, ...data };
        orders.push(order);
        return order;
      },
      async createTrackingEvent(data) {
        const ev = { id: trackingEvents.length + 1, ...data };
        trackingEvents.push(ev);
        return ev;
      },
      async markQuoteAccepted(id) {
        const q = quotes.find((item) => item.id === id);
        if (q) q.status = QUOTE_STATUSES.ACEPTADA;
        return q;
      },
      async closeRequestAndRejectOtherQuotes(reqId, acceptedId) {
        if (reqId === 50) partRequest.status = PART_REQUEST_STATUSES.CERRADA;
        for (const q of quotes) {
          if (q.request_id === reqId && q.id !== acceptedId) {
            q.status = QUOTE_STATUSES.RECHAZADA;
          }
        }
      },
    };

    const orderSvc = createOrderAndLogisticsService({
      operationsRepo,
      catalogRepo: {},
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
          return entry;
        },
      },
      comparatorPricingService: pricingService,
      runInTransaction: async (cb) => cb(null),
    });

    const createdOrder = await orderSvc.acceptWorkshopQuote(4, 200, {
      acquisition_mode: ACQUISITION_MODES.LOGISTICA_INTEGRAL,
      weight_kg: 1.5,
      delivery_zone: 'gam',
    });

    expect(createdOrder.quote_id).toBe(200);
    expect(createdOrder.status).toBe(ORDER_STATUSES.CONFIRMADA);
    expect(createdOrder.trackingEvents).toHaveLength(1);
    expect(quotes[0].status).toBe(QUOTE_STATUSES.ACEPTADA);
    expect(quotes[1].status).toBe(QUOTE_STATUSES.RECHAZADA);
    expect(partRequest.status).toBe(PART_REQUEST_STATUSES.CERRADA);
    expect(auditLogs[0].action).toBe('QUOTE_ACCEPTED_ORDER_CREATED');
  });

  test('admin role/status update logs AuditLog and blocks admin from self-downgrading or suspending self', async () => {
    const users = [
      { id: 1, email: 'admin@apexcr.com', role: USER_ROLES.ADMIN, status: USER_STATUSES.ACTIVO },
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
    ];
    const auditLogs = [];

    const operationsRepo = {
      async findUserByIdSafe(id) {
        return users.find((u) => u.id === Number(id)) || null;
      },
      async updateUserRoleAndStatus(id, updates) {
        const user = users.find((u) => u.id === Number(id));
        if (!user) return null;
        if (updates.role !== undefined) user.role = updates.role;
        if (updates.status !== undefined) user.status = updates.status;
        return { ...user };
      },
    };

    const adminSvc = createAdminModerationService({
      operationsRepo,
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
          return entry;
        },
      },
      runInTransaction: async (cb) => cb(null),
    });

    // Bloquea auto-degradación del propio admin
    await expect(
      adminSvc.updateUserRoleAndStatus(1, 1, { role: USER_ROLES.COMPRADOR })
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'SELF_ROLE_DOWNGRADE_FORBIDDEN',
    });

    // Cambio válido a otro usuario con AuditLog
    const updated = await adminSvc.updateUserRoleAndStatus(1, 4, {
      role: USER_ROLES.AUDITOR,
      status: USER_STATUSES.ACTIVO,
    });
    expect(updated.role).toBe(USER_ROLES.AUDITOR);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('ADMIN_USER_ROLE_STATUS_UPDATED');
    expect(auditLogs[0].details.previous_role).toBe(USER_ROLES.COMPRADOR);
    expect(auditLogs[0].details.new_role).toBe(USER_ROLES.AUDITOR);
  });

  test('llmClient falls back cleanly to deterministic_local when no API key is configured or network fails', async () => {
    const localClient = createLlmClient({
      aiConfig: { provider: 'hybrid_local', openrouterApiKey: '', deepseekApiKey: '' },
    });
    const localRes = await localClient.refineSummaryIfAvailable({
      agentName: 'Agente 08',
      deterministicSummary: 'Respuesta determinista con cita.',
      citations: ['[Fuente: Política de Garantía OEM v1.4]'],
    });
    expect(localRes.usedFallback).toBe(true);
    expect(localRes.provider).toBe('deterministic_local');
    expect(localRes.text).toBe('Respuesta determinista con cita.');

    const failingNetworkClient = createLlmClient({
      httpClient: {
        async post() {
          throw new Error('ECONNABORTED');
        },
      },
      aiConfig: { provider: 'openrouter', openrouterApiKey: 'sk-test-123', deepseekApiKey: '' },
    });
    const fallbackRes = await failingNetworkClient.refineSummaryIfAvailable({
      agentName: 'Agente 08',
      deterministicSummary: 'Texto seguro fallback.',
      citations: ['[Fuente: Política Logística y Contacto Directo v1.2]'],
    });
    expect(fallbackRes.ok).toBe(false);
    expect(fallbackRes.usedFallback).toBe(true);
    expect(fallbackRes.text).toBe('Texto seguro fallback.');
  });
});
