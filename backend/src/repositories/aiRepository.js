import { Op } from 'sequelize';
import {
  AiExecutionLog,
  MotorcycleCatalog,
  OemPart,
  Workshop,
  WorkshopInventory,
  Order,
  OrderTrackingEvent,
  WarrantyClaim,
  User,
  LegalPolicy,
  UserConsent,
  DataDeletionRequest,
  UserGarage,
} from '../models/index.js';
import {
  DATA_DELETION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

export const aiRepository = {
  async logExecution(entry) {
    return AiExecutionLog.create(entry);
  },

  async listExecutionLogs({ agent_number, user_role, status, limit = 50 } = {}) {
    const where = {};
    if (agent_number !== undefined && agent_number !== null && agent_number !== '') {
      where.agent_number = Number(agent_number);
    }
    if (user_role) where.user_role = String(user_role).trim();
    if (status) where.status = String(status).trim();

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return AiExecutionLog.findAll({
      where,
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
    });
  },

  async getUserGarageWithVehicles(userId) {
    return UserGarage.findAll({
      where: { user_id: userId },
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
    });
  },

  async getOpenWarrantyClaims({ claimId } = {}) {
    if (claimId) {
      const claim = await WarrantyClaim.findByPk(claimId, {
        include: [
          { model: Order, as: 'order' },
          { model: Workshop, as: 'workshop', attributes: ['id', 'business_name'] },
        ],
      });
      return claim ? [claim] : [];
    }

    return WarrantyClaim.findAll({
      where: {
        status: { [Op.in]: [WARRANTY_STATUSES.ABIERTO, WARRANTY_STATUSES.EN_REVISION] },
      },
      include: [
        { model: Order, as: 'order' },
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name'] },
      ],
      order: [['created_at', 'ASC']],
    });
  },

  async getExecutiveMetricsSummary() {
    const [
      totalVehicles,
      totalParts,
      approvedWorkshops,
      pendingWorkshops,
      totalOrders,
      pendingInventory,
      openClaims,
    ] = await Promise.all([
      MotorcycleCatalog.count(),
      OemPart.count(),
      Workshop.count({ where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO } }),
      Workshop.count({ where: { approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE } }),
      Order.count(),
      WorkshopInventory.count({
        where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
      }),
      WarrantyClaim.count({
        where: {
          status: { [Op.in]: [WARRANTY_STATUSES.ABIERTO, WARRANTY_STATUSES.EN_REVISION] },
        },
      }),
    ]);

    return {
      totalVehicles,
      totalParts,
      approvedWorkshops,
      pendingWorkshops,
      totalOrders,
      pendingInventory,
      openClaims,
    };
  },

  async getOrdersForReconciliation() {
    return Order.findAll({
      attributes: [
        'id',
        'order_code',
        'acquisition_mode',
        'part_price_usd',
        'freight_usd',
        'customs_usd',
        'delivery_usd',
        'total_usd',
        'total_crc',
        'exchange_rate_used',
        'status',
      ],
    });
  },

  async getComplianceAuditSnapshot() {
    const [
      activeUsers,
      anonymizedUsers,
      activePolicies,
      totalConsents,
      pendingDeletionRequests,
      retainedDeletionRequests,
    ] = await Promise.all([
      User.count({ where: { status: USER_STATUSES.ACTIVO } }),
      User.count({ where: { status: USER_STATUSES.ANONIMIZADO } }),
      LegalPolicy.count({ where: { is_active: true } }),
      UserConsent.count(),
      DataDeletionRequest.count({ where: { status: DATA_DELETION_STATUSES.PENDIENTE } }),
      DataDeletionRequest.count({ where: { status: DATA_DELETION_STATUSES.RETENIDO_LEGAL } }),
    ]);

    return {
      activeUsers,
      anonymizedUsers,
      activePolicies,
      totalConsents,
      pendingDeletionRequests,
      retainedDeletionRequests,
    };
  },

  async getPendingModerationItems() {
    return WorkshopInventory.findAll({
      where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
      include: [
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name', 'hacienda_verified'] },
        { model: OemPart, as: 'oemPart' },
      ],
      order: [['created_at', 'ASC']],
    });
  },

  async getAllInventoryWithParts() {
    return WorkshopInventory.findAll({
      include: [
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name'] },
        { model: OemPart, as: 'oemPart' },
      ],
    });
  },

  async getInTransitOrdersWithEvents() {
    return Order.findAll({
      where: {
        status: {
          [Op.in]: [
            ORDER_STATUSES.CONFIRMADA,
            ORDER_STATUSES.DESPACHO_ORIGEN,
            ORDER_STATUSES.TRANSITO_AEREO,
            ORDER_STATUSES.ADUANA_CR,
            ORDER_STATUSES.RUTA_LOCAL,
          ],
        },
      },
      include: [
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name'] },
        { model: OrderTrackingEvent, as: 'trackingEvents' },
      ],
    });
  },
};

export default aiRepository;
