import { auditRepository } from '../repositories/auditRepository.js';

const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;
const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const CR_PHONE_REGEX = /\+506[\s-]?\d{4}[\s-]?\d{4}/g;
const SENSITIVE_AUDIT_KEYS = new Set([
  'email',
  'phone',
  'national_id',
  'exact_address',
  'password',
  'password_hash',
  'ip_address',
  'card_number',
  'cvv',
]);

function maskEmailValue(email = '') {
  const [local = '', domain = ''] = String(email).split('@');
  if (!domain) return '[correo-protegido]';
  return `${local.slice(0, 2)}***@${domain}`;
}

function redactPiiValue(value, keyHint = '') {
  if (value === null || value === undefined) return value;
  const normalizedKey = String(keyHint || '').toLowerCase();
  if (normalizedKey === 'email' && typeof value === 'string') {
    return maskEmailValue(value);
  }
  if (SENSITIVE_AUDIT_KEYS.has(normalizedKey)) {
    return '[PII_PROTEGIDO]';
  }
  if (typeof value === 'string') {
    return value
      .replace(EMAIL_REGEX, (match) => maskEmailValue(match))
      .replace(CR_PHONE_REGEX, '+506 ****-****');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactPiiValue(item));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactPiiValue(v, k);
    }
    return out;
  }
  return value;
}

export function redactAuditLogEntry(raw) {
  const item = typeof raw?.toJSON === 'function' ? raw.toJSON() : { ...(raw || {}) };
  if (item.actor && typeof item.actor === 'object') {
    item.actor = {
      ...item.actor,
      ...(item.actor.email ? { email: maskEmailValue(item.actor.email) } : {}),
    };
  }
  if (item.details !== undefined && item.details !== null) {
    item.details = redactPiiValue(item.details);
  }
  return item;
}

/**
 * Escapa valores CSV según RFC 4180 y neutraliza inyección de fórmulas Excel (OWASP).
 */
export function escapeCsvCell(rawValue) {
  if (rawValue === null || rawValue === undefined) return '""';
  let str =
    typeof rawValue === 'object' ? JSON.stringify(rawValue) : String(rawValue);

  if (CSV_FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }

  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function createAuditService({ auditRepo = auditRepository } = {}) {
  return {
    async getAuditLogs(filters = {}) {
      const result = await auditRepo.listAuditLogs(filters);
      return {
        ...result,
        items: Array.isArray(result?.items) ? result.items.map(redactAuditLogEntry) : [],
      };
    },

    async getSystemIntegritySnapshot(filters = {}) {
      const snapshot = await auditRepo.getIntegritySnapshot(filters);
      if (!snapshot || typeof snapshot !== 'object') {
        return {
          read_only: true,
          summary: {},
          charts: { eventsByAction: [], aiExecutionsByAgent: [], dailyActivityTrend: [] },
          payment_transactions: [],
          telemetry_anomalies: [],
          loyalty_redemptions: [],
          sanitized_ai_logs: [],
        };
      }
      const rawCharts = snapshot.charts || {};
      return {
        ...snapshot,
        charts: {
          eventsByAction: Array.isArray(rawCharts.eventsByAction) ? rawCharts.eventsByAction : [],
          aiExecutionsByAgent: Array.isArray(rawCharts.aiExecutionsByAgent)
            ? rawCharts.aiExecutionsByAgent
            : [],
          dailyActivityTrend: Array.isArray(rawCharts.dailyActivityTrend)
            ? rawCharts.dailyActivityTrend
            : [],
        },
      };
    },

    async exportAuditLogsCsv(filters = {}) {
      const rows = await auditRepo.exportAuditLogs(filters);
      const headers = [
        'id',
        'created_at',
        'actor_id',
        'actor_role',
        'action',
        'entity_type',
        'entity_id',
        'details',
      ];

      const lines = [headers.join(',')];
      for (const raw of rows) {
        const item = redactAuditLogEntry(raw);
        const createdAt = item.created_at
          ? new Date(item.created_at).toISOString()
          : '';
        const rowCells = [
          escapeCsvCell(item.id),
          escapeCsvCell(createdAt),
          escapeCsvCell(item.actor_id ?? ''),
          escapeCsvCell(item.actor_role ?? ''),
          escapeCsvCell(item.action ?? ''),
          escapeCsvCell(item.entity_type ?? ''),
          escapeCsvCell(item.entity_id ?? ''),
          escapeCsvCell(item.details ?? {}),
        ];
        lines.push(rowCells.join(','));
      }

      return {
        filename: `apex-oem-cr-audit-${new Date().toISOString().slice(0, 10)}.csv`,
        total_rows: rows.length,
        csvContent: lines.join('\r\n'),
      };
    },
  };
}

export const auditService = createAuditService();
export const getAuditLogs = (...args) => auditService.getAuditLogs(...args);
export const getSystemIntegritySnapshot = (...args) =>
  auditService.getSystemIntegritySnapshot(...args);
export const exportAuditLogsCsv = (...args) => auditService.exportAuditLogsCsv(...args);
