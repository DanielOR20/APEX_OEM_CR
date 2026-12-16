import { Op } from 'sequelize';
import {
  AI_EXECUTION_STATUSES,
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  USER_ROLES,
} from '../../config/constants.js';
import { env } from '../../config/env.js';
import { CrmLead, MotorcycleCatalog, User, UserGarage } from '../../models/index.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { aiRepository } from '../../repositories/aiRepository.js';
import { auditRepository } from '../../repositories/auditRepository.js';
import { catalogRepository } from '../../repositories/catalogRepository.js';
import { catalogService } from '../catalogService.js';
import { exchangeRateService, roundCurrency } from '../exchangeRateService.js';
import { pricingService } from '../pricingService.js';
import { wishlistService } from '../wishlistService.js';
import { getAgentDefinition, listAgentsForRole } from './agentRegistry.js';
import { retrieveAuthorizedChunksLive } from './ragKnowledgeBase.js';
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
const OEM_CODE_REGEX = /^[A-Za-z0-9.-]{5,30}$/;
const MAINTENANCE_PART_REGEX =
  /filtro|aceite|pist[oó]n|anillo|empaque|junta|buj[ií]a|cadena|pi[nñ][oó]n|corona|pastilla|disco|ret[eé]n|o-?ring|rodamiento|embrague|kit|horquilla|bomba|cable/i;
const IMMOBILIZING_PART_REGEX =
  /pist[oó]n|biela|cig[uü]e[nñ]al|culata|v[aá]lvula|cilindro|estator|cdi|embrague|freno|caliper|bomba|ret[eé]n|no\s*arranca|no\s*enciende|inmovil|fuga|distribuci[oó]n|inyector|tps/i;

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

function isValidEvidenceUrl(url) {
  const clean = String(url || '').trim();
  if (!clean) return false;
  return clean.startsWith('/uploads/') || /^https?:\/\/.+/i.test(clean);
}

function checkLogisticsCoherence(availabilityType, deliveryDays) {
  if (!availabilityType || deliveryDays === undefined || deliveryDays === null || deliveryDays === '') {
    return { coherent: true, reason: null };
  }
  const days = Number(deliveryDays);
  if (Number.isNaN(days) || days <= 0) {
    return { coherent: false, reason: 'dias_entrega_invalido_o_cero' };
  }
  if (availabilityType === AVAILABILITY_TYPES.INMEDIATO_CR && days > 5) {
    return { coherent: false, reason: 'inmediato_cr_supera_5_dias' };
  }
  if (availabilityType === AVAILABILITY_TYPES.IMPORTACION && days < 3) {
    return { coherent: false, reason: 'importacion_menor_a_3_dias' };
  }
  return { coherent: true, reason: null };
}

function computeMedian(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const sorted = [...values].map(Number).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return roundCurrency(sorted[mid]);
  return roundCurrency((sorted[mid - 1] + sorted[mid]) / 2);
}

async function resolveSupersededChain(catalogRepo, initialCode, maxDepth = 4) {
  const chain = [];
  const visited = new Set();
  let currentCode = String(initialCode || '').trim();
  let latestPart = null;

  while (currentCode && !visited.has(currentCode) && chain.length < maxDepth) {
    visited.add(currentCode);
    chain.push(currentCode);
    const lookup = await catalogRepo.searchParts({ oem_code: currentCode, limit: 1 });
    const found = lookup?.items?.[0] ? toPlain(lookup.items[0]) : null;
    if (!found) break;
    latestPart = found;
    currentCode = found.superseded_by_code ? String(found.superseded_by_code).trim() : '';
  }

  return {
    chain,
    latest_oem_code: chain[chain.length - 1] || null,
    latest_part: latestPart,
  };
}

function detectCriticality(partName, symptom, immobilizesFlag) {
  if (immobilizesFlag === true) return 'inmoviliza_moto';
  const combined = `${partName || ''} ${symptom || ''}`;
  return IMMOBILIZING_PART_REGEX.test(combined) ? 'inmoviliza_moto' : 'preventivo';
}

function detectRagEscalationSuggestion(questionText) {
  const text = String(questionText || '').toLowerCase();
  if (/reclamo|garant[ií]a|devoluci[oó]n|da[nñ]ad|defect|reembolso/.test(text)) {
    return {
      target_agent: 9,
      reason: 'Consulta relacionada con reclamo o cobertura de garantía OEM; derivar a Analista de Reclamos (#9).',
    };
  }
  if (/no\s*encuentro|no\s*aparece|cotizar\s*pieza|solicitud|no\s*publicad|importar/.test(text)) {
    return {
      target_agent: 5,
      reason: 'Posible repuesto faltante o no publicado en catálogo; derivar a Asistente de Solicitudes (#5).',
    };
  }
  return null;
}

function formatGarageVehicleSummary(entry) {
  const moto = entry?.motorcycle || {};
  return {
    garage_id: entry?.id ?? null,
    motorcycle_id: Number(entry?.motorcycle_id || moto?.id || 0) || null,
    brand: moto?.brand || null,
    model: moto?.model || null,
    year: moto?.year || null,
    nickname: entry?.nickname || null,
    total_engine_hours: entry?.total_engine_hours !== undefined ? Number(entry.total_engine_hours) : null,
  };
}

async function fetchLiveGarageAndCrmContext() {
  const [garageEntries, activeCrmLeads] = await Promise.all([
    UserGarage.findAll({
      where: { total_engine_hours: { [Op.gte]: 25 } },
      include: [
        { model: MotorcycleCatalog, as: 'motorcycle', attributes: ['id', 'brand', 'model', 'year'] },
        { model: User, as: 'user', attributes: ['id', 'full_name', 'phone'] },
      ],
      order: [['total_engine_hours', 'DESC']],
      limit: 20,
    }),
    CrmLead.findAll({
      where: { pipeline_stage: { [Op.ne]: 'cerrado_ganado' } },
      attributes: ['id', 'user_id', 'motorcycle_summary', 'pipeline_stage'],
    }),
  ]);
  return { garageEntries, activeCrmLeads };
}

export function createAgentOrchestrator({
  aiRepo = aiRepository,
  auditRepo = auditRepository,
  catalogRepo = catalogRepository,
  catalogSvc = catalogService,
  rateService = exchangeRateService,
  pricingSvc = pricingService,
  wishlistSvc = wishlistService,
  ragRetriever = retrieveAuthorizedChunksLive,
  llmService = llmClient,
  aiConfig = env.ai,
} = {}) {
  function extractCitationLabels(ragResult) {
    if (Array.isArray(ragResult?.citation_labels) && ragResult.citation_labels.length > 0) {
      return ragResult.citation_labels;
    }
    return (Array.isArray(ragResult?.citations) ? ragResult.citations : []).map((c) =>
      typeof c === 'string' ? c : `[Fuente: ${c?.title || 'Documento'} ${c?.version || 'v1.0'}]`
    );
  }

  async function persistPriorityAlertIfNeeded({ decision, agent, actorUser }) {
    const priority = String(decision?.prioridad || '').trim().toLowerCase();
    if (priority !== 'alta' && priority !== 'critica') {
      return { persisted: false, type: 'NO_ACTION_REQUIRED', alert_id: null };
    }
    if (typeof auditRepo?.logAction !== 'function') {
      return { persisted: false, type: 'PRIORITY_ALERT_SKIPPED', alert_id: null };
    }
    try {
      const created = await auditRepo.logAction({
        actor_id: actorUser?.id ?? null,
        actor_role: actorUser?.role ?? 'anonymous',
        action: 'AI_AGENT_PRIORITY_ALERT',
        entity_type: 'ai_agent_decision',
        entity_id: String(agent.agent_number),
        details: {
          agent_number: agent.agent_number,
          agent_name: agent.name,
          clasificacion: decision.clasificacion,
          prioridad: priority,
          recomendaciones_accionables: Array.isArray(decision.recomendaciones_accionables)
            ? decision.recomendaciones_accionables
            : [],
          confianza: decision.confianza ?? null,
        },
      });
      return {
        persisted: true,
        type: 'PRIORITY_ALERT_CREATED',
        alert_id: created?.id ?? null,
      };
    } catch {
      return { persisted: false, type: 'PRIORITY_ALERT_DEFERRED', alert_id: null };
    }
  }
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

        const candidates = [];
        for (const p of searchResult.items) {
          let chainInfo = { chain: [], latest_oem_code: null, latest_part: null };
          if (p.superseded_by_code) {
            chainInfo = await resolveSupersededChain(catalogRepo, p.superseded_by_code);
          }
          candidates.push({
            id: p.id,
            oem_code: p.oem_code,
            superseded_by_code: p.superseded_by_code || null,
            active_oem_code: chainInfo.latest_oem_code || p.oem_code,
            replacement_chain: chainInfo.chain,
            replacement_part: chainInfo.latest_part
              ? {
                  id: chainInfo.latest_part.id,
                  oem_code: chainInfo.latest_part.oem_code,
                  name: chainInfo.latest_part.name,
                }
              : null,
            name: p.name,
            system_name: p.system_name,
            verification_level: p.verification_level,
            reference_usd: p.reference_usd,
            reference_crc: p.reference_crc,
            approved_offers_count: p.approved_offers_count ?? 0,
            has_local_or_approved_offers: Number(p.approved_offers_count || 0) > 0,
          });
        }

        const withSuperseded = candidates.filter((c) => Boolean(c.superseded_by_code)).length;
        const withApprovedOffers = candidates.filter((c) => c.has_local_or_approved_offers).length;

        return {
          summary: `Se encontraron ${candidates.length} candidato(s) OEM en catálogo (${withApprovedOffers} con ofertas aprobadas en CR/importación y ${withSuperseded} con reemplazo técnico vigente).`,
          sources_cited: ['Catálogo Maestro OemPart', 'WorkshopInventory', 'BCCR Tipo de Cambio'],
          data: {
            candidates,
            total: searchResult.total,
            availability_summary: {
              total_candidates: candidates.length,
              with_approved_offers: withApprovedOffers,
              with_superseded_chain: withSuperseded,
              needs_custom_quote: candidates.length - withApprovedOffers,
            },
          },
        };
      }

      case 2: {
        const partId = input.oem_part_id;
        const rawPart = partId
          ? await catalogRepo.findOemPartById(partId)
          : (await catalogRepo.searchParts({ oem_code: input.oem_code, limit: 1 })).items[0];

        if (!rawPart) {
          return {
            summary: 'Evidencia insuficiente: no se encontró el repuesto OEM indicado para validar compatibilidad.',
            sources_cited: ['Catálogo Maestro OemPart'],
            data: {
              verdict: 'evidencia_insuficiente',
              evaluated_vehicles: [],
            },
          };
        }

        const part = toPlain(rawPart);
        const isPrivilegedActor =
          actorUser?.role === USER_ROLES.ADMIN || actorUser?.role === USER_ROLES.AUDITOR;
        const targetUserId =
          isPrivilegedActor && input.user_id ? Number(input.user_id) : Number(actorUser.id);
        const garageEntries = input.motorcycle_id
          ? [{ motorcycle_id: Number(input.motorcycle_id) }]
          : typeof aiRepo.getUserGarageWithVehicles === 'function'
            ? await aiRepo.getUserGarageWithVehicles(targetUserId)
            : [];

        if (!garageEntries || garageEntries.length === 0) {
          return {
            summary: 'Evidencia insuficiente: el usuario no tiene motocicletas registradas en su garaje ni especificó motorcycle_id.',
            sources_cited: ['UserGarage', 'Catálogo Maestro OemPart'],
            data: {
              verdict: 'evidencia_insuficiente',
              oem_part_id: part.id,
              oem_code: part.oem_code,
              evaluated_vehicles: [],
            },
          };
        }

        const evaluatedVehicles = garageEntries.map(formatGarageVehicleSummary);
        const exactMatch = garageEntries.find(
          (g) => Number(g.motorcycle_id) === Number(part.motorcycle_id)
        );

        let verdict = 'no_compatible';
        let matchedEntry = exactMatch || null;
        let replacementPart = null;

        if (exactMatch) {
          verdict = 'compatible_exacto';
        } else if (part.superseded_by_code) {
          const chain = await resolveSupersededChain(catalogRepo, part.superseded_by_code);
          if (chain.latest_part) {
            const replacementMatch = garageEntries.find(
              (g) => Number(g.motorcycle_id) === Number(chain.latest_part.motorcycle_id)
            );
            if (replacementMatch) {
              verdict = 'compatible_por_reemplazo_oem';
              matchedEntry = replacementMatch;
              replacementPart = {
                id: chain.latest_part.id,
                oem_code: chain.latest_part.oem_code,
                name: chain.latest_part.name,
                motorcycle_id: chain.latest_part.motorcycle_id,
              };
            }
          }
        }

        const matchedVehicleLabel = matchedEntry
          ? formatGarageVehicleSummary(matchedEntry)
          : evaluatedVehicles[0];
        const summaryByVerdict = {
          compatible_exacto: `Compatible exacto: la pieza ${part.oem_code} (${part.name}) calza directamente con el vehículo motorcycle_id=${matchedEntry?.motorcycle_id}.`,
          compatible_por_reemplazo_oem: `Compatible por reemplazo OEM: ${part.oem_code} fue sustituida por ${replacementPart?.oem_code} (${replacementPart?.name}), compatible con motorcycle_id=${matchedEntry?.motorcycle_id}.`,
          no_compatible: `No compatible: la pieza ${part.oem_code} pertenece a motorcycle_id=${part.motorcycle_id}, distinto al garaje evaluado.`,
        };

        return {
          summary: summaryByVerdict[verdict],
          sources_cited: ['UserGarage', 'Catálogo Maestro OemPart'],
          data: {
            verdict,
            oem_part_id: part.id,
            oem_code: part.oem_code,
            part_motorcycle_id: part.motorcycle_id,
            evaluated_vehicle: matchedVehicleLabel,
            evaluated_vehicles: evaluatedVehicles,
            replacement_part: replacementPart,
          },
        };
      }

      case 3: {
        const meshNodeId = input.mesh_node_id || '';
        const oemCode = input.oem_code || '';
        const search = await catalogRepo.searchParts({
          oem_code: oemCode || undefined,
          system_name: input.system_name || undefined,
          limit: 6,
        });
        const selectedPart =
          search.items.find((p) => p.mesh_node_id === meshNodeId) || search.items[0] || null;

        let crOffersCount = 0;
        let adjacentCrStockCount = 0;
        if (selectedPart && typeof catalogSvc.searchOemParts === 'function') {
          const enriched = await catalogSvc.searchOemParts({
            oem_code: selectedPart.oem_code,
            limit: 1,
          });
          crOffersCount = Number(enriched?.items?.[0]?.approved_offers_count || 0);
        }

        const adjacentParts = search.items
          .filter((p) => !selectedPart || p.id !== selectedPart.id)
          .map((p) => {
            const approvedCount = Number(p.approved_offers_count || 0);
            if (approvedCount > 0) adjacentCrStockCount += 1;
            return {
              id: p.id,
              oem_code: p.oem_code,
              name: p.name,
              mesh_node_id: p.mesh_node_id,
              approved_offers_count: approvedCount,
            };
          });

        const ragQuery = `${input.system_name || ''} ${meshNodeId} ${selectedPart?.name || ''} ${selectedPart?.oem_code || oemCode}`;
        const rag = await ragRetriever(ragQuery, { topK: 2, minScore: 0.18 });
        const ragLabels = extractCitationLabels(rag);

        return {
          summary: rag.found
            ? `${rag.chunks[0].content} Stock CR para nodo: ${crOffersCount} oferta(s). ${ragLabels.join(' ')}`
            : selectedPart
            ? `Nodo 3D ${meshNodeId || selectedPart.mesh_node_id} (${selectedPart.name} · ${selectedPart.oem_code}) con ${adjacentParts.length} pieza(s) adyacente(s) y ${crOffersCount} oferta(s) activas en CR.`
            : 'No hay ficha técnica o nodo 3D indexado para la selección actual.',
          sources_cited: rag.found
            ? [...ragLabels, 'Model3DAsset / OemPart', 'WorkshopInventory']
            : ['Model3DAsset / OemPart', 'WorkshopInventory'],
          data: {
            selected_part: selectedPart ? toPlain(selectedPart) : null,
            adjacent_parts: adjacentParts,
            rag_excerpts: rag.chunks,
            citations: Array.isArray(rag.citations) ? rag.citations : [],
            local_stock_summary: {
              selected_approved_offers: crOffersCount,
              adjacent_with_stock_count: adjacentCrStockCount,
            },
          },
        };
      }

      case 4: {
        const detail = await catalogSvc.getPartDetailAndOffers(input.part_id);
        const offers = detail.offers_summary?.all_offers_sorted || [];
        const sortedByPrice = [...offers].sort(
          (a, b) => Number(a.comparable_total_crc || 0) - Number(b.comparable_total_crc || 0)
        );
        const sortedBySpeed = [...offers].sort(
          (a, b) =>
            Number(a.delivery_days || 999) - Number(b.delivery_days || 999) ||
            Number(a.comparable_total_crc || 0) - Number(b.comparable_total_crc || 0)
        );

        const cheapestOffer = sortedByPrice[0] || null;
        const mostExpensiveOffer = sortedByPrice[sortedByPrice.length - 1] || null;
        const fastestOffer = sortedBySpeed[0] || null;
        const maxDays = Math.max(0, ...offers.map((o) => Number(o.delivery_days || 0)));

        let baselineImportPricing = null;
        if (Number(detail.part?.reference_usd || 0) > 0) {
          baselineImportPricing = await pricingSvc.calculateComparativePricing({
            part_price_usd: Number(detail.part.reference_usd),
            delivery_zone: input.delivery_zone || 'gam',
          });
        }

        const savingsCrc =
          offers.length >= 2 && cheapestOffer && mostExpensiveOffer
            ? roundCurrency(
                Number(mostExpensiveOffer.comparable_total_crc || 0) -
                  Number(cheapestOffer.comparable_total_crc || 0)
              )
            : cheapestOffer && baselineImportPricing
              ? Math.max(
                  0,
                  roundCurrency(
                    Number(baselineImportPricing.modality_b.total_crc || 0) -
                      Number(cheapestOffer.comparable_total_crc || 0)
                  )
                )
              : baselineImportPricing
                ? roundCurrency(
                    Number(baselineImportPricing.modality_b.total_crc || 0) -
                      Number(baselineImportPricing.modality_a.total_crc || 0)
                  )
                : 0;
        const daysSaved = fastestOffer ? Math.max(0, maxDays - Number(fastestOffer.delivery_days || 0)) : 0;

        const comparisonMatrix = {
          total_approved_offers: offers.length,
          cheapest_offer: cheapestOffer,
          fastest_offer: fastestOffer,
          savings_crc: savingsCrc,
          days_saved: daysSaved,
          baseline_pricing: baselineImportPricing,
        };

        return {
          summary: cheapestOffer
            ? `Comparativa completada para ${detail.part.name} (${detail.part.oem_code}): ${offers.length} oferta(s) aprobadas. Más económica: ₡${cheapestOffer.comparable_total_crc} (${cheapestOffer.channel_type}); ahorro potencial de ₡${savingsCrc} y hasta ${daysSaved} día(s) menos de espera.`
            : `La pieza ${detail.part.name} (${detail.part.oem_code}) aún no cuenta con ofertas aprobadas; referencia base estimada vía pricingService.`,
          sources_cited: ['WorkshopInventory (aprobado_produccion)', 'pricingService (determinista)', 'BCCR'],
          data: {
            ...detail,
            comparison_matrix: comparisonMatrix,
          },
        };
      }

      case 5: {
        const partName = String(input.part_name || 'Repuesto OEM solicitado').trim();
        const symptom = String(input.symptom || input.description || '').trim();
        const candidates = await catalogRepo.searchParts({
          q: `${partName} ${symptom}`.trim(),
          motorcycle_id: input.motorcycle_id || undefined,
          limit: 5,
        });
        const items = candidates.items || [];
        const topCandidate = items[0] || null;
        let replacementCode = topCandidate?.superseded_by_code || null;
        if (replacementCode) {
          const resolved = await resolveSupersededChain(catalogRepo, replacementCode);
          replacementCode = resolved.latest_oem_code || replacementCode;
        }

        const criticality = detectCriticality(partName, symptom, input.immobilizes_bike);
        const candidateCodes = items.map((c) => ({
          oem_code: c.oem_code,
          superseded_by_code: c.superseded_by_code || null,
          name: c.name,
        }));

        return {
          summary: topCandidate
            ? `Solicitud [${criticality}] estructurada para "${partName}". Código OEM candidato: ${topCandidate.oem_code}${replacementCode ? ` (reemplazo vigente: ${replacementCode})` : ''}.`
            : `Solicitud [${criticality}] estructurada para "${partName}" sin coincidencia previa en catálogo local; lista para cotización de talleres.`,
          sources_cited: ['Catálogo Maestro OemPart', 'PartRequest'],
          data: {
            candidate_codes: candidateCodes,
            criticality,
            structured_request: {
              motorcycle_id: input.motorcycle_id ?? null,
              part_name: partName,
              requested_oem_code: replacementCode || topCandidate?.oem_code || null,
              suggested_oem_code: topCandidate?.oem_code ?? null,
              replacement_oem_code: replacementCode,
              criticality,
              structured_description: symptom || `Búsqueda de repuesto OEM: ${partName}`,
              recommended_urgency:
                input.urgency || (criticality === 'inmoviliza_moto' ? 'inmediata' : 'normal'),
            },
          },
        };
      }

      case 6: {
        const motorcycleId = Number(input.motorcycle_id);
        if (!motorcycleId) {
          throw new AppError('Debes indicar motorcycle_id para armar el kit.', 400, 'VALIDATION_ERROR');
        }
        const partsResult = await catalogRepo.searchParts({ motorcycle_id: motorcycleId, limit: 30 });
        const pricedParts = (partsResult.items || []).filter((p) => Number(p.reference_usd) > 0);
        const wearParts = pricedParts.filter((p) =>
          MAINTENANCE_PART_REGEX.test(`${p.name || ''} ${p.system_name || ''}`)
        );
        const kitParts = wearParts.length > 0 ? wearParts : pricedParts;
        const usedFallbackCatalog = wearParts.length === 0 && pricedParts.length > 0;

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

        const localTotalCrc = kitPricing ? kitPricing.modality_a.total_crc : 0;
        const importTotalCrc = kitPricing ? kitPricing.modality_b.total_crc : 0;
        const estimatedSavingsCrc = kitPricing ? roundCurrency(importTotalCrc - localTotalCrc) : 0;

        return {
          summary: kitPricing
            ? `Kit ${usedFallbackCatalog ? 'vehicular' : 'de desgaste OEM'} armado con ${kitParts.length} pieza(s) ($${totalBaseUsd} USD). Local CR: ₡${localTotalCrc} vs. Importación: ₡${importTotalCrc} (ahorro local estimado: ₡${estimatedSavingsCrc}).`
            : `No se encontraron piezas con precio de referencia para motorcycle_id=${motorcycleId}.`,
          sources_cited: ['Catálogo Maestro OemPart', 'pricingService (determinista)'],
          data: {
            used_fallback_catalog: usedFallbackCatalog,
            local_total_crc: localTotalCrc,
            import_total_crc: importTotalCrc,
            estimated_savings_crc: estimatedSavingsCrc,
            kit_parts: kitParts.map((p) => ({
              id: p.id,
              oem_code: p.oem_code,
              name: p.name,
              system_name: p.system_name || null,
              reference_usd: Number(p.reference_usd),
            })),
            kit_pricing: kitPricing,
          },
        };
      }

      case 7: {
        const oemCode = String(input.oem_code || '').trim();
        const codeValid = OEM_CODE_REGEX.test(oemCode);
        const search = codeValid
          ? await catalogRepo.searchParts({ oem_code: oemCode, limit: 1 })
          : { items: [] };
        const matched = search.items[0] || null;
        const evidenceValid = isValidEvidenceUrl(input.evidence_url);
        const logisticsCheck = checkLogisticsCoherence(input.availability_type, input.delivery_days);

        const inputPriceUsd = Number(input.price_usd || 0);
        const refUsd = Number(matched?.reference_usd || 0);
        const priceDeviationPct =
          refUsd > 0 && inputPriceUsd > 0
            ? Math.round(((Math.abs(inputPriceUsd - refUsd) / refUsd) * 100) * 100) / 100
            : 0;
        const priceOver40 = refUsd > 0 && inputPriceUsd > 0 && priceDeviationPct > 40;

        const observations = [];
        if (!codeValid) {
          observations.push(
            'Formato de código OEM inválido (debe tener entre 5 y 30 caracteres alfanuméricos, puntos o guiones).'
          );
        }
        if (!evidenceValid) {
          observations.push('Debe adjuntar una evidence_url válida (/uploads/... o URL https://) antes de aprobar.');
        }
        if (priceOver40) {
          observations.push(
            `Desviación de tarifa ${priceDeviationPct}% (>40% respecto a reference_usd=$${refUsd}); riesgo de rechazo en moderación.`
          );
        }
        if (!logisticsCheck.coherent) {
          observations.push(`Incoherencia logística detectada (${logisticsCheck.reason}).`);
        }

        return {
          summary:
            observations.length === 0
              ? `Ficha técnica estandarizada y lista para moderación (${matched ? `coincide con ${matched.name}` : 'formato OEM válido'}).`
              : `Pre-validación del taller con ${observations.length} observación(es): ${observations.join(' ')}`,
          sources_cited: ['Estándar de Moderación WorkshopInventory', 'Catálogo Maestro OemPart'],
          data: {
            oem_code_valid: codeValid,
            evidence_valid: evidenceValid,
            price_deviation_pct: priceDeviationPct,
            price_warning_over_40pct: priceOver40,
            delivery_coherent: logisticsCheck.coherent,
            delivery_issue: logisticsCheck.reason,
            catalog_match: matched ? { id: matched.id, name: matched.name, reference_usd: matched.reference_usd } : null,
            ready_for_moderation: codeValid && !priceOver40 && logisticsCheck.coherent,
            observations,
          },
        };
      }

      case 8: {
        const question = String(input.question || input.query || '').trim();
        if (!question) {
          throw new AppError('Debes proporcionar una pregunta en question o query.', 400, 'VALIDATION_ERROR');
        }
        const rag = await ragRetriever(question, { topK: 3, minScore: 0.2 });
        const escalation = detectRagEscalationSuggestion(question);

        if (!rag.found) {
          return {
            summary:
              'No existe evidencia autorizada en la base de conocimiento técnico o de políticas de APEX OEM CR para responder esa consulta con certeza.',
            sources_cited: [],
            data: {
              grounded: false,
              evidence_score: 0,
              escalation_suggestion: escalation,
              answer:
                'Sin evidencia autorizada en la base de conocimiento verificada. Por favor consulta únicamente sobre políticas de garantía, privacidad Ley N.° 8968, logística o manuales técnicos disponibles.',
              excerpts: [],
            },
          };
        }

        const avgScore =
          Math.round(
            (rag.chunks.reduce((acc, c) => acc + Number(c.score || 0), 0) / rag.chunks.length) * 100
          ) / 100;
        const answerText = rag.chunks.map((c) => `${c.content} ${c.citation}`).join('\n\n');
        const ragLabels = extractCitationLabels(rag);

        return {
          summary: answerText,
          sources_cited: ragLabels,
          data: {
            grounded: true,
            evidence_score: avgScore,
            escalation_suggestion: escalation,
            answer: answerText,
            citations: Array.isArray(rag.citations) ? rag.citations : [],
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
        const warrantyWindowDays = Number(input.warranty_window_days || 30);

        const analyzed = claims.map((c) => {
          const claim = toPlain(c);
          const hasEvidence = isValidEvidenceUrl(claim.evidence_url);
          const descriptionLength = String(claim.description || '').trim().length;
          const detailedDesc = descriptionLength >= 20;

          const baseOrderDate = claim.order?.delivered_at || claim.order?.created_at || null;
          const claimDate = claim.created_at || new Date();
          const daysSinceOrder = baseOrderDate
            ? Math.max(
                0,
                Math.round(
                  (new Date(claimDate).getTime() - new Date(baseOrderDate).getTime()) /
                    (1000 * 60 * 60 * 24)
                )
              )
            : null;
          const withinWarrantyWindow = daysSinceOrder === null ? true : daysSinceOrder <= warrantyWindowDays;

          let suggestedAction = 'solicitar_evidencia_adicional';
          if (!withinWarrantyWindow) {
            suggestedAction = 'revision_fuera_de_ventana_garantia';
          } else if (hasEvidence && detailedDesc) {
            suggestedAction = 'revision_para_reposicion_o_reembolso';
          }

          return {
            claim_id: claim.id,
            order_id: claim.order_id,
            has_evidence: hasEvidence,
            description_length: descriptionLength,
            days_since_order: daysSinceOrder,
            warranty_window_days: warrantyWindowDays,
            within_warranty_window: withinWarrantyWindow,
            suggested_action: suggestedAction,
            auto_closed: false,
          };
        });

        return {
          summary: `Se analizaron ${analyzed.length} reclamo(s) abiertos evaluando evidencia, detalle y ventana de ${warrantyWindowDays} días conforme a [Fuente: Política de Garantía OEM v1.4]. Ningún caso se cierra automáticamente.`,
          sources_cited: ['[Fuente: Política de Garantía OEM v1.4]', 'WarrantyClaim', 'Order'],
          data: { analyzed_claims: analyzed, auto_closed: false },
        };
      }

      case 10: {
        const metrics = await aiRepo.getExecutiveMetricsSummary();
        const totalWorkshops = Number(metrics.approvedWorkshops || 0) + Number(metrics.pendingWorkshops || 0);
        const workshopApprovalRatePct =
          totalWorkshops > 0
            ? Math.round((Number(metrics.approvedWorkshops || 0) / totalWorkshops) * 1000) / 10
            : 0;
        const catalogCoveragePct =
          Number(metrics.totalVehicles || 0) > 0
            ? Math.min(
                100,
                Math.round((Number(metrics.totalParts || 0) / (Number(metrics.totalVehicles) * 8)) * 1000) /
                  10
              )
            : 0;

        const bottlenecks = [
          { key: 'moderacion_inventario', count: Number(metrics.pendingInventory || 0) },
          { key: 'aprobacion_talleres', count: Number(metrics.pendingWorkshops || 0) },
          { key: 'reclamos_garantia', count: Number(metrics.openClaims || 0) },
        ].sort((a, b) => b.count - a.count);
        const operationalBottleneck =
          bottlenecks[0]?.count > 0 ? bottlenecks[0].key : 'operacion_estable';

        return {
          summary: `Reporte ejecutivo: ${metrics.totalVehicles} vehículos, ${metrics.totalParts} piezas OEM (cobertura ${catalogCoveragePct}%), tasa aprobación talleres ${workshopApprovalRatePct}% y cuello de botella principal: ${operationalBottleneck}.`,
          sources_cited: ['MotorcycleCatalog', 'OemPart', 'Workshop', 'Order', 'WarrantyClaim'],
          data: {
            ...metrics,
            catalog_coverage_pct: catalogCoveragePct,
            workshop_approval_rate_pct: workshopApprovalRatePct,
            operational_bottleneck: operationalBottleneck,
          },
        };
      }

      case 11: {
        const [orders, rate] = await Promise.all([
          aiRepo.getOrdersForReconciliation(),
          rateService.getCurrentRate(),
        ]);
        const sellRate = Number(rate.sell_rate || 0);
        const platformCommissionRate = 0.08;

        const totals = orders.reduce(
          (acc, raw) => {
            const o = toPlain(raw);
            const partUsd = Number(o.part_price_usd || 0);
            const freightUsd = Number(o.freight_usd || 0);
            const customsUsd = Number(o.customs_usd || 0);
            const deliveryUsd = Number(o.delivery_usd || 0);
            const totalUsd = Number(o.total_usd || 0);
            const totalCrc = Number(o.total_crc || 0);
            const feeUsd = roundCurrency(partUsd * platformCommissionRate);

            acc.part_price_usd = roundCurrency(acc.part_price_usd + partUsd);
            acc.freight_usd = roundCurrency(acc.freight_usd + freightUsd);
            acc.customs_usd = roundCurrency(acc.customs_usd + customsUsd);
            acc.delivery_usd = roundCurrency(acc.delivery_usd + deliveryUsd);
            acc.total_usd = roundCurrency(acc.total_usd + totalUsd);
            acc.total_crc = roundCurrency(acc.total_crc + totalCrc);
            acc.estimated_platform_margin_usd = roundCurrency(
              acc.estimated_platform_margin_usd + feeUsd
            );
            acc.workshop_settlement_usd = roundCurrency(
              acc.workshop_settlement_usd + Math.max(0, partUsd - feeUsd)
            );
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
            estimated_platform_margin_usd: 0,
            workshop_settlement_usd: 0,
          }
        );

        totals.estimated_platform_margin_crc = roundCurrency(
          totals.estimated_platform_margin_usd * sellRate
        );
        totals.workshop_settlement_crc = roundCurrency(totals.workshop_settlement_usd * sellRate);
        totals.expected_crc_at_bccr = roundCurrency(totals.total_usd * sellRate);
        totals.bccr_variance_crc = roundCurrency(totals.total_crc - totals.expected_crc_at_bccr);

        return {
          summary: `Conciliación de ${totals.orders_count} orden(es): $${totals.total_usd} USD / ₡${totals.total_crc} CRC. Liquidación estimada a talleres: $${totals.workshop_settlement_usd} USD vs. margen plataforma $${totals.estimated_platform_margin_usd} USD (tasa BCCR ₡${sellRate}).`,
          sources_cited: ['Order', 'ExchangeRateLog (BCCR)'],
          data: { reconciliation: totals, exchange_rate: rate },
        };
      }

      case 12: {
        const snapshot = await aiRepo.getComplianceAuditSnapshot();
        const activePolicies = Number(snapshot.activePolicies || 0);
        const activeUsers = Number(snapshot.activeUsers || 0);
        const totalConsents = Number(snapshot.totalConsents || 0);
        const pendingDeletions = Number(snapshot.pendingDeletionRequests || 0);

        let score = 100;
        if (activePolicies < 4) score -= Math.min(40, (4 - activePolicies) * 15);
        if (pendingDeletions > 0) score -= Math.min(35, pendingDeletions * 10);
        const expectedConsents = activeUsers * Math.max(1, activePolicies);
        if (expectedConsents > 0 && totalConsents < expectedConsents) {
          const coverageRatio = totalConsents / expectedConsents;
          score -= Math.round((1 - coverageRatio) * 25);
        }
        const complianceScore = Math.max(0, Math.min(100, score));
        const compliant = activePolicies >= 4 && pendingDeletions === 0;

        return {
          summary: `Auditoría Ley N.° 8968 (puntaje ${complianceScore}/100): ${activePolicies} políticas activas, ${totalConsents} consentimientos, ${snapshot.anonymizedUsers} cuentas anonimizadas, ${pendingDeletions} bajas pendientes y ${snapshot.retainedDeletionRequests} retenidas legalmente.`,
          sources_cited: [
            '[Fuente: Política de Privacidad Ley N.° 8968 v2.1]',
            'UserConsent',
            'DataDeletionRequest',
          ],
          data: {
            ...snapshot,
            compliance_score: complianceScore,
            compliance_healthy: compliant,
          },
        };
      }

      case 13: {
        const items = Array.isArray(input.items)
          ? input.items
          : await aiRepo.getPendingModerationItems();

        const evaluations = items.map((raw) => {
          const item = toPlain(raw);
          const part = item.oemPart || {};
          const oemCode = String(part.oem_code || '').trim();
          const oemValid = OEM_CODE_REGEX.test(oemCode);
          const supersededBy = part.superseded_by_code || null;
          const obsoleteWarning = Boolean(supersededBy);
          const evidenceValid = isValidEvidenceUrl(item.evidence_url);
          const logisticsCheck = checkLogisticsCoherence(item.availability_type, item.delivery_days);

          const refUsd = Number(part.reference_usd || 0);
          const priceUsd = Number(item.price_usd || 0);
          const deviationPct =
            refUsd > 0 ? Math.round((Math.abs(priceUsd - refUsd) / refUsd) * 10000) / 100 : 0;
          const priceAnomalous = refUsd > 0 && deviationPct > 40;

          const flags = [];
          if (!oemValid) flags.push('codigo_oem_invalido');
          if (obsoleteWarning) flags.push(`oem_obsoleto_reemplazado_por_${supersededBy}`);
          if (!evidenceValid) flags.push('sin_evidencia_documental_valida');
          if (!logisticsCheck.coherent) flags.push(`incoherencia_logistica_${logisticsCheck.reason}`);
          if (priceAnomalous) flags.push(`desviacion_precio_${deviationPct}%_mayor_40%`);

          let riskLevel = 'bajo';
          let recommendation = 'recomendar_aprobar';
          if (!oemValid || !logisticsCheck.coherent || priceAnomalous) {
            riskLevel = 'alto';
            recommendation = 'observar_anomalia';
          } else if (obsoleteWarning || !evidenceValid) {
            riskLevel = 'medio';
            recommendation = 'requiere_revision_humana';
          }

          return {
            inventory_id: item.id,
            oem_code: oemCode || null,
            oem_valid: oemValid,
            superseded_by_code: supersededBy,
            obsolete_oem_warning: obsoleteWarning,
            has_evidence: Boolean(item.evidence_url),
            evidence_valid: evidenceValid,
            availability_type: item.availability_type || null,
            delivery_days: item.delivery_days ?? null,
            delivery_coherent: logisticsCheck.coherent,
            price_usd: priceUsd,
            reference_usd: refUsd || null,
            deviation_pct: deviationPct,
            price_anomalous: priceAnomalous,
            risk_level: riskLevel,
            recommendation,
            flags,
          };
        });

        const highRiskCount = evaluations.filter((e) => e.risk_level === 'alto').length;
        const obsoleteCount = evaluations.filter((e) => e.obsolete_oem_warning).length;
        return {
          summary: `Moderación OEM sobre ${evaluations.length} publicación(es) en pendiente_aprobacion: ${highRiskCount} riesgo(s) alto(s) y ${obsoleteCount} aviso(s) de reemplazo superseded_by_code.`,
          sources_cited: ['WorkshopInventory', 'OemPart'],
          data: {
            evaluated_count: evaluations.length,
            high_risk_count: highRiskCount,
            obsolete_oem_count: obsoleteCount,
            evaluations,
          },
        };
      }

      case 14: {
        const rawItems = Array.isArray(input.items)
          ? input.items
          : await aiRepo.getAllInventoryWithParts();
        const items = rawItems.map(toPlain);

        const pricesByPart = new Map();
        for (const item of items) {
          const partKey = item.oem_part_id || item.oemPart?.id || item.oemPart?.oem_code;
          const p = Number(item.price_usd || 0);
          if (partKey && p > 0) {
            if (!pricesByPart.has(partKey)) pricesByPart.set(partKey, []);
            pricesByPart.get(partKey).push(p);
          }
        }

        const partMedians = {};
        for (const [partKey, prices] of pricesByPart.entries()) {
          partMedians[partKey] = computeMedian(prices);
        }

        const anomalies = [];
        for (const item of items) {
          const partKey = item.oem_part_id || item.oemPart?.id || item.oemPart?.oem_code;
          const refUsd = Number(item.oemPart?.reference_usd || 0);
          const medianUsd = Number(partMedians[partKey] || 0);
          const priceUsd = Number(item.price_usd || 0);

          const signedVsRefPct =
            refUsd > 0 ? Math.round(((priceUsd - refUsd) / refUsd) * 10000) / 100 : null;
          const signedVsMedianPct =
            medianUsd > 0 ? Math.round(((priceUsd - medianUsd) / medianUsd) * 10000) / 100 : null;

          const primaryDeviationSigned =
            signedVsRefPct !== null && Math.abs(signedVsRefPct) > 40
              ? signedVsRefPct
              : signedVsMedianPct !== null && Math.abs(signedVsMedianPct) > 40
                ? signedVsMedianPct
                : null;

          if (primaryDeviationSigned !== null && priceUsd > 0) {
            const absDev = Math.round(Math.abs(primaryDeviationSigned) * 100) / 100;
            anomalies.push({
              inventory_id: item.id,
              workshop_id: item.workshop_id,
              oem_part_id: item.oem_part_id || null,
              oem_code: item.oemPart?.oem_code || null,
              price_usd: priceUsd,
              reference_usd: refUsd || null,
              workshop_median_usd: medianUsd || null,
              deviation_pct: absDev,
              deviation_vs_ref_pct: signedVsRefPct,
              deviation_vs_median_pct: signedVsMedianPct,
              direction: primaryDeviationSigned > 0 ? 'sobreprecio' : 'dumping_subvaloracion',
            });
          }
        }

        const overpricedCount = anomalies.filter((a) => a.direction === 'sobreprecio').length;
        const dumpingCount = anomalies.filter((a) => a.direction === 'dumping_subvaloracion').length;

        return {
          summary: `Análisis estadístico de precios (${items.length} oferta(s)): ${overpricedCount} sobreprecio(s) (>40%) y ${dumpingCount} alerta(s) dumping_subvaloracion (<-40%) vs. reference_usd y mediana entre talleres.`,
          sources_cited: ['WorkshopInventory', 'OemPart'],
          data: {
            analyzed_count: items.length,
            anomalies_count: anomalies.length,
            overpriced_count: overpricedCount,
            dumping_count: dumpingCount,
            part_medians: partMedians,
            anomalies,
          },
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

        let garageContext = { garageEntries: [], activeCrmLeads: [] };
        if (typeof aiRepo.getHighHourGarageEntries === 'function') {
          garageContext = await aiRepo.getHighHourGarageEntries();
        } else if (Array.isArray(input.garage_entries)) {
          garageContext = { garageEntries: input.garage_entries, activeCrmLeads: [] };
        } else if (aiRepo === aiRepository) {
          garageContext = await fetchLiveGarageAndCrmContext();
        }

        const activeLeadKeys = new Set(
          (garageContext.activeCrmLeads || []).map((l) => {
            const plain = toPlain(l);
            const motoKey = String(plain.motorcycle_summary || '').split('·')[0].trim().toLowerCase();
            return `${plain.user_id}::${motoKey}`;
          })
        );

        const garageOpportunities = (garageContext.garageEntries || [])
          .map(toPlain)
          .filter((g) => Number(g.total_engine_hours || 0) >= 25)
          .map((g) => {
            const hours = Math.round(Number(g.total_engine_hours || 0) * 10) / 10;
            const moto = g.motorcycle || {};
            const motoLabel = `${moto.brand || 'MX'} ${moto.model || 'Enduro'} (${moto.year || 'N/D'})`;
            const dedupKey = `${g.user_id}::${motoLabel.toLowerCase()}`;
            return {
              garage_id: g.id ?? null,
              user_id: g.user_id,
              rider_name: g.user?.full_name || 'Piloto CR',
              motorcycle_summary: `${motoLabel} · ${hours}h motor`,
              total_engine_hours: hours,
              recommended_kit:
                hours >= 40 ? 'Kit Top-End 40h (Pistón + Empaques OEM)' : 'Kit Cambio Aceite + Filtro 25h',
              crm_lead_exists: activeLeadKeys.has(dedupKey),
              target_pipeline_stage: 'postventa_horometro',
            };
          });

        return {
          summary: `Orquestador #15: ${alerts.length} alerta(s) de stock local/rebaja OEM y ${garageOpportunities.length} oportunidad(es) preventivas de horómetro UserGarage -> CRM.`,
          sources_cited: ['WorkshopInventory (aprobado_produccion)', 'UserGarage', 'CrmLead'],
          data: {
            alerts_count: alerts.length,
            alerts,
            garage_alerts_count: garageOpportunities.length,
            garage_maintenance_opportunities: garageOpportunities,
          },
        };
      }

      case 16: {
        const localSlaHours = Number(input.local_sla_hours || 24);
        const importSlaHours = Number(input.import_sla_hours || 72);
        const nowMs = Date.now();
        const orders = await aiRepo.getInTransitOrdersWithEvents();
        const stalled = [];

        for (const raw of orders) {
          const order = toPlain(raw);
          const events = [...(order.trackingEvents || [])].sort(
            (a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime()
          );
          const latestEvent = events[0];
          const isImport = order.acquisition_mode === 'logistica_integral';
          const slaHours = input.stale_hours
            ? Number(input.stale_hours)
            : isImport
              ? importSlaHours
              : localSlaHours;

          const refDate = latestEvent?.event_date || order.updated_at || order.created_at;
          const ageHours = refDate
            ? Math.round(((nowMs - new Date(refDate).getTime()) / (1000 * 60 * 60)) * 10) / 10
            : slaHours + 1;

          if (ageHours >= slaHours) {
            const severity = ageHours >= slaHours * 1.5 ? 'critico_estancado' : 'riesgo_moderado';
            stalled.push({
              order_id: order.id,
              order_code: order.order_code,
              acquisition_mode: order.acquisition_mode || 'contacto_directo',
              sla_hours: slaHours,
              severity,
              status: order.status,
              hours_since_last_milestone: ageHours,
            });
          }
        }

        const criticalCount = stalled.filter((s) => s.severity === 'critico_estancado').length;
        const moderateCount = stalled.filter((s) => s.severity === 'riesgo_moderado').length;

        return {
          summary: `Monitor logístico SLA (${localSlaHours}h local / ${importSlaHours}h importación): ${orders.length} orden(es) en tránsito, ${moderateCount} en riesgo_moderado y ${criticalCount} en estado critico_estancado.`,
          sources_cited: ['Order', 'OrderTrackingEvent'],
          data: {
            in_transit_count: orders.length,
            stalled_count: stalled.length,
            moderate_risk_count: moderateCount,
            critical_stalled_count: criticalCount,
            sla_policy: {
              local_cr_hours: localSlaHours,
              importacion_hours: importSlaHours,
            },
            stalled,
          },
        };
      }

      case 17: {
        const isPrivilegedActor =
          actorUser?.role === USER_ROLES.ADMIN || actorUser?.role === USER_ROLES.AUDITOR;

        let targetUserId = null;
        if (actorUser?.role === USER_ROLES.COMPRADOR) {
          // Un comprador siempre consulta únicamente su propia cuenta (evita IDOR)
          targetUserId = Number(actorUser.id);
        } else if (isPrivilegedActor && input.user_id) {
          targetUserId = Number(input.user_id);
        } else if (isPrivilegedActor) {
          if (typeof aiRepo.findDemoBuyerUser === 'function') {
            const demoBuyer = await aiRepo.findDemoBuyerUser();
            targetUserId = Number(demoBuyer?.id || actorUser?.id || 0);
          } else if (aiRepo === aiRepository) {
            const firstBuyer = await User.findOne({
              where: { role: USER_ROLES.COMPRADOR },
              attributes: ['id'],
              order: [['id', 'ASC']],
            });
            targetUserId = Number(firstBuyer?.id || actorUser?.id || 0);
          } else {
            targetUserId = Number(actorUser?.id || 0);
          }
        } else {
          targetUserId = Number(actorUser?.id || 0);
        }

        const recommendationPayload = await wishlistSvc.getComplementaryRecommendations(targetUserId, {
          limit: Number(input.limit || 6),
        });

        const discountText = recommendationPayload.discountEligible
          ? `12% de descuento automático por cliente frecuente (3+ pedidos) desbloqueado por ${recommendationPayload.totalOrders} pedidos.`
          : `Lleva ${recommendationPayload.totalOrders}/3 pedidos (${recommendationPayload.ordersRemainingForDiscount} restante(s) para 12% OFF).`;

        return {
          summary: `Recomendador de Deseos y Compra Complementaria: ${recommendationPayload.recommendations.length} repuesto(s) complementario(s) en MySQL para usuario #${targetUserId}. ${discountText}`,
          sources_cited: recommendationPayload.sources_cited,
          data: recommendationPayload,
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
          `El agente #${rawAgentNumber} no existe en el registro oficial (1-17).`,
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
        const llmAnalyzeFn =
          typeof llmService.generateGroundedAgentAnalysis === 'function'
            ? llmService.generateGroundedAgentAnalysis.bind(llmService)
            : llmService.refineSummaryIfAvailable.bind(llmService);
        const synthesized =
          result.sources_cited.length > 0
            ? await llmAnalyzeFn({
                agentNumber: agent.agent_number,
                agentName: agent.name,
                layerName: agent.layer_name,
                userQuery:
                  input.question ||
                  input.query ||
                  input.oem_code ||
                  input.part_name ||
                  sanitizedInputString,
                structuredSystemData: result.data,
                deterministicSummary: result.summary,
                citations: result.sources_cited,
              })
            : { text: result.summary, provider: 'deterministic_local', decision: null };

        const finalSummary = synthesized.text || result.summary;
        const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

        const [executionLog, actionApplied] = await Promise.all([
          persistAuditLog({
            agent,
            actorUser,
            sanitizedInputString,
            summary: finalSummary,
            sourcesCited: result.sources_cited,
            latencyMs,
            status: AI_EXECUTION_STATUSES.EXITOSO,
          }),
          persistPriorityAlertIfNeeded({
            decision: synthesized.decision || null,
            agent,
            actorUser,
          }),
        ]);

        return {
          agent_number: agent.agent_number,
          agent_name: agent.name,
          visibility: agent.visibility,
          architecture_layer: agent.architecture_layer,
          layer_name: agent.layer_name,
          execution_mode: agent.execution_mode || agent.engine || 'razonamiento_llm_con_datos',
          engine: `${agent.engine} (${synthesized.provider || aiConfig.provider})`,
          latency_ms: latencyMs,
          status: AI_EXECUTION_STATUSES.EXITOSO,
          summary: finalSummary,
          decision: synthesized.decision || null,
          action_applied: actionApplied,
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

    async getMetrics(filters = {}) {
      const providerKey = String(aiConfig?.provider || 'openrouter').toLowerCase();
      let activeProvider = 'openrouter';
      let activeModelName = aiConfig?.openrouterModel || 'openai/gpt-4o-mini';

      if (providerKey === 'gemini' && aiConfig?.geminiApiKey) {
        activeProvider = 'gemini';
        activeModelName = aiConfig?.geminiModel || 'gemini-2.5-flash';
      } else if (providerKey === 'deepseek' && aiConfig?.deepseekApiKey) {
        activeProvider = 'deepseek';
        activeModelName = 'deepseek-chat';
      } else if (providerKey === 'openai' && aiConfig?.openaiApiKey) {
        activeProvider = 'openai';
        activeModelName = 'gpt-4o-mini';
      } else if (aiConfig?.geminiApiKey && !aiConfig?.openrouterApiKey) {
        activeProvider = 'gemini';
        activeModelName = aiConfig?.geminiModel || 'gemini-2.5-flash';
      } else if (aiConfig?.openrouterApiKey) {
        activeProvider = 'openrouter';
        activeModelName = aiConfig?.openrouterModel || 'openai/gpt-4o-mini';
      } else if (aiConfig?.geminiApiKey) {
        activeProvider = 'gemini';
        activeModelName = aiConfig?.geminiModel || 'gemini-2.5-flash';
      } else if (aiConfig?.deepseekApiKey) {
        activeProvider = 'deepseek';
        activeModelName = 'deepseek-chat';
      } else if (aiConfig?.openaiApiKey) {
        activeProvider = 'openai';
        activeModelName = 'gpt-4o-mini';
      } else {
        activeProvider = providerKey || 'openrouter';
      }

      let currentRate = null;
      if (typeof rateService?.getCurrentRate === 'function') {
        try {
          currentRate = await rateService.getCurrentRate();
        } catch {
          currentRate = null;
        }
      }

      const summary = await aiRepo.getAiMetricsSummary({
        ...filters,
        activeModelName,
        activeProvider,
        sellRate: currentRate?.sell_rate ?? null,
        rateSource: currentRate?.source ?? null,
        rateEffectiveDate: currentRate?.effective_date ?? null,
      });

      return {
        ...summary,
        runtime: {
          provider: aiConfig?.provider || 'openrouter',
          active_model: activeModelName,
          openrouter_configured: Boolean(aiConfig?.openrouterApiKey),
          openai_configured: Boolean(aiConfig?.openaiApiKey),
          deepseek_configured: Boolean(aiConfig?.deepseekApiKey),
        },
      };
    },
  };
}

export const agentOrchestrator = createAgentOrchestrator();
export default agentOrchestrator;
