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

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { rows, count } = await MotorcycleCatalog.findAndCountAll({
      where,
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

  async addGarageEntry({ user_id, motorcycle_id, nickname = null, vin_optional = null }) {
    const created = await UserGarage.create({
      user_id,
      motorcycle_id,
      nickname,
      vin_optional,
    });

    return UserGarage.findByPk(created.id, {
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });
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
    system_name,
    oem_code,
    q,
    verification_level,
    page = 1,
    limit = 25,
  } = {}) {
    const where = {};
    if (motorcycle_id) where.motorcycle_id = Number(motorcycle_id);
    if (system_name) where.system_name = { [Op.like]: `%${String(system_name).trim()}%` };
    if (verification_level) where.verification_level = verification_level;

    const andConditions = [];
    if (oem_code) {
      const codeTerm = `%${String(oem_code).trim()}%`;
      andConditions.push({
        [Op.or]: [
          { oem_code: { [Op.like]: codeTerm } },
          { superseded_by_code: { [Op.like]: codeTerm } },
        ],
      });
    }
    if (q) {
      const textTerm = `%${String(q).trim()}%`;
      andConditions.push({
        [Op.or]: [
          { name: { [Op.like]: textTerm } },
          { description: { [Op.like]: textTerm } },
          { oem_code: { [Op.like]: textTerm } },
          { superseded_by_code: { [Op.like]: textTerm } },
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
          attributes: ['id', 'brand', 'model', 'year', 'version', 'category'],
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
      order: [['name', 'ASC']],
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

  async createOemPart(data, { transaction } = {}) {
    return OemPart.create(data, { transaction });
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
          attributes: ['id', 'brand', 'model', 'year', 'version', 'category'],
        },
      ],
      order: [['name', 'ASC']],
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
              attributes: ['id', 'business_name'],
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
