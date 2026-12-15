import { Op, fn, col } from 'sequelize';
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
  AI_EXECUTION_STATUSES,
  DATA_DELETION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_STATUSES,
  WARRANTY_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

const PII_EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi;
const PII_PHONE_REGEX = /(?:\+506[\s-]?)?\b\d{4}[\s-]?\d{4}\b/g;

function sanitizeLogSnippet(value, maxLen = 400) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(PII_EMAIL_REGEX, '[EMAIL_REDACTED]')
    .replace(PII_PHONE_REGEX, '[PHONE_REDACTED]')
    .trim()
    .slice(0, maxLen);
}

const ROLE_DISPLAY_NAMES = Object.freeze({
  comprador: 'Comprador',
  colaborador: 'Taller Colaborador',
  admin: 'Administrador',
  auditor: 'Auditor',
  anonymous: 'Anónimo',
});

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

  async getAiMetricsSummary({ days = 14, agent_number, user_role, status, limit = 50 } = {}) {
    const where = {};
    if (agent_number !== undefined && agent_number !== null && agent_number !== '') {
      const parsedAgent = Number(agent_number);
      if (Number.isInteger(parsedAgent) && parsedAgent > 0) {
        where.agent_number = parsedAgent;
      }
    }
    if (user_role && String(user_role).trim()) {
      where.user_role = String(user_role).trim();
    }
    if (status && String(status).trim()) {
      where.status = String(status).trim();
    }

    const safeDays = Math.min(Math.max(Number.parseInt(days, 10) || 14, 1), 90);
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);
    const ioSampleLimit = Math.max(safeLimit, 100);

    const [
      totalCount,
      statusRows,
      agentStatusRows,
      roleRows,
      latencyRows,
      dailyTrendRows,
      recentRows,
    ] = await Promise.all([
      AiExecutionLog.count({ where }),
      AiExecutionLog.findAll({
        where,
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true,
      }),
      AiExecutionLog.findAll({
        where,
        attributes: [
          'agent_number',
          'agent_name',
          'status',
          [fn('COUNT', col('id')), 'count'],
          [fn('AVG', col('latency_ms')), 'avg_latency_ms'],
        ],
        group: ['agent_number', 'agent_name', 'status'],
        raw: true,
      }),
      AiExecutionLog.findAll({
        where,
        attributes: ['user_role', [fn('COUNT', col('id')), 'count']],
        group: ['user_role'],
        raw: true,
      }),
      AiExecutionLog.findAll({
        where,
        attributes: [
          [fn('AVG', col('latency_ms')), 'avg_ms'],
          [fn('MIN', col('latency_ms')), 'min_ms'],
          [fn('MAX', col('latency_ms')), 'max_ms'],
        ],
        raw: true,
      }),
      AiExecutionLog.findAll({
        where,
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count'],
          [fn('AVG', col('latency_ms')), 'avg_latency_ms'],
        ],
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'DESC']],
        limit: safeDays,
        raw: true,
      }),
      AiExecutionLog.findAll({
        where,
        attributes: [
          'id',
          'agent_number',
          'agent_name',
          'user_id',
          'user_role',
          'sanitized_input',
          'output_summary',
          'sources_cited',
          'latency_ms',
          'status',
          'created_at',
        ],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'role'],
            required: false,
          },
        ],
        order: [
          ['created_at', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: ioSampleLimit,
      }),
    ]);

    const statusBreakdown = {
      exitoso: 0,
      bloqueado_politica: 0,
      fallback: 0,
      error: 0,
    };

    for (const row of Array.isArray(statusRows) ? statusRows : []) {
      const key = String(row.status || '').trim();
      const cnt = Number(row.count || 0);
      if (key in statusBreakdown) {
        statusBreakdown[key] += cnt;
      }
    }

    const computedTotal =
      Number(totalCount || 0) ||
      statusBreakdown.exitoso +
        statusBreakdown.bloqueado_politica +
        statusBreakdown.fallback +
        statusBreakdown.error;

    const agentMap = new Map();
    for (const row of Array.isArray(agentStatusRows) ? agentStatusRows : []) {
      const num = Number(row.agent_number || 0);
      const rawName = String(row.agent_name || `Agente #${num}`)
        .replace(/^Agente\s*#?\d+\s*[—\-·:]?\s*/i, '')
        .trim();
      const entry = agentMap.get(num) || {
        agent_number: num,
        agent_name: rawName || `Agente ${num}`,
        label: `#${num} ${rawName || 'Agente'}`.slice(0, 28),
        success: 0,
        blocked: 0,
        fallback: 0,
        error: 0,
        total: 0,
        count: 0,
        latency_sum_weighted: 0,
      };
      const rowCount = Number(row.count || 0);
      const rowAvgLatency = Number(row.avg_latency_ms || 0);
      if (row.status === AI_EXECUTION_STATUSES.EXITOSO) entry.success += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA) entry.blocked += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.FALLBACK) entry.fallback += rowCount;
      else if (row.status === AI_EXECUTION_STATUSES.ERROR) entry.error += rowCount;
      entry.total += rowCount;
      entry.count = entry.total;
      entry.latency_sum_weighted += rowAvgLatency * rowCount;
      agentMap.set(num, entry);
    }

    const byAgent = Array.from(agentMap.values())
      .map((item) => ({
        agent_number: item.agent_number,
        agent_name: item.agent_name,
        label: item.label,
        total: item.total,
        count: item.count,
        success: item.success,
        blocked: item.blocked,
        fallback: item.fallback,
        error: item.error,
        success_rate_pct:
          item.total > 0 ? Math.round((item.success / item.total) * 1000) / 10 : 0,
        avg_latency_ms:
          item.total > 0 ? Math.round(item.latency_sum_weighted / item.total) : 0,
      }))
      .sort((a, b) => a.agent_number - b.agent_number);

    const byRole = (Array.isArray(roleRows) ? roleRows : [])
      .map((row) => {
        const key = String(row.user_role || 'desconocido').trim();
        return {
          user_role: key,
          label: ROLE_DISPLAY_NAMES[key] || key,
          count: Number(row.count || 0),
        };
      })
      .sort((a, b) => b.count - a.count);

    const latencyAgg = Array.isArray(latencyRows) && latencyRows[0] ? latencyRows[0] : {};
    const latency = {
      avg_ms: Math.round(Number(latencyAgg.avg_ms || 0)),
      min_ms: Math.round(Number(latencyAgg.min_ms || 0)),
      max_ms: Math.round(Number(latencyAgg.max_ms || 0)),
    };

    const dailyTrend = (Array.isArray(dailyTrendRows) ? dailyTrendRows : [])
      .map((row) => {
        const isoDate =
          row.date instanceof Date
            ? row.date.toISOString().slice(0, 10)
            : String(row.date || '').slice(0, 10);
        return {
          date: isoDate,
          label: isoDate.length >= 10 ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}` : isoDate,
          count: Number(row.count || 0),
          avg_latency_ms: Math.round(Number(row.avg_latency_ms || 0)),
        };
      })
      .reverse();

    const normalizedLogs = (Array.isArray(recentRows) ? recentRows : []).map((row) => {
      const plain = typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
      const sanitizedInput = sanitizeLogSnippet(plain.sanitized_input, 600);
      const outputSummary = sanitizeLogSnippet(plain.output_summary, 700);
      const sources = Array.isArray(plain.sources_cited) ? plain.sources_cited : [];
      const inputChars = sanitizedInput.length;
      const outputChars = outputSummary.length;
      return {
        id: plain.id,
        agent_number: Number(plain.agent_number || 0),
        agent_name: plain.agent_name || `Agente #${plain.agent_number || 0}`,
        user_id: plain.user_id ?? null,
        user_name: plain.user?.full_name || null,
        user_role: plain.user_role || 'sistema',
        status: plain.status || AI_EXECUTION_STATUSES.EXITOSO,
        latency_ms: Number(plain.latency_ms ?? 0),
        sanitized_input: sanitizedInput,
        output_summary: outputSummary,
        sources_cited: sources,
        input_chars: inputChars,
        output_chars: outputChars,
        estimated_input_tokens: inputChars > 0 ? Math.ceil(inputChars / 4) : 0,
        estimated_output_tokens: outputChars > 0 ? Math.ceil(outputChars / 4) : 0,
        created_at: plain.created_at || null,
      };
    });

    const sampleCount = normalizedLogs.length;
    const totalInputChars = normalizedLogs.reduce((acc, item) => acc + item.input_chars, 0);
    const totalOutputChars = normalizedLogs.reduce((acc, item) => acc + item.output_chars, 0);
    const totalInputTokens = normalizedLogs.reduce(
      (acc, item) => acc + item.estimated_input_tokens,
      0
    );
    const totalOutputTokens = normalizedLogs.reduce(
      (acc, item) => acc + item.estimated_output_tokens,
      0
    );
    const withCitationsCount = normalizedLogs.filter(
      (item) => Array.isArray(item.sources_cited) && item.sources_cited.length > 0
    ).length;

    const statusChart = [
      { status: AI_EXECUTION_STATUSES.EXITOSO, label: 'Exitoso', count: statusBreakdown.exitoso },
      {
        status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        label: 'Bloqueado Política',
        count: statusBreakdown.bloqueado_politica,
      },
      { status: AI_EXECUTION_STATUSES.FALLBACK, label: 'Respaldo Local', count: statusBreakdown.fallback },
      { status: AI_EXECUTION_STATUSES.ERROR, label: 'Error', count: statusBreakdown.error },
    ].filter((item) => item.count > 0);

    return {
      total_executions: computedTotal,
      success_rate_pct:
        computedTotal > 0 ? Math.round((statusBreakdown.exitoso / computedTotal) * 1000) / 10 : 0,
      blocked_rate_pct:
        computedTotal > 0
          ? Math.round((statusBreakdown.bloqueado_politica / computedTotal) * 1000) / 10
          : 0,
      status_breakdown: statusBreakdown,
      latency,
      io_metrics: {
        sample_size: sampleCount,
        total_input_chars: totalInputChars,
        total_output_chars: totalOutputChars,
        avg_input_chars: sampleCount > 0 ? Math.round(totalInputChars / sampleCount) : 0,
        avg_output_chars: sampleCount > 0 ? Math.round(totalOutputChars / sampleCount) : 0,
        estimated_input_tokens: totalInputTokens,
        estimated_output_tokens: totalOutputTokens,
        with_citations_count: withCitationsCount,
        citation_rate_pct:
          sampleCount > 0 ? Math.round((withCitationsCount / sampleCount) * 1000) / 10 : 0,
      },
      charts: {
        statusBreakdown: statusChart,
        byAgent,
        byRole,
        dailyTrend,
      },
      recent_logs: normalizedLogs.slice(0, safeLimit),
    };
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
