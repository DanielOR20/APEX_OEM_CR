import { z } from 'zod';
import { sequelize } from '../config/database.js';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  PART_VERIFICATION_LEVELS,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { auditRepository } from '../repositories/auditRepository.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';
import { pricingService } from './pricingService.js';

const vehicleFilterSchema = z.object({
  brand: z.string().trim().optional(),
  model: z.string().trim().optional(),
  year: z.coerce.number().int().min(1970).max(2100).optional(),
  category: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(250),
});

const partFilterSchema = z.object({
  motorcycle_id: z.coerce.number().int().positive().optional(),
  brand: z.string().trim().optional(),
  model: z.string().trim().optional(),
  system_name: z.string().trim().optional(),
  category: z.string().trim().optional(),
  oem_code: z.string().trim().optional(),
  q: z.string().trim().optional(),
  search: z.string().trim().optional(),
  verification_level: z
    .enum([PART_VERIFICATION_LEVELS.VERIFICADO, PART_VERIFICATION_LEVELS.ORIENTATIVO])
    .optional(),
  image_filter: z.enum(['all', 'external', 'missing']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const addGarageSchema = z
  .object({
    motorcycle_id: z.coerce.number().int().positive().optional().nullable(),
    brand: z.string().trim().min(1).max(80).optional().nullable(),
    model: z.string().trim().min(1).max(120).optional().nullable(),
    year: z.coerce.number().int().min(1970).max(2100).optional().nullable(),
    engine_cc: z.coerce.number().int().positive().optional().nullable(),
    version: z.string().trim().max(80).optional().nullable(),
    category: z.string().trim().max(80).optional().nullable(),
    nickname: z.string().trim().max(100).optional().nullable(),
    vin_optional: z.string().trim().max(50).optional().nullable(),
    photo_url: z.string().trim().max(500).optional().nullable(),
  })
  .refine((val) => Boolean(val.motorcycle_id || (val.brand && val.model && val.year)), {
    message: 'Debes seleccionar una motocicleta o ingresar Marca, Modelo y Año.',
  });

const bulkOemPartItemSchema = z
  .object({
    motorcycle_id: z.coerce.number().int().positive().optional().nullable(),
    brand: z.string().trim().min(1).max(80).optional().nullable(),
    model: z.string().trim().min(1).max(120).optional().nullable(),
    year: z.coerce.number().int().min(1970).max(2100).optional().nullable(),
    engine_cc: z.coerce.number().int().positive().optional().nullable(),
    model_3d_id: z.coerce.number().int().positive().optional().nullable(),
    mesh_node_id: z.string().trim().max(120).optional().nullable(),
    system_name: z.string().trim().min(2).max(120).optional().nullable(),
    category: z.string().trim().min(2).max(120).optional().nullable(),
    oem_code: z.string().trim().min(2).max(80),
    superseded_by_code: z.string().trim().max(80).optional().nullable(),
    name: z.string().trim().min(2).max(180),
    description: z.string().trim().optional().nullable(),
    verification_level: z
      .enum([PART_VERIFICATION_LEVELS.VERIFICADO, PART_VERIFICATION_LEVELS.ORIENTATIVO])
      .optional(),
    reference_usd: z.coerce.number().positive().optional().nullable(),
  })
  .refine((val) => Boolean(val.motorcycle_id || (val.brand && val.model && val.year)), {
    message: 'Cada repuesto OEM debe incluir motorcycle_id o (brand, model, year).',
  })
  .refine((val) => Boolean(val.system_name || val.category), {
    message: 'Cada repuesto OEM debe incluir system_name o category.',
  });

const bulkOemPartsSchema = z
  .array(bulkOemPartItemSchema)
  .min(1, 'Debes enviar al menos un repuesto OEM en el arreglo.')
  .max(200, 'Se permiten máximo 200 repuestos OEM por lote.');

const adminVehicleEntrySchema = z.object({
  entry_type: z.literal('vehicle'),
  brand: z.string().trim().min(2).max(80),
  model: z.string().trim().min(1).max(120),
  year: z.coerce.number().int().min(1980).max(2100),
  version: z.string().trim().max(80).default('Standard'),
  engine_cc: z.coerce.number().int().positive(),
  category: z.string().trim().min(2).max(80),
});

const adminModel3dEntrySchema = z.object({
  entry_type: z.literal('model_3d'),
  motorcycle_id: z.coerce.number().int().positive(),
  system_name: z.string().trim().min(2).max(120),
  glb_url: z.string().trim().min(3).max(500),
  version: z.string().trim().max(30).default('1.0.0'),
  is_active: z.boolean().default(true),
});

const adminOemPartEntrySchema = z.object({
  entry_type: z.literal('oem_part'),
  motorcycle_id: z.coerce.number().int().positive(),
  model_3d_id: z.coerce.number().int().positive().optional().nullable(),
  mesh_node_id: z.string().trim().max(120).optional().nullable(),
  system_name: z.string().trim().min(2).max(120),
  oem_code: z.string().trim().min(3).max(80),
  superseded_by_code: z.string().trim().max(80).optional().nullable(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().optional().nullable(),
  verification_level: z
    .enum([PART_VERIFICATION_LEVELS.VERIFICADO, PART_VERIFICATION_LEVELS.ORIENTATIVO])
    .default(PART_VERIFICATION_LEVELS.VERIFICADO),
  reference_usd: z.coerce.number().positive().optional().nullable(),
});

const adminMaintenanceKitEntrySchema = z.object({
  entry_type: z.literal('maintenance_kit'),
  motorcycle_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(180),
  interval_label: z.string().trim().min(2).max(80),
  description: z.string().trim().optional().nullable(),
  oem_part_ids: z.array(z.coerce.number().int().positive()).min(1),
  is_active: z.boolean().default(true),
});

const adminMasterCatalogSchema = z.discriminatedUnion('entry_type', [
  adminVehicleEntrySchema,
  adminModel3dEntrySchema,
  adminOemPartEntrySchema,
  adminMaintenanceKitEntrySchema,
]);

function toPlain(record) {
  return typeof record?.toJSON === 'function' ? record.toJSON() : { ...record };
}

function filterApprovedOffers(offers = []) {
  return offers.filter(
    (offer) =>
      offer?.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION &&
      offer?.workshop !== null
  );
}

async function defaultRunInTransaction(callback) {
  return sequelize.transaction(callback);
}

function resolveDefaultMotoPhoto(brand = '', catalogImageUrl = '') {
  const existing = String(catalogImageUrl || '').trim();
  if (existing) return existing;
  const b = String(brand || '').trim().toLowerCase();
  if (b.includes('yamaha')) return '/images/motos/yamaha-yz450f.jpg';
  if (b.includes('honda')) return '/images/motos/honda-crf450r.jpg';
  if (b.includes('ktm')) return '/images/motos/ktm-300-exc.jpg';
  if (b.includes('kawasaki')) return '/images/motos/kawasaki-kx250.jpg';
  if (b.includes('husqvarna')) return '/images/motos/husqvarna-fe350.jpg';
  if (b.includes('gasgas')) return '/images/motos/gasgas-ec300.jpg';
  if (b.includes('suzuki')) return '/images/motos/suzuki-rmz450.jpg';
  if (b.includes('beta')) return '/images/motos/beta-rr300.jpg';
  if (b.includes('sherco')) return '/images/motos/sherco-300se.jpg';
  return '/images/motos/yamaha-yz450f.jpg';
}

function inferDisplacementCcFromModelName(modelName = '') {
  const match = String(modelName).match(
    /(?<![0-9])(1290|1200|1100|1000|900|890|850|790|750|700|690|650|600|500|450|400|350|300|250|200|150|125|110|85|65|50)(?![0-9])/
  );
  return match ? Number.parseInt(match[1], 10) : 250;
}

export function createCatalogService({
  catalogRepo = catalogRepository,
  auditRepo = auditRepository,
  rateService = exchangeRateService,
  comparatorPricingService = pricingService,
  runInTransaction = defaultRunInTransaction,
} = {}) {
  return {
    async listCatalogVehicles(filters = {}) {
      const parsed = parseSchema(vehicleFilterSchema, filters);
      const res = await catalogRepo.listVehicles(parsed);
      const items = (Array.isArray(res?.items) ? res.items : []).map((raw) => {
        const plain = toPlain(raw);
        const activeAssets = Array.isArray(plain.models3D)
          ? plain.models3D.filter((m) => m && m.is_active !== false)
          : [];
        return {
          ...plain,
          models3D: activeAssets,
          model3d_asset: plain.model3d_asset || activeAssets[0] || null,
        };
      });
      return {
        ...res,
        items,
      };
    },

    async getUserGarage(userId) {
      const items = await catalogRepo.listUserGarage(userId);
      return (items || []).map((raw) => {
        const entry = toPlain(raw);
        if (!entry.photo_url) {
          entry.photo_url = resolveDefaultMotoPhoto(entry.motorcycle?.brand, entry.motorcycle?.image_url);
        }
        return entry;
      });
    },

    async addMotorcycleToGarage(userId, payload, uploadedFile = null) {
      const data = parseSchema(addGarageSchema, payload);
      let vehicle = null;

      if (data.motorcycle_id) {
        vehicle = await catalogRepo.findVehicleById(data.motorcycle_id);
        if (!vehicle) {
          throw new AppError(
            'La motocicleta especificada no existe en el catálogo.',
            404,
            'VEHICLE_NOT_FOUND'
          );
        }
      } else {
        const inferredCc = data.engine_cc || inferDisplacementCcFromModelName(data.model);
        vehicle = await catalogRepo.findOrCreateVehicleBySpec({
          brand: data.brand,
          model: data.model,
          year: data.year,
          version: data.version || 'Standard',
          engine_cc: inferredCc,
          category: data.category || 'Motocicleta',
        });
      }

      const uploadedUrl = uploadedFile?.filename
        ? `/uploads/garage/${uploadedFile.filename}`
        : null;
      const defaultCatalogPhoto = resolveDefaultMotoPhoto(
        vehicle?.brand || data.brand,
        vehicle?.image_url
      );
      const resolvedPhotoUrl = uploadedUrl || data.photo_url || defaultCatalogPhoto;

      const created = await catalogRepo.addGarageEntry({
        user_id: userId,
        motorcycle_id: vehicle.id,
        nickname: data.nickname ?? null,
        vin_optional: data.vin_optional ?? null,
        photo_url: resolvedPhotoUrl,
      });

      const plain = toPlain(created);
      if (!plain.photo_url) {
        plain.photo_url = resolveDefaultMotoPhoto(plain.motorcycle?.brand, plain.motorcycle?.image_url);
      }
      return plain;
    },

    async updateGaragePhoto(userId, rawGarageId, uploadedFile = null) {
      const garageId = parsePositiveId(rawGarageId, 'garaje');
      if (!uploadedFile?.filename) {
        throw new AppError(
          'Debes adjuntar una imagen JPG, PNG o WEBP para la motocicleta.',
          400,
          'PHOTO_REQUIRED'
        );
      }

      const photoUrl = `/uploads/garage/${uploadedFile.filename}`;
      const result = await catalogRepo.updateGaragePhotoByOwner(garageId, userId, photoUrl);

      if (!result.found) {
        throw new AppError('Registro de garaje no encontrado.', 404, 'GARAGE_ENTRY_NOT_FOUND');
      }
      if (result.forbidden) {
        throw new AppError(
          'Acceso denegado: no puedes modificar una motocicleta del garaje de otro comprador.',
          403,
          'FORBIDDEN'
        );
      }

      await auditRepo.logAction({
        actor_id: userId,
        actor_role: 'comprador',
        action: 'GARAGE_MOTORCYCLE_PHOTO_UPDATED',
        entity_type: 'UserGarage',
        entity_id: garageId,
        details: { photo_url: photoUrl },
      });

      return toPlain(result.entry);
    },

    async removeMotorcycleFromGarage(userId, rawGarageId) {
      const garageId = parsePositiveId(rawGarageId, 'garaje');
      const result = await catalogRepo.removeGarageEntryByOwner(garageId, userId);

      if (!result.found) {
        throw new AppError('Registro de garaje no encontrado.', 404, 'GARAGE_ENTRY_NOT_FOUND');
      }
      if (result.forbidden) {
        throw new AppError(
          'Acceso denegado: no puedes eliminar una motocicleta del garaje de otro comprador.',
          403,
          'FORBIDDEN'
        );
      }

      return { deleted: true, id: garageId };
    },

    async searchOemParts(filters = {}) {
      const parsed = parseSchema(partFilterSchema, filters);
      const normalizedQuery = {
        ...parsed,
        system_name: parsed.system_name || parsed.category || undefined,
        q: parsed.q || parsed.search || undefined,
      };
      const [searchResult, currentRate] = await Promise.all([
        catalogRepo.searchParts(normalizedQuery),
        rateService.getCurrentRate(),
      ]);

      const sellRate = currentRate.sell_rate;
      const items = searchResult.items.map((rawPart) => {
        const part = toPlain(rawPart);
        const approvedOffers = filterApprovedOffers(part.workshopOffers || []).map((offer) => ({
          ...offer,
          price_usd: Number(offer.price_usd),
          price_crc: roundCurrency(Number(offer.price_usd) * sellRate),
        }));

        return {
          ...part,
          reference_usd: part.reference_usd !== null ? Number(part.reference_usd) : null,
          reference_crc:
            part.reference_usd !== null
              ? roundCurrency(Number(part.reference_usd) * sellRate)
              : null,
          exchange_rate_used: sellRate,
          exchange_rate_effective_date: currentRate.effective_date,
          workshopOffers: approvedOffers,
          approved_offers_count: approvedOffers.length,
        };
      });

      return {
        ...searchResult,
        exchange_rate: currentRate,
        items,
      };
    },

    async getPartDetailAndOffers(rawPartId) {
      const partId = parsePositiveId(rawPartId, 'pieza OEM');
      const rawPart = await catalogRepo.findPartDetailWithApprovedOffers(partId);
      if (!rawPart) {
        throw new AppError('Repuesto OEM no encontrado.', 404, 'PART_NOT_FOUND');
      }

      const part = toPlain(rawPart);
      const approvedOffers = filterApprovedOffers(part.workshopOffers || []);

      const enrichedOffers = [];
      for (const offer of approvedOffers) {
        const pricing = await comparatorPricingService.calculateComparativePricing({
          part_price_usd: Number(offer.price_usd),
          local_workshop_price_crc: offer.price_crc ? Number(offer.price_crc) : undefined,
        });

        const isImport = offer.availability_type === AVAILABILITY_TYPES.IMPORTACION;
        const comparableTotalCrc = isImport
          ? pricing.modality_b.total_crc
          : pricing.modality_a.total_crc;
        const comparableTotalUsd = isImport
          ? pricing.modality_b.total_usd
          : pricing.modality_a.total_usd;

        enrichedOffers.push({
          ...offer,
          price_usd: Number(offer.price_usd),
          price_crc: Number(offer.price_crc),
          channel_type: isImport ? 'importacion' : 'local_cr',
          comparable_total_usd: comparableTotalUsd,
          comparable_total_crc: comparableTotalCrc,
          pricing_comparison: pricing,
        });
      }

      enrichedOffers.sort((a, b) => {
        if (a.comparable_total_crc !== b.comparable_total_crc) {
          return a.comparable_total_crc - b.comparable_total_crc;
        }
        return a.delivery_days - b.delivery_days;
      });

      const localOffers = enrichedOffers.filter((o) => o.channel_type === 'local_cr');
      const importOffers = enrichedOffers.filter((o) => o.channel_type === 'importacion');

      delete part.workshopOffers;

      return {
        part,
        substitution: {
          oem_code: part.oem_code,
          superseded_by_code: part.superseded_by_code ?? null,
          is_superseded: Boolean(part.superseded_by_code),
        },
        asset_3d: {
          model_3d_id: part.model_3d_id ?? null,
          mesh_node_id: part.mesh_node_id ?? null,
          model3DAsset: part.model3DAsset ?? null,
        },
        offers_summary: {
          total_approved_offers: enrichedOffers.length,
          local_offers: localOffers,
          import_offers: importOffers,
          all_offers_sorted: enrichedOffers,
        },
      };
    },

    async createAdminCatalogEntry(adminId, payload) {
      const data = parseSchema(adminMasterCatalogSchema, payload);

      return runInTransaction(async (transaction) => {
        let created;
        let entityType;

        if (data.entry_type === 'vehicle') {
          const { entry_type: _t, ...vehicleData } = data;
          created = await catalogRepo.createVehicle(vehicleData, { transaction });
          entityType = 'MotorcycleCatalog';
        } else if (data.entry_type === 'model_3d') {
          const vehicle = await catalogRepo.findVehicleById(data.motorcycle_id, { transaction });
          if (!vehicle) {
            throw new AppError('La motocicleta destino no existe.', 404, 'VEHICLE_NOT_FOUND');
          }
          const { entry_type: _t, ...modelData } = data;
          created = await catalogRepo.createModel3DAsset(modelData, { transaction });
          entityType = 'Model3DAsset';
        } else if (data.entry_type === 'maintenance_kit') {
          const vehicle = await catalogRepo.findVehicleById(data.motorcycle_id, { transaction });
          if (!vehicle) {
            throw new AppError('La motocicleta destino no existe.', 404, 'VEHICLE_NOT_FOUND');
          }
          const { entry_type: _t, ...kitData } = data;
          created = await catalogRepo.createMaintenanceKit(kitData, { transaction });
          entityType = 'MaintenanceKit';
        } else {
          const vehicle = await catalogRepo.findVehicleById(data.motorcycle_id, { transaction });
          if (!vehicle) {
            throw new AppError('La motocicleta destino no existe.', 404, 'VEHICLE_NOT_FOUND');
          }
          if (data.model_3d_id) {
            const asset = await catalogRepo.findModel3DAssetById(data.model_3d_id, { transaction });
            if (!asset) {
              throw new AppError('El activo 3D especificado no existe.', 404, 'MODEL_3D_NOT_FOUND');
            }
          }
          const { entry_type: _t, ...partData } = data;
          created = await catalogRepo.createOemPart(partData, { transaction });
          entityType = 'OemPart';
        }

        await auditRepo.logAction(
          {
            actor_id: adminId,
            actor_role: 'admin',
            action: 'ADMIN_CATALOG_ENTRY_CREATED',
            entity_type: entityType,
            entity_id: created.id,
            details: { entry_type: data.entry_type },
          },
          { transaction }
        );

        return created;
      });
    },

    async listMaintenanceKits({ motorcycle_id, brand, year, delivery_zone = 'gam' } = {}) {
      let targetVehicle = null;
      if (motorcycle_id && typeof catalogRepo.findVehicleById === 'function') {
        targetVehicle = await catalogRepo.findVehicleById(Number(motorcycle_id));
      }

      const kitsRaw = await catalogRepo.listMaintenanceKits(
        targetVehicle ? {} : { motorcycle_id: motorcycle_id ? Number(motorcycle_id) : undefined }
      );

      const filterBrand = String(brand || targetVehicle?.brand || '').trim().toLowerCase();
      const filterYear = Number(year || targetVehicle?.year || 0);

      const filteredKits = (Array.isArray(kitsRaw) ? kitsRaw : []).filter((rawKit) => {
        const plainKit = toPlain(rawKit);
        if (motorcycle_id && Number(plainKit.motorcycle_id) === Number(motorcycle_id)) {
          return true;
        }
        const compatBrands = Array.isArray(plainKit.compatible_brands)
          ? plainKit.compatible_brands.map((b) => String(b).toLowerCase())
          : plainKit.motorcycle?.brand
            ? [String(plainKit.motorcycle.brand).toLowerCase()]
            : [];
        const yFrom = Number(plainKit.year_from || plainKit.motorcycle?.year || 1990);
        const yTo = Number(plainKit.year_to || 2027);

        if (filterBrand && compatBrands.length > 0 && !compatBrands.some((b) => b.includes(filterBrand) || filterBrand.includes(b))) {
          return false;
        }
        if (filterYear > 0 && (filterYear < yFrom || filterYear > yTo)) {
          return false;
        }
        return true;
      });

      const allPartIds = [
        ...new Set(
          filteredKits.flatMap((kit) => {
            const ids = Array.isArray(kit.oem_part_ids) ? kit.oem_part_ids.map(Number) : [];
            const specIds = Array.isArray(kit.items_spec)
              ? kit.items_spec.map((item) => Number(item?.oem_part_id)).filter((n) => n > 0)
              : [];
            return [...ids, ...specIds];
          })
        ),
      ];

      const rawParts = await catalogRepo.findOemPartsByIds(allPartIds);
      const partMap = new Map(rawParts.map((p) => [Number(p.id), toPlain(p)]));
      const currentRate = await rateService.getCurrentRate();
      const sellRate = Number(currentRate.sell_rate);

      const expanded = [];
      for (const rawKit of filteredKits) {
        const kit = toPlain(rawKit);
        const kitPartIds = Array.isArray(kit.oem_part_ids) ? kit.oem_part_ids.map(Number) : [];
        const itemsSpecList = Array.isArray(kit.items_spec) && kit.items_spec.length > 0 ? kit.items_spec : null;

        const parts = kitPartIds
          .map((pid) => partMap.get(pid))
          .filter(Boolean)
          .map((part) => {
            const approvedOffers = filterApprovedOffers(part.workshopOffers || []);
            const sortedOffers = [...approvedOffers].sort(
              (a, b) => Number(a.price_usd || 0) - Number(b.price_usd || 0)
            );
            const bestOffer = sortedOffers[0] || null;
            const unitPriceUsd =
              bestOffer?.price_usd !== undefined
                ? Number(bestOffer.price_usd)
                : part.reference_usd
                  ? Number(part.reference_usd)
                  : 0;

            return {
              id: part.id,
              oem_code: part.oem_code,
              name: part.name,
              system_name: part.system_name,
              unit_price_usd: roundCurrency(unitPriceUsd),
              unit_price_crc: roundCurrency(unitPriceUsd * sellRate),
              stock_qty: bestOffer ? Number(bestOffer.stock_qty || 0) : 0,
              workshop_id: bestOffer?.workshop_id || bestOffer?.workshop?.id || null,
              workshop_name: bestOffer?.workshop?.business_name || null,
              offer_id: bestOffer?.id || null,
              has_approved_offer: approvedOffers.length > 0,
            };
          });

        const partsByCode = new Map(parts.map((p) => [String(p.oem_code).toLowerCase(), p]));
        const partsById = new Map(parts.map((p) => [Number(p.id), p]));

        const items = itemsSpecList
          ? itemsSpecList.map((spec) => {
              const matchedPart =
                (spec.oem_part_id ? partsById.get(Number(spec.oem_part_id)) : null) ||
                (spec.oem_code ? partsByCode.get(String(spec.oem_code).toLowerCase()) : null);
              const qty = Math.max(1, Number(spec.quantity || 1));
              const unitUsd = matchedPart?.unit_price_usd ?? Number(spec.unit_price_usd || 0);
              return {
                part_id: matchedPart?.id ?? spec.oem_part_id ?? null,
                oem_code: matchedPart?.oem_code || spec.oem_code || '',
                part_name: spec.part_name || matchedPart?.name || 'Repuesto OEM',
                system_name: spec.system_name || matchedPart?.system_name || 'Mantenimiento OEM',
                quantity: qty,
                unit_price_usd: roundCurrency(unitUsd),
                unit_price_crc: roundCurrency(unitUsd * sellRate),
                line_total_usd: roundCurrency(unitUsd * qty),
                stock_qty: matchedPart?.stock_qty ?? 0,
                workshop_id: matchedPart?.workshop_id ?? null,
                workshop_name: matchedPart?.workshop_name ?? null,
                offer_id: matchedPart?.offer_id ?? null,
                has_approved_offer: Boolean(matchedPart?.has_approved_offer),
              };
            })
          : parts.map((p) => ({
              part_id: p.id,
              oem_code: p.oem_code,
              part_name: p.name,
              system_name: p.system_name,
              quantity: 1,
              unit_price_usd: p.unit_price_usd,
              unit_price_crc: p.unit_price_crc,
              line_total_usd: p.unit_price_usd,
              stock_qty: p.stock_qty,
              workshop_id: p.workshop_id,
              workshop_name: p.workshop_name,
              offer_id: p.offer_id,
              has_approved_offer: p.has_approved_offer,
            }));

        const totalBaseUsd = roundCurrency(
          parts.reduce((sum, p) => sum + p.unit_price_usd, 0)
        );
        const individualTotalUsd = roundCurrency(
          items.reduce((sum, item) => sum + item.line_total_usd, 0)
        );
        const discountPercent = Number(kit.discount_percent || 0);
        const totalPriceUsd =
          discountPercent > 0
            ? roundCurrency(individualTotalUsd * (1 - discountPercent / 100))
            : individualTotalUsd;
        const totalPriceCrc = roundCurrency(totalPriceUsd * sellRate);
        const savingsUsd = roundCurrency(Math.max(0, individualTotalUsd - totalPriceUsd));

        const stockCandidates = items.filter((i) => i.has_approved_offer).map((i) => Number(i.stock_qty || 0));
        const stockAvailable = stockCandidates.length > 0 ? Math.min(...stockCandidates) : 0;
        const workshopName =
          items.find((i) => i.workshop_name)?.workshop_name || null;

        const intervalMatch = String(kit.interval_label || '').match(/(\d+)/);
        const intervalHours =
          kit.interval_hours !== undefined && kit.interval_hours !== null
            ? Number(kit.interval_hours)
            : intervalMatch
              ? Number(intervalMatch[1])
              : 20;
        const compatibleBrands =
          Array.isArray(kit.compatible_brands) && kit.compatible_brands.length > 0
            ? kit.compatible_brands
            : kit.motorcycle?.brand
              ? [kit.motorcycle.brand]
              : [];
        const yearFrom = Number(kit.year_from || kit.motorcycle?.year || 1990);
        const yearTo = Number(kit.year_to || 2027);

        const pricingComparison =
          totalBaseUsd > 0
            ? await comparatorPricingService.calculateComparativePricing({
                part_price_usd: totalPriceUsd > 0 ? totalPriceUsd : totalBaseUsd,
                weight_kg: Math.max(1, items.length * 0.75),
                delivery_zone: delivery_zone === 'nacional' ? 'nacional' : 'gam',
              })
            : null;

        expanded.push({
          ...kit,
          code: kit.code || `KIT-OEM-${String(kit.id || 1).padStart(2, '0')}`,
          interval_hours: intervalHours,
          compatible_brands: compatibleBrands,
          year_from: yearFrom,
          year_to: yearTo,
          items,
          parts,
          included_parts: parts,
          parts_count: parts.length,
          total_base_usd: totalBaseUsd,
          individual_total_usd: individualTotalUsd,
          individual_total_crc: roundCurrency(individualTotalUsd * sellRate),
          discount_percent: discountPercent,
          savings_usd: savingsUsd,
          savings_crc: roundCurrency(savingsUsd * sellRate),
          total_price_usd: totalPriceUsd,
          total_price_crc: totalPriceCrc,
          stock_available: stockAvailable,
          workshop_name: workshopName,
          local_total_usd: pricingComparison?.modality_a.total_usd ?? 0,
          local_total_crc: pricingComparison?.modality_a.total_crc ?? 0,
          logistics_total_usd: pricingComparison?.modality_b.total_usd ?? 0,
          logistics_total_crc: pricingComparison?.modality_b.total_crc ?? 0,
          exchange_rate_used: sellRate,
          pricing_comparison: pricingComparison,
          comparative_pricing: pricingComparison,
        });
      }

      return expanded;
    },

    async bulkCreateOemParts(actorUser, rawPayload) {
      const itemsInput = Array.isArray(rawPayload) ? rawPayload : rawPayload?.parts;
      if (!Array.isArray(itemsInput)) {
        throw new AppError(
          'El cuerpo debe ser un arreglo JSON de repuestos OEM o { parts: [...] }.',
          400,
          'VALIDATION_ERROR'
        );
      }

      const validatedItems = parseSchema(bulkOemPartsSchema, itemsInput);
      const defaultVerification =
        actorUser?.role === 'admin'
          ? PART_VERIFICATION_LEVELS.VERIFICADO
          : PART_VERIFICATION_LEVELS.ORIENTATIVO;

      return runInTransaction(async (transaction) => {
        const explicitVehicleIds = [
          ...new Set(
            validatedItems
              .map((item) => item.motorcycle_id)
              .filter((id) => Number.isInteger(id) && id > 0)
          ),
        ];

        if (explicitVehicleIds.length > 0) {
          const foundVehicles = await catalogRepo.findVehiclesByIds(explicitVehicleIds, {
            transaction,
          });
          const foundSet = new Set(foundVehicles.map((v) => Number(v.id)));
          const missingId = explicitVehicleIds.find((id) => !foundSet.has(Number(id)));
          if (missingId) {
            throw new AppError(
              `La motocicleta destino #${missingId} no existe en el catálogo.`,
              404,
              'VEHICLE_NOT_FOUND'
            );
          }
        }

        const preparedRows = [];
        for (const item of validatedItems) {
          let targetMotorcycleId = item.motorcycle_id;
          if (!targetMotorcycleId) {
            const vehicle = await catalogRepo.findOrCreateVehicleBySpec(
              {
                brand: item.brand,
                model: item.model,
                year: item.year,
                engine_cc: item.engine_cc || inferDisplacementCcFromModelName(item.model),
                category: 'Motocicleta',
              },
              { transaction }
            );
            targetMotorcycleId = vehicle.id;
          }

          preparedRows.push({
            motorcycle_id: Number(targetMotorcycleId),
            model_3d_id: item.model_3d_id ?? null,
            mesh_node_id: item.mesh_node_id ?? null,
            system_name: String(item.system_name || item.category).trim(),
            oem_code: item.oem_code.trim(),
            superseded_by_code: item.superseded_by_code ?? null,
            name: item.name.trim(),
            description: item.description ?? null,
            verification_level: item.verification_level || defaultVerification,
            reference_usd:
              item.reference_usd !== undefined && item.reference_usd !== null
                ? Number(item.reference_usd)
                : null,
          });
        }

        const dedupedRows = [];
        const seenKeys = new Set();
        for (const row of preparedRows) {
          const key = `${row.motorcycle_id}::${row.oem_code.toLowerCase()}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            dedupedRows.push(row);
          }
        }

        const existingBefore = await catalogRepo.findOemPartsByVehicleAndCodes(dedupedRows, {
          transaction,
        });
        const existingBeforeCount = existingBefore.length;

        await catalogRepo.bulkCreateOemParts(dedupedRows, { transaction });

        const persistedAfter = await catalogRepo.findOemPartsByVehicleAndCodes(dedupedRows, {
          transaction,
        });

        const insertedCount = Math.max(0, persistedAfter.length - existingBeforeCount);
        const ignoredDuplicates = Math.max(0, dedupedRows.length - insertedCount);

        await auditRepo.logAction(
          {
            actor_id: actorUser?.id ?? null,
            actor_role: actorUser?.role ?? 'system',
            action: 'OEM_PARTS_BULK_CREATED',
            entity_type: 'OemPart',
            entity_id: `batch_${dedupedRows.length}`,
            details: {
              submitted_count: validatedItems.length,
              unique_count: dedupedRows.length,
              inserted_count: insertedCount,
              ignored_duplicates: ignoredDuplicates,
            },
          },
          { transaction }
        );

        return {
          submitted_count: validatedItems.length,
          unique_count: dedupedRows.length,
          inserted_count: insertedCount,
          ignored_duplicates: ignoredDuplicates,
          items: persistedAfter,
        };
      });
    },
  };
}

export const catalogService = createCatalogService();
export const listCatalogVehicles = (...args) => catalogService.listCatalogVehicles(...args);
export const getUserGarage = (...args) => catalogService.getUserGarage(...args);
export const addMotorcycleToGarage = (...args) => catalogService.addMotorcycleToGarage(...args);
export const removeMotorcycleFromGarage = (...args) =>
  catalogService.removeMotorcycleFromGarage(...args);
export const searchOemParts = (...args) => catalogService.searchOemParts(...args);
export const getPartDetailAndOffers = (...args) => catalogService.getPartDetailAndOffers(...args);
export const createAdminCatalogEntry = (...args) => catalogService.createAdminCatalogEntry(...args);
export const listMaintenanceKits = (...args) => catalogService.listMaintenanceKits(...args);
export const bulkCreateOemParts = (...args) => catalogService.bulkCreateOemParts(...args);
