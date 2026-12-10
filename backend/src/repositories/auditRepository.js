import { Op, fn, col } from 'sequelize';
import { AI_EXECUTION_STATUSES } from '../config/constants.js';
import {
  AuditLog,
  User,
  PaymentTransaction,
  Order,
  OrderItem,
  OrderTrackingEvent,
  WarrantyClaim,
  OemPart,
  WorkshopInventory,
  MotorHourReading,
  MotorcycleCatalog,
  LoyaltyServiceLog,
  Workshop,
  AiExecutionLog,
} from '../models/index.js';

export const auditRepository = {
  /**
   * Inserta un registro inmutable en AuditLog para trazabilidad de seguridad y cumplimiento.
   */
  async logAction(
    { actor_id = null, actor_role = null, action, entity_type, entity_id = null, details = null },
    { transaction } = {}
  ) {
    return AuditLog.create(
      {
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id: entity_id !== null && entity_id !== undefined ? String(entity_id) : null,
        details,
      },
      { transaction }
    );
  },

  async listAuditLogs({
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    page = 1,
    limit = 50,
  } = {}) {
    const where = {};
    if (actor_id !== undefined && actor_id !== '' && Number.isFinite(Number(actor_id))) {
      where.actor_id = Number(actor_id);
    }
    if (actor_role) where.actor_role = String(actor_role).trim();
    if (action) where.action = { [Op.like]: `%${String(action).trim()}%` };
    if (entity_type) where.entity_type = String(entity_type).trim();
    if (entity_id !== undefined && entity_id !== '') {
      where.entity_id = String(entity_id).trim();
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const { rows, count } = await AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'full_name', 'email', 'role'],
          required: false,
        },
      ],
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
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

  async exportAuditLogs({ actor_role, action, entity_type, limit = 2000 } = {}) {
    const where = {};
    if (actor_role) where.actor_role = String(actor_role).trim();
    if (action) where.action = { [Op.like]: `%${String(action).trim()}%` };
    if (entity_type) where.entity_type = String(entity_type).trim();

    const safeLimit = Math.min(Math.max(Number(limit) || 2000, 1), 5000);
    return AuditLog.findAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'email', 'role'],
          required: false,
        },
      ],
      order: [
        ['created_at', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: safeLimit,
    });
  },

  async getIntegritySnapshot({ limit = 50 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 150);

    const [
      paymentTransactions,
      anomalyReadings,
      verifiedReadingsCount,
      flaggedReadingsCount,
      loyaltyRedemptions,
      aiLogsRaw,
      eventsByActionRows,
      aiExecutionsByAgentRows,
      dailyAuditTrendRows,
    ] = await Promise.all([
      PaymentTransaction.findAll({
        attributes: [
          'id',
          'order_id',
          'user_id',
          'method',
          'provider_reference',
          'amount_usd',
          'amount_crc',
          'exchange_rate_bccr',
          'status',
          'created_at',
        ],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email'],
            required: false,
          },
          {
            model: Order,
            as: 'order',
            attributes: ['id', 'order_code', 'status', 'payment_method', 'payment_status'],
            required: false,
          },
        ],
        order: [
          ['created_at', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: safeLimit,
      }),
      MotorHourReading.findAll({
        where: { status: 'flagged_anomaly' },
        order: [
          ['recorded_at', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: safeLimit,
      }),
      MotorHourReading.count({ where: { status: 'verified' } }),
      MotorHourReading.count({ where: { status: 'flagged_anomaly' } }),
      LoyaltyServiceLog.findAll({
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email'],
            required: false,
          },
          {
            model: Workshop,
            as: 'workshop',
            attributes: ['id', 'business_name', 'agreement_code'],
            required: false,
          },
        ],
        order: [
          ['service_date', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: safeLimit,
      }),
      AiExecutionLog.findAll({
        attributes: [
          'id',
          'agent_number',
          'agent_name',
          'user_role',
          'status',
          'latency_ms',
          'output_summary',
          'sources_cited',
          'created_at',
        ],
        order: [
          ['created_at', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: safeLimit,
      }),
      AuditLog.findAll({
        attributes: ['action', [fn('COUNT', col('id')), 'count']],
        group: ['action'],
        raw: true,
      }),
      AiExecutionLog.findAll({
        attributes: ['agent_number', 'agent_name', 'status', [fn('COUNT', col('id')), 'count']],
        group: ['agent_number', 'agent_name', 'status'],
        raw: true,
      }),
      AuditLog.findAll({
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count'],
        ],
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'DESC']],
        limit: 14,
        raw: true,
      }),
    ]);

    const readingUserIds = [
      ...new Set(anomalyReadings.map((r) => Number(r.user_id)).filter((id) => Number.isInteger(id) && id > 0)),
    ];
    const readingMotoIds = [
      ...new Set(
        anomalyReadings.map((r) => Number(r.motorcycle_id)).filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    const [readingUsers, readingMotos] = await Promise.all([
      readingUserIds.length > 0
        ? User.findAll({
            where: { id: { [Op.in]: readingUserIds } },
            attributes: ['id', 'full_name', 'email'],
          })
        : [],
      readingMotoIds.length > 0
        ? MotorcycleCatalog.findAll({
            where: { id: { [Op.in]: readingMotoIds } },
            attributes: ['id', 'brand', 'model', 'year'],
          })
        : [],
    ]);

    const userMap = new Map(readingUsers.map((u) => [Number(u.id), u]));
    const motoMap = new Map(readingMotos.map((m) => [Number(m.id), m]));

    const telemetryAnomalies = anomalyReadings.map((r) => {
      const plain = typeof r.toJSON === 'function' ? r.toJSON() : { ...r };
      return {
        ...plain,
        user: userMap.get(Number(plain.user_id)) || null,
        motorcycle: motoMap.get(Number(plain.motorcycle_id)) || null,
      };
    });

    const sanitizedAiLogs = aiLogsRaw.map((log) => {
      const plain = typeof log.toJSON === 'function' ? log.toJSON() : { ...log };
      const summary = String(plain.output_summary || '')
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[correo-protegido]')
        .slice(0, 260);
      return {
        id: plain.id,
        agent_number: plain.agent_number,
        agent_name: plain.agent_name,
        user_role: plain.user_role,
        status: plain.status,
        latency_ms: plain.latency_ms,
        output_summary: summary,
        sources_cited: Array.isArray(plain.sources_cited) ? plain.sources_cited.slice(0, 5) : [],
        created_at: plain.created_at,
      };
    });

    const eventsByActionChart = (Array.isArray(eventsByActionRows) ? eventsByActionRows : [])
      .map((row) => ({
        action: String(row.action || 'EVENTO'),
        label: String(row.action || 'EVENTO'),
        count: Number(row.count || 0),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const agentMap = new Map();
    for (const row of Array.isArray(aiExecutionsByAgentRows) ? aiExecutionsByAgentRows : []) {
      const num = Number(row.agent_number || 0);
      const rawName = String(row.agent_name || `Agente #${num}`)
        .replace(/^Agente\s*#?\d+\s*[—\-·:]?\s*/i, '')
        .trim();
      const existing = agentMap.get(num) || {
        agent_number: num,
        agent_name: rawName || `Agente ${num}`,
        label: `#${num} ${rawName || 'Agente'}`.slice(0, 28),
        success: 0,
        error: 0,
        blocked: 0,
        fallback: 0,
        total: 0,
        count: 0,
      };
      const rowCount = Number(row.count || 0);
      if (row.status === AI_EXECUTION_STATUSES.EXITOSO) existing.success += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.ERROR) existing.error += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA) existing.blocked += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.FALLBACK) existing.fallback += rowCount;
      existing.total += rowCount;
      existing.count = existing.total;
      agentMap.set(num, existing);
    }

    const aiExecutionsByAgentChart = Array.from(agentMap.values())
      .map((item) => ({
        ...item,
        success_rate_pct:
          item.total > 0 ? Math.round((item.success / item.total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => a.agent_number - b.agent_number);

    const dailyActivityTrendChart = (Array.isArray(dailyAuditTrendRows) ? dailyAuditTrendRows : [])
      .map((row) => {
        const isoDate =
          row.date instanceof Date
            ? row.date.toISOString().slice(0, 10)
            : String(row.date || '').slice(0, 10);
        return {
          date: isoDate,
          label: isoDate.length >= 10 ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}` : isoDate,
          count: Number(row.count || 0),
        };
      })
      .reverse();

    return {
      read_only: true,
      summary: {
        payment_transactions_count: paymentTransactions.length,
        telemetry_verified_count: verifiedReadingsCount,
        telemetry_flagged_count: flaggedReadingsCount,
        loyalty_records_count: loyaltyRedemptions.length,
        loyalty_vouchers_count: loyaltyRedemptions.filter((l) => Boolean(l.voucher_code)).length,
        ai_sanitized_logs_count: sanitizedAiLogs.length,
      },
      charts: {
        eventsByAction: eventsByActionChart,
        aiExecutionsByAgent: aiExecutionsByAgentChart,
        dailyActivityTrend: dailyActivityTrendChart,
      },
      payment_transactions: paymentTransactions,
      telemetry_anomalies: telemetryAnomalies,
      loyalty_redemptions: loyaltyRedemptions,
      sanitized_ai_logs: sanitizedAiLogs,
    };
  },

  async fetchPartsTraceabilityDataset({ oem_code, part_id, system_name, limit = 12 } = {}) {
    const safeLimit = Math.min(Math.max(Number.parseInt(String(limit || 12), 10) || 12, 1), 100);
    const cleanPartId = Number.parseInt(String(part_id || ''), 10);
    const cleanOemCode = String(oem_code || '').trim();
    const cleanSystem = String(system_name || '').trim();

    const availableSystemsRows = await OemPart.findAll({
      attributes: ['system_name'],
      group: ['system_name'],
      raw: true,
    });
    const availableSystems = (Array.isArray(availableSystemsRows) ? availableSystemsRows : [])
      .map((r) => String(r.system_name || '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'es'));

    const motoInclude = [
      {
        model: MotorcycleCatalog,
        as: 'motorcycle',
        attributes: ['id', 'brand', 'model', 'year', 'engine_cc'],
        required: false,
      },
    ];

    let parts = [];
    const hasFilter = (Number.isInteger(cleanPartId) && cleanPartId > 0) || Boolean(cleanOemCode) || Boolean(cleanSystem);

    if (hasFilter) {
      const where = {};
      if (Number.isInteger(cleanPartId) && cleanPartId > 0) {
        where.id = cleanPartId;
      }
      if (cleanOemCode) {
        const pattern = `%${cleanOemCode}%`;
        where[Op.or] = [
          { oem_code: { [Op.like]: pattern } },
          { superseded_by_code: { [Op.like]: pattern } },
          { name: { [Op.like]: pattern } },
        ];
      }
      if (cleanSystem) {
        where.system_name = { [Op.like]: `%${cleanSystem}%` };
      }

      parts = await OemPart.findAll({
        where,
        include: motoInclude,
        order: [['id', 'ASC']],
        limit: safeLimit,
      });
    } else {
      const [orderItemPartRows, orderPartRows, offerPartRows, supersededPartRows] = await Promise.all([
        OrderItem.findAll({
          attributes: ['oem_part_id'],
          where: { oem_part_id: { [Op.ne]: null } },
          order: [['id', 'DESC']],
          limit: 150,
          raw: true,
        }),
        Order.findAll({
          attributes: ['oem_part_id'],
          where: { oem_part_id: { [Op.ne]: null } },
          order: [['id', 'DESC']],
          limit: 150,
          raw: true,
        }),
        WorkshopInventory.findAll({
          attributes: ['oem_part_id'],
          order: [['id', 'DESC']],
          limit: 150,
          raw: true,
        }),
        OemPart.findAll({
          attributes: ['id'],
          where: { superseded_by_code: { [Op.ne]: null } },
          order: [['id', 'ASC']],
          limit: 150,
          raw: true,
        }),
      ]);

      const rankedIds = [];
      const seenIds = new Set();
      const pushId = (rawId) => {
        const idNum = Number(rawId);
        if (Number.isInteger(idNum) && idNum > 0 && !seenIds.has(idNum)) {
          seenIds.add(idNum);
          rankedIds.push(idNum);
        }
      };

      for (const r of orderItemPartRows || []) pushId(r.oem_part_id);
      for (const r of orderPartRows || []) pushId(r.oem_part_id);
      for (const r of offerPartRows || []) pushId(r.oem_part_id);
      for (const r of supersededPartRows || []) pushId(r.id);

      const prioritySlice = rankedIds.slice(0, safeLimit);
      if (prioritySlice.length > 0) {
        const priorityRows = await OemPart.findAll({
          where: { id: { [Op.in]: prioritySlice } },
          include: motoInclude,
        });
        const byId = new Map(priorityRows.map((row) => [Number(row.id), row]));
        parts = prioritySlice.map((id) => byId.get(id)).filter(Boolean);
      }

      if (parts.length < safeLimit) {
        const pickedIds = parts.map((p) => Number(p.id));
        const extraRows = await OemPart.findAll({
          ...(pickedIds.length > 0 ? { where: { id: { [Op.notIn]: pickedIds } } } : {}),
          include: motoInclude,
          order: [['verification_level', 'ASC'], ['id', 'ASC']],
          limit: safeLimit - parts.length,
        });
        parts = [...parts, ...extraRows];
      }
    }

    if (!Array.isArray(parts) || parts.length === 0) {
      return {
        parts: [],
        successorParts: [],
        offers: [],
        orderItems: [],
        directOrders: [],
        auditLogs: [],
        availableSystems,
      };
    }

    const partIds = parts.map((p) => Number(p.id));
    const successorCodes = [
      ...new Set(
        parts
          .map((p) => String(p.superseded_by_code || '').trim())
          .filter(Boolean)
      ),
    ];

    const orderInclude = [
      {
        model: Workshop,
        as: 'workshop',
        attributes: ['id', 'business_name', 'province', 'canton', 'approval_status'],
        required: false,
      },
      {
        model: OrderTrackingEvent,
        as: 'trackingEvents',
        required: false,
      },
      {
        model: WarrantyClaim,
        as: 'warrantyClaims',
        required: false,
      },
    ];

    const [successorParts, offers, orderItems, directOrders] = await Promise.all([
      successorCodes.length > 0
        ? OemPart.findAll({
            where: { oem_code: { [Op.in]: successorCodes } },
            include: motoInclude,
          })
        : [],
      WorkshopInventory.findAll({
        where: { oem_part_id: { [Op.in]: partIds } },
        include: [
          {
            model: Workshop,
            as: 'workshop',
            attributes: ['id', 'business_name', 'province', 'canton', 'approval_status', 'agreement_status'],
            required: false,
          },
        ],
        order: [['moderation_status', 'ASC'], ['id', 'DESC']],
      }),
      OrderItem.findAll({
        where: { oem_part_id: { [Op.in]: partIds } },
        include: [
          {
            model: Order,
            as: 'order',
            include: orderInclude,
            required: true,
          },
        ],
        order: [['id', 'DESC']],
      }),
      Order.findAll({
        where: { oem_part_id: { [Op.in]: partIds } },
        include: orderInclude,
        order: [['created_at', 'DESC'], ['id', 'DESC']],
      }),
    ]);

    const orderIdSet = new Set();
    for (const item of orderItems || []) {
      if (item.order?.id) orderIdSet.add(String(item.order.id));
    }
    for (const ord of directOrders || []) {
      if (ord.id) orderIdSet.add(String(ord.id));
    }
    const offerIdStrings = (offers || []).map((o) => String(o.id)).filter(Boolean);
    const partIdStrings = partIds.map((id) => String(id));

    const auditOrConditions = [{ entity_type: 'OemPart', entity_id: { [Op.in]: partIdStrings } }];
    if (orderIdSet.size > 0) {
      auditOrConditions.push({ entity_type: 'Order', entity_id: { [Op.in]: [...orderIdSet] } });
    }
    if (offerIdStrings.length > 0) {
      auditOrConditions.push({ entity_type: 'WorkshopInventory', entity_id: { [Op.in]: offerIdStrings } });
    }

    const auditLogs = await AuditLog.findAll({
      where: { [Op.or]: auditOrConditions },
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'full_name', 'email', 'role'],
          required: false,
        },
      ],
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: 200,
    });

    return {
      parts,
      successorParts,
      offers,
      orderItems,
      directOrders,
      auditLogs,
      availableSystems,
    };
  },
};

export default auditRepository;
