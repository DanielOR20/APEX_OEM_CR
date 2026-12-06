import { jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import { createFederatedPartsClient } from '../integrations/federatedPartsClient.js';
import { AppError, errorHandler } from '../middlewares/errorHandler.js';
import {
  evaluateMotocrossEnduroFit,
  filterMotocrossEnduroItems,
} from '../services/motocrossEnduroDomainFilter.js';

describe('Filtro estricto de dominio Motocross y Enduro', () => {
  test('acepta motocicletas y repuestos exclusivos de líneas MX y Enduro', () => {
    const validCases = [
      { title: 'Kit Pistón Forged Yamaha YZ450F 2024', brand: 'Yamaha', model: 'YZ450F', engine_cc: 450 },
      { title: 'Estator Original WR450F Enduro', brand: 'Yamaha', model: 'WR450F', engine_cc: 450 },
      { title: 'Culata Completa Honda CRF450R Racing', brand: 'Honda', model: 'CRF450R', engine_cc: 450 },
      { title: 'Kit Biela KTM 300 EXC TPI 2023', brand: 'KTM', model: '300 EXC', engine_cc: 300 },
      { title: 'Árbol de Levas KTM 350 SX-F', brand: 'KTM', model: '350 SX-F', engine_cc: 350 },
      { title: 'Radiador Izquierdo Husqvarna FE 350', brand: 'Husqvarna', model: 'FE 350', engine_cc: 350 },
      { title: 'Embrague Kawasaki KX250F Motocross', brand: 'Kawasaki', model: 'KX250F', engine_cc: 250 },
      { title: 'Cdi Original GasGas EC 300', brand: 'GasGas', model: 'EC 300', engine_cc: 300 },
      { title: 'Rotor Encendido Suzuki RM-Z 450', brand: 'Suzuki', model: 'RM-Z 450', engine_cc: 450 },
      { title: 'Kit Arrastre Beta Xtrainer 300 Enduro', brand: 'Beta', model: 'Xtrainer 300', engine_cc: 300 },
      { title: 'Filtro Aceite Sherco 300 SEF Factory', brand: 'Sherco', model: '300 SEF', engine_cc: 300 },
    ];

    for (const item of validCases) {
      const verdict = evaluateMotocrossEnduroFit(item);
      expect(verdict.accepted).toBe(true);
      expect(verdict.matchedSeries.length).toBeGreaterThan(0);
    }
  });

  test('rechaza motocicletas de calle, scooters, cruisers, automóviles y falsos positivos', () => {
    const rejectedCases = [
      { title: 'Kit Carburador Suzuki GN125 Urbana', brand: 'Suzuki', model: 'GN125', engine_cc: 125 },
      { title: 'Pastillas Freno Bajaj Pulsar NS 200', brand: 'Bajaj', model: 'Pulsar 200', engine_cc: 200 },
      { title: 'Correa Variador Honda Navi 110 Scooter', brand: 'Honda', model: 'Navi', engine_cc: 110 },
      { title: 'Faro Delantero Yamaha FZ16 Calle', brand: 'Yamaha', model: 'FZ16', engine_cc: 150 },
      { title: 'Escape Deportivo Yamaha MT-03 Naked', brand: 'Yamaha', model: 'MT-03', engine_cc: 321 },
      { title: 'Carenado Frontal Honda CBR1000RR', brand: 'Honda', model: 'CBR1000RR', engine_cc: 1000 },
      { title: 'Manillar Kawasaki Ninja 400', brand: 'Kawasaki', model: 'Ninja 400', engine_cc: 400 },
      { title: 'Filtro Aire Harley-Davidson Sportster', brand: 'Harley-Davidson', model: 'Iron 883' },
      { title: 'Bujías para Automóvil Sedán Toyota Corolla', brand: 'Toyota', model: 'Corolla' },
      { title: 'Amortiguador Honda CR-V SUV', brand: 'Honda', model: 'CR-V' },
      { title: 'Espejo universal disponible en Costa Rica se vende hoy', brand: '', model: '' },
    ];

    for (const item of rejectedCases) {
      const verdict = evaluateMotocrossEnduroFit(item);
      expect(verdict.accepted).toBe(false);
    }
  });

  test('filterMotocrossEnduroItems contabiliza aceptados y rechazados correctamente', () => {
    const mixed = [
      { title: 'Pastillas Sinterizadas KTM 300 EXC', brand: 'KTM' },
      { title: 'Casco Urbano Moto Scooter Vespa' },
      { title: 'Juego Válvulas Yamaha YZ250F', brand: 'Yamaha' },
      { title: 'Alternador Automóvil Sedán' },
    ];

    const res = filterMotocrossEnduroItems(mixed, { enforceStrict: true });
    expect(res.acceptedItems).toHaveLength(2);
    expect(res.rejectedCount).toBe(2);
    expect(res.acceptedItems[0].mx_enduro_badge).toBeTruthy();
  });
});

describe('Cliente federado multi-base / APIs externas y SSRF', () => {
  test('consulta en paralelo MySQL local, MercadoLibre (respaldo MLM), NHTSA vPIC y B2B filtrando solo MX/Enduro', async () => {
    const mockFetch = jest.fn(async (url) => {
      if (String(url).includes('/sites/MCR/search')) {
        return { ok: true, status: 200, json: async () => ({ results: [] }) };
      }
      if (String(url).includes('/sites/MLM/search')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 'MLM-MX-1',
                title: 'Kit Pistón Yamaha YZ450F 2024 Motocross',
                price: 3700,
                currency_id: 'MXN',
                permalink: 'https://articulo.mercadolibre.com.mx/MLM-MX-1',
                thumbnail: 'http://http2.mlstatic.com/mx-test.jpg',
                attributes: [{ id: 'BRAND', name: 'Marca', value_name: 'Yamaha' }],
              },
              {
                id: 'MLM-CALLE-2',
                title: 'Carburador Honda Navi 110 Scooter Urbano',
                price: 900,
                currency_id: 'MXN',
                permalink: 'https://articulo.mercadolibre.com.mx/MLM-CALLE-2',
                attributes: [{ id: 'BRAND', name: 'Marca', value_name: 'Honda' }],
              },
            ],
          }),
        };
      }
      if (String(url).includes('https://api.proveedor-enduro.example/feed')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                id: 'B2B-10',
                title: 'Junta Culata KTM 300 EXC TPI Enduro',
                oem_code: '55430036000',
                brand: 'KTM',
                price_usd: 42.5,
              },
              {
                id: 'B2B-99',
                title: 'Llanta Delantera Bajaj Pulsar 200 Calle',
                brand: 'Bajaj',
                price_usd: 55,
              },
            ],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    const client = createFederatedPartsClient({
      fetchImpl: mockFetch,
      catalogRepo: {
        searchParts: jest.fn(async () => ({
          items: [
            {
              id: 101,
              name: 'Cilindro Completo Yamaha YZ450F OEM',
              oem_code: 'BHR-11311-00-00',
              reference_usd: 499,
              system_name: 'Motor, Cilindro y Pistón',
              motorcycle: { brand: 'Yamaha', model: 'YZ450F', year: 2024, engine_cc: 449 },
              workshopOffers: [{ id: 1 }],
            },
          ],
        })),
      },
      supplierModel: {
        findAll: jest.fn(async () => [
          {
            id: 1,
            name: 'Distribuidora Off-Road Centroamérica',
            code: 'enduro_ca',
            base_url: 'https://api.proveedor-enduro.example/feed',
            api_type: 'b2b_feed',
            country_code: 'CR',
            is_active: true,
            only_mx_enduro: true,
            timeout_ms: 4000,
          },
        ]),
        create: jest.fn(),
      },
      rateService: {
        getCurrentRate: jest.fn(async () => ({ sell_rate: 512.8, buy_rate: 504.2, source: 'BCCR' })),
      },
      nhtsaSvc: {
        getModelsByMakeAndYear: jest.fn(async () => ({
          ok: true,
          latencyMs: 35,
          models: [{ make: 'Yamaha', model: 'YZ450F', displacement_cc: 449 }],
        })),
      },
    });

    const result = await client.searchFederatedParts({
      q: 'piston',
      bike: 'Yamaha YZ450F 2024',
      only_mx_enduro: true,
    });

    expect(result.only_mx_enduro).toBe(true);
    expect(result.filter_stats.total_raw).toBe(5);
    expect(result.filter_stats.total_accepted).toBe(3);
    expect(result.filter_stats.rejected_off_domain).toBe(2);
    expect(result.items.every((item) => !/navi|pulsar/i.test(item.title))).toBe(true);
    expect(result.items.some((item) => item.nhtsa_verified)).toBe(true);
    expect(result.sources_status.map((s) => s.source_key)).toEqual(
      expect.arrayContaining(['local_mysql', 'mercadolibre_cr', 'b2b_enduro_ca', 'nhtsa_vpic'])
    );
  });

  test('bloquea URLs internas SSRF al registrar fuente externa B2B', async () => {
    const client = createFederatedPartsClient({
      supplierModel: { create: jest.fn() },
    });

    await expect(
      client.registerSupplierSource({
        name: 'SSRF Test',
        code: 'ssrf_test',
        base_url: 'http://127.0.0.1:8080/internal-secrets',
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'UNSAFE_EXTERNAL_URL',
    });
  });

  test('endpoint GET /api/v1/catalog/federated-search responde HTTP 200 con filtro MX/Enduro', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/api/v1/catalog/federated-search')
      .query({ q: 'YZ450F', only_mx_enduro: 'true' });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.only_mx_enduro).toBe(true);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(Array.isArray(res.body.data.sources_status)).toBe(true);
  }, 15000);
});

describe('Respuestas HTTP estandarizadas 3xx, 4xx, 5xx (RFC 7807) y Gobernanza Legal', () => {
  const app = createApp();

  test('redirecciones HTTP 301, 302 y 308 retornan Location y categoría 3xx', async () => {
    const r301 = await request(app).get('/api/v1/legacy/catalogo').redirects(0);
    expect(r301.statusCode).toBe(301);
    expect(r301.headers.location).toBe('/api/v1/catalog/parts');
    expect(r301.body.category).toBe('3xx');
    expect(r301.body.code).toBe('MOVED_PERMANENTLY');

    const r302 = await request(app).get('/api/v1/legacy/piezas/1C3-11311-21-00').redirects(0);
    expect(r302.statusCode).toBe(302);
    expect(r302.headers.location).toBe('/api/v1/catalog/parts?oem_code=1C3-11311-21-00');
    expect(r302.body.category).toBe('3xx');

    const r308 = await request(app).post('/api/v1/legacy/checkout').redirects(0);
    expect(r308.statusCode).toBe(308);
    expect(r308.headers.location).toBe('/api/v1/payments/process');
    expect(r308.body.method_preserved).toBe(true);
  });

  test('diagnóstico HTTP /api/v1/system/http-status/:code retorna estructura RFC 7807 para 400, 401, 403, 404, 409, 422, 500 y 502', async () => {
    const codes = [400, 401, 403, 404, 409, 422, 500, 502];

    for (const statusCode of codes) {
      const res = await request(app).get(`/api/v1/system/http-status/${statusCode}`);
      expect(res.statusCode).toBe(statusCode);
      expect(res.body).toMatchObject({
        success: false,
        status: statusCode,
        category: statusCode >= 500 ? '5xx' : '4xx',
        type: `https://apex-oem-cr.local/http-status/${statusCode}`,
      });
      expect(typeof res.body.code).toBe('string');
      expect(typeof res.body.title).toBe('string');
      expect(typeof res.body.detail).toBe('string');
      expect(typeof res.body.suggestion).toBe('string');
      expect(res.body.error.message).toBe(res.body.detail);
    }
  });

  test('errorHandler mapea SequelizeValidationError a 422 y SequelizeUniqueConstraintError a 409 bajo RFC 7807', async () => {
    const miniApp = express();
    miniApp.get('/seq-val', (_req, _res, next) =>
      next({
        name: 'SequelizeValidationError',
        errors: [{ path: 'phone', message: 'Formato CR inválido' }],
      })
    );
    miniApp.get('/seq-uniq', (_req, _res, next) =>
      next({
        name: 'SequelizeUniqueConstraintError',
        errors: [{ path: 'email', message: 'Email duplicado' }],
      })
    );
    miniApp.get('/app-err', (_req, _res, next) =>
      next(new AppError('Fallo controlado', 502, 'EXTERNAL_PROVIDER_ERROR'))
    );
    miniApp.use(errorHandler);

    const res422 = await request(miniApp).get('/seq-val');
    expect(res422.statusCode).toBe(422);
    expect(res422.body.code).toBe('MODEL_VALIDATION_ERROR');
    expect(res422.body.category).toBe('4xx');

    const res409 = await request(miniApp).get('/seq-uniq');
    expect(res409.statusCode).toBe(409);
    expect(res409.body.code).toBe('UNIQUE_CONSTRAINT_VIOLATION');

    const res502 = await request(miniApp).get('/app-err');
    expect(res502.statusCode).toBe(502);
    expect(res502.body.code).toBe('EXTERNAL_PROVIDER_ERROR');
    expect(res502.body.category).toBe('5xx');
  });

  test('GET /api/v1/governance/documents sirve los 4 documentos legales, 3 de gobernanza y SECURITY.md y permite descarga', async () => {
    const res = await request(app).get('/api/v1/governance/documents');
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.total).toBe(8);

    const slugs = res.body.data.items.map((d) => d.slug);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'ley-8968-proteccion-datos',
        'ley-8454-firma-digital',
        'ley-7472-defensa-consumidor',
        'terminos-convenios-talleres',
        'inventario-datos-ley-8968',
        'matriz-riesgos-owasp',
        'decisiones-arquitectura-adr',
        'security-policy-owasp',
      ])
    );

    const dl = await request(app).get('/api/v1/governance/documents/ley-8968-proteccion-datos/download');
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toMatch(/text\/markdown/);
    expect(dl.text).toMatch(/8968/);

    const missing = await request(app).get('/api/v1/governance/documents/no-existe-slug/download');
    expect(missing.statusCode).toBe(404);
    expect(missing.body.category).toBe('4xx');
  });
});
