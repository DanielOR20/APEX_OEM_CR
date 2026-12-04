import { Op } from 'sequelize';
import {
  Workshop,
  User,
  WorkshopInventory,
  OemPart,
  MotorcycleCatalog,
  PartRequest,
  WorkshopQuote,
  Order,
  OrderItem,
  OrderTrackingEvent,
  PaymentTransaction,
  WarrantyClaim,
  LegalPolicy,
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
    const [
      compradores,
      colaboradores,
      admins,
      auditores,
      workshopsPending,
      workshopsApproved,
      inventoryPending,
      inventoryApproved,
      totalOrders,
      activeOrders,
      openClaims,
      aiExecutionsTotal,
    ] = await Promise.all([
      User.count({ where: { role: USER_ROLES.COMPRADOR } }),
      User.count({ where: { role: USER_ROLES.COLABORADOR } }),
      User.count({ where: { role: USER_ROLES.ADMIN } }),
      User.count({ where: { role: USER_ROLES.AUDITOR } }),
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
    ]);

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
    if (role !== undefined) updates.role = role;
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
};

export default operationsRepository;
