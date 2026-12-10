import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { app } from '../app.js';
import { models, sequelize } from '../models/index.js';
import { GARAGE_DIR } from '../middlewares/uploadMiddleware.js';
import {
  createCostaRicaRegistryClient,
  toSpanishTitleCase,
} from '../integrations/costaRicaRegistryClient.js';
import { createCatalogService } from '../services/catalogService.js';
import * as migGaragePhoto from '../migrations/202612040003-add-photo-url-to-user-garages.js';

describe('Paso 1: Registro Civil CR (Hacienda/TSE) y Foto Real en Garaje', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('normalizes Costa Rica names preserving Spanish tildes and fetches Hacienda public API with 6s timeout', async () => {
    expect(toSpanishTitleCase('  ROJAS QUESADA MARÍA JOSÉ ÁVILA  ')).toBe(
      'Rojas Quesada María José Ávila'
    );

    const mockFetch = async (url, opts) => {
      expect(url).toBe('https://api.hacienda.go.cr/fe/ae?identificacion=114560789');
      expect(opts?.signal).toBeDefined();
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            nombre: 'CARLOS EDUARDO MÉNDEZ NUÑEZ',
            tipoIdentificacion: '01',
            situacion: { estado: 'Inscrito' },
          };
        },
      };
    };

    const client = createCostaRicaRegistryClient({ fetchImpl: mockFetch, timeoutMs: 6000 });
    const res = await client.lookupByCedula('1-1456-0789');
    expect(res).toMatchObject({
      valid: true,
      found: true,
      cedula: '114560789',
      full_name: 'Carlos Eduardo Méndez Nuñez',
      id_type: 'fisica',
      status: 'inscrito',
    });

    const legalRes = await createCostaRicaRegistryClient({
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return { nombre: 'MOTO SERVICIOS CR S.A.', situacion: { estado: 'Inscrito' } };
        },
      }),
    }).lookupByCedula('3-101-845920');
    expect(legalRes.id_type).toBe('juridica');
    expect(legalRes.full_name).toBe('Moto Servicios Cr S.a.');

    const bad = await client.lookupByCedula('12345');
    expect(bad.valid).toBe(false);
    expect(bad.status).toBe('invalid_format');
  });

  test('GET /api/v1/integrations/civil-registry/:cedula requires JWT (401) and validates cedula format when authenticated (400)', async () => {
    const unauth = await request(app).get('/api/v1/integrations/civil-registry/123');
    expect(unauth.status).toBe(401);

    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );
    const res = await request(app)
      .get('/api/v1/integrations/civil-registry/123')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CEDULA_FORMAT');
  });

  test('UserGarage defines photo_url, defaults to MotorcycleCatalog image_url, and supports uploaded garage photo', async () => {
    expect(models.UserGarage.rawAttributes.photo_url).toBeDefined();
    expect(typeof migGaragePhoto.up).toBe('function');

    const addedEntries = [];
    const mockCatalogRepo = {
      async findVehicleById(id) {
        return {
          id: Number(id),
          brand: 'Yamaha',
          model: 'YZ450F',
          year: 2023,
          image_url: '/images/motos/yamaha-yz450f.jpg',
        };
      },
      async addGarageEntry(payload) {
        const rec = {
          id: addedEntries.length + 1,
          ...payload,
          motorcycle: {
            id: payload.motorcycle_id,
            brand: 'Yamaha',
            model: 'YZ450F',
            year: 2023,
            image_url: '/images/motos/yamaha-yz450f.jpg',
          },
        };
        addedEntries.push(rec);
        return rec;
      },
      async updateGaragePhotoByOwner(id, userId, photoUrl) {
        const idx = addedEntries.findIndex((e) => e.id === Number(id));
        if (idx < 0) return { found: false, forbidden: false, entry: null };
        if (addedEntries[idx].user_id !== Number(userId)) {
          return { found: true, forbidden: true, entry: null };
        }
        addedEntries[idx] = { ...addedEntries[idx], photo_url: photoUrl };
        return { found: true, forbidden: false, entry: addedEntries[idx] };
      },
    };

    const svc = createCatalogService({
      catalogRepo: mockCatalogRepo,
      auditRepo: { async logAction() {} },
    });

    const defaultPhotoEntry = await svc.addMotorcycleToGarage(10, { motorcycle_id: 1 });
    expect(defaultPhotoEntry.photo_url).toBe('/images/motos/yamaha-yz450f.jpg');

    const uploadedPhotoEntry = await svc.addMotorcycleToGarage(
      10,
      { motorcycle_id: 1, nickname: 'YZF Rally' },
      { filename: '1700000000-custom.jpg' }
    );
    expect(uploadedPhotoEntry.photo_url).toBe('/uploads/garage/1700000000-custom.jpg');

    const patched = await svc.updateGaragePhoto(10, uploadedPhotoEntry.id, {
      filename: '1700000001-updated.png',
    });
    expect(patched.photo_url).toBe('/uploads/garage/1700000001-updated.png');
  });

  test('PATCH /api/v1/catalog/garage/:id/photo blocks forged files via magic-byte check', async () => {
    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    fs.mkdirSync(GARAGE_DIR, { recursive: true });
    const filesBefore = fs.readdirSync(GARAGE_DIR);
    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

    const res = await request(app)
      .patch('/api/v1/catalog/garage/1/photo')
      .set('Authorization', `Bearer ${buyerToken}`)
      .attach('photo', fakeExeAsPng, {
        filename: 'fake-moto.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE_SIGNATURE');
    expect(fs.readdirSync(GARAGE_DIR)).toEqual(filesBefore);
    expect(path.basename(GARAGE_DIR)).toBe('garage');
  });
});
