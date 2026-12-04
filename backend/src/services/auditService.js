import { auditRepository } from '../repositories/auditRepository.js';

const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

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
      return auditRepo.listAuditLogs(filters);
    },

    async getSystemIntegritySnapshot(filters = {}) {
      return auditRepo.getIntegritySnapshot(filters);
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
        const item = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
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
