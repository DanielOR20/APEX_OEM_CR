import { Op } from 'sequelize';
import {
  AuditLog,
  User,
  PaymentTransaction,
  Order,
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
      payment_transactions: paymentTransactions,
      telemetry_anomalies: telemetryAnomalies,
      loyalty_redemptions: loyaltyRedemptions,
      sanitized_ai_logs: sanitizedAiLogs,
    };
  },
};

export default auditRepository;
