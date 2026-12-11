import { Op, fn, col } from 'sequelize';
import {
  Workshop,
  User,
  UserGarage,
  WorkshopInventory,
  OemPart,
  MotorcycleCatalog,
  MotorcycleMaintenancePlan,
  PartRequest,
  WorkshopQuote,
  Order,
  OrderItem,
  OrderTrackingEvent,
  PaymentTransaction,
  WarrantyClaim,
  LegalPolicy,
  Role,
  AiExecutionLog,
  LoyaltyServiceLog,
} from '../models/index.js';
import {
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

export const operationsRepository = {
  async findUserBasicById(userId, { transaction } = {}) {
    return User.findByPk(userId, {
      attributes: ['id', 'full_name', 'email', 'phone'],
      transaction,
    });
  },

  // --- Talleres ---
  async findWorkshopByUserId(userId, { transaction } = {}) {
    return Workshop.findOne({
      where: { user_id: userId },
      transaction,
    });
  },

  async findWorkshopById(workshopId, { transaction } = {}) {
    return Workshop.findByPk(workshopId, {
      include: [
        {
          model: User,
          as: 'owner',
          attributes: ['id', 'full_name', 'email', 'phone', 'status'],
        },
      ],
      transaction,
    });
  },

  async listPendingWorkshops() {
    return Workshop.findAll({
      where: {
        approval_status: {
          [Op.in]: [
            WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
            WORKSHOP_APPROVAL_STATUSES.SUBSANAR,
          ],
        },
      },
      include: [
        {
          model: User,
          as: 'owner',
          attributes: ['id', 'full_name', 'email', 'phone', 'status'],
        },
      ],
      order: [['created_at', 'ASC']],
    });
  },

  async updateWorkshopReview(
    workshopId,
    { approval_status, admin_notes, hacienda_verified },
    { transaction } = {}
  ) {
    const workshop = await Workshop.findByPk(workshopId, { transaction });
    if (!workshop) return null;

    const updates = { approval_status };
    if (admin_notes !== undefined) updates.admin_notes = admin_notes;
    if (hacienda_verified !== undefined) updates.hacienda_verified = hacienda_verified;

    await workshop.update(updates, { transaction });

    if (approval_status === WORKSHOP_APPROVAL_STATUSES.APROBADO) {
      await User.update(
        { status: USER_STATUSES.ACTIVO },
        { where: { id: workshop.user_id }, transaction }
      );
    }

    return workshop;
  },

  // --- Inventario de talleres ---
  async createInventoryItem(data, { transaction } = {}) {
    return WorkshopInventory.create(
      {
        ...data,
        moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION,
      },
      { transaction }
    );
  },

  async findInventoryItemById(itemId, { transaction } = {}) {
    return WorkshopInventory.findByPk(itemId, {
      include: [
        { model: Workshop, as: 'workshop' },
        { model: OemPart, as: 'oemPart' },
      ],
      transaction,
    });
  },

  async findInventoryItemByIdForUpdate(itemId, { transaction } = {}) {
    return WorkshopInventory.findByPk(itemId, {
      include: [
        { model: Workshop, as: 'workshop' },
        { model: OemPart, as: 'oemPart' },
      ],
      transaction,
      ...(transaction?.LOCK?.UPDATE ? { lock: transaction.LOCK.UPDATE } : {}),
    });
  },

  async decrementInventoryStock(itemId, quantity, { transaction } = {}) {
    const item = await WorkshopInventory.findByPk(itemId, {
      transaction,
      ...(transaction?.LOCK?.UPDATE ? { lock: transaction.LOCK.UPDATE } : {}),
    });
    if (!item) return null;
    const nextQty = Number(item.stock_qty) - Number(quantity);
    if (nextQty < 0) return false;
    await item.update({ stock_qty: nextQty }, { transaction });
    return item;
  },

  async listInventoryByWorkshop(workshopId) {
    return WorkshopInventory.findAll({
      where: { workshop_id: workshopId },
      include: [
        {
          model: OemPart,
          as: 'oemPart',
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async listPendingInventory() {
    return WorkshopInventory.findAll({
      where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
      include: [
        {
          model: Workshop,
          as: 'workshop',
          attributes: ['id', 'business_name', 'legal_id', 'province', 'canton'],
        },
        {
          model: OemPart,
          as: 'oemPart',
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
        },
      ],
      order: [['created_at', 'ASC']],
    });
  },

  async updateInventoryModeration(
    itemId,
    { moderation_status, moderation_notes },
    { transaction } = {}
  ) {
    const item = await WorkshopInventory.findByPk(itemId, { transaction });
    if (!item) return null;
    return item.update(
      {
        moderation_status,
        ...(moderation_notes !== undefined ? { moderation_notes } : {}),
      },
      { transaction }
    );
  },

  async updateInventoryItem(itemId, updates = {}, { transaction } = {}) {
    const item = await WorkshopInventory.findByPk(itemId, { transaction });
    if (!item) return null;
    return item.update(updates, { transaction });
  },

  async findOffersSummaryByOemPartIds(oemPartIds = []) {
    const cleanIds = [...new Set(oemPartIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
    if (cleanIds.length === 0) return [];
    return WorkshopInventory.findAll({
      where: { oem_part_id: { [Op.in]: cleanIds } },
      attributes: ['id', 'workshop_id', 'oem_part_id', 'moderation_status', 'price_usd'],
    });
  },

  // --- Solicitudes y cotizaciones ---
  async createPartRequest(data, { transaction } = {}) {
    return PartRequest.create(data, { transaction });
  },

  async findPartRequestById(requestId, { transaction } = {}) {
    return PartRequest.findByPk(requestId, {
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
      transaction,
    });
  },

  async listOpenPartRequests() {
    return PartRequest.findAll({
      where: {
        status: {
          [Op.in]: [PART_REQUEST_STATUSES.ABIERTA, PART_REQUEST_STATUSES.COTIZADA],
        },
      },
      include: [{ model: MotorcycleCatalog, as: 'motorcycle' }],
      order: [['created_at', 'DESC']],
    });
  },

  async createWorkshopQuote(data, { transaction } = {}) {
    const quote = await WorkshopQuote.create(data, { transaction });
    await PartRequest.update(
      { status: PART_REQUEST_STATUSES.COTIZADA },
      {
        where: {
          id: data.request_id,
          status: PART_REQUEST_STATUSES.ABIERTA,
        },
        transaction,
      }
    );
    return quote;
  },

  async findQuoteById(quoteId, { transaction } = {}) {
    return WorkshopQuote.findByPk(quoteId, {
      include: [
        { model: Workshop, as: 'workshop' },
        { model: PartRequest, as: 'partRequest' },
      ],
      transaction,
    });
  },

  async markQuoteAccepted(quoteId, { transaction } = {}) {
    const quote = await WorkshopQuote.findByPk(quoteId, { transaction });
    if (!quote) return null;
    return quote.update({ status: QUOTE_STATUSES.ACEPTADA }, { transaction });
  },

  // --- Órdenes, Tracking y Garantías ---
  async createOrder(data, { transaction } = {}) {
    return Order.create(data, { transaction });
  },

  async listOrdersByWorkshop(workshopId) {
    return Order.findAll({
      where: { workshop_id: workshopId },
      include: [
        {
          model: OemPart,
          as: 'oemPart',
          attributes: ['id', 'oem_code', 'name', 'image_url'],
          required: false,
        },
        {
          model: OrderItem,
          as: 'items',
          required: false,
        },
        {
          model: OrderTrackingEvent,
          as: 'trackingEvents',
          required: false,
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async findOrderWithTracking(orderId, { transaction } = {}) {
    return Order.findByPk(orderId, {
      include: [
        {
          model: User,
          as: 'buyer',
          attributes: ['id', 'full_name', 'email', 'phone'],
        },
        {
          model: Workshop,
          as: 'workshop',
          attributes: ['id', 'user_id', 'business_name', 'legal_id', 'province', 'canton', 'address'],
        },
        {
          model: OemPart,
          as: 'oemPart',
          attributes: ['id', 'oem_code', 'name', 'system_name', 'image_url'],
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
              required: false,
            },
          ],
          required: false,
        },
        {
          model: OrderItem,
          as: 'items',
          include: [
            {
              model: OemPart,
              as: 'oemPart',
              attributes: ['id', 'oem_code', 'name', 'system_name', 'image_url'],
              required: false,
            },
          ],
          required: false,
        },
        {
          model: PaymentTransaction,
          as: 'paymentTransactions',
          attributes: [
            'id',
            'method',
            'provider_reference',
            'amount_usd',
            'amount_crc',
            'exchange_rate_bccr',
            'status',
            'created_at',
          ],
          required: false,
        },
        {
          model: OrderTrackingEvent,
          as: 'trackingEvents',
          required: false,
        },
      ],
      order: [
        [{ model: OrderTrackingEvent, as: 'trackingEvents' }, 'event_date', 'ASC'],
        [{ model: OrderTrackingEvent, as: 'trackingEvents' }, 'id', 'ASC'],
      ],
      transaction,
    });
  },

  async findOrderReceiptDetails(orderId, { transaction } = {}) {
    return this.findOrderWithTracking(orderId, { transaction });
  },

  async createTrackingEvent(data, { transaction } = {}) {
    return OrderTrackingEvent.create(data, { transaction });
  },

  async updateOrderStatus(orderId, status, { transaction } = {}) {
    const order = await Order.findByPk(orderId, { transaction });
    if (!order) return null;
    return order.update({ status }, { transaction });
  },

  async updateOrderFields(orderId, fields = {}, { transaction } = {}) {
    const order = await Order.findByPk(orderId, { transaction });
    if (!order) return null;
    return order.update(fields, { transaction });
  },

  async markCodPaymentsPaid(orderId, { transaction } = {}) {
    return PaymentTransaction.update(
      { status: 'paid' },
      {
        where: {
          order_id: orderId,
          method: 'cash_on_delivery',
          status: 'authorized',
        },
        transaction,
      }
    );
  },

  async incrementBuyerCompletedOrderCount(buyerId, { transaction } = {}) {
    const user = await User.findByPk(buyerId, { transaction });
    if (!user) return null;
    const deliveredOrders = await Order.findAll({
      where: {
        buyer_id: buyerId,
        [Op.or]: [{ status: ORDER_STATUSES.ENTREGADA }, { payment_status: 'paid' }],
      },
      transaction,
    });
    const deliveredCount = deliveredOrders.filter((o) => o.status === ORDER_STATUSES.ENTREGADA).length;
    const nextCount = Math.max(Number(user.completed_orders_count || 0) + 1, deliveredCount);
    const verifiedSpendUsd = deliveredOrders.reduce((acc, o) => acc + (Number(o.total_usd) || 0), 0);
    const hasAddress = Boolean(
      user.province?.trim() && user.canton?.trim() && user.district?.trim() && user.exact_address?.trim()
    );
    const isTrusted =
      (nextCount >= 3 || verifiedSpendUsd >= 250) && Boolean(user.phone_verified) && hasAddress;
    await user.update(
      {
        completed_orders_count: nextCount,
        is_trusted_customer: isTrusted,
      },
      { transaction }
    );
    return {
      completed_orders_count: nextCount,
      verified_spend_usd: Number(verifiedSpendUsd.toFixed(2)),
      is_trusted_customer: isTrusted,
    };
  },

  async createWarrantyClaim(data, { transaction } = {}) {
    return WarrantyClaim.create(data, { transaction });
  },

  async findWarrantyClaimById(claimId, { transaction } = {}) {
    return WarrantyClaim.findByPk(claimId, { transaction });
  },

  async updateWarrantyClaim(claimId, updates, { transaction } = {}) {
    const claim = await WarrantyClaim.findByPk(claimId, { transaction });
    if (!claim) return null;
    return claim.update(updates, { transaction });
  },

  // --- Bandejas Operativas Comprador & Taller ---
  async listOrdersByBuyer(buyerId) {
    return Order.findAll({
      where: { buyer_id: buyerId },
      include: [
        {
          model: Workshop,
          as: 'workshop',
          attributes: ['id', 'business_name', 'province', 'canton'],
        },
        {
          model: OemPart,
          as: 'oemPart',
          attributes: ['id', 'oem_code', 'name', 'system_name', 'image_url'],
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
              required: false,
            },
          ],
          required: false,
        },
        {
          model: OrderItem,
          as: 'items',
          include: [
            {
              model: OemPart,
              as: 'oemPart',
              attributes: ['id', 'oem_code', 'name', 'system_name', 'image_url'],
              required: false,
            },
          ],
          required: false,
        },
        {
          model: PaymentTransaction,
          as: 'paymentTransactions',
          attributes: ['id', 'method', 'provider_reference', 'status', 'amount_usd', 'amount_crc'],
          required: false,
        },
        {
          model: OrderTrackingEvent,
          as: 'trackingEvents',
          required: false,
        },
      ],
      order: [
        ['created_at', 'DESC'],
        [{ model: OrderTrackingEvent, as: 'trackingEvents' }, 'event_date', 'ASC'],
      ],
    });
  },

  async listBuyerGarageWithMaintenancePlans(buyerId) {
    const garageEntries = await UserGarage.findAll({
      where: { user_id: buyerId },
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year'],
          required: false,
        },
      ],
      order: [['created_at', 'DESC']],
    });

    if (!Array.isArray(garageEntries) || garageEntries.length === 0) {
      return { garageEntries: [], maintenancePlans: [] };
    }

    const motorcycleIds = [
      ...new Set(
        garageEntries
          .map((entry) => Number(entry.motorcycle_id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    const maintenancePlans =
      motorcycleIds.length > 0
        ? await MotorcycleMaintenancePlan.findAll({
            where: {
              motorcycle_id: { [Op.in]: motorcycleIds },
              is_active: true,
              [Op.or]: [{ user_id: buyerId }, { user_id: null }],
            },
            order: [['interval_hours', 'ASC']],
          })
        : [];

    return { garageEntries, maintenancePlans };
  },

  async listPartRequestsByBuyer(buyerId) {
    return PartRequest.findAll({
      where: { buyer_id: buyerId },
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year'],
        },
        {
          model: WorkshopQuote,
          as: 'quotes',
          required: false,
          include: [
            {
              model: Workshop,
              as: 'workshop',
              attributes: ['id', 'business_name', 'province', 'canton', 'rating'],
            },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async listWarrantyClaimsByBuyer(buyerId) {
    return WarrantyClaim.findAll({
      where: { buyer_id: buyerId },
      include: [
        {
          model: Order,
          as: 'order',
          attributes: ['id', 'order_code', 'status', 'total_usd', 'total_crc'],
        },
        {
          model: Workshop,
          as: 'workshop',
          attributes: ['id', 'business_name'],
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async listQuotesByWorkshop(workshopId) {
    return WorkshopQuote.findAll({
      where: { workshop_id: workshopId },
      include: [
        {
          model: PartRequest,
          as: 'partRequest',
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year'],
            },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async closeRequestAndRejectOtherQuotes(requestId, acceptedQuoteId, { transaction } = {}) {
    await WorkshopQuote.update(
      { status: QUOTE_STATUSES.RECHAZADA },
      {
        where: {
          request_id: requestId,
          id: { [Op.ne]: acceptedQuoteId },
          status: QUOTE_STATUSES.ENVIADA,
        },
        transaction,
      }
    );
    await PartRequest.update(
      { status: PART_REQUEST_STATUSES.CERRADA },
      {
        where: { id: requestId },
        transaction,
      }
    );
  },

  // --- Gobernanza Administrativa ---
  async getAdminOverviewMetrics() {
    const ORDER_STATUS_LABELS = {
      [ORDER_STATUSES.CONFIRMADA]: 'Confirmada',
      [ORDER_STATUSES.CONTACTO_HABILITADO]: 'Contacto Directo',
      [ORDER_STATUSES.DESPACHO_ORIGEN]: 'Despacho Origen',
      [ORDER_STATUSES.TRANSITO_AEREO]: 'Tránsito Aéreo',
      [ORDER_STATUSES.ADUANA_CR]: 'Aduana CR',
      [ORDER_STATUSES.RUTA_LOCAL]: 'Ruta Local CR',
      [ORDER_STATUSES.ENTREGADA]: 'Entregada',
    };
    const ROLE_LABELS = {
      [USER_ROLES.COMPRADOR]: 'Compradores',
      [USER_ROLES.COLABORADOR]: 'Talleres',
      [USER_ROLES.ADMIN]: 'Administradores',
      [USER_ROLES.AUDITOR]: 'Auditores',
    };

    const [
      usersByRoleRows,
      workshopsPending,
      workshopsApproved,
      inventoryPending,
      inventoryApproved,
      totalOrders,
      activeOrders,
      openClaims,
      aiExecutionsTotal,
      ordersByStatusRows,
      partsBySystemRows,
      recentOrdersTrendRows,
    ] = await Promise.all([
      User.findAll({
        attributes: ['role', [fn('COUNT', col('id')), 'count']],
        group: ['role'],
        raw: true,
      }),
      Workshop.count({ where: { approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE } }),
      Workshop.count({ where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO } }),
      WorkshopInventory.count({
        where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
      }),
      WorkshopInventory.count({
        where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
      }),
      Order.count(),
      Order.count({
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
      }),
      WarrantyClaim.count({
        where: {
          status: { [Op.in]: [WARRANTY_STATUSES.ABIERTO, WARRANTY_STATUSES.EN_REVISION] },
        },
      }),
      AiExecutionLog.count(),
      Order.findAll({
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true,
      }),
      OemPart.findAll({
        attributes: ['system_name', [fn('COUNT', col('id')), 'count']],
        group: ['system_name'],
        raw: true,
      }),
      Order.findAll({
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count'],
          [fn('SUM', col('total_usd')), 'total_usd'],
          [fn('SUM', col('total_crc')), 'total_crc'],
        ],
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'DESC']],
        limit: 14,
        raw: true,
      }),
    ]);

    const roleMap = new Map();
    for (const row of Array.isArray(usersByRoleRows) ? usersByRoleRows : []) {
      const roleKey = String(row.role || '').trim();
      if (roleKey) {
        roleMap.set(roleKey, Number(row.count || 0));
      }
    }
    const compradores = roleMap.get(USER_ROLES.COMPRADOR) || 0;
    const colaboradores = roleMap.get(USER_ROLES.COLABORADOR) || 0;
    const admins = roleMap.get(USER_ROLES.ADMIN) || 0;
    const auditores = roleMap.get(USER_ROLES.AUDITOR) || 0;
    const hasAnyUsers = roleMap.size > 0;

    const usersByRoleChart = hasAnyUsers
      ? [
          { role: USER_ROLES.COMPRADOR, label: ROLE_LABELS[USER_ROLES.COMPRADOR], count: compradores },
          { role: USER_ROLES.COLABORADOR, label: ROLE_LABELS[USER_ROLES.COLABORADOR], count: colaboradores },
          { role: USER_ROLES.ADMIN, label: ROLE_LABELS[USER_ROLES.ADMIN], count: admins },
          { role: USER_ROLES.AUDITOR, label: ROLE_LABELS[USER_ROLES.AUDITOR], count: auditores },
        ]
      : [];

    const ordersByStatusChart = (Array.isArray(ordersByStatusRows) ? ordersByStatusRows : [])
      .map((row) => ({
        status: row.status,
        label: ORDER_STATUS_LABELS[row.status] || String(row.status || 'Otro'),
        count: Number(row.count || 0),
      }))
      .sort((a, b) => b.count - a.count);

    const partsBySystemChart = (Array.isArray(partsBySystemRows) ? partsBySystemRows : [])
      .map((row) => ({
        system_name: row.system_name || 'Sistema OEM',
        label: row.system_name || 'Sistema OEM',
        count: Number(row.count || 0),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const recentOrdersTrendChart = (Array.isArray(recentOrdersTrendRows) ? recentOrdersTrendRows : [])
      .map((row) => {
        const rawDate =
          row.date instanceof Date ? row.date.toISOString().slice(0, 10) : String(row.date || '').slice(0, 10);
        return {
          date: rawDate,
          label: rawDate.length >= 10 ? `${rawDate.slice(8, 10)}/${rawDate.slice(5, 7)}` : rawDate,
          orders_count: Number(row.count || 0),
          count: Number(row.count || 0),
          total_usd: Math.round((Number(row.total_usd || 0) + Number.EPSILON) * 100) / 100,
          total_crc: Math.round((Number(row.total_crc || 0) + Number.EPSILON) * 100) / 100,
        };
      })
      .reverse();

    return {
      users_by_role: {
        comprador: compradores,
        colaborador: colaboradores,
        admin: admins,
        auditor: auditores,
      },
      workshops: {
        pendientes: workshopsPending,
        aprobados: workshopsApproved,
      },
      inventory: {
        pendiente_moderacion: inventoryPending,
        aprobado_produccion: inventoryApproved,
      },
      orders: {
        total: totalOrders,
        activas_en_transito: activeOrders,
      },
      warranty_claims_abiertos: openClaims,
      ai_executions_total: aiExecutionsTotal,
      charts: {
        ordersByStatus: ordersByStatusChart,
        partsBySystem: partsBySystemChart,
        usersByRole: usersByRoleChart,
        recentOrdersTrend: recentOrdersTrendChart,
      },
    };
  },

  async listAllUsers() {
    return User.findAll({
      attributes: { exclude: ['password_hash'] },
      order: [['created_at', 'DESC']],
    });
  },

  async findUserByIdSafe(userId, { transaction } = {}) {
    return User.findByPk(userId, {
      attributes: { exclude: ['password_hash'] },
      transaction,
    });
  },

  async updateUserRoleAndStatus(
    userId,
    { role, status, is_trusted_customer },
    { transaction } = {}
  ) {
    const user = await User.findByPk(userId, {
      attributes: { exclude: ['password_hash'] },
      transaction,
    });
    if (!user) return null;

    const updates = {};
    if (role !== undefined) {
      updates.role = role;
      try {
        const roleRow = await Role.findOne({
          where: { code: role },
          attributes: ['id'],
          transaction,
        });
        if (roleRow?.id) {
          updates.role_id = roleRow.id;
        }
      } catch {
        // Ignorar si tabla roles no existe aún en entorno mockeado
      }
    }
    if (status !== undefined) updates.status = status;
    if (is_trusted_customer !== undefined) {
      updates.is_trusted_customer = Boolean(is_trusted_customer);
    }

    await user.update(updates, { transaction });
    return user;
  },

  async listAllOrders() {
    return Order.findAll({
      include: [
        { model: User, as: 'buyer', attributes: ['id', 'full_name', 'email'] },
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name', 'province'] },
        { model: OemPart, as: 'oemPart', attributes: ['id', 'oem_code', 'name'], required: false },
        { model: OrderTrackingEvent, as: 'trackingEvents', required: false },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async listAllClaims() {
    return WarrantyClaim.findAll({
      include: [
        { model: Order, as: 'order', attributes: ['id', 'order_code', 'status', 'total_usd'] },
        { model: User, as: 'buyer', attributes: ['id', 'full_name', 'email'] },
        { model: Workshop, as: 'workshop', attributes: ['id', 'business_name'] },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async listWorkshopLoyaltyVouchers(workshopId) {
    return LoyaltyServiceLog.findAll({
      where: {
        workshop_id: workshopId,
        voucher_code: { [Op.ne]: null },
      },
      include: [{ model: User, as: 'user', attributes: ['id', 'full_name', 'email', 'phone'] }],
      order: [['service_date', 'DESC'], ['id', 'DESC']],
    });
  },

  async listAllWorkshopsWithAgreements() {
    return Workshop.findAll({
      include: [
        {
          model: User,
          as: 'owner',
          attributes: ['id', 'full_name', 'email', 'phone', 'status'],
        },
      ],
      order: [['id', 'ASC']],
    });
  },

  async updateWorkshopAgreement(workshopId, updates, { transaction } = {}) {
    const workshop = await Workshop.findByPk(workshopId, { transaction });
    if (!workshop) return null;
    await workshop.update(updates, { transaction });
    return workshop;
  },

  async listAllLoyaltyVouchers() {
    return LoyaltyServiceLog.findAll({
      where: { voucher_code: { [Op.ne]: null } },
      include: [
        { model: User, as: 'user', attributes: ['id', 'full_name', 'email', 'phone'] },
        {
          model: Workshop,
          as: 'workshop',
          attributes: ['id', 'business_name', 'agreement_code', 'province', 'canton'],
        },
      ],
      order: [['service_date', 'DESC'], ['id', 'DESC']],
    });
  },

  async findLoyaltyVoucherById(voucherLogId, { transaction } = {}) {
    return LoyaltyServiceLog.findByPk(voucherLogId, { transaction });
  },

  async settleLoyaltyVoucher(voucherLogId, updates, { transaction } = {}) {
    const log = await LoyaltyServiceLog.findByPk(voucherLogId, { transaction });
    if (!log) return null;
    await log.update(updates, { transaction });
    return log;
  },

  async publishNewLegalPolicy({ policy_type, version, title, content }, { transaction } = {}) {
    await LegalPolicy.update(
      { is_active: false },
      { where: { policy_type }, transaction }
    );

    return LegalPolicy.create(
      {
        policy_type,
        version,
        title,
        content,
        is_active: true,
      },
      { transaction }
    );
  },

  async findOemPartById(partId, { transaction } = {}) {
    return OemPart.findByPk(partId, {
      include: [
        {
          model: MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year'],
          required: false,
        },
      ],
      transaction,
    });
  },

  async updateOemPartImage(partId, imageUrl, { transaction } = {}) {
    const part = await OemPart.findByPk(partId, { transaction });
    if (!part) return null;
    await part.update({ image_url: imageUrl }, { transaction });
    return this.findOemPartById(partId, { transaction });
  },
};

export default operationsRepository;
