import { Op } from 'sequelize';
import {
  LegalPolicy,
  UserConsent,
  DataDeletionRequest,
  Order,
  WarrantyClaim,
  User,
} from '../models/index.js';
import { ORDER_STATUSES, WARRANTY_STATUSES } from '../config/constants.js';

const ACTIVE_TRANSIT_ORDER_STATUSES = [
  ORDER_STATUSES.CONFIRMADA,
  ORDER_STATUSES.DESPACHO_ORIGEN,
  ORDER_STATUSES.TRANSITO_AEREO,
  ORDER_STATUSES.ADUANA_CR,
  ORDER_STATUSES.RUTA_LOCAL,
];

const OPEN_WARRANTY_STATUSES = [
  WARRANTY_STATUSES.ABIERTO,
  WARRANTY_STATUSES.EN_REVISION,
];

export const legalRepository = {
  async getActivePolicies({ policyTypes, transaction } = {}) {
    const where = { is_active: true };
    if (Array.isArray(policyTypes) && policyTypes.length > 0) {
      where.policy_type = { [Op.in]: policyTypes };
    }

    return LegalPolicy.findAll({
      where,
      order: [
        ['policy_type', 'ASC'],
        ['version', 'DESC'],
      ],
      transaction,
    });
  },

  async recordConsent(
    { user_id, policy_id, ip_address = null, purpose, accepted_at = new Date() },
    { transaction } = {}
  ) {
    const [consent] = await UserConsent.findOrCreate({
      where: { user_id, policy_id },
      defaults: {
        user_id,
        policy_id,
        ip_address,
        purpose,
        accepted_at,
      },
      transaction,
    });
    return consent;
  },

  async getUserConsents(userId, { transaction } = {}) {
    return UserConsent.findAll({
      where: { user_id: userId },
      include: [
        {
          model: LegalPolicy,
          as: 'policy',
          attributes: ['id', 'policy_type', 'version', 'title', 'is_active'],
        },
      ],
      order: [['accepted_at', 'DESC']],
      transaction,
    });
  },

  async createDeletionRequest(data, { transaction } = {}) {
    return DataDeletionRequest.create(data, { transaction });
  },

  async updateDeletionRequest(requestId, updates, { transaction } = {}) {
    const record = await DataDeletionRequest.findByPk(requestId, { transaction });
    if (!record) return null;
    return record.update(updates, { transaction });
  },

  async getUserRetentionSummary(userId, { transaction } = {}) {
    const [activeTransitOrdersCount, totalOrdersCount, openWarrantyClaimsCount] =
      await Promise.all([
        Order.count({
          where: {
            buyer_id: userId,
            status: { [Op.in]: ACTIVE_TRANSIT_ORDER_STATUSES },
          },
          transaction,
        }),
        Order.count({
          where: { buyer_id: userId },
          transaction,
        }),
        WarrantyClaim.count({
          where: {
            buyer_id: userId,
            status: { [Op.in]: OPEN_WARRANTY_STATUSES },
          },
          transaction,
        }),
      ]);

    return {
      activeTransitOrdersCount,
      totalOrdersCount,
      openWarrantyClaimsCount,
    };
  },

  async listDeletionRequests({ transaction } = {}) {
    return DataDeletionRequest.findAll({
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'full_name', 'email', 'status'],
        },
      ],
      order: [['created_at', 'DESC']],
      transaction,
    });
  },
};

export default legalRepository;
