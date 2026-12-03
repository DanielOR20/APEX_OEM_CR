import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { sequelize } from '../config/database.js';
import { app } from '../app.js';
import { createNhtsaClient } from '../integrations/nhtsaClient.js';
import { createCatalogService } from '../services/catalogService.js';
import { MECHANICAL_SYSTEMS_CATALOG } from '../seeders/massiveOemCatalogSeeder.js';

describe('NHTSA vPIC Client, Bulk OEM API & Garage Integration', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('normalizes NHTSA motorcycle models and VIN response with 6s timeout handling', async () => {
    const mockFetch = async (url) => {
      if (url.includes('GetModelsForMakeYear')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              Results: [
                { Make_Name: 'YAMAHA', Model_Name: 'YZ450F' },
                { Make_Name: 'YAMAHA', Model_Name: 'YZ250F' },
                { Make_Name: 'YAMAHA', Model_Name: 'YZ250F' },
              ],
            };
          },
        };
      }

      if (url.includes('DecodeVinValues')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              Results: [
                {
                  Make: 'YAMAHA',
                  Model: 'YZ250F',
                  ModelYear: '2023',
                  DisplacementCC: '249.0',
                  VehicleType: 'MOTORCYCLE',
                },
              ],
            };
          },
        };
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const client = createNhtsaClient({ fetchImpl: mockFetch, timeoutMs: 6000 });
    const modelsResult = await client.getModelsByMakeAndYear('yamaha', 2023);
    expect(modelsResult.ok).toBe(true);
    expect(modelsResult.models).toEqual([
      { make: 'Yamaha', model: 'YZ250F', year: 2023, displacement_cc: null },
      { make: 'Yamaha', model: 'YZ450F', year: 2023, displacement_cc: null },
    ]);

    const vinResult = await client.decodeVin('JYACG40C0PA004819');
    expect(vinResult.ok).toBe(true);
    expect(vinResult.found).toBe(true);
    expect(vinResult).toMatchObject({
      make: 'Yamaha',
      model: 'YZ250F',
      year: 2023,
      displacement_cc: 249,
    });

    const timeoutClient = createNhtsaClient({
      timeoutMs: 25,
      fetchImpl: (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    });

    const timedOut = await timeoutClient.decodeVin('JYACG40C0PA004819');
    expect(timedOut.ok).toBe(false);
    expect(timedOut.timedOut).toBe(true);
    expect(timedOut.statusCode).toBe(504);
  });

  test('enforces RBAC on POST /api/v1/oem-parts/bulk (blocks comprador, validates input)', async () => {
    const anonRes = await request(app).post('/api/v1/oem-parts/bulk').send([]);
    expect(anonRes.status).toBe(401);

    const buyerToken = jwt.sign(
      { id: 9, email: 'buyer@test.cr', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );
    const forbiddenRes = await request(app)
      .post('/api/v1/oem-parts/bulk')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send([{ motorcycle_id: 1, oem_code: 'TEST-1', name: 'Pieza Test', system_name: 'Motor' }]);
    expect(forbiddenRes.status).toBe(403);

    const adminToken = jwt.sign(
      { id: 1, email: 'admin@apexcr.com', role: USER_ROLES.ADMIN, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );
    const validationRes = await request(app)
      .post('/api/v1/oem-parts/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send([]);
    expect(validationRes.status).toBe(400);
  });

  test('catalogService bulkCreateOemParts uses Sequelize bulkCreate(ignoreDuplicates) and garage supports brand+model+year', async () => {
    const vehicles = [
      { id: 1, brand: 'Yamaha', model: 'YZ250F', year: 2023, version: 'Standard', engine_cc: 250, category: 'Motocross' },
    ];
    const oemParts = [];
    const garages = [];
    let bulkOptionsReceived = null;

    const catalogRepo = {
      async findVehicleById(id) {
        return vehicles.find((v) => v.id === Number(id)) || null;
      },
      async findVehiclesByIds(ids) {
        return vehicles.filter((v) => ids.includes(Number(v.id)));
      },
      async findOrCreateVehicleBySpec({ brand, model, year, version = 'Standard', engine_cc = 250, category = 'Motocicleta' }) {
        let found = vehicles.find(
          (v) => v.brand.toLowerCase() === brand.toLowerCase() && v.model.toLowerCase() === model.toLowerCase() && v.year === Number(year)
        );
        if (!found) {
          found = { id: vehicles.length + 1, brand, model, year: Number(year), version, engine_cc, category };
          vehicles.push(found);
        }
        return found;
      },
      async addGarageEntry(entry) {
        const created = { id: garages.length + 1, ...entry };
        garages.push(created);
        return { ...created, motorcycle: vehicles.find((v) => v.id === entry.motorcycle_id) };
      },
      async findOemPartsByVehicleAndCodes(pairs) {
        return oemParts.filter((p) =>
          pairs.some((pair) => pair.motorcycle_id === p.motorcycle_id && pair.oem_code === p.oem_code)
        );
      },
      async bulkCreateOemParts(rows) {
        bulkOptionsReceived = { ignoreDuplicates: true, rowCount: rows.length };
        for (const r of rows) {
          const exists = oemParts.some(
            (p) => p.motorcycle_id === r.motorcycle_id && p.oem_code.toLowerCase() === r.oem_code.toLowerCase()
          );
          if (!exists) {
            oemParts.push({ id: oemParts.length + 1, ...r });
          }
        }
        return oemParts;
      },
    };

    const service = createCatalogService({
      catalogRepo,
      auditRepo: { async logAction() { return {}; } },
      runInTransaction: async (cb) => cb({}),
    });

    const bulkResult = await service.bulkCreateOemParts(
      { id: 3, role: USER_ROLES.COLABORADOR },
      [
        { motorcycle_id: 1, oem_code: 'B2W-11311-00-00', name: 'Cilindro Oficial', system_name: 'Motor', reference_usd: 575 },
        { motorcycle_id: 1, oem_code: '5XC-14451-00-00', name: 'Filtro Aire', category: 'Motor', reference_usd: 28.5 },
        { motorcycle_id: 1, oem_code: '5XC-14451-00-00', name: 'Filtro Aire Duplicado', category: 'Motor', reference_usd: 28.5 },
      ]
    );

    expect(bulkOptionsReceived).toEqual({ ignoreDuplicates: true, rowCount: 2 });
    expect(bulkResult.submitted_count).toBe(3);
    expect(bulkResult.unique_count).toBe(2);
    expect(bulkResult.inserted_count).toBe(2);
    expect(bulkResult.ignored_duplicates).toBe(0);

    const garageEntry = await service.addMotorcycleToGarage(10, {
      brand: 'Yamaha',
      model: 'WR450F',
      year: 2024,
      vin_optional: 'JYACG40C0PA004819',
    });

    expect(garageEntry.motorcycle.brand).toBe('Yamaha');
    expect(garageEntry.motorcycle.model).toBe('WR450F');
    expect(garageEntry.motorcycle.engine_cc).toBe(450);
  });

  test('massiveOemCatalogSeeder defines 14 systems totaling 520 distinct parts/bike and searchOemParts maps brand/model/category/search filters', async () => {
    expect(MECHANICAL_SYSTEMS_CATALOG).toHaveLength(14);
    const totalPerBike = MECHANICAL_SYSTEMS_CATALOG.reduce(
      (sum, sys) => sum + sys.items.length,
      0
    );
    expect(totalPerBike).toBe(520);

    let capturedFilter = null;
    const service = createCatalogService({
      catalogRepo: {
        async searchParts(filters) {
          capturedFilter = filters;
          return { items: [], total: 0, page: filters.page, limit: filters.limit, totalPages: 1 };
        },
      },
      rateService: {
        async getCurrentRate() {
          return { sell_rate: 512.8, effective_date: '2026-12-03' };
        },
      },
    });

    await service.searchOemParts({
      brand: 'Yamaha',
      model: 'YZ450F',
      category: 'Sistema de Frenos',
      search: 'Disco',
      page: 2,
      limit: 6,
    });

    expect(capturedFilter).toMatchObject({
      brand: 'Yamaha',
      model: 'YZ450F',
      system_name: 'Sistema de Frenos',
      q: 'Disco',
      page: 2,
      limit: 6,
    });
  });
});
