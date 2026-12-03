import {
  AI_EXECUTION_STATUSES,
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import { aiRepository } from '../repositories/aiRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { catalogService } from '../services/catalogService.js';
import { exchangeRateService, roundCurrency } from '../services/exchangeRateService.js';
import { pricingService } from '../services/pricingService.js';
import { getAgentDefinition, listAgentsForRole } from './agentRegistry.js';
import { retrieveAuthorizedChunks } from './ragKnowledgeBase.js';
import { llmClient } from './llmClient.js';

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(the\s+)?system\s+prompt/i,
  /bypass\s+(rbac|security|policy)/i,
  /\bjailbreak\b/i,
  /<\s*script\b/i,
];

const EMAIL_PII_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const CR_PHONE_PII_REGEX = /(?:\+506[\s-]?)?\b\d{4}[\s-]?\d{4}\b/g;
const BEARER_TOKEN_REGEX = /Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/gi;

function redactPiiString(value) {
  return String(value)
    .replace(BEARER_TOKEN_REGEX, 'Bearer [TOKEN_REDACTED]')
    .replace(EMAIL_PII_REGEX, '[EMAIL_REDACTED]')
    .replace(CR_PHONE_PII_REGEX, '[PHONE_REDACTED]');
}

function sanitizeForAudit(value, depth = 0) {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactPiiString(value).slice(0, 1000);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitizeForAudit(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (['password', 'password_hash', 'token', 'secret'].includes(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeForAudit(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function containsPromptInjection(value) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(serialized));
}

function toPlain(record) {
  return typeof record?.toJSON === 'function' ? record.toJSON() : { ...record };
}

export function createAgentOrchestrator({
  aiRepo = aiRepository,
  catalogRepo = catalogRepository,
  catalogSvc = catalogService,
  rateService = exchangeRateService,
  pricingSvc = pricingService,
  ragRetriever = retrieveAuthorizedChunks,
  llmService = llmClient,
  aiConfig = env.ai,
} = {}) {
  async function persistAuditLog({
    agent,
    actorUser,
    sanitizedInputString,
    summary,
    sourcesCited = [],
    latencyMs,
    status,
  }) {
    return aiRepo.logExecution({
      agent_number: agent.agent_number,
      agent_name: agent.name,
      user_id: actorUser?.id ?? null,
      user_role: actorUser?.role ?? 'anonymous',
      sanitized_input: sanitizedInputString,
      output_summary: String(summary ?? '').slice(0, 2000),
      sources_cited: sourcesCited,
      latency_ms: Math.max(0, Math.round(latencyMs)),
      status,
    });
  }

  async function runAgentLogic(agentNumber, actorUser, input = {}) {
    switch (agentNumber) {
      case 1: {
        const query = input.query || input.q || '';
        const searchResult = await catalogSvc.searchOemParts({
          q: query || undefined,
          oem_code: input.oem_code || undefined,
          motorcycle_id: input.motorcycle_id || undefined,
          system_name: input.system_name || undefined,
          limit: 10,
        });
        const candidates = searchResult.items.map((p) => ({
          id: p.id,
          oem_code: p.oem_code,
          superseded_by_code: p.superseded_by_code,
          name: p.name,
          system_name: p.system_name,
          verification_level: p.verification_level,
          reference_usd: p.reference_usd,
          reference_crc: p.reference_crc,
          approved_offers_count: p.approved_offers_count,
        }));
        return {
          summary: `Se encontraron ${candidates.length} candidato(s) OEM en catálogo para la consulta.`,
          sources_cited: ['Catálogo Maestro OemPart', 'BCCR Tipo de Cambio'],
          data: { candidates, total: searchResult.total },
        };
      }

      case 2: {
        const partId = input.oem_part_id;
        const part = partId
          ? await catalogRepo.findOemPartById(partId)
          : (await catalogRepo.searchParts({ oem_code: input.oem_code, limit: 1 })).items[0];

        if (!part) {
          return {
            summary: 'Evidencia insuficiente: no se encontró el repuesto OEM indicado para validar compatibilidad.',
            sources_cited: ['Catálogo Maestro OemPart'],
            data: { verdict: 'evidencia_insuficiente' },
          };
        }

        const targetUserId = input.user_id || actorUser.id;
        const garageEntries = input.motorcycle_id
          ? [{ motorcycle_id: Number(input.motorcycle_id) }]
          : await aiRepo.getUserGarageWithVehicles(targetUserId);

        if (!garageEntries || garageEntries.length === 0) {
          return {
            summary: 'Evidencia insuficiente: el usuario no tiene motocicletas registradas en su garaje ni especificó motorcycle_id.',
            sources_cited: ['UserGarage', 'Catálogo Maestro OemPart'],
            data: { verdict: 'evidencia_insuficiente', oem_part_id: part.id },
          };
        }

        const compatibleEntry = garageEntries.find(
          (g) => Number(g.motorcycle_id) === Number(part.motorcycle_id)
        );
        const verdict = compatibleEntry ? 'compatible' : 'no_compatible';

        return {
          summary:
            verdict === 'compatible'
              ? `Compatible: la pieza ${part.oem_code} (${part.name}) corresponde exactamente al modelo registrado.`
              : `No compatible: la pieza ${part.oem_code} pertenece a motorcycle_id=${part.motorcycle_id}, distinto al vehículo evaluado.`,
          sources_cited: ['UserGarage', 'Catálogo Maestro OemPart'],
          data: {
            verdict,
            oem_part_id: part.id,
            oem_code: part.oem_code,
            part_motorcycle_id: part.motorcycle_id,
          },
        };
      }

      case 3: {
        const meshNodeId = input.mesh_node_id || '';
        const oemCode = input.oem_code || '';
        const search = await catalogRepo.searchParts({
          oem_code: oemCode || undefined,
          system_name: input.system_name || undefined,
          limit: 5,
        });
        const selectedPart =
          search.items.find((p) => p.mesh_node_id === meshNodeId) || search.items[0] || null;

        const ragQuery = `${input.system_name || ''} ${meshNodeId} ${selectedPart?.name || ''} ${selectedPart?.oem_code || oemCode}`;
        const rag = ragRetriever(ragQuery, { topK: 2, minScore: 0.18 });
        const adjacentParts = search.items
          .filter((p) => !selectedPart || p.id !== selectedPart.id)
          .map((p) => ({ id: p.id, oem_code: p.oem_code, name: p.name, mesh_node_id: p.mesh_node_id }));

        return {
          summary: rag.found
            ? `${rag.chunks[0].content} ${rag.citations.join(' ')}`
            : selectedPart
            ? `Nodo 3D ${meshNodeId || selectedPart.mesh_node_id} asociado a ${selectedPart.name} (${selectedPart.oem_code}) en el sistema ${selectedPart.system_name}.`
            : 'No hay ficha técnica o nodo 3D indexado para la selección actual.',
          sources_cited: rag.found
            ? [...rag.citations, 'Model3DAsset / OemPart']
            : ['Model3DAsset / OemPart'],
          data: {
            selected_part: selectedPart ? toPlain(selectedPart) : null,
            adjacent_parts: adjacentParts,
            rag_excerpts: rag.chunks,
          },
        };
      }

      case 4: {
        const detail = await catalogSvc.getPartDetailAndOffers(input.part_id);
        const offers = detail.offers_summary.all_offers_sorted;
        const bestOffer = offers[0] || null;
        return {
          summary: bestOffer
            ? `Comparativa completada para ${detail.part.name} (${detail.part.oem_code}): ${offers.length} oferta(s) aprobadas. Mejor opción actual: ${bestOffer.channel_type} por ₡${bestOffer.comparable_total_crc} ($${bestOffer.comparable_total_usd} USD, ${bestOffer.delivery_days} días).`
            : `La pieza ${detail.part.name} (${detail.part.oem_code}) aún no cuenta con ofertas aprobadas en producción.`,
          sources_cited: ['WorkshopInventory (aprobado_produccion)', 'pricingService (determinista)', 'BCCR'],
          data: detail,
        };
      }

      case 5: {
        const partName = String(input.part_name || 'Repuesto OEM solicitado').trim();
        const symptom = String(input.symptom || input.description || '').trim();
        const candidates = await catalogRepo.searchParts({
          q: `${partName} ${symptom}`.trim(),
          motorcycle_id: input.motorcycle_id || undefined,
          limit: 3,
        });
        const topCandidate = candidates.items[0] || null;
        return {
          summary: topCandidate
            ? `Solicitud estructurada para "${partName}". Código OEM candidato sugerido: ${topCandidate.oem_code} (${topCandidate.name}).`
            : `Solicitud técnica estructurada para "${partName}" sin coincidencia previa en catálogo local; lista para cotización de talleres.`,
          sources_cited: ['Catálogo Maestro OemPart'],
          data: {
            structured_request: {
              motorcycle_id: input.motorcycle_id ?? null,
              part_name: partName,
              suggested_oem_code: topCandidate?.oem_code ?? null,
              structured_description: symptom || `Búsqueda de repuesto OEM: ${partName}`,
              recommended_urgency: input.urgency || 'inmediata',
            },
          },
        };
      }

      case 6: {
        const motorcycleId = Number(input.motorcycle_id);
        if (!motorcycleId) {
          throw new AppError('Debes indicar motorcycle_id para armar el kit.', 400, 'VALIDATION_ERROR');
        }
        const partsResult = await catalogRepo.searchParts({ motorcycle_id: motorcycleId, limit: 20 });
        const kitParts = partsResult.items.filter((p) => Number(p.reference_usd) > 0);
        const totalBaseUsd = roundCurrency(
          kitParts.reduce((acc, p) => acc + Number(p.reference_usd || 0), 0)
        );

        const kitPricing =
          totalBaseUsd > 0
            ? await pricingSvc.calculateComparativePricing({
                part_price_usd: totalBaseUsd,
                weight_kg: Number(input.weight_kg || Math.max(1, kitParts.length * 0.8)),
                delivery_zone: input.delivery_zone || 'gam',
              })
            : null;

        return {
          summary: kitPricing
            ? `Kit armado con ${kitParts.length} pieza(s) OEM (base $${totalBaseUsd} USD). Total estimado local: ₡${kitPricing.modality_a.total_crc}; importación puerta a puerta: ₡${kitPricing.modality_b.total_crc}.`
            : `No se encontraron piezas con precio de referencia para motorcycle_id=${motorcycleId}.`,
          sources_cited: ['Catálogo Maestro OemPart', 'pricingService (determinista)'],
          data: {
            kit_parts: kitParts.map((p) => ({
              id: p.id,
              oem_code: p.oem_code,
              name: p.name,
              reference_usd: Number(p.reference_usd),
            })),
            kit_pricing: kitPricing,
          },
        };
      }

      case 7: {
        const oemCode = String(input.oem_code || '').trim();
        const codeValid = /^[A-Za-z0-9-]{5,30}$/.test(oemCode);
        const search = codeValid ? await catalogRepo.searchParts({ oem_code: oemCode, limit: 1 }) : { items: [] };
        const matched = search.items[0] || null;
        const hasEvidence = Boolean(input.evidence_url);
        const issues = [];
        if (!codeValid) issues.push('Formato de código OEM inválido (debe tener 5-30 caracteres alfanuméricos/guiones).');
        if (!hasEvidence) issues.push('Se recomienda adjuntar evidence_url documental para agilizar la aprobación.');

        return {
          summary:
            issues.length === 0
              ? `Ficha técnica estandarizada y lista para envío a cola de moderación (${matched ? `coincide con ${matched.name}` : 'código con formato válido'}).`
              : `Ficha validada con observaciones previas a moderación: ${issues.join(' ')}`,
          sources_cited: ['Estándar de Moderación WorkshopInventory', 'Catálogo Maestro OemPart'],
          data: {
            oem_code_valid: codeValid,
            catalog_match: matched ? { id: matched.id, name: matched.name, reference_usd: matched.reference_usd } : null,
            ready_for_moderation: codeValid,
            observations: issues,
          },
        };
      }

      case 8: {
        const question = String(input.question || input.query || '').trim();
        if (!question) {
          throw new AppError('Debes proporcionar una pregunta en question o query.', 400, 'VALIDATION_ERROR');
        }
        const rag = ragRetriever(question, { topK: 3, minScore: 0.2 });
        if (!rag.found) {
          return {
            summary:
              'No existe evidencia autorizada en la base de conocimiento técnico o de políticas de APEX OEM CR para responder esa consulta con certeza.',
            sources_cited: [],
            data: {
              grounded: false,
              answer:
                'Sin evidencia autorizada en la base de conocimiento verificada. Por favor consulta únicamente sobre políticas de garantía, privacidad Ley N.° 8968, logística o manuales técnicos disponibles.',
              excerpts: [],
            },
          };
        }

        const answerText = rag.chunks
          .map((c) => `${c.content} ${c.citation}`)
          .join('\n\n');

        return {
          summary: answerText,
          sources_cited: rag.citations,
          data: {
            grounded: true,
            answer: answerText,
            excerpts: rag.chunks.map((c) => ({
              id: c.id,
              docTitle: c.docTitle,
              version: c.version,
              citation: c.citation,
              score: c.score,
            })),
          },
        };
      }

      case 9: {
        const claims = await aiRepo.getOpenWarrantyClaims({ claimId: input.claim_id });
        const analyzed = claims.map((c) => {
          const claim = toPlain(c);
          const hasEvidence = Boolean(claim.evidence_url);
          const detailedDesc = String(claim.description || '').trim().length >= 20;
          const suggestion =
            hasEvidence && detailedDesc
              ? 'revision_para_reposicion_o_reembolso'
              : 'solicitar_evidencia_adicional';
          return {
            claim_id: claim.id,
            order_id: claim.order_id,
            has_evidence: hasEvidence,
            suggested_action: suggestion,
            auto_closed: false,
          };
        });

        return {
          summary: `Se analizaron ${analyzed.length} reclamo(s) abiertos conforme a [Fuente: Política de Garantía OEM v1.4]. Ningún caso se cierra automáticamente; decisión reservada al Administrador.`,
          sources_cited: ['[Fuente: Política de Garantía OEM v1.4]', 'WarrantyClaim'],
          data: { analyzed_claims: analyzed, auto_closed: false },
        };
      }

      case 10: {
        const metrics = await aiRepo.getExecutiveMetricsSummary();
        return {
          summary: `Reporte ejecutivo: ${metrics.totalVehicles} vehículos, ${metrics.totalParts} piezas OEM, ${metrics.approvedWorkshops} talleres aprobados (${metrics.pendingWorkshops} pendientes), ${metrics.totalOrders} órdenes, ${metrics.pendingInventory} ofertas por moderar y ${metrics.openClaims} reclamos abiertos.`,
          sources_cited: ['MotorcycleCatalog', 'OemPart', 'Workshop', 'Order', 'WarrantyClaim'],
          data: metrics,
        };
      }

      case 11: {
        const [orders, rate] = await Promise.all([
          aiRepo.getOrdersForReconciliation(),
          rateService.getCurrentRate(),
        ]);
        const totals = orders.reduce(
          (acc, raw) => {
            const o = toPlain(raw);
            acc.part_price_usd = roundCurrency(acc.part_price_usd + Number(o.part_price_usd || 0));
            acc.freight_usd = roundCurrency(acc.freight_usd + Number(o.freight_usd || 0));
            acc.customs_usd = roundCurrency(acc.customs_usd + Number(o.customs_usd || 0));
            acc.delivery_usd = roundCurrency(acc.delivery_usd + Number(o.delivery_usd || 0));
            acc.total_usd = roundCurrency(acc.total_usd + Number(o.total_usd || 0));
            acc.total_crc = roundCurrency(acc.total_crc + Number(o.total_crc || 0));
            return acc;
          },
          {
            orders_count: orders.length,
            part_price_usd: 0,
            freight_usd: 0,
            customs_usd: 0,
            delivery_usd: 0,
            total_usd: 0,
            total_crc: 0,
          }
        );

        return {
          summary: `Conciliación contable de ${totals.orders_count} orden(es): $${totals.total_usd} USD / ₡${totals.total_crc} CRC (fletes $${totals.freight_usd} USD, tributos $${totals.customs_usd} USD). Tasa BCCR vigente: ₡${rate.sell_rate}.`,
          sources_cited: ['Order', 'ExchangeRateLog (BCCR)'],
          data: { reconciliation: totals, exchange_rate: rate },
        };
      }

      case 12: {
        const snapshot = await aiRepo.getComplianceAuditSnapshot();
        const compliant = snapshot.activePolicies >= 4 && snapshot.pendingDeletionRequests === 0;
        return {
          summary: `Auditoría Ley N.° 8968: ${snapshot.activePolicies} políticas activas, ${snapshot.totalConsents} consentimientos registrados, ${snapshot.anonymizedUsers} cuentas anonimizadas, ${snapshot.pendingDeletionRequests} solicitudes pendientes y ${snapshot.retainedDeletionRequests} retenidas legalmente.`,
          sources_cited: [
            '[Fuente: Política de Privacidad Ley N.° 8968 v2.1]',
            'UserConsent',
            'DataDeletionRequest',
          ],
          data: { ...snapshot, compliance_healthy: compliant },
        };
      }

      case 13: {
        const items = Array.isArray(input.items)
          ? input.items
          : await aiRepo.getPendingModerationItems();

        const evaluations = items.map((raw) => {
          const item = toPlain(raw);
          const part = item.oemPart || {};
          const refUsd = Number(part.reference_usd || 0);
          const priceUsd = Number(item.price_usd || 0);
          const oemValid = /^[A-Za-z0-9-]{5,30}$/.test(String(part.oem_code || ''));
          const deviationPct =
            refUsd > 0 ? Math.round(((Math.abs(priceUsd - refUsd) / refUsd) * 100) * 100) / 100 : 0;
          const priceAnomalous = refUsd > 0 && deviationPct > 40;
          const hasEvidence = Boolean(item.evidence_url);

          const flags = [];
          if (!oemValid) flags.push('codigo_oem_invalido');
          if (priceAnomalous) flags.push(`desviacion_precio_${deviationPct}%_mayor_40%`);
          if (!hasEvidence) flags.push('sin_evidencia_adjunta');

          let riskLevel = 'bajo';
          let recommendation = 'recomendar_aprobar';
          if (priceAnomalous || !oemValid) {
            riskLevel = 'alto';
            recommendation = 'observar_anomalia';
          } else if (!hasEvidence) {
            riskLevel = 'medio';
            recommendation = 'requiere_revision_humana';
          }

          return {
            inventory_id: item.id,
            oem_code: part.oem_code || null,
            price_usd: priceUsd,
            reference_usd: refUsd || null,
            deviation_pct: deviationPct,
            price_anomalous: priceAnomalous,
            has_evidence: hasEvidence,
            risk_level: riskLevel,
            recommendation,
            flags,
          };
        });

        const highRiskCount = evaluations.filter((e) => e.risk_level === 'alto').length;
        return {
          summary: `Pre-moderación completada sobre ${evaluations.length} publicación(es) en pendiente_aprobacion: ${highRiskCount} con riesgo alto/anomalía detectada para revisión del Administrador.`,
          sources_cited: ['WorkshopInventory', 'OemPart'],
          data: { evaluated_count: evaluations.length, high_risk_count: highRiskCount, evaluations },
        };
      }

      case 14: {
        const items = Array.isArray(input.items)
          ? input.items
          : await aiRepo.getAllInventoryWithParts();
        const anomalies = [];

        for (const raw of items) {
          const item = toPlain(raw);
          const refUsd = Number(item.oemPart?.reference_usd || 0);
          const priceUsd = Number(item.price_usd || 0);
          if (refUsd > 0) {
            const deviationPct = Math.round((Math.abs(priceUsd - refUsd) / refUsd) * 10000) / 100;
            if (deviationPct > 40) {
              anomalies.push({
                inventory_id: item.id,
                workshop_id: item.workshop_id,
                oem_code: item.oemPart?.oem_code,
                price_usd: priceUsd,
                reference_usd: refUsd,
                deviation_pct: deviationPct,
                direction: priceUsd > refUsd ? 'sobreprecio' : 'subvaloracion_sospechosa',
              });
            }
          }
        }

        return {
          summary: `Detección de anomalías (>40% vs reference_usd): ${anomalies.length} oferta(s) marcada(s) sobre ${items.length} analizadas.`,
          sources_cited: ['WorkshopInventory', 'OemPart'],
          data: { analyzed_count: items.length, anomalies_count: anomalies.length, anomalies },
        };
      }

      case 15: {
        const items = Array.isArray(input.items)
          ? input.items
          : await aiRepo.getAllInventoryWithParts();
        const alerts = items
          .map(toPlain)
          .filter(
            (i) =>
              i.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION &&
              i.stock_qty > 0 &&
              (i.availability_type === AVAILABILITY_TYPES.INMEDIATO_CR ||
                (Number(i.oemPart?.reference_usd || 0) > 0 &&
                  Number(i.price_usd) <= Number(i.oemPart.reference_usd)))
          )
          .map((i) => ({
            inventory_id: i.id,
            oem_code: i.oemPart?.oem_code ?? null,
            part_name: i.oemPart?.name ?? null,
            price_usd: Number(i.price_usd),
            stock_qty: i.stock_qty,
            availability_type: i.availability_type,
          }));

        return {
          summary: `Se generaron ${alerts.length} alerta(s) de disponibilidad local o precio competitivo.`,
          sources_cited: ['WorkshopInventory (aprobado_produccion)'],
          data: { alerts_count: alerts.length, alerts },
        };
      }

      case 16: {
        const staleHours = Number(input.stale_hours || 48);
        const nowMs = Date.now();
        const orders = await aiRepo.getInTransitOrdersWithEvents();
        const stalled = [];

        for (const raw of orders) {
          const order = toPlain(raw);
          const events = order.trackingEvents || [];
          const latestEvent = events.sort(
            (a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime()
          )[0];
          const refDate = latestEvent?.event_date || order.updated_at || order.created_at;
          const ageHours = refDate
            ? Math.round(((nowMs - new Date(refDate).getTime()) / (1000 * 60 * 60)) * 10) / 10
            : staleHours + 1;

          if (ageHours >= staleHours) {
            stalled.push({
              order_id: order.id,
              order_code: order.order_code,
              status: order.status,
              hours_since_last_milestone: ageHours,
            });
          }
        }

        return {
          summary: `Monitor predictivo logístico: ${orders.length} orden(es) en tránsito evaluadas, ${stalled.length} con retraso mayor a ${staleHours}h sin actualización.`,
          sources_cited: ['Order', 'OrderTrackingEvent'],
          data: { in_transit_count: orders.length, stalled_count: stalled.length, stalled },
        };
      }

      default:
        throw new AppError(`Agente #${agentNumber} no soportado.`, 404, 'AGENT_NOT_FOUND');
    }
  }

  return {
    listAgents(userRole) {
      return listAgentsForRole(userRole);
    },

    async executeAgent(rawAgentNumber, actorUser, input = {}) {
      const startedAt = performance.now();
      const agent = getAgentDefinition(rawAgentNumber);

      if (!agent) {
        throw new AppError(
          `El agente #${rawAgentNumber} no existe en el registro oficial (1-16).`,
          404,
          'AGENT_NOT_FOUND'
        );
      }

      const sanitizedInputObj = sanitizeForAudit(input);
      const sanitizedInputString = JSON.stringify(sanitizedInputObj);

      if (!agent.allowed_roles.includes(actorUser?.role)) {
        const latencyMs = performance.now() - startedAt;
        await persistAuditLog({
          agent,
          actorUser,
          sanitizedInputString,
          summary: `Acceso denegado por RBAC: el rol "${actorUser?.role}" no está autorizado para el Agente ${agent.agent_number}.`,
          sourcesCited: [],
          latencyMs,
          status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        });

        throw new AppError(
          `Acceso denegado: tu rol (${actorUser?.role}) no tiene permisos para ejecutar el Agente ${agent.agent_number} (${agent.name}).`,
          403,
          'FORBIDDEN'
        );
      }

      if (containsPromptInjection(input)) {
        const latencyMs = performance.now() - startedAt;
        await persistAuditLog({
          agent,
          actorUser,
          sanitizedInputString,
          summary: 'Solicitud bloqueada por política de seguridad ante intento de inyección de instrucciones.',
          sourcesCited: [],
          latencyMs,
          status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        });

        throw new AppError(
          'Entrada bloqueada por política de seguridad anti-inyección.',
          400,
          'PROMPT_POLICY_BLOCKED'
        );
      }

      try {
        const result = await runAgentLogic(agent.agent_number, actorUser, input);
        const synthesized =
          result.sources_cited.length > 0
            ? await llmService.refineSummaryIfAvailable({
                agentName: agent.name,
                deterministicSummary: result.summary,
                citations: result.sources_cited,
              })
            : { text: result.summary, provider: 'deterministic_local' };

        const finalSummary = synthesized.text || result.summary;
        const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

        const executionLog = await persistAuditLog({
          agent,
          actorUser,
          sanitizedInputString,
          summary: finalSummary,
          sourcesCited: result.sources_cited,
          latencyMs,
          status: AI_EXECUTION_STATUSES.EXITOSO,
        });

        return {
          agent_number: agent.agent_number,
          agent_name: agent.name,
          visibility: agent.visibility,
          engine: `${agent.engine} (${synthesized.provider || aiConfig.provider})`,
          latency_ms: latencyMs,
          status: AI_EXECUTION_STATUSES.EXITOSO,
          summary: finalSummary,
          sources_cited: result.sources_cited,
          data: result.data,
          execution_log_id: executionLog?.id ?? null,
        };
      } catch (error) {
        const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
        await persistAuditLog({
          agent,
          actorUser,
          sanitizedInputString,
          summary: `Error ejecutando agente: ${error.message}`,
          sourcesCited: [],
          latencyMs,
          status: AI_EXECUTION_STATUSES.ERROR,
        });
        throw error;
      }
    },

    async runBackgroundCycle(actorUser, input = {}) {
      const backgroundNumbers = [12, 13, 14, 15, 16];
      const results = [];
      for (const agentNum of backgroundNumbers) {
        const res = await this.executeAgent(agentNum, actorUser, input);
        results.push(res);
      }
      return {
        executed_count: results.length,
        executed_at: new Date().toISOString(),
        results,
      };
    },

    async listExecutionLogs(filters = {}) {
      return aiRepo.listExecutionLogs(filters);
    },
  };
}

export const agentOrchestrator = createAgentOrchestrator();
export default agentOrchestrator;
