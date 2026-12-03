import {
  ACQUISITION_MODES,
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { createCatalogService } from '../services/catalogService.js';
import { createWorkshopService } from '../services/workshopService.js';
import { createAdminModerationService } from '../services/adminModerationService.js';
import { createOrderAndLogisticsService } from '../services/orderAndLogisticsService.js';
import { createExchangeRateService } from '../services/exchangeRateService.js';
import { createPricingService } from '../services/pricingService.js';

function createOperationalTestBed() {
  const vehicles = [
    { id: 1, brand: 'KTM', model: '300 EXC TPI', year: 2024, version: 'Standard', engine_cc: 293, category: 'Enduro 2T' },
  ];
  const models3D = [
    { id: 1, motorcycle_id: 1, system_name: 'Motor y Cilindro', glb_url: '/models/ktm-300-cylinder.glb', version: '1.0.0', is_active: true },
  ];
  const parts = [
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
    },
  ];
  const workshops = [
    {
      id: 1,
      user_id: 3,
      business_name: 'Taller MotoASAP',
      legal_id: '3-101-845920',
      province: 'San José',
      canton: 'Curridabat',
      address: 'Curridabat',
      authorized_brands: ['KTM'],
      hacienda_verified: true,
      approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
      rating: 4.9,
    },
  ];
  const garages = [];
  const inventory = [];
  const partRequests = [];
  const quotes = [];
  const orders = [];
  const trackingEvents = [];
  const claims = [];
  const auditLogs = [];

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

  const catalogRepo = {
    async listVehicles() {
      return { items: vehicles, total: vehicles.length, page: 1, limit: 50 };
    },
    async findVehicleById(id) {
      return vehicles.find((v) => v.id === Number(id)) || null;
    },
    async listUserGarage(userId) {
      return garages
        .filter((g) => g.user_id === userId)
        .map((g) => ({ ...g, motorcycle: vehicles.find((v) => v.id === g.motorcycle_id) }));
    },
    async addGarageEntry(data) {
      const entry = { id: garages.length + 1, ...data };
      garages.push(entry);
      return entry;
    },
    async removeGarageEntryByOwner(garageId, userId) {
      const idx = garages.findIndex((g) => g.id === garageId);
      if (idx < 0) return { found: false, forbidden: false, deleted: false };
      if (garages[idx].user_id !== userId) return { found: true, forbidden: true, deleted: false };
      garages.splice(idx, 1);
      return { found: true, forbidden: false, deleted: true };
    },
    async findOemPartById(id) {
      return parts.find((p) => p.id === Number(id)) || null;
    },
    async searchParts() {
      const items = parts.map((p) => ({
        ...p,
        motorcycle: vehicles.find((v) => v.id === p.motorcycle_id),
        model3DAsset: models3D.find((m) => m.id === p.model_3d_id) || null,
        workshopOffers: inventory
          .filter(
            (i) =>
              i.oem_part_id === p.id &&
              i.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION
          )
          .map((i) => ({ ...i, workshop: workshops.find((w) => w.id === i.workshop_id) })),
      }));
      return { items, total: items.length, page: 1, limit: 25 };
    },
    async findPartDetailWithApprovedOffers(partId) {
      const part = parts.find((p) => p.id === Number(partId));
      if (!part) return null;
      return {
        ...part,
        motorcycle: vehicles.find((v) => v.id === part.motorcycle_id),
        model3DAsset: models3D.find((m) => m.id === part.model_3d_id) || null,
        workshopOffers: inventory
          .filter(
            (i) =>
              i.oem_part_id === part.id &&
              i.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION
          )
          .map((i) => ({ ...i, workshop: workshops.find((w) => w.id === i.workshop_id) })),
      };
    },
  };

  const operationsRepo = {
    async findWorkshopByUserId(userId) {
      return workshops.find((w) => w.user_id === userId) || null;
    },
    async findWorkshopById(id) {
      return workshops.find((w) => w.id === Number(id)) || null;
    },
    async createInventoryItem(data) {
      const item = {
        id: inventory.length + 1,
        ...data,
        moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
      };
      inventory.push(item);
      return item;
    },
    async findInventoryItemById(id) {
      const item = inventory.find((i) => i.id === Number(id));
      if (!item) return null;
      return {
        ...item,
        workshop: workshops.find((w) => w.id === item.workshop_id),
        oemPart: parts.find((p) => p.id === item.oem_part_id),
      };
    },
    async listInventoryByWorkshop(workshopId) {
      return inventory.filter((i) => i.workshop_id === workshopId);
    },
    async listPendingInventory() {
      return inventory.filter(
        (i) => i.moderation_status === MODERATION_STATUSES.PENDIENTE_APROBACION
      );
    },
    async updateInventoryModeration(itemId, updates) {
      const item = inventory.find((i) => i.id === Number(itemId));
      if (!item) return null;
      Object.assign(item, updates);
      return item;
    },
    async createPartRequest(data) {
      const req = { id: partRequests.length + 1, status: 'abierta', ...data };
      partRequests.push(req);
      return req;
    },
    async findPartRequestById(id) {
      return partRequests.find((r) => r.id === Number(id)) || null;
    },
    async listOpenPartRequests() {
      return partRequests.filter((r) => r.status !== 'cerrada');
    },
    async createWorkshopQuote(data) {
      const quote = { id: quotes.length + 1, status: 'enviada', ...data };
      quotes.push(quote);
      return quote;
    },
    async findQuoteById(id) {
      return quotes.find((q) => q.id === Number(id)) || null;
    },
    async markQuoteAccepted(id) {
      const q = quotes.find((item) => item.id === Number(id));
      if (q) q.status = 'aceptada';
      return q;
    },
    async createOrder(data) {
      const order = { id: orders.length + 1, ...data };
      orders.push(order);
      return order;
    },
    async listOrdersByWorkshop(workshopId) {
      return orders.filter((o) => o.workshop_id === workshopId);
    },
    async findOrderWithTracking(orderId) {
      const order = orders.find((o) => o.id === Number(orderId));
      if (!order) return null;
      return {
        ...order,
        workshop: workshops.find((w) => w.id === order.workshop_id),
        trackingEvents: trackingEvents.filter((e) => e.order_id === order.id),
      };
    },
    async createTrackingEvent(data) {
      const ev = { id: trackingEvents.length + 1, ...data };
      trackingEvents.push(ev);
      return ev;
    },
    async updateOrderStatus(orderId, status) {
      const order = orders.find((o) => o.id === Number(orderId));
      if (order) order.status = status;
      return order;
    },
    async createWarrantyClaim(data) {
      const claim = { id: claims.length + 1, ...data };
      claims.push(claim);
      return claim;
    },
    async findWarrantyClaimById(id) {
      return claims.find((c) => c.id === Number(id)) || null;
    },
    async updateWarrantyClaim(id, updates) {
      const claim = claims.find((c) => c.id === Number(id));
      if (!claim) return null;
      Object.assign(claim, updates);
      return claim;
    },
  };

  const auditRepo = {
    async logAction(entry) {
      const log = { id: auditLogs.length + 1, ...entry };
      auditLogs.push(log);
      return log;
    },
  };

  const runInTransaction = async (cb) => cb(null);

  return {
    catalogService: createCatalogService({
      catalogRepo,
      auditRepo,
      rateService,
      comparatorPricingService: pricingService,
      runInTransaction,
    }),
    workshopService: createWorkshopService({
      operationsRepo,
      catalogRepo,
      auditRepo,
      rateService,
      runInTransaction,
    }),
    adminModerationService: createAdminModerationService({
      operationsRepo,
      auditRepo,
      runInTransaction,
    }),
    orderService: createOrderAndLogisticsService({
      operationsRepo,
      catalogRepo,
      auditRepo,
      comparatorPricingService: pricingService,
      runInTransaction,
    }),
    stores: { garages, inventory, orders, trackingEvents, claims, auditLogs },
  };
}

describe('Paso 4: Catalog Moderation, Orders/Logistics, and Garage Isolation', () => {
  test('new workshop inventory item starts in pendiente_aprobacion and stays hidden until admin approves it', async () => {
    const { catalogService, workshopService, adminModerationService, stores } =
      createOperationalTestBed();

    // Taller colaborador (user_id=3) publica oferta
    const published = await workshopService.publishInventoryItem(3, {
      oem_part_id: 1,
      price_usd: 158,
      stock_qty: 4,
      availability_type: AVAILABILITY_TYPES.INMEDIATO_CR,
      delivery_days: 1,
      warranty_days: 60,
    });

    expect(published.moderation_status).toBe(MODERATION_STATUSES.PENDIENTE_APROBACION);

    // Todavía NO debe aparecer en el comparador público
    const detailBeforeApproval = await catalogService.getPartDetailAndOffers(1);
    expect(detailBeforeApproval.offers_summary.total_approved_offers).toBe(0);

    // Admin aprueba a producción
    const moderated = await adminModerationService.moderateInventoryItem(
      1,
      published.id,
      MODERATION_STATUSES.APROBADO_PRODUCCION,
      'Verificación documental conforme.'
    );
    expect(moderated.moderation_status).toBe(MODERATION_STATUSES.APROBADO_PRODUCCION);

    // Ahora SÍ aparece en el comparador público con precios calculados
    const detailAfterApproval = await catalogService.getPartDetailAndOffers(1);
    expect(detailAfterApproval.offers_summary.total_approved_offers).toBe(1);
    expect(detailAfterApproval.offers_summary.local_offers).toHaveLength(1);
    expect(detailAfterApproval.offers_summary.local_offers[0].comparable_total_usd).toBe(158);
    expect(
      stores.auditLogs.some((a) => a.action === 'ADMIN_INVENTORY_MODERATED')
    ).toBe(true);
  });

  test('creates orders in contacto_directo vs logistica_integral and appends OrderTrackingEvent milestones', async () => {
    const { workshopService, adminModerationService, orderService, stores } =
      createOperationalTestBed();

    const item = await workshopService.publishInventoryItem(3, {
      oem_part_id: 1,
      price_usd: 150,
      stock_qty: 3,
      availability_type: AVAILABILITY_TYPES.IMPORTACION,
      delivery_days: 10,
      warranty_days: 90,
    });
    await adminModerationService.moderateInventoryItem(
      1,
      item.id,
      MODERATION_STATUSES.APROBADO_PRODUCCION,
      'Aprobado'
    );

    // Modalidad A: contacto_directo
    const directOrder = await orderService.createOrder(4, {
      workshop_id: 1,
      inventory_item_id: item.id,
      acquisition_mode: ACQUISITION_MODES.CONTACTO_DIRECTO,
    });
    expect(directOrder.status).toBe(ORDER_STATUSES.CONTACTO_HABILITADO);
    expect(directOrder.freight_usd).toBe(0);
    expect(directOrder.customs_usd).toBe(0);
    expect(directOrder.trackingEvents[0].milestone).toBe(ORDER_STATUSES.CONTACTO_HABILITADO);

    // Modalidad B: logistica_integral
    const logisticsOrder = await orderService.createOrder(4, {
      workshop_id: 1,
      inventory_item_id: item.id,
      acquisition_mode: ACQUISITION_MODES.LOGISTICA_INTEGRAL,
      weight_kg: 1.5,
      delivery_zone: 'gam',
    });
    expect(logisticsOrder.status).toBe(ORDER_STATUSES.CONFIRMADA);
    expect(logisticsOrder.freight_usd).toBe(28);
    expect(logisticsOrder.customs_usd).toBe(55.25);
    expect(logisticsOrder.delivery_usd).toBe(8);
    expect(logisticsOrder.total_usd).toBe(241.25);
    expect(logisticsOrder.trackingEvents[0].milestone).toBe(ORDER_STATUSES.CONFIRMADA);

    // Agregar hitos logísticos sucesivos por Admin
    await orderService.addTrackingMilestone(
      { id: 1, role: USER_ROLES.ADMIN },
      logisticsOrder.id,
      {
        milestone: ORDER_STATUSES.DESPACHO_ORIGEN,
        description: 'Paquete despachado desde almacén OEM en Austria.',
        location: 'Mattighofen, AT',
      }
    );
    await orderService.addTrackingMilestone(
      { id: 1, role: USER_ROLES.ADMIN },
      logisticsOrder.id,
      {
        milestone: ORDER_STATUSES.ADUANA_CR,
        description: 'En trámite de nacionalización aduanal.',
        location: 'Aduana Santamaría, Alajuela, CR',
      }
    );

    const tracked = await orderService.getOrderTracking(
      { id: 4, role: USER_ROLES.COMPRADOR },
      logisticsOrder.id
    );
    expect(tracked.status).toBe(ORDER_STATUSES.ADUANA_CR);
    expect(tracked.trackingEvents).toHaveLength(3);

    // Otro comprador NO puede ver el tracking ajeno
    await expect(
      orderService.getOrderTracking({ id: 99, role: USER_ROLES.COMPRADOR }, logisticsOrder.id)
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    // Flujo de reclamo de garantía
    const claim = await orderService.createWarrantyClaim(4, {
      order_id: logisticsOrder.id,
      reason: 'Sensor defectuoso de fábrica',
      description: 'Al instalar el sensor TPS el diagnóstico arroja código de circuito abierto.',
    });
    expect(claim.status).toBe(WARRANTY_STATUSES.ABIERTO);

    const resolved = await orderService.resolveWarrantyClaim(1, claim.id, {
      status: WARRANTY_STATUSES.APROBADO_REPOSICION,
      resolution_notes: 'Se aprueba reposición inmediata por garantía OEM.',
    });
    expect(resolved.status).toBe(WARRANTY_STATUSES.APROBADO_REPOSICION);
    expect(stores.orders).toHaveLength(2);
  });

  test('enforces UserGarage ownership isolation between buyers', async () => {
    const { catalogService } = createOperationalTestBed();

    const buyer4Entry = await catalogService.addMotorcycleToGarage(4, {
      motorcycle_id: 1,
      nickname: 'KTM de Daniel',
    });

    const buyer99Garage = await catalogService.getUserGarage(99);
    expect(buyer99Garage).toHaveLength(0);

    // Comprador 99 intenta borrar la moto del comprador 4 -> 403 FORBIDDEN
    await expect(
      catalogService.removeMotorcycleFromGarage(99, buyer4Entry.id)
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    // El propietario (comprador 4) sí puede borrar su propio registro
    const deleted = await catalogService.removeMotorcycleFromGarage(4, buyer4Entry.id);
    expect(deleted).toEqual({ deleted: true, id: buyer4Entry.id });
  });
});
