import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../config/env.js';
import {
  MODERATION_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from '../config/constants.js';
import { app } from '../app.js';
import { sequelize } from '../models/index.js';
import { IDENTIFICATIONS_DIR } from '../middlewares/uploadMiddleware.js';
import { SEAL_AND_ORING_TEMPLATES } from '../seeders/sealAndOringCatalogSeeder.js';
import { resolvePartSlug, getPartImageUrl } from '../seeders/imageManifest.js';
import {
  createPartVisionIdentifier,
  normalizeSearchText,
} from '../integrations/partVisionIdentifier.js';

describe('Seals/O-Rings Catalog Seeder & Visual Part Identifier', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('SEAL_AND_ORING_TEMPLATES defines 80 unique technical seals/O-rings per bike and maps imageManifest to oring-seal.jpg', () => {
    expect(Array.isArray(SEAL_AND_ORING_TEMPLATES)).toBe(true);
    expect(SEAL_AND_ORING_TEMPLATES.length).toBe(80);

    const uniqueNames = new Set(SEAL_AND_ORING_TEMPLATES.map(([name]) => name));
    expect(uniqueNames.size).toBe(80);

    for (const [partName, systemName, desc] of SEAL_AND_ORING_TEMPLATES.slice(0, 15)) {
      expect(typeof partName).toBe('string');
      expect(typeof systemName).toBe('string');
      expect(typeof desc).toBe('string');
      expect(partName.length).toBeGreaterThan(8);
    }

    expect(
      resolvePartSlug(
        'Sistema de Lubricación y Bomba de Aceite',
        'O-ring Tapa Filtro de Aceite 24x2.5mm NBR'
      )
    ).toBe('oring-seal');
    expect(resolvePartSlug('Suspensión Delantera', 'Retén de Horquilla Delantera 48x58x8.5mm')).toBe(
      'oring-seal'
    );
    expect(resolvePartSlug('Motor, Cilindro y Pistón', 'Kit Completo Empaques Motor')).toBe(
      'oring-seal'
    );
    expect(
      getPartImageUrl(
        'Sistema de Lubricación y Bomba de Aceite',
        'O-ring Tapa Filtro de Aceite 24x2.5mm NBR'
      )
    ).toBe('/images/parts/oring-seal.jpg');
  });

  test('normalizeSearchText removes diacritics cleanly and createPartVisionIdentifier requires image or description', async () => {
    expect(normalizeSearchText('Retén Bomba de Agua y Cigüeñal!')).toBe(
      'reten bomba de agua y ciguenal'
    );

    const identifier = createPartVisionIdentifier({ openrouterKey: '' });
    await expect(identifier.identifyPart({ motorcycle_id: 1, description: '   ' })).rejects.toMatchObject(
      {
        statusCode: 400,
        code: 'IDENTIFICATION_INPUT_REQUIRED',
      }
    );
  });

  test('createPartVisionIdentifier scores dimensions, synonyms, and multimodal hints returning primary match + 3 alternatives', async () => {
    const sampleMoto = {
      id: 1,
      brand: 'Yamaha',
      model: 'YZ450F',
      year: 2024,
      image_url: '/images/motos/yamaha-yz450f.jpg',
    };

    const sampleParts = [
      {
        id: 101,
        motorcycle_id: 1,
        oem_code: '93210-S0001-00',
        name: 'O-ring Tapa Filtro de Aceite 24x2.5mm NBR (Yamaha YZ450F)',
        system_name: 'Sistema de Lubricación y Bomba de Aceite',
        description: 'Tapa lateral del filtro de aceite; sello Viton/NBR 24x2.5 mm resistente a temperatura.',
        image_url: '/images/parts/oring-seal.svg',
        reference_usd: 4.5,
        motorcycle: sampleMoto,
        workshopOffers: [
          {
            id: 501,
            workshop_id: 1,
            price_usd: 5.25,
            stock_qty: 14,
            availability_type: 'local',
            moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
            workshop: { id: 1, business_name: 'MotoASAP Performance CR', province: 'San José', canton: 'Curridabat' },
          },
        ],
      },
      {
        id: 102,
        motorcycle_id: 1,
        oem_code: '93210-S0201-00',
        name: 'O-ring Interno Filtro de Aceite 18x2.0mm Viton (Yamaha YZ450F)',
        system_name: 'Sistema de Lubricación y Bomba de Aceite',
        description: 'Asiento interno del elemento filtrante; diámetro 18x2.0 mm Viton fluorocarbono.',
        image_url: '/images/parts/oring-seal.svg',
        reference_usd: 4.2,
        motorcycle: sampleMoto,
        workshopOffers: [],
      },
      {
        id: 103,
        motorcycle_id: 1,
        oem_code: '93210-S0301-00',
        name: 'O-ring Tapón Drenaje Cárter 16x2.2mm Viton (Yamaha YZ450F)',
        system_name: 'Sistema de Lubricación y Bomba de Aceite',
        description: 'Tapón inferior de vaciado de aceite de motor; 16x2.2 mm anti-fuga térmica.',
        image_url: '/images/parts/oring-seal.svg',
        reference_usd: 3.9,
        motorcycle: sampleMoto,
        workshopOffers: [],
      },
      {
        id: 104,
        motorcycle_id: 1,
        oem_code: '93210-S3901-00',
        name: 'Retén de Horquilla Delantera 48x58x8.5mm (Yamaha YZ450F)',
        system_name: 'Suspensión Delantera',
        description: 'Retén principal doble resorte para barra de horquilla invertida 48 mm.',
        image_url: '/images/parts/oring-seal.svg',
        reference_usd: 22.0,
        motorcycle: sampleMoto,
        workshopOffers: [],
      },
      {
        id: 105,
        motorcycle_id: 1,
        oem_code: '93210-S5301-00',
        name: 'Retén Eje de Cambios 12x22x5mm (Yamaha YZ450F)',
        system_name: 'Embrague y Transmisión',
        description: 'Retén radial izquierdo del eje selector de velocidades.',
        image_url: '/images/parts/oring-seal.svg',
        reference_usd: 7.4,
        motorcycle: sampleMoto,
        workshopOffers: [],
      },
    ];

    const mockHttp = {
      async post() {
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    part_type: 'O-ring de goma Viton negra',
                    keywords: ['oring', 'filtro', 'aceite', 'tapa', 'viton'],
                    mounting_hint: 'tapa filtro de aceite',
                    dimensions_hint: '24x2.5mm',
                  }),
                },
              },
            ],
          },
        };
      },
    };

    const tempImgPath = path.join(IDENTIFICATIONS_DIR, `jest-mock-${Date.now()}.png`);
    fs.mkdirSync(IDENTIFICATIONS_DIR, { recursive: true });
    fs.writeFileSync(tempImgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    try {
      const identifier = createPartVisionIdentifier({
        motoModel: { async findByPk() { return sampleMoto; } },
        partModel: { async findAll() { return sampleParts; } },
        rateService: { async getCurrentRate() { return { sell_rate: 510.0 }; } },
        httpClient: mockHttp,
        openrouterKey: 'test-key-mocked',
      });

      const res = await identifier.identifyPart({
        motorcycle_id: 1,
        description: 'Sello torico negro de la tapa filtro aceite 24x2.5mm',
        uploadedFile: {
          path: tempImgPath,
          filename: path.basename(tempImgPath),
          mimetype: 'image/png',
        },
      });

      expect(res.vision_provider).toBe('openrouter_multimodal');
      expect(res.identified_part.id).toBe(101);
      expect(res.identified_part.oem_code).toBe('93210-S0001-00');
      expect(res.identified_part.similarity_pct).toBeGreaterThanOrEqual(74);
      expect(res.identified_part.similarity_pct).toBeLessThanOrEqual(97);
      expect(res.identified_part.best_offer).toMatchObject({
        workshop_name: 'MotoASAP Performance CR',
        price_usd: 5.25,
        price_crc: 2677.5,
      });
      expect(res.alternatives).toHaveLength(3);
      expect(res.uploaded_image_url).toBe(`/uploads/identifications/${path.basename(tempImgPath)}`);
    } finally {
      if (fs.existsSync(tempImgPath)) {
        fs.unlinkSync(tempImgPath);
      }
    }
  });

  test('POST /api/v1/catalog/identify-by-image enforces JWT, validates inputs, blocks forged binaries, and returns live catalog match', async () => {
    const unauth = await request(app)
      .post('/api/v1/catalog/identify-by-image')
      .field('description', 'O-ring tapa filtro');
    expect(unauth.status).toBe(401);

    const buyerToken = jwt.sign(
      { id: 4, email: 'daniel@apexcr.com', role: USER_ROLES.COMPRADOR, status: USER_STATUSES.ACTIVO },
      env.jwt.secret,
      { expiresIn: '1h' }
    );

    const missingInput = await request(app)
      .post('/api/v1/catalog/identify-by-image')
      .set('Authorization', `Bearer ${buyerToken}`)
      .field('description', '');
    expect(missingInput.status).toBe(400);
    expect(missingInput.body.error.code).toBe('IDENTIFICATION_INPUT_REQUIRED');

    fs.mkdirSync(IDENTIFICATIONS_DIR, { recursive: true });
    const filesBefore = fs.readdirSync(IDENTIFICATIONS_DIR);
    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

    const badSig = await request(app)
      .post('/api/v1/catalog/identify-by-image')
      .set('Authorization', `Bearer ${buyerToken}`)
      .field('description', 'Retén eje cambios')
      .attach('image', fakeExeAsPng, {
        filename: 'forged-part.png',
        contentType: 'image/png',
      });
    expect(badSig.status).toBe(400);
    expect(badSig.body.error.code).toBe('INVALID_FILE_SIGNATURE');
    expect(fs.readdirSync(IDENTIFICATIONS_DIR)).toEqual(filesBefore);

    // Subida de imagen PNG válida + descripción técnica contra el catálogo real en MySQL
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);

    let uploadedFilename = null;
    try {
      const okRes = await request(app)
        .post('/api/v1/catalog/identify-by-image')
        .set('Authorization', `Bearer ${buyerToken}`)
        .field('brand', 'Yamaha')
        .field('model', 'YZ450F')
        .field('description', 'O-ring Tapa Filtro de Aceite 24x2.5mm')
        .attach('image', validPng, {
          filename: 'oring-test.png',
          contentType: 'image/png',
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
      expect(okRes.body.data.identified_part).toBeDefined();
      expect(okRes.body.data.identified_part.name).toMatch(/O-ring|Filtro|Aceite/i);
      expect(Array.isArray(okRes.body.data.alternatives)).toBe(true);
      expect(okRes.body.data.alternatives.length).toBeGreaterThanOrEqual(1);
      expect(okRes.body.data.uploaded_image_url).toMatch(/^\/uploads\/identifications\//);

      uploadedFilename = path.basename(okRes.body.data.uploaded_image_url);
    } finally {
      if (uploadedFilename) {
        const diskPath = path.join(IDENTIFICATIONS_DIR, uploadedFilename);
        if (fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
        }
      }
    }
  }, 15000);
});
