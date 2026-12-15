import { Op } from 'sequelize';
import {
  MotorcycleCatalog,
  UserGarage,
  Model3DAsset,
  OemPart,
  WorkshopInventory,
  Workshop,
  MaintenanceKit,
} from '../models/index.js';
import {
  MODERATION_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

export const catalogRepository = {
  async listVehicles({ brand, model, year, category, page = 1, limit = 50 } = {}) {
    const where = {};
    if (brand) where.brand = { [Op.like]: `%${String(brand).trim()}%` };
    if (model) where.model = { [Op.like]: `%${String(model).trim()}%` };
    if (year) where.year = Number(year);
    if (category) where.category = { [Op.like]: `%${String(category).trim()}%` };

    const safeLimit = Math.min(Math.max(Number(limit) || 250, 1), 500);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { rows, count } = await MotorcycleCatalog.findAndCountAll({
      where,
      include: [
        {
          model: Model3DAsset,
          as: 'models3D',
          where: { is_active: true },
          required: false,
        },
      ],
      distinct: true,
      order: [
        ['brand', 'ASC'],
        ['model', 'ASC'],
        ['year', 'DESC'],
      ],
      limit: safeLimit,
      offset,
    });

    return {
      items: rows,
      total: count,
      page: safePage,
      limit: safeLimit,
    };
  },

  async findVehicleById(motorcycleId, { transaction } = {}) {
    return MotorcycleCatalog.findByPk(motorcycleId, {
      include: [
        {
          model: Model3DAsset,
          as: 'models3D',
          where: { is_active: true },
          required: false,
        },
      ],
      transaction,
    });
  },

  async listUserGarage(userId) {
    return UserGarage.findAll({
      where: { user_id: userId },
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async addGarageEntry({
    user_id,
    motorcycle_id,
    nickname = null,
    vin_optional = null,
    photo_url = null,
  }) {
    const created = await UserGarage.create({
      user_id,
      motorcycle_id,
      nickname,
      vin_optional,
      photo_url,
    });

    return UserGarage.findByPk(created.id, {
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });
  },

  async updateGaragePhotoByOwner(garageId, userId, photoUrl) {
    const entry = await UserGarage.findByPk(garageId, {
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });
    if (!entry) {
      return { found: false, forbidden: false, entry: null };
    }
    if (Number(entry.user_id) !== Number(userId)) {
      return { found: true, forbidden: true, entry: null };
    }
    await entry.update({ photo_url: photoUrl });
    const updated = await UserGarage.findByPk(garageId, {
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });
    return { found: true, forbidden: false, entry: updated };
  },

  async removeGarageEntryByOwner(garageId, userId) {
    const entry = await UserGarage.findByPk(garageId);
    if (!entry) {
      return { found: false, forbidden: false, deleted: false };
    }
    if (entry.user_id !== userId) {
      return { found: true, forbidden: true, deleted: false };
    }
    await entry.destroy();
    return { found: true, forbidden: false, deleted: true };
  },

  async findModel3DAssetById(model3dId, { transaction } = {}) {
    return Model3DAsset.findByPk(model3dId, { transaction });
  },

  async searchParts({
    motorcycle_id,
    brand,
    model,
    system_name,
    category,
    oem_code,
    q,
    search,
    verification_level,
    image_filter,
    page = 1,
    limit = 25,
  } = {}) {
    const where = {};
    const effectiveSystem = system_name || category;
    const effectiveQuery = q || search;

    if (motorcycle_id) where.motorcycle_id = Number(motorcycle_id);
    if (effectiveSystem) {
      where.system_name = { [Op.like]: `%${String(effectiveSystem).trim()}%` };
    }
    if (verification_level) where.verification_level = verification_level;

    const motoWhere = {};
    if (brand) motoWhere.brand = { [Op.like]: `%${String(brand).trim()}%` };
    if (model) motoWhere.model = { [Op.like]: `%${String(model).trim()}%` };
    const hasMotoFilter = Object.keys(motoWhere).length > 0;

    const andConditions = [];
    if (image_filter === 'external') {
      andConditions.push({
        [Op.or]: [
          { image_url: { [Op.is]: null } },
          { image_url: '' },
          { image_url: { [Op.like]: 'http%' } },
        ],
      });
    } else if (image_filter === 'missing') {
      andConditions.push({
        [Op.or]: [{ image_url: { [Op.is]: null } }, { image_url: '' }],
      });
    }
    if (oem_code) {
      const codeTerm = `%${String(oem_code).trim()}%`;
      andConditions.push({
        [Op.or]: [
          { oem_code: { [Op.like]: codeTerm } },
          { superseded_by_code: { [Op.like]: codeTerm } },
        ],
      });
    }
    if (effectiveQuery) {
      const textTerm = `%${String(effectiveQuery).trim()}%`;
      andConditions.push({
        [Op.or]: [
          { name: { [Op.like]: textTerm } },
          { description: { [Op.like]: textTerm } },
          { oem_code: { [Op.like]: textTerm } },
          { superseded_by_code: { [Op.like]: textTerm } },
          { system_name: { [Op.like]: textTerm } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where[Op.and] = andConditions;
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { rows, count } = await OemPart.findAndCountAll({
      where,
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year', 'version', 'category', 'image_url'],
          where: hasMotoFilter ? motoWhere : undefined,
          required: hasMotoFilter,
        },
        {
          model: Model3DAsset,
          as: 'model3DAsset',
          attributes: ['id', 'system_name', 'glb_url', 'version', 'is_active'],
          required: false,
        },
        {
          model: WorkshopInventory,
          as: 'workshopOffers',
          where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
          required: false,
          include: [
            {
              model: Workshop,
              as: 'workshop',
              where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
              attributes: ['id', 'business_name', 'province', 'canton', 'rating', 'hacienda_verified'],
              required: false,
            },
          ],
        },
      ],
      distinct: true,
      order: [
        ['id', 'ASC'],
      ],
      limit: safeLimit,
      offset,
    });

    return {
      items: rows,
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(count / safeLimit)),
    };
  },

  async findPartDetailWithApprovedOffers(partId) {
    return OemPart.findByPk(partId, {
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
        },
        {
          model: Model3DAsset,
          as: 'model3DAsset',
          required: false,
        },
        {
          model: WorkshopInventory,
          as: 'workshopOffers',
          where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
          required: false,
          include: [
            {
              model: Workshop,
              as: 'workshop',
              where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
              attributes: [
                'id',
                'business_name',
                'province',
                'canton',
                'address',
                'authorized_brands',
                'hacienda_verified',
                'rating',
              ],
              required: false,
            },
          ],
        },
      ],
    });
  },

  async findOemPartById(partId, { transaction } = {}) {
    return OemPart.findByPk(partId, { transaction });
  },

  async createVehicle(data, { transaction } = {}) {
    return MotorcycleCatalog.create(data, { transaction });
  },

  async createModel3DAsset(data, { transaction } = {}) {
    if (data.is_active !== false) {
      await Model3DAsset.update(
        { is_active: false },
        {
          where: {
            motorcycle_id: data.motorcycle_id,
            system_name: data.system_name,
          },
          transaction,
        }
      );
    }
    return Model3DAsset.create(data, { transaction });
  },

  async findVehiclesByIds(vehicleIds = [], { transaction } = {}) {
    if (!Array.isArray(vehicleIds) || vehicleIds.length === 0) return [];
    return MotorcycleCatalog.findAll({
      where: { id: { [Op.in]: vehicleIds } },
      transaction,
    });
  },

  async findOrCreateVehicleBySpec(
    {
      brand,
      model,
      year,
      version = 'Standard',
      engine_cc = 250,
      category = 'Motocicleta',
    },
    { transaction } = {}
  ) {
    const cleanBrand = String(brand || '').trim();
    const cleanModel = String(model || '').trim();
    const parsedYear = Number(year);

    const existing = await MotorcycleCatalog.findOne({
      where: {
        brand: { [Op.like]: cleanBrand },
        model: { [Op.like]: cleanModel },
        year: parsedYear,
      },
      transaction,
    });

    if (existing) {
      return existing;
    }

    const [created] = await MotorcycleCatalog.findOrCreate({
      where: {
        brand: cleanBrand,
        model: cleanModel,
        year: parsedYear,
        version: String(version || 'Standard').trim() || 'Standard',
      },
      defaults: {
        brand: cleanBrand,
        model: cleanModel,
        year: parsedYear,
        version: String(version || 'Standard').trim() || 'Standard',
        engine_cc: Number(engine_cc) > 0 ? Number(engine_cc) : 250,
        category: String(category || 'Motocicleta').trim() || 'Motocicleta',
      },
      transaction,
    });

    return created;
  },

  async createOemPart(data, { transaction } = {}) {
    return OemPart.create(data, { transaction });
  },

  async bulkCreateOemParts(rows = [], { transaction } = {}) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    return OemPart.bulkCreate(rows, {
      ignoreDuplicates: true,
      validate: true,
      transaction,
    });
  },

  async findOemPartsByVehicleAndCodes(pairs = [], { transaction } = {}) {
    if (!Array.isArray(pairs) || pairs.length === 0) return [];
    return OemPart.findAll({
      where: {
        [Op.or]: pairs.map((pair) => ({
          motorcycle_id: Number(pair.motorcycle_id),
          oem_code: String(pair.oem_code).trim(),
        })),
      },
      order: [['id', 'ASC']],
      transaction,
    });
  },

  async listMaintenanceKits({ motorcycle_id } = {}) {
    const where = { is_active: true };
    if (motorcycle_id) {
      where.motorcycle_id = Number(motorcycle_id);
    }

    return MaintenanceKit.findAll({
      where,
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year', 'version', 'category', 'image_url'],
        },
      ],
      order: [
        ['code', 'ASC'],
        ['name', 'ASC'],
      ],
    });
  },

  async findOemPartsByIds(partIds = []) {
    if (!Array.isArray(partIds) || partIds.length === 0) return [];
    return OemPart.findAll({
      where: { id: { [Op.in]: partIds } },
      include: [
        {
          model: WorkshopInventory,
          as: 'workshopOffers',
          where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
          required: false,
          include: [
            {
              model: Workshop,
              as: 'workshop',
              where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
              attributes: ['id', 'business_name', 'province', 'canton'],
              required: false,
            },
          ],
        },
      ],
    });
  },

  async createMaintenanceKit(data, { transaction } = {}) {
    return MaintenanceKit.create(data, { transaction });
  },
};

export default catalogRepository;
