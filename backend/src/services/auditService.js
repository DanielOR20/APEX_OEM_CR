import { auditRepository } from '../repositories/auditRepository.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';
import { MODERATION_STATUSES, WORKSHOP_APPROVAL_STATUSES } from '../config/constants.js';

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

function toPlainRecord(row) {
  if (!row) return null;
  return typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
}

function isValidEvidenceReference(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (clean.length < 6) return false;
  return /^\/uploads\/.+/i.test(clean) || /^https?:\/\/.+/i.test(clean);
}

export function createAuditService({
  auditRepo = auditRepository,
  rateService = exchangeRateService,
} = {}) {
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

    async getAutomatedPartsTraceabilityReport(filters = {}) {
      const cleanFilters = {
        oem_code: filters.oem_code ? String(filters.oem_code).trim() : undefined,
        part_id: filters.part_id ? Number.parseInt(String(filters.part_id), 10) || undefined : undefined,
        system_name: filters.system_name ? String(filters.system_name).trim() : undefined,
        limit: filters.limit ? Math.min(Math.max(Number(filters.limit) || 12, 1), 100) : 12,
      };

      const [dataset, currentRate] = await Promise.all([
        auditRepo.fetchPartsTraceabilityDataset(cleanFilters),
        rateService && typeof rateService.getCurrentRate === 'function'
          ? rateService.getCurrentRate().catch(() => null)
          : Promise.resolve(null),
      ]);

      const sellRate = Number(currentRate?.sell_rate || 0);
      const partsRaw = Array.isArray(dataset?.parts) ? dataset.parts : [];
      const successorRaw = Array.isArray(dataset?.successorParts) ? dataset.successorParts : [];
      const offersRaw = Array.isArray(dataset?.offers) ? dataset.offers : [];
      const orderItemsRaw = Array.isArray(dataset?.orderItems) ? dataset.orderItems : [];
      const directOrdersRaw = Array.isArray(dataset?.directOrders) ? dataset.directOrders : [];
      const auditLogsRaw = Array.isArray(dataset?.auditLogs) ? dataset.auditLogs : [];
      const availableSystems = Array.isArray(dataset?.availableSystems) ? dataset.availableSystems : [];

      const successorByCode = new Map();
      for (const raw of successorRaw) {
        const s = toPlainRecord(raw);
        if (s?.oem_code) {
          successorByCode.set(String(s.oem_code).trim(), {
            id: s.id,
            oem_code: s.oem_code,
            name: s.name,
            system_name: s.system_name,
            verification_level: s.verification_level,
            motorcycle: s.motorcycle || null,
          });
        }
      }

      const offersByPartId = new Map();
      for (const raw of offersRaw) {
        const offer = toPlainRecord(raw);
        if (!offer) continue;
        const partId = Number(offer.oem_part_id);
        const evidenceUrl = offer.evidence_url ? String(offer.evidence_url).trim() : null;
        const hasValidEvidence = isValidEvidenceReference(evidenceUrl);
        const unitPriceUsd = Number(offer.price_usd || 0);
        const unitPriceCrc =
          Number(offer.price_crc || 0) > 0
            ? Number(offer.price_crc)
            : sellRate > 0
              ? roundCurrency(unitPriceUsd * sellRate)
              : 0;

        const normalizedOffer = {
          id: offer.id,
          oem_part_id: partId,
          workshop_id: offer.workshop_id,
          workshop: offer.workshop
            ? {
                id: offer.workshop.id,
                business_name: offer.workshop.business_name,
                province: offer.workshop.province,
                canton: offer.workshop.canton || null,
                approval_status: offer.workshop.approval_status,
                status: offer.workshop.approval_status,
                agreement_status: offer.workshop.agreement_status || null,
              }
            : null,
          moderation_status: offer.moderation_status,
          status: offer.moderation_status,
          availability_type: offer.availability_type,
          delivery_days: Number(offer.delivery_days || 0),
          stock_qty: Number(offer.stock_qty || 0),
          unit_price_usd: roundCurrency(unitPriceUsd),
          unit_price_crc: roundCurrency(unitPriceCrc),
          evidence_url: evidenceUrl,
          has_valid_evidence: hasValidEvidence,
        };

        if (!offersByPartId.has(partId)) offersByPartId.set(partId, []);
        offersByPartId.get(partId).push(normalizedOffer);
      }

      const ordersByPartMap = new Map();
      const upsertOrderForPart = (partId, rawOrder, quantity = 1) => {
        const order = toPlainRecord(rawOrder);
        if (!order?.id) return;
        if (!ordersByPartMap.has(partId)) ordersByPartMap.set(partId, new Map());
        const partOrders = ordersByPartMap.get(partId);
        if (partOrders.has(Number(order.id))) {
          const existing = partOrders.get(Number(order.id));
          existing.quantity = Math.max(existing.quantity, Number(quantity || 1));
          return;
        }

        const milestones = (Array.isArray(order.trackingEvents) ? order.trackingEvents : [])
          .map((ev) => toPlainRecord(ev))
          .filter(Boolean)
          .sort((a, b) => new Date(a.event_date || 0) - new Date(b.event_date || 0) || Number(a.id) - Number(b.id))
          .map((ev) => ({
            id: ev.id,
            milestone: ev.milestone,
            status: ev.status,
            title: ev.title,
            description: ev.description,
            location: ev.location,
            event_date: ev.event_date,
          }));

        const claims = (Array.isArray(order.warrantyClaims) ? order.warrantyClaims : [])
          .map((c) => toPlainRecord(c))
          .filter(Boolean)
          .map((c) => ({
            id: c.id,
            order_id: order.id,
            order_code: order.order_code,
            reason: c.reason,
            description: c.description,
            evidence_url: c.evidence_url || null,
            status: c.status,
            resolution_notes: c.resolution_notes || null,
            created_at: c.created_at,
          }));

        partOrders.set(Number(order.id), {
          id: order.id,
          order_code: order.order_code,
          order_number: order.order_code,
          status: order.status,
          quantity: Number(quantity || 1),
          total_usd: roundCurrency(Number(order.total_usd || 0)),
          total_crc: roundCurrency(Number(order.total_crc || 0)),
          created_at: order.created_at,
          workshop: order.workshop
            ? {
                id: order.workshop.id,
                business_name: order.workshop.business_name,
                province: order.workshop.province || null,
                approval_status: order.workshop.approval_status || null,
              }
            : null,
          milestones,
          warranty_claims: claims,
        });
      };

      for (const rawItem of orderItemsRaw) {
        const item = toPlainRecord(rawItem);
        if (item?.oem_part_id && item?.order) {
          upsertOrderForPart(Number(item.oem_part_id), item.order, item.quantity);
        }
      }
      for (const rawOrd of directOrdersRaw) {
        const ord = toPlainRecord(rawOrd);
        if (ord?.oem_part_id) {
          upsertOrderForPart(Number(ord.oem_part_id), ord, 1);
        }
      }

      const redactedAuditLogs = auditLogsRaw.map(redactAuditLogEntry);
      const uniqueLinkedOrderIds = new Set();
      const uniqueOpenClaimsIds = new Set();
      let verifiedOemCount = 0;
      let withEvidenceCount = 0;
      let scoreSum = 0;
      const generatedAt = new Date().toISOString();

      const items = partsRaw.map((rawPart) => {
        const part = toPlainRecord(rawPart);
        const partId = Number(part.id);
        const refUsd = Number(part.reference_usd || 0);
        const refCrc = sellRate > 0 ? roundCurrency(refUsd * sellRate) : 0;

        const successorPart = part.superseded_by_code
          ? successorByCode.get(String(part.superseded_by_code).trim()) || null
          : null;

        const supplyOffers = offersByPartId.get(partId) || [];
        const linkedOrders = ordersByPartMap.has(partId)
          ? Array.from(ordersByPartMap.get(partId).values()).sort(
              (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
            )
          : [];

        const offerIdsSet = new Set(supplyOffers.map((o) => String(o.id)));
        const orderIdsSet = new Set(linkedOrders.map((o) => String(o.id)));

        const warrantyClaims = [];
        const seenClaimIds = new Set();
        for (const ord of linkedOrders) {
          uniqueLinkedOrderIds.add(Number(ord.id));
          for (const claim of ord.warranty_claims || []) {
            if (!seenClaimIds.has(Number(claim.id))) {
              seenClaimIds.add(Number(claim.id));
              warrantyClaims.push(claim);
              if (['abierto', 'en_revision'].includes(String(claim.status || '').toLowerCase())) {
                uniqueOpenClaimsIds.add(Number(claim.id));
              }
            }
          }
        }

        const relatedAuditLogs = redactedAuditLogs
          .filter((log) => {
            const entityIdStr = String(log.entity_id || '');
            if (log.entity_type === 'OemPart' && entityIdStr === String(partId)) return true;
            if (log.entity_type === 'Order' && orderIdsSet.has(entityIdStr)) return true;
            if (log.entity_type === 'WorkshopInventory' && offerIdsSet.has(entityIdStr)) return true;
            return false;
          })
          .slice(0, 20);

        const isOemVerified = part.verification_level === 'verificado';
        const hasAnyValidEvidence = supplyOffers.some((o) => o.has_valid_evidence);
        const hasActiveApprovedWorkshop = supplyOffers.some(
          (o) =>
            o.workshop?.approval_status === WORKSHOP_APPROVAL_STATUSES.APROBADO &&
            o.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION
        );
        const hasLifecycleAudit = linkedOrders.length > 0 || relatedAuditLogs.length > 0;

        const traceabilityScorePct =
          (isOemVerified ? 30 : 0) +
          (hasAnyValidEvidence ? 30 : 0) +
          (hasActiveApprovedWorkshop ? 20 : 0) +
          (hasLifecycleAudit ? 20 : 0);

        if (isOemVerified) verifiedOemCount += 1;
        if (hasAnyValidEvidence) withEvidenceCount += 1;
        scoreSum += traceabilityScorePct;

        return {
          id: partId,
          oem_code: part.oem_code,
          superseded_by_code: part.superseded_by_code || null,
          successor_part: successorPart,
          name: part.name,
          system_name: part.system_name,
          verification_level: part.verification_level,
          reference_usd: roundCurrency(refUsd),
          reference_crc: refCrc,
          mesh_node_id: part.mesh_node_id || null,
          motorcycle: part.motorcycle
            ? {
                id: part.motorcycle.id,
                brand: part.motorcycle.brand,
                model: part.motorcycle.model,
                year: part.motorcycle.year,
                engine_cc: part.motorcycle.engine_cc ?? null,
              }
            : null,
          supply_offers: supplyOffers,
          orders: linkedOrders,
          warranty_claims: warrantyClaims,
          audit_logs: relatedAuditLogs,
          traceability_score_pct: traceabilityScorePct,
          traceability_breakdown: {
            oem_verified: isOemVerified ? 30 : 0,
            documentary_evidence: hasAnyValidEvidence ? 30 : 0,
            approved_workshop: hasActiveApprovedWorkshop ? 20 : 0,
            lifecycle_audit: hasLifecycleAudit ? 20 : 0,
          },
        };
      });

      const avgTraceabilityScorePct =
        items.length > 0 ? Math.round(scoreSum / items.length) : 0;

      return {
        read_only: true,
        available_systems: availableSystems,
        filters_applied: cleanFilters,
        summary: {
          total_traced_parts: items.length,
          verified_oem_count: verifiedOemCount,
          with_evidence_count: withEvidenceCount,
          total_linked_orders: uniqueLinkedOrderIds.size,
          open_warranty_claims: uniqueOpenClaimsIds.size,
          avg_traceability_score_pct: avgTraceabilityScorePct,
          exchange_rate_used: sellRate,
          exchange_rate_source: currentRate?.source || null,
          generated_at: generatedAt,
        },
        items,
      };
    },

    async exportPartsTraceabilityCsv(filters = {}) {
      const report = await this.getAutomatedPartsTraceabilityReport(filters);
      const generatedAt = report.summary?.generated_at || new Date().toISOString();
      const headers = [
        'part_id',
        'oem_code',
        'superseded_by_code',
        'successor_in_catalog',
        'part_name',
        'system_name',
        'verification_level',
        'motorcycle',
        'engine_cc',
        'mesh_node_id',
        'reference_usd',
        'reference_crc',
        'offers_count',
        'approved_workshops',
        'has_valid_evidence',
        'evidence_urls',
        'linked_orders_count',
        'order_codes',
        'milestones_count',
        'warranty_claims_count',
        'audit_events_count',
        'traceability_score_pct',
        'generated_at',
      ];

      const lines = [headers.join(',')];
      for (const item of report.items || []) {
        const motoLabel = item.motorcycle
          ? `${item.motorcycle.brand} ${item.motorcycle.model} ${item.motorcycle.year}`
          : '';
        const approvedWorkshops = (item.supply_offers || [])
          .filter((o) => o.workshop?.business_name)
          .map((o) => `${o.workshop.business_name} (${o.moderation_status})`)
          .join(' | ');
        const evidenceUrls = (item.supply_offers || [])
          .map((o) => o.evidence_url)
          .filter(Boolean)
          .join(' | ');
        const hasValidEv = (item.supply_offers || []).some((o) => o.has_valid_evidence);
        const orderCodes = (item.orders || []).map((o) => `${o.order_code} [${o.status}]`).join(' | ');
        const milestonesCount = (item.orders || []).reduce(
          (sum, o) => sum + (Array.isArray(o.milestones) ? o.milestones.length : 0),
          0
        );

        const rowCells = [
          escapeCsvCell(item.id),
          escapeCsvCell(item.oem_code),
          escapeCsvCell(item.superseded_by_code ?? ''),
          escapeCsvCell(item.successor_part ? `${item.successor_part.oem_code} - ${item.successor_part.name}` : ''),
          escapeCsvCell(item.name),
          escapeCsvCell(item.system_name),
          escapeCsvCell(item.verification_level),
          escapeCsvCell(motoLabel),
          escapeCsvCell(item.motorcycle?.engine_cc ?? ''),
          escapeCsvCell(item.mesh_node_id ?? ''),
          escapeCsvCell(item.reference_usd),
          escapeCsvCell(item.reference_crc),
          escapeCsvCell((item.supply_offers || []).length),
          escapeCsvCell(approvedWorkshops),
          escapeCsvCell(hasValidEv ? 'SI' : 'NO'),
          escapeCsvCell(evidenceUrls),
          escapeCsvCell((item.orders || []).length),
          escapeCsvCell(orderCodes),
          escapeCsvCell(milestonesCount),
          escapeCsvCell((item.warranty_claims || []).length),
          escapeCsvCell((item.audit_logs || []).length),
          escapeCsvCell(item.traceability_score_pct),
          escapeCsvCell(generatedAt),
        ];
        lines.push(rowCells.join(','));
      }

      return {
        filename: `apex-oem-cr-trazabilidad-${generatedAt.slice(0, 10)}.csv`,
        total_rows: (report.items || []).length,
        csvContent: `\uFEFF${lines.join('\r\n')}`,
      };
    },
  };
}

export const auditService = createAuditService();
export const getAuditLogs = (...args) => auditService.getAuditLogs(...args);
export const getSystemIntegritySnapshot = (...args) =>
  auditService.getSystemIntegritySnapshot(...args);
export const exportAuditLogsCsv = (...args) => auditService.exportAuditLogsCsv(...args);
export const getAutomatedPartsTraceabilityReport = (...args) =>
  auditService.getAutomatedPartsTraceabilityReport(...args);
export const exportPartsTraceabilityCsv = (...args) =>
  auditService.exportPartsTraceabilityCsv(...args);
