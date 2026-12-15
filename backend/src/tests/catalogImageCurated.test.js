import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { jest } from '@jest/globals';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { createApp } from '../app.js';
import { sequelize } from '../models/index.js';
import {
  CURATED_EXACT_PART_IMAGES,
  resolveExactPartImage,
  resolvePartCategory,
} from '../utils/partImageMapper.js';
import { resolveCatalogPartTargetUrl } from '../seeders/fetchPartImages.js';
import {
  adminModerationService,
  createAdminModerationService,
} from '../services/adminModerationService.js';

function signToken(id, role) {
  return jwt.sign(
    { id, email: `${role}@apexcr.com`, role, status: USER_STATUSES.ACTIVO },
    env.jwt.secret,
    { expiresIn: '1h' }
  );
}

describe('Mapeo Curado de Fotos OEM (36 Primeras Piezas), Seed Aiven y Selector Admin', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await sequelize.close().catch(() => {});
  });

  test('CURATED_EXACT_PART_IMAGES cubre 36 piezas con archivos existentes y prioriza nombre específico sobre sistema genérico', () => {
    const entries = Object.entries(CURATED_EXACT_PART_IMAGES);
    expect(entries.length).toBeGreaterThanOrEqual(36);

    const publicDir = path.resolve(process.cwd(), '../frontend/public');
    for (const [code, relPath] of entries) {
      expect(code).toBe(code.toUpperCase());
      expect(relPath).toMatch(/^\/images\/parts\/[a-z0-9-]+\/[a-z0-9._/-]+\.(jpg|jpeg|png|webp)$/i);
      const diskPath = path.join(publicDir, relPath.replace(/^\//, ''));
      expect(fs.existsSync(diskPath)).toBe(true);
    }

    // Precedencia name > system y reglas fork/cooling/drivetrain antes de gaskets/cylinders/clutch
    expect(resolvePartCategory({ name: 'Bomba de Agua Completa', system: 'Motor y Cilindro' })).toBe('cooling');
    expect(resolvePartCategory({ name: 'Corona Trasera 50T Aluminio/Acero', system: 'Transmisión y Embrague' })).toBe('drivetrain');
    expect(resolvePartCategory({ name: 'Kit Retenes de Horquilla KYB SSS 48mm', system: 'Suspensión WP/KYB' })).toBe('fork');
    expect(resolvePartCategory({ name: 'Kit Amortiguador Monoshock', system: 'Motor' })).toBe('shock');

    // Resuelve ruta exacta para index === 0 (insensible a mayúsculas/minúsculas)
    expect(
      resolveExactPartImage({ oem_code: '5ta-11311-00-00', name: 'Cilindro', system: 'Motor' })
    ).toBe('/images/parts/cylinders/cylinders-01.png');
    expect(
      resolveExactPartImage({ oem_code: '55435001000', name: 'Bomba de Agua Completa', system: 'Motor y Cilindro' })
    ).toBe('/images/parts/cooling/cooling-01.jpg');
    expect(
      resolveExactPartImage({ oem_code: 'B2W-11311-00-00', name: 'Cilindro', system: 'Motor' })
    ).toBe('/images/parts/expo/pieza-01.jpg');
  });

  test('resolveCatalogPartTargetUrl blinda rutas curadas existentes y /uploads/ pero asigna CURATED_EXACT_PART_IMAGES sobre rutas viejas o vacías', () => {
    // Si tiene ruta genérica antigua (/images/parts/<slug>.jpg), aplica el mapeo curado exacto
    expect(
      resolveCatalogPartTargetUrl(
        {
          oem_code: '55435001000',
          name: 'Bomba de Agua Completa',
          system_name: 'Motor y Cilindro',
          image_url: '/images/parts/cylinder-head.jpg',
        },
        false
      )
    ).toBe('/images/parts/cooling/cooling-01.jpg');

    // Si Admin ya eligió una foto curada distinta en subcarpeta, debe preservarse intacta aunque esté en CURATED_EXACT_PART_IMAGES
    expect(
      resolveCatalogPartTargetUrl(
        {
          oem_code: '55435001000',
          name: 'Bomba de Agua Completa',
          system_name: 'Motor y Cilindro',
          image_url: '/images/parts/expo/pieza-09.jpg',
        },
        false
      )
    ).toBe('/images/parts/expo/pieza-09.jpg');

    // Conserva fotos subidas por usuarios
    expect(
      resolveCatalogPartTargetUrl(
        {
          oem_code: '55435001000',
          name: 'Bomba de Agua Completa',
          system_name: 'Motor y Cilindro',
          image_url: '/uploads/evidences/foto-real.jpg',
        },
        false
      )
    ).toBe('/uploads/evidences/foto-real.jpg');

    // Conserva otras rutas curadas válidas fuera de las 36 exactas
    expect(
      resolveCatalogPartTargetUrl(
        {
          oem_code: 'OTRO-OEM-999',
          name: 'Filtro Especial',
          system_name: 'Filtros',
          image_url: '/images/parts/expo/pieza-04.jpg',
        },
        false
      )
    ).toBe('/images/parts/expo/pieza-04.jpg');
  });

  test('adminModerationService lista imágenes curadas (incluyendo expo 01-18) y actualiza OemPart.image_url auditado', async () => {
    const auditLogs = [];
    const partStore = {
      id: 1,
      oem_code: '5TA-11311-00-00',
      name: 'Cilindro Nikasil',
      image_url: '/images/parts/cylinders/cylinders-01.png',
    };

    const svc = createAdminModerationService({
      operationsRepo: {
        async findOemPartById(id) {
          return Number(id) === 1 ? { ...partStore } : null;
        },
        async updateOemPartImage(id, url) {
          if (Number(id) !== 1) return null;
          partStore.image_url = url;
          return { ...partStore };
        },
      },
      auditRepo: {
        async logAction(entry) {
          auditLogs.push(entry);
        },
      },
      rateService: { async getCurrentRate() { return { sell_rate: 512.8 }; } },
      runInTransaction: async (cb) => cb({ id: 'tx-img' }),
    });

    const gallery = await svc.listCuratedCatalogImages();
    expect(gallery.categories.expo.photos).toHaveLength(18);
    expect(gallery.categories.expo.photos[0].path).toBe('/images/parts/expo/pieza-01.jpg');
    expect(gallery.allImages.length).toBeGreaterThan(30);

    // Validación estricta bloquea rutas inseguras o externas
    await expect(svc.updateOemPartImage(1, 1, 'https://evil.com/x.jpg')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PART_IMAGE_URL',
    });
    await expect(svc.updateOemPartImage(1, 1, '/images/parts/expo/../secret.jpg')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PART_IMAGE_URL',
    });
    await expect(svc.updateOemPartImage(1, 999, '/images/parts/expo/pieza-02.jpg')).rejects.toMatchObject({
      statusCode: 404,
      code: 'PART_NOT_FOUND',
    });

    const updated = await svc.updateOemPartImage(1, 1, '/images/parts/expo/pieza-02.jpg');
    expect(updated.image_url).toBe('/images/parts/expo/pieza-02.jpg');
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('ADMIN_CATALOG_PART_IMAGE_UPDATED');
    expect(auditLogs[0].details.new_image_url).toBe('/images/parts/expo/pieza-02.jpg');
  });

  test('endpoints HTTP /api/v1/admin/catalog/curated-images y /catalog/parts/:id/image aplican RBAC estricto', async () => {
    const app = createApp();

    const unauth = await request(app).get('/api/v1/admin/catalog/curated-images');
    expect(unauth.statusCode).toBe(401);

    const buyerForbidden = await request(app)
      .patch('/api/v1/admin/catalog/parts/1/image')
      .set('Authorization', `Bearer ${signToken(4, USER_ROLES.COMPRADOR)}`)
      .send({ image_url: '/images/parts/expo/pieza-01.jpg' });
    expect(buyerForbidden.statusCode).toBe(403);

    const auditorForbidden = await request(app)
      .get('/api/v1/admin/catalog/curated-images')
      .set('Authorization', `Bearer ${signToken(9, USER_ROLES.AUDITOR)}`);
    expect(auditorForbidden.statusCode).toBe(403);

    const adminToken = signToken(1, USER_ROLES.ADMIN);
    jest.spyOn(adminModerationService, 'listCuratedCatalogImages').mockResolvedValueOnce({
      categories: { expo: { key: 'expo', label: 'Expo', photos: [{ path: '/images/parts/expo/pieza-01.jpg' }] } },
      allImages: [{ path: '/images/parts/expo/pieza-01.jpg', category: 'expo' }],
    });
    const listOk = await request(app)
      .get('/api/v1/admin/catalog/curated-images')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listOk.statusCode).toBe(200);
    expect(listOk.body.data.allImages).toHaveLength(1);

    jest.spyOn(adminModerationService, 'updateOemPartImage').mockResolvedValueOnce({
      id: 1,
      oem_code: '5TA-11311-00-00',
      image_url: '/images/parts/expo/pieza-01.jpg',
    });
    const patchOk = await request(app)
      .patch('/api/v1/admin/catalog/parts/1/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ image_url: '/images/parts/expo/pieza-01.jpg' });
    expect(patchOk.statusCode).toBe(200);
    expect(patchOk.body.data.image_url).toBe('/images/parts/expo/pieza-01.jpg');
  });

  test('updateOemPartImageFlexible y endpoints /admin/parts/:id/image y /oem-parts/:id/image aceptan URL segura y archivo multipart', async () => {
    const auditLogs = [];
    const partRow = {
      id: 10,
      oem_code: 'B2W-11311-00-00',
      name: 'Cilindro Nikasil YZ450F',
      image_url: '/images/parts/expo/pieza-01.jpg',
    };

    const svc = createAdminModerationService({
      operationsRepo: {
        findOemPartById: jest.fn(async (id) => (Number(id) === 10 ? { ...partRow } : null)),
        updateOemPartImage: jest.fn(async (id, url) => {
          partRow.image_url = url;
          return { ...partRow };
        }),
      },
      auditRepo: {
        logAction: jest.fn(async (entry) => {
          auditLogs.push(entry);
          return entry;
        }),
      },
      runInTransaction: async (cb) => cb({}),
    });

    await expect(
      svc.updateOemPartImageFlexible(1, 10, { imageUrl: 'http://127.0.0.1/local.jpg' })
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PART_IMAGE_URL' });

    await expect(
      svc.updateOemPartImageFlexible(1, 10, { imageUrl: 'javascript:alert(1)' })
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PART_IMAGE_URL' });

    const viaHttps = await svc.updateOemPartImageFlexible(1, 10, {
      imageUrl: 'https://cdn.yamaha-oem.test/parts/b2w-cylinder.webp',
    });
    expect(viaHttps.image_url).toBe('https://cdn.yamaha-oem.test/parts/b2w-cylinder.webp');

    const viaUpload = await svc.updateOemPartImageFlexible(1, 10, {
      uploadedFile: { filename: 'custom-part-123.png' },
    });
    expect(viaUpload.image_url).toBe('/uploads/parts/custom-part-123.png');
    expect(auditLogs).toHaveLength(2);

    const app = createApp();
    const unauth = await request(app)
      .patch('/api/v1/admin/parts/10/image')
      .send({ image_url: 'https://cdn.yamaha-oem.test/a.jpg' });
    expect(unauth.statusCode).toBe(401);

    const buyerForbidden = await request(app)
      .patch('/api/v1/oem-parts/10/image')
      .set('Authorization', `Bearer ${signToken(4, USER_ROLES.COMPRADOR)}`)
      .send({ image_url: 'https://cdn.yamaha-oem.test/a.jpg' });
    expect(buyerForbidden.statusCode).toBe(403);

    const adminToken = signToken(1, USER_ROLES.ADMIN);
    jest.spyOn(adminModerationService, 'updateOemPartImageFlexible').mockResolvedValueOnce({
      id: 10,
      oem_code: 'B2W-11311-00-00',
      image_url: 'https://cdn.yamaha-oem.test/a.jpg',
    });

    const patchAdminOk = await request(app)
      .patch('/api/v1/admin/parts/10/image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ image_url: 'https://cdn.yamaha-oem.test/a.jpg' });
    expect(patchAdminOk.statusCode).toBe(200);
    expect(patchAdminOk.body.data.image_url).toBe('https://cdn.yamaha-oem.test/a.jpg');
  });
});
