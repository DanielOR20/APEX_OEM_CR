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
const BEARER_SECRET_REGEX = /Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/gi;
const API_KEY_REGEX = /\b(?:sk|or|rk)-[A-Za-z0-9_-]{8,}\b/gi;
const SECRET_FIELD_REGEX = /("(?:password|password_hash|token|secret|cedula|national_id|exact_address)"\s*:\s*")[^"]*(")/gi;

const USD_PER_1M_INPUT_TOKENS = 0.15;
const USD_PER_1M_OUTPUT_TOKENS = 0.6;

function sanitizeLogSnippet(value, maxLen = 700) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(BEARER_SECRET_REGEX, 'Bearer [TOKEN_REDACTED]')
    .replace(API_KEY_REGEX, '[API_KEY_REDACTED]')
    .replace(SECRET_FIELD_REGEX, '$1[REDACTED]$2')
    .replace(PII_EMAIL_REGEX, '[EMAIL_REDACTED]')
    .replace(PII_PHONE_REGEX, '[PHONE_REDACTED]')
    .trim()
    .slice(0, maxLen);
}

function buildTextPreview(text = '', maxLen = 140) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function estimateTokensFromChars(charCount = 0) {
  return charCount > 0 ? Math.ceil(charCount / 4) : 0;
}

function estimateUsdCost(inputTokens = 0, outputTokens = 0, isLocalFallback = false) {
  if (isLocalFallback) return 0;
  const raw =
    (Number(inputTokens) * USD_PER_1M_INPUT_TOKENS +
      Number(outputTokens) * USD_PER_1M_OUTPUT_TOKENS) /
    1_000_000;
  return Number(raw.toFixed(6));
}

function resolveLogModelMeta(status, activeModelName = 'openai/gpt-4o-mini', activeProvider = 'openrouter') {
  if (status === AI_EXECUTION_STATUSES.FALLBACK) {
    return { model_name: 'determinista-local', provider: 'local', is_local_only: true };
  }
  if (status === AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA) {
    return { model_name: 'guardrail-ley8968', provider: 'security', is_local_only: true };
  }
  return {
    model_name: activeModelName || 'openai/gpt-4o-mini',
    provider: activeProvider || 'openrouter',
    is_local_only: false,
  };
}

function resolveIsoDate(rawDate) {
  if (!rawDate) return '';
  if (rawDate instanceof Date) {
    return Number.isNaN(rawDate.getTime()) ? '' : rawDate.toISOString().slice(0, 10);
  }
  const str = String(rawDate).trim();
  return str.length >= 10 ? str.slice(0, 10) : '';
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

  async getAiMetricsSummary({
    days = 14,
    agent_number,
    user_role,
    status,
    limit = 50,
    activeModelName = 'openai/gpt-4o-mini',
    activeProvider = 'openrouter',
    sellRate = null,
    rateSource = null,
    rateEffectiveDate = null,
  } = {}) {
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
    const cleanStatus = String(status || '').trim().toLowerCase();
    if (cleanStatus) {
      if (cleanStatus === 'failed' || cleanStatus === 'fallidos') {
        where.status = {
          [Op.in]: [
            AI_EXECUTION_STATUSES.ERROR,
            AI_EXECUTION_STATUSES.FALLBACK,
            AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
          ],
        };
      } else {
        where.status = cleanStatus;
      }
    }

    const safeDays = Math.min(Math.max(Number.parseInt(days, 10) || 14, 1), 90);
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);
    const analysisLimit = Math.max(safeLimit, 500);

    const [totalCount, rawRows] = await Promise.all([
      AiExecutionLog.count({ where }),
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
        limit: analysisLimit,
      }),
    ]);

    const statusBreakdown = {
      exitoso: 0,
      bloqueado_politica: 0,
      fallback: 0,
      error: 0,
    };

    const agentMap = new Map();
    const modelMap = new Map();
    const roleMap = new Map();
    const dayMap = new Map();

    let totalLatencyMs = 0;
    let minLatencyMs = null;
    let maxLatencyMs = 0;
    let totalInputChars = 0;
    let totalOutputChars = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let withCitationsCount = 0;
    let totalCostUsd = 0;

    const normalizedLogs = (Array.isArray(rawRows) ? rawRows : []).map((row) => {
      const plain = typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
      const logStatus = plain.status || AI_EXECUTION_STATUSES.EXITOSO;
      if (logStatus in statusBreakdown) {
        statusBreakdown[logStatus] += 1;
      }

      const sanitizedInput = sanitizeLogSnippet(plain.sanitized_input, 700);
      const outputSummary = sanitizeLogSnippet(plain.output_summary, 900);
      const inputChars = sanitizedInput.length;
      const outputChars = outputSummary.length;
      const inputTokens = estimateTokensFromChars(inputChars);
      const outputTokens = estimateTokensFromChars(outputChars);
      const latencyMs = Math.max(0, Math.round(Number(plain.latency_ms ?? 0)));
      const sources = Array.isArray(plain.sources_cited) ? plain.sources_cited : [];

      const modelMeta = resolveLogModelMeta(logStatus, activeModelName, activeProvider);
      const logCostUsd = estimateUsdCost(inputTokens, outputTokens, modelMeta.is_local_only);

      totalLatencyMs += latencyMs;
      minLatencyMs = minLatencyMs === null ? latencyMs : Math.min(minLatencyMs, latencyMs);
      maxLatencyMs = Math.max(maxLatencyMs, latencyMs);
      totalInputChars += inputChars;
      totalOutputChars += outputChars;
      totalInputTokens += inputTokens;
      totalOutputTokens += outputTokens;
      totalCostUsd += logCostUsd;
      if (sources.length > 0) withCitationsCount += 1;

      const agentNum = Number(plain.agent_number || 0);
      const cleanAgentName = String(plain.agent_name || `Agente #${agentNum}`)
        .replace(/^Agente\s*#?\d+\s*[—\-·:]?\s*/i, '')
        .trim() || `Agente ${agentNum}`;

      const agentAgg = agentMap.get(agentNum) || {
        agent_number: agentNum,
        agent_name: cleanAgentName,
        label: `#${agentNum} ${cleanAgentName}`.slice(0, 28),
        model_name: modelMeta.model_name,
        executions: 0,
        total: 0,
        count: 0,
        success: 0,
        blocked: 0,
        fallback: 0,
        error: 0,
        errors_and_fallbacks: 0,
        latency_sum: 0,
        input_chars: 0,
        output_chars: 0,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      agentAgg.executions += 1;
      agentAgg.total = agentAgg.executions;
      agentAgg.count = agentAgg.executions;
      if (logStatus === AI_EXECUTION_STATUSES.EXITOSO) {
        agentAgg.success += 1;
        agentAgg.model_name = modelMeta.model_name;
      } else {
        agentAgg.errors_and_fallbacks += 1;
        if (logStatus === AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA) agentAgg.blocked += 1;
        else if (logStatus === AI_EXECUTION_STATUSES.FALLBACK) agentAgg.fallback += 1;
        else if (logStatus === AI_EXECUTION_STATUSES.ERROR) agentAgg.error += 1;
      }
      agentAgg.latency_sum += latencyMs;
      agentAgg.input_chars += inputChars;
      agentAgg.output_chars += outputChars;
      agentAgg.input_tokens += inputTokens;
      agentAgg.output_tokens += outputTokens;
      agentAgg.estimated_cost_usd += logCostUsd;
      agentMap.set(agentNum, agentAgg);

      const modelAgg = modelMap.get(modelMeta.model_name) || {
        model_name: modelMeta.model_name,
        provider: modelMeta.provider,
        label: modelMeta.model_name,
        executions: 0,
        count: 0,
        success: 0,
        errors_and_fallbacks: 0,
        latency_sum: 0,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost_usd: 0,
      };
      modelAgg.executions += 1;
      modelAgg.count = modelAgg.executions;
      if (logStatus === AI_EXECUTION_STATUSES.EXITOSO) modelAgg.success += 1;
      else modelAgg.errors_and_fallbacks += 1;
      modelAgg.latency_sum += latencyMs;
      modelAgg.input_tokens += inputTokens;
      modelAgg.output_tokens += outputTokens;
      modelAgg.estimated_cost_usd += logCostUsd;
      modelMap.set(modelMeta.model_name, modelAgg);

      const roleKey = String(plain.user_role || 'desconocido').trim();
      const roleAgg = roleMap.get(roleKey) || {
        user_role: roleKey,
        label: ROLE_DISPLAY_NAMES[roleKey] || roleKey,
        count: 0,
      };
      roleAgg.count += 1;
      roleMap.set(roleKey, roleAgg);

      const isoDate = resolveIsoDate(plain.created_at);
      if (isoDate) {
        const dayAgg = dayMap.get(isoDate) || {
          date: isoDate,
          label: `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`,
          executions: 0,
          count: 0,
          input_tokens: 0,
          output_tokens: 0,
          latency_sum: 0,
        };
        dayAgg.executions += 1;
        dayAgg.count = dayAgg.executions;
        dayAgg.input_tokens += inputTokens;
        dayAgg.output_tokens += outputTokens;
        dayAgg.latency_sum += latencyMs;
        dayMap.set(isoDate, dayAgg);
      }

      return {
        id: plain.id,
        agent_number: agentNum,
        agent_name: plain.agent_name || `Agente #${agentNum}`,
        model_name: modelMeta.model_name,
        provider: modelMeta.provider,
        user_id: plain.user_id ?? null,
        user_name: plain.user?.full_name || null,
        user_role: plain.user_role || 'sistema',
        status: logStatus,
        latency_ms: latencyMs,
        input_preview: buildTextPreview(sanitizedInput, 140),
        output_preview: buildTextPreview(outputSummary, 160),
        sanitized_input: sanitizedInput,
        output_summary: outputSummary,
        sources_cited: sources,
        input_chars: inputChars,
        output_chars: outputChars,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        estimated_input_tokens: inputTokens,
        estimated_output_tokens: outputTokens,
        tokens_estimated: true,
        estimated_cost_usd: logCostUsd,
        created_at: plain.created_at || null,
      };
    });

    const sampleCount = normalizedLogs.length;
    const computedTotal = Math.max(Number(totalCount || 0), sampleCount);
    const errorsAndFallbacksCount = statusBreakdown.error + statusBreakdown.fallback;
    const failedTotalCount =
      statusBreakdown.error + statusBreakdown.fallback + statusBreakdown.bloqueado_politica;

    const byAgent = Array.from(agentMap.values())
      .map((item) => ({
        agent_number: item.agent_number,
        agent_name: item.agent_name,
        label: item.label,
        model_name: item.model_name,
        executions: item.executions,
        total: item.total,
        count: item.count,
        success: item.success,
        blocked: item.blocked,
        fallback: item.fallback,
        error: item.error,
        errors_and_fallbacks: item.errors_and_fallbacks,
        success_rate_pct:
          item.executions > 0 ? Math.round((item.success / item.executions) * 1000) / 10 : 0,
        avg_latency_ms:
          item.executions > 0 ? Math.round(item.latency_sum / item.executions) : 0,
        input_chars: item.input_chars,
        output_chars: item.output_chars,
        input_tokens: item.input_tokens,
        output_tokens: item.output_tokens,
        avg_input_tokens:
          item.executions > 0 ? Math.round(item.input_tokens / item.executions) : 0,
        avg_output_tokens:
          item.executions > 0 ? Math.round(item.output_tokens / item.executions) : 0,
        estimated_cost_usd: Number(item.estimated_cost_usd.toFixed(6)),
      }))
      .sort((a, b) => a.agent_number - b.agent_number);

    const byModel = Array.from(modelMap.values())
      .map((item) => ({
        model_name: item.model_name,
        provider: item.provider,
        label: item.label,
        executions: item.executions,
        count: item.count,
        success: item.success,
        errors_and_fallbacks: item.errors_and_fallbacks,
        success_rate_pct:
          item.executions > 0 ? Math.round((item.success / item.executions) * 1000) / 10 : 0,
        avg_latency_ms:
          item.executions > 0 ? Math.round(item.latency_sum / item.executions) : 0,
        input_tokens: item.input_tokens,
        output_tokens: item.output_tokens,
        estimated_cost_usd: Number(item.estimated_cost_usd.toFixed(6)),
      }))
      .sort((a, b) => b.executions - a.executions);

    const byRole = Array.from(roleMap.values()).sort((a, b) => b.count - a.count);

    const dailyTrend = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-safeDays)
      .map((d) => ({
        date: d.date,
        label: d.label,
        executions: d.executions,
        count: d.count,
        input_tokens: d.input_tokens,
        output_tokens: d.output_tokens,
        avg_latency_ms: d.executions > 0 ? Math.round(d.latency_sum / d.executions) : 0,
      }));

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

    const roundedTotalCostUsd = Number(totalCostUsd.toFixed(6));
    const numericSellRate = Number(sellRate);
    const hasValidSellRate = Number.isFinite(numericSellRate) && numericSellRate > 0;
    const estimatedCostCrc = hasValidSellRate
      ? Math.round((roundedTotalCostUsd * numericSellRate + Number.EPSILON) * 100) / 100
      : null;

    const avgLatencyMs = sampleCount > 0 ? Math.round(totalLatencyMs / sampleCount) : 0;

    return {
      total_executions: computedTotal,
      success_rate_pct:
        sampleCount > 0 ? Math.round((statusBreakdown.exitoso / sampleCount) * 1000) / 10 : 0,
      blocked_rate_pct:
        sampleCount > 0
          ? Math.round((statusBreakdown.bloqueado_politica / sampleCount) * 1000) / 10
          : 0,
      errors_and_fallbacks_count: errorsAndFallbacksCount,
      failed_total_count: failedTotalCount,
      status_breakdown: statusBreakdown,
      avg_latency_ms: avgLatencyMs,
      latency: {
        avg_ms: avgLatencyMs,
        min_ms: minLatencyMs ?? 0,
        max_ms: maxLatencyMs,
      },
      io_metrics: {
        sample_size: sampleCount,
        tokens_estimated: true,
        estimated_method: 'Math.ceil(chars / 4)',
        total_input_chars: totalInputChars,
        total_output_chars: totalOutputChars,
        avg_input_chars: sampleCount > 0 ? Math.round(totalInputChars / sampleCount) : 0,
        avg_output_chars: sampleCount > 0 ? Math.round(totalOutputChars / sampleCount) : 0,
        total_input_tokens: totalInputTokens,
        total_output_tokens: totalOutputTokens,
        estimated_input_tokens: totalInputTokens,
        estimated_output_tokens: totalOutputTokens,
        avg_input_tokens: sampleCount > 0 ? Math.round(totalInputTokens / sampleCount) : 0,
        avg_output_tokens: sampleCount > 0 ? Math.round(totalOutputTokens / sampleCount) : 0,
        input_output_ratio:
          totalOutputTokens > 0
            ? Number((totalInputTokens / totalOutputTokens).toFixed(2))
            : 0,
        with_citations_count: withCitationsCount,
        citation_rate_pct:
          sampleCount > 0 ? Math.round((withCitationsCount / sampleCount) * 1000) / 10 : 0,
        estimated_cost_usd: roundedTotalCostUsd,
        estimated_cost_crc: estimatedCostCrc,
        cost_estimated: true,
        exchange_rate_sell: hasValidSellRate ? numericSellRate : null,
        exchange_rate_source: rateSource || null,
        exchange_rate_date: rateEffectiveDate || null,
      },
      charts: {
        statusBreakdown: statusChart,
        byAgent,
        byModel,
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
