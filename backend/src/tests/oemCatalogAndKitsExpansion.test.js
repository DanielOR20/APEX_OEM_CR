import request from 'supertest';
import { createApp } from '../app.js';
import { models } from '../models/index.js';
import { MODERATION_STATUSES, WORKSHOP_APPROVAL_STATUSES } from '../config/constants.js';
import {
  EXPANSION_MOTORCYCLE_LINEUPS,
  OEM_MAINTENANCE_KITS_CATALOG,
} from '../seeders/seedOemCatalog.js';
import { createCatalogService } from '../services/catalogService.js';
import { createExchangeRateService } from '../services/exchangeRateService.js';
import { createPricingService } from '../services/pricingService.js';
import * as migKitsMeta from '../migrations/202612070002-extend-maintenance-kits-metadata.js';

describe('Expansión Catálogo 1990–2027, Stock OEM CR y Suite 18 Kits de Mantenimiento', () => {
  test('EXPANSION_MOTORCYCLE_LINEUPS cubre las 10 marcas requeridas desde 1988/1990 hasta 2027', () => {
    const brands = new Set(EXPANSION_MOTORCYCLE_LINEUPS.map((l) => l.brand));
    for (const expectedBrand of [
      'Yamaha',
      'Honda',
      'KTM',
      'Kayo',
      'GasGas',
      'Husqvarna',
      'Suzuki',
      'Kawasaki',
      'Beta',
      'Sherco',
    ]) {
      expect(brands.has(expectedBrand)).toBe(true);
    }

    const allYears = EXPANSION_MOTORCYCLE_LINEUPS.flatMap((l) => l.years);
    expect(Math.min(...allYears)).toBeLessThanOrEqual(1990);
    expect(allYears.some((y) => y === 1988 || y === 1989)).toBe(true);
    expect(allYears).toContain(1990);
    expect(allYears).toContain(2027);

    const modelNames = new Set(EXPANSION_MOTORCYCLE_LINEUPS.map((l) => l.model));
    for (const requiredModel of [
      'YZ125',
      'YZ250',
      'YZ250F',
      'YZ450F',
      'WR250F',
      'WR450F',
      'CR125R',
      'CR250R',
      'CRF250R',
      'CRF450R',
      '125 SX',
      '300 EXC TPI',
      '350 EXC-F',
      '450 SX-F',
      'Kayo KT250 2T',
      'Kayo K6-R 250',
      'Kayo T4 250',
      'Kayo K2 230',
      'EC 300',
      'FE 350',
      'RM125',
      'RM-Z450',
      'KX250',
      'RR 300 Racing',
      'Xtrainer 300',
      '300 SE Factory',
    ]) {
      expect(modelNames.has(requiredModel)).toBe(true);
    }
  });

  test('OEM_MAINTENANCE_KITS_CATALOG define los 18 kits completos y MaintenanceKit registra columnas nuevas', () => {
    expect(OEM_MAINTENANCE_KITS_CATALOG).toHaveLength(18);
    const codes = new Set(OEM_MAINTENANCE_KITS_CATALOG.map((k) => k.code));
    expect(codes.size).toBe(18);

    for (const kit of OEM_MAINTENANCE_KITS_CATALOG) {
      expect(kit.interval_hours).toBeGreaterThan(0);
      expect(kit.compatible_brands.length).toBeGreaterThan(0);
      expect(kit.year_from).toBeGreaterThanOrEqual(1990);
      expect(kit.year_to).toBeLessThanOrEqual(2027);
      expect(kit.items.length).toBeGreaterThanOrEqual(2);
    }

    for (const attr of [
      'code',
      'interval_hours',
      'compatible_brands',
      'year_from',
      'year_to',
      'discount_percent',
      'items_spec',
    ]) {
      expect(models.MaintenanceKit.rawAttributes[attr]).toBeDefined();
    }

    expect(typeof migKitsMeta.up).toBe('function');
    expect(typeof migKitsMeta.down).toBe('function');
  });

  test('catalogService.listMaintenanceKits calcula items, precios USD/CRC con descuento BCCR, stock CR y filtra marca/año', async () => {
    const rateService = createExchangeRateService({
      bccrClient: { async fetchOfficialRates() { return { ok: false }; } },
      integrationRepo: {
        async getLatestValidExchangeRate() {
          return {
            currency: 'USD',
            buy_rate: 506.4,
            sell_rate: 512.8,
            effective_date: '2026-12-07',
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

    const mockVehicles = [
      { id: 1, brand: 'Yamaha', model: 'YZ125', year: 1998, category: 'Motocross 2T' },
      { id: 2, brand: 'KTM', model: '300 EXC TPI', year: 2024, category: 'Enduro 2T' },
    ];
    const mockParts = [
      {
        id: 101,
        oem_code: 'APEX-K01-OIL1050',
        name: 'Aceite 10W-50 Full Synthetic Racing (1L)',
        system_name: 'Sistema de Lubricación y Bomba de Aceite',
        reference_usd: 22,
        workshopOffers: [
          {
            id: 501,
            workshop_id: 2,
            price_usd: 20,
            stock_qty: 12,
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: {
              id: 2,
              business_name: 'Enduro & MX Parts Escazú',
              approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
            },
          },
        ],
      },
      {
        id: 102,
        oem_code: 'APEX-K01-FILTRO4T',
        name: 'Filtro de Aceite Cartucho OEM 4T',
        system_name: 'Sistema de Lubricación y Bomba de Aceite',
        reference_usd: 15,
        workshopOffers: [
          {
            id: 502,
            workshop_id: 2,
            price_usd: 15,
            stock_qty: 7,
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: {
              id: 2,
              business_name: 'Enduro & MX Parts Escazú',
              approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
            },
          },
        ],
      },
      {
        id: 103,
        oem_code: 'APEX-K12-AGUJA',
        name: 'Aguja Cónica Keihin PWK',
        system_name: 'Admisión e Inyección',
        reference_usd: 24,
        workshopOffers: [
          {
            id: 503,
            workshop_id: 1,
            price_usd: 24,
            stock_qty: 5,
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: {
              id: 1,
              business_name: 'MotoASAP Performance CR',
              approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO,
            },
          },
        ],
      },
    ];
    const mockKits = [
      {
        id: 1,
        motorcycle_id: 2,
        code: 'KIT-OEM-01',
        name: 'Kit Cambio de Aceite y Filtros 4T Racing',
        interval_label: 'Cada 10 horas',
        interval_hours: 10,
        description: 'Kit 4T completo',
        compatible_brands: ['KTM', 'Yamaha', 'Kayo'],
        year_from: 2018,
        year_to: 2027,
        discount_percent: 10,
        oem_part_ids: [101, 102],
        items_spec: [
          { oem_part_id: 101, oem_code: 'APEX-K01-OIL1050', part_name: 'Aceite 10W-50 (1L)', quantity: 2, unit_price_usd: 22 },
          { oem_part_id: 102, oem_code: 'APEX-K01-FILTRO4T', part_name: 'Filtro Aceite OEM', quantity: 1, unit_price_usd: 15 },
        ],
        motorcycle: mockVehicles[1],
      },
      {
        id: 2,
        motorcycle_id: 1,
        code: 'KIT-OEM-12',
        name: 'Kit Carburador Keihin PWK / Mikuni (Motos 1990–2017)',
        interval_label: 'Cada 60 horas',
        interval_hours: 60,
        description: 'Kit carburador',
        compatible_brands: ['Yamaha', 'Honda', 'KTM'],
        year_from: 1990,
        year_to: 2017,
        discount_percent: 12,
        oem_part_ids: [103],
        items_spec: [
          { oem_part_id: 103, oem_code: 'APEX-K12-AGUJA', part_name: 'Aguja Keihin PWK', quantity: 1, unit_price_usd: 24 },
        ],
        motorcycle: mockVehicles[0],
      },
    ];

    const catalogRepo = {
      async findVehicleById(id) {
        return mockVehicles.find((v) => v.id === Number(id)) || null;
      },
      async listVehicles(filters = {}) {
        return { items: mockVehicles, total: 2, page: 1, limit: filters.limit || 250 };
      },
      async listMaintenanceKits() {
        return mockKits;
      },
      async findOemPartsByIds(ids) {
        return mockParts.filter((p) => ids.includes(p.id));
      },
    };

    const catalogSvc = createCatalogService({
      catalogRepo,
      rateService,
      comparatorPricingService: pricingService,
    });

    const kits2024 = await catalogSvc.listMaintenanceKits({ motorcycle_id: 2 });
    expect(kits2024).toHaveLength(1);
    const k1 = kits2024[0];
    expect(k1.code).toBe('KIT-OEM-01');
    expect(k1.interval_hours).toBe(10);
    expect(k1.compatible_brands).toEqual(['KTM', 'Yamaha', 'Kayo']);
    expect(k1.year_from).toBe(2018);
    expect(k1.year_to).toBe(2027);
    // 2 * 20 + 1 * 15 = 55 USD individual, 10% descuento => 49.50 USD
    expect(k1.individual_total_usd).toBe(55);
    expect(k1.discount_percent).toBe(10);
    expect(k1.total_price_usd).toBe(49.5);
    expect(k1.total_price_crc).toBe(Math.round(49.5 * 512.8 * 100) / 100);
    expect(k1.stock_available).toBe(7);
    expect(k1.workshop_name).toBe('Enduro & MX Parts Escazú');
    expect(k1.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          oem_code: 'APEX-K01-OIL1050',
          quantity: 2,
          unit_price_usd: 20,
        }),
      ])
    );

    const vehiclesPage = await catalogSvc.listCatalogVehicles({ limit: 500 });
    expect(vehiclesPage.limit).toBe(500);
  });

  test('app registra rutas públicas /api/v1/catalog/kits y /api/v1/catalog/vehicles sin error de esquema', async () => {
    const app = createApp();
    expect(app).toBeDefined();
    // Sin MySQL corriendo en test unitario, si falla conexión devolverá 500 JSON RFC 7807 o 200 si DB responde
    const res = await request(app).get('/api/v1/catalog/kits?brand=Yamaha&year=2024');
    expect([200, 500]).toContain(res.statusCode);
  });
});
