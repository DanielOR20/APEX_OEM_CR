import { Op } from 'sequelize';
import {
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  USER_ROLES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  AiExecutionLog,
  MotorcycleCatalog,
  MotorcycleMaintenancePlan,
  MotorHourReading,
  OemPart,
  Order,
  User,
  UserGarage,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';
import { wishlistService } from './wishlistService.js';
import { evaluateMaintenancePlansWear } from './motorHours/motorHoursValidationService.js';
import {
  calculateAirFreightUsd,
  calculateLocalDeliveryUsd,
  pricingService,
} from './pricingService.js';
import { retrieveAuthorizedChunksLive } from '../agents/ragKnowledgeBase.js';
import { llmClient } from '../agents/llmClient.js';
import { auditRepository } from '../repositories/auditRepository.js';

const CR_IVA_RATE = 0.13;
const DEFAULT_DUTY_RATE = 0.1;
const CUSTOMS_CLEARANCE_FEE_USD = 12.0;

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

const SYSTEM_TORQUE_SPECS = Object.freeze([
  {
    match: /culata|v[aá]lvula|leva|cilindro|pist[oó]n/i,
    assembly: 'Motor Superior (Culata y Cilindro)',
    torque_nm: 'Pernos de culata: 32–38 Nm en cruz · Bujía: 12–15 Nm · Tapa de válvulas: 10 Nm',
    notes: 'Aplicar aceite limpio en roscas de espárragos y verificar planeidad antes de torque final.',
  },
  {
    match: /cig[uü]e[nñ]al|biela|balanceador|carter|motor/i,
    assembly: 'Bloque Motor e Internos',
    torque_nm: 'Tuerca de volante/encendido: 55–65 Nm · Tornillos de cárter M6: 10–12 Nm',
    notes: 'Usar trabador de roscas medio en tornillos internos sujetos a vibración.',
  },
  {
    match: /embrague|transmisi[oó]n|caja|canasta/i,
    assembly: 'Embrague y Transmisión',
    torque_nm: 'Tuerca central de canasta: 70–80 Nm · Resortes de plato de presión: 8–10 Nm',
    notes: 'Remojar discos de fricción en aceite 10W-50/15W-50 durante 15 minutos previo al montaje.',
  },
  {
    match: /freno|disco|caliper|pastilla|pinza/i,
    assembly: 'Sistema de Frenos',
    torque_nm: 'Pernos de disco: 14–16 Nm (con Loctite 243) · Soporte de caliper: 25–28 Nm',
    notes: 'Desengrasar el disco con limpiador de frenos antes del primer rodaje.',
  },
  {
    match: /suspensi[oó]n|horquilla|tija|amortiguador|basculante/i,
    assembly: 'Suspensión y Dirección',
    torque_nm: 'Tija superior: 20–22 Nm · Tija inferior: 15–17 Nm · Bieleta trasera: 60–80 Nm',
    notes: 'No exceder par en tija inferior para evitar deformar botellas de horquilla.',
  },
  {
    match: /rueda|buje|radio|eje|arrastre|cadena|corona|pi[nñ][oó]n/i,
    assembly: 'Ruedas y Kit de Arrastre',
    torque_nm: 'Eje trasero: 80–90 Nm · Eje delantero: 45–55 Nm · Tuercas de corona: 32–35 Nm',
    notes: 'Ajustar holgura de cadena en rango de 35–45 mm en soporte off-road.',
  },
  {
    match: /escape|silenciador|colector|radiador|refrigeraci[oó]n/i,
    assembly: 'Escape y Refrigeración',
    torque_nm: 'Brida de múltiple: 18–20 Nm · Soportes de radiador y escape: 10–12 Nm',
    notes: 'Reemplazar O-rings y empaques térmicos en cada desmontaje.',
  },
  {
    match: /el[eé]ctric|estator|buj[ií]a|sensor|tps|cdi|ecu|arranque/i,
    assembly: 'Sistema Eléctrico y Sensores',
    torque_nm: 'Estator M5/M6: 8–10 Nm · Captador pickup: 6–8 Nm',
    notes: 'Verificar resistencia en ohmios y sellado hermético contra agua/barro enduro.',
  },
]);

const VALID_USER_ROLES = Object.freeze([
  USER_ROLES.COMPRADOR,
  USER_ROLES.COLABORADOR,
  USER_ROLES.ADMIN,
  USER_ROLES.AUDITOR,
]);

export const SPECIALIZED_AI_AGENTS = Object.freeze([
  {
    key: 'compatibility',
    agent_number: 1,
    name: 'Agente 1 — Compatibilidad y Garaje OEM',
    subtitle: 'Valida encaje contra UserGarage y OemPart con par de apriete y equivalentes',
    allowed_roles: VALID_USER_ROLES,
  },
  {
    key: 'customs_quote',
    agent_number: 2,
    name: 'Agente 2 — Cotizador y Logística Aduanal CR',
    subtitle: 'Consulta WorkshopInventory y BCCR para desglosar USD/CRC, IVA 13%, arancel y entrega',
    allowed_roles: VALID_USER_ROLES,
  },
  {
    key: 'motor_hours_diagnosis',
    agent_number: 3,
    name: 'Agente 3 — Diagnóstico de Horómetro y Mantenimiento',
    subtitle: 'Cruza MotorHourReading y MotorcycleMaintenancePlan para recomendar servicio y OEM',
    allowed_roles: VALID_USER_ROLES,
  },
  {
    key: 'complementary_recommendations',
    agent_number: 17,
    name: 'Recomendador de Deseos y Compra Complementaria',
    subtitle: 'Sugiere repuestos complementarios en MySQL según pedidos, deseos y garaje con descuento automático por cliente frecuente (3+ pedidos)',
    allowed_roles: VALID_USER_ROLES,
  },
]);

function toPlain(record) {
  return typeof record?.toJSON === 'function' ? record.toJSON() : { ...record };
}

function redactPii(text = '') {
  return String(text || '')
    .replace(BEARER_TOKEN_REGEX, 'Bearer [TOKEN_REDACTED]')
    .replace(EMAIL_PII_REGEX, '[EMAIL_REDACTED]')
    .replace(CR_PHONE_PII_REGEX, '[PHONE_REDACTED]')
    .slice(0, 1200);
}

function containsPromptInjection(value) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(raw));
}

export function resolveSystemTorqueSpecs(systemName = '', partName = '') {
  const combined = `${systemName} ${partName}`.trim();
  const matched = SYSTEM_TORQUE_SPECS.find((entry) => entry.match.test(combined));
  if (matched) {
    return {
      assembly: matched.assembly,
      torque_nm: matched.torque_nm,
      notes: matched.notes,
    };
  }
  return {
    assembly: systemName || 'Ensamble Mecánico Off-Road',
    torque_nm: 'Pernos M6: 10–12 Nm · Pernos M8: 22–25 Nm (consultar manual de servicio OEM)',
    notes: 'Limpiar roscas y verificar estado de arandelas o sellos O-ring antes del apriete.',
  };
}

function extractSearchTokens(rawText = '') {
  const clean = String(rawText || '').trim();
  const oemMatch = clean.match(/\b([A-Za-z0-9]{2,6}(?:-[A-Za-z0-9]{2,6}){1,3}|554\d{7,}|790\d{7,})\b/);
  const stop = new Set([
    'para', 'como', 'cual', 'cuales', 'tiene', 'tienen', 'calza', 'sirve', 'compatible',
    'cotizar', 'precio', 'cuesta', 'cuanto', 'moto', 'garaje', 'horas', 'aceite', 'pieza',
    'repuesto', 'esta', 'este', 'sobre', 'hola', 'necesito', 'quiero', 'saber', 'puede',
  ]);
  const words = clean
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w.toLowerCase()));

  return {
    oemCandidate: oemMatch ? oemMatch[1] : null,
    keywords: words.slice(0, 4),
  };
}

function detectAssistantIntent(messageText = '', explicitKey = '') {
  const key = String(explicitKey || '').trim().toLowerCase();
  if (
    ['compatibility', 'customs_quote', 'motor_hours_diagnosis', 'complementary_recommendations'].includes(
      key
    )
  ) {
    return key;
  }

  const lower = String(messageText || '').toLowerCase();
  if (
    /\b(recomienda|recomendaci|comprados\s+juntos|complement|descuento.*pedido|lista\s+de\s+deseos)\b/.test(
      lower
    )
  ) {
    return 'complementary_recommendations';
  }
  if (
    /\b(hor[oó]metro|horas|mantenimiento|intervalo|servicio|desgaste|aceite|cambiar ahora|toca cambio)\b/.test(
      lower
    )
  ) {
    return 'motor_hours_diagnosis';
  }
  if (
    /\b(cotiz|precio|cu[aá]nto|iva|arancel|aduan|bccr|d[oó]lar|col[oó]n|crc|usd|entrega|flete|env[ií]o|stock|taller)\b/.test(
      lower
    )
  ) {
    return 'customs_quote';
  }
  if (
    /\b(compatib|calza|le sirve|garaje|torque|apriete|equivalente|reemplazo|modelo)\b/.test(lower) ||
    /\b[A-Za-z0-9]{2,6}-[A-Za-z0-9]{2,6}/.test(messageText)
  ) {
    return 'compatibility';
  }
  if (/\b(orden|pedido|pedidos|rastreo|tracking|paquete|mi compra)\b/.test(lower)) {
    return 'orders_status';
  }
  return 'rag_or_general';
}

export function createAiAgentService({
  models = {
    UserGarage,
    MotorcycleCatalog,
    OemPart,
    WorkshopInventory,
    Workshop,
    Order,
    MotorHourReading,
    MotorcycleMaintenancePlan,
    AiExecutionLog,
    User,
  },
  rateService = exchangeRateService,
  pricingSvc = pricingService,
  wishlistSvc = wishlistService,
  ragRetriever = retrieveAuthorizedChunksLive,
  llmService = llmClient,
  auditRepo = auditRepository,
} = {}) {
  function extractCitationLabels(ragResult) {
    if (Array.isArray(ragResult?.citation_labels) && ragResult.citation_labels.length > 0) {
      return ragResult.citation_labels;
    }
    return (Array.isArray(ragResult?.citations) ? ragResult.citations : []).map((c) =>
      typeof c === 'string' ? c : `[Fuente: ${c?.title || 'Documento'} ${c?.version || 'v1.0'}]`
    );
  }

  async function persistPriorityAlertIfHigh({ decision, agentNumber, agentName, actorUser }) {
    const priority = String(decision?.prioridad || '').trim().toLowerCase();
    if (priority !== 'alta' && priority !== 'critica') {
      return { persisted: false, type: 'NO_ACTION_REQUIRED', alert_id: null };
    }
    if (typeof auditRepo?.logAction !== 'function') {
      return { persisted: false, type: 'PRIORITY_ALERT_SKIPPED', alert_id: null };
    }
    try {
      const alertRecord = await auditRepo.logAction({
        actor_id: actorUser?.id ?? null,
        actor_role: actorUser?.role ?? 'anonymous',
        action: 'AI_AGENT_PRIORITY_ALERT',
        entity_type: 'ai_agent_decision',
        entity_id: String(agentNumber || 0),
        details: {
          agent_number: Number(agentNumber || 0),
          agent_name: agentName || 'Agente Especializado APEX',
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
        alert_id: alertRecord?.id ?? null,
      };
    } catch {
      return { persisted: false, type: 'PRIORITY_ALERT_DEFERRED', alert_id: null };
    }
  }
  async function findCandidateOemPart({ oem_part_id, oem_code, query, motorcycle_id } = {}) {
    if (oem_part_id) {
      const byId = await models.OemPart.findByPk(Number(oem_part_id), {
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
      });
      if (byId) return toPlain(byId);
    }

    const { oemCandidate, keywords } = extractSearchTokens(`${oem_code || ''} ${query || ''}`);
    const codeTarget = String(oem_code || oemCandidate || '').trim();

    if (codeTarget) {
      const byCode = await models.OemPart.findOne({
        where: {
          oem_code: { [Op.like]: `%${codeTarget}%` },
          ...(motorcycle_id ? { motorcycle_id: Number(motorcycle_id) } : {}),
        },
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
      });
      if (byCode) return toPlain(byCode);
    }

    if (keywords.length > 0) {
      const likeClauses = keywords.flatMap((kw) => [
        { name: { [Op.like]: `%${kw}%` } },
        { system_name: { [Op.like]: `%${kw}%` } },
        { oem_code: { [Op.like]: `%${kw}%` } },
      ]);

      const byKeyword = await models.OemPart.findOne({
        where: {
          ...(motorcycle_id ? { motorcycle_id: Number(motorcycle_id) } : {}),
          [Op.or]: likeClauses,
        },
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
        order: [['id', 'ASC']],
      });
      if (byKeyword) return toPlain(byKeyword);
    }

    if (motorcycle_id) {
      const firstForBike = await models.OemPart.findOne({
        where: { motorcycle_id: Number(motorcycle_id) },
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
        order: [['id', 'ASC']],
      });
      if (firstForBike) return toPlain(firstForBike);
    }

    return null;
  }

  async function logSafeExecution({
    agentNumber,
    agentName,
    actorUser,
    rawInput,
    summary,
    sourcesCited,
    latencyMs,
    status = AI_EXECUTION_STATUSES.EXITOSO,
  }) {
    try {
      const created = await models.AiExecutionLog.create({
        agent_number: agentNumber,
        agent_name: String(agentName).slice(0, 120),
        user_id: actorUser?.id ?? null,
        user_role: actorUser?.role ?? 'comprador',
        sanitized_input: redactPii(
          typeof rawInput === 'string' ? rawInput : JSON.stringify(rawInput || {})
        ),
        output_summary: String(summary || '').slice(0, 2000),
        sources_cited: Array.isArray(sourcesCited) ? sourcesCited : [],
        latency_ms: Math.max(0, Math.round(latencyMs || 0)),
        status,
      });
      return toPlain(created);
    } catch {
      return null;
    }
  }

  async function runCompatibilityAndGarageAgent(actorUser, input = {}) {
    const startedAt = performance.now();
    const isPrivilegedActor =
      actorUser?.role === USER_ROLES.ADMIN || actorUser?.role === USER_ROLES.AUDITOR;
    const userId =
      isPrivilegedActor && input.user_id ? Number(input.user_id) : Number(actorUser?.id || 0);

    const garageRows =
      userId > 0
        ? await models.UserGarage.findAll({
            where: { user_id: userId },
            include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
            order: [['id', 'ASC']],
          })
        : [];
    const garageVehicles = garageRows.map((row) => {
      const g = toPlain(row);
      return {
        garage_id: g.id,
        motorcycle_id: g.motorcycle_id,
        nickname: g.nickname || null,
        total_engine_hours: Number(g.total_engine_hours || 0),
        brand: g.motorcycle?.brand || '',
        model: g.motorcycle?.model || '',
        year: g.motorcycle?.year || null,
        engine_cc: g.motorcycle?.engine_cc || null,
      };
    });

    const targetPart = await findCandidateOemPart({
      oem_part_id: input.oem_part_id || input.part_id,
      oem_code: input.oem_code,
      query: input.query || input.question || input.message,
      motorcycle_id: input.motorcycle_id,
    });

    if (!targetPart) {
      const fallbackParts = await models.OemPart.findAll({
        ...(input.motorcycle_id ? { where: { motorcycle_id: Number(input.motorcycle_id) } } : {}),
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
        limit: 5,
        order: [['id', 'ASC']],
      });
      const sampleList = fallbackParts.map(toPlain);

      return {
        agent_key: 'compatibility',
        agent_number: 1,
        agent_name: 'Agente 1 — Compatibilidad y Garaje OEM',
        engine: 'sequelize_orm_determinista',
        latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
        sources_cited: ['UserGarage (Sequelize)', 'OemPart (Sequelize)'],
        summary:
          garageVehicles.length > 0
            ? `Tienes ${garageVehicles.length} motocicleta(s) en tu garaje (${garageVehicles.map((v) => `${v.brand} ${v.model}`).join(', ')}), pero no especificaste un código OEM o pieza exacta coincidente en catálogo.`
            : 'Indica un código OEM (ej. 1C3-11311-21-00 o 55430038000) o nombre de pieza para validar compatibilidad contra tu garaje.',
        data: {
          verdict: 'pieza_no_encontrada',
          garage_vehicles: garageVehicles,
          sample_catalog_parts: sampleList.map((p) => ({
            id: p.id,
            oem_code: p.oem_code,
            name: p.name,
            system_name: p.system_name,
          })),
        },
      };
    }

    const explicitMotoId = input.motorcycle_id ? Number(input.motorcycle_id) : null;
    const matchedGarage = garageVehicles.filter(
      (v) => Number(v.motorcycle_id) === Number(targetPart.motorcycle_id)
    );
    const fitsGarage = matchedGarage.length > 0;
    const fitsSelected = explicitMotoId
      ? Number(targetPart.motorcycle_id) === explicitMotoId
      : fitsGarage;

    const torqueSpecs = resolveSystemTorqueSpecs(targetPart.system_name, targetPart.name);

    const primaryKeyword =
      String(targetPart.name || '')
        .split(/\s+/)
        .find((w) => w.length >= 4) || targetPart.system_name;

    const equivalentWhere = {
      id: { [Op.ne]: targetPart.id },
      [Op.or]: [
        ...(targetPart.superseded_by_code ? [{ oem_code: targetPart.superseded_by_code }] : []),
        { system_name: targetPart.system_name },
        ...(primaryKeyword ? [{ name: { [Op.like]: `%${primaryKeyword}%` } }] : []),
      ],
    };

    const equivalentRows = await models.OemPart.findAll({
      where: equivalentWhere,
      include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
      limit: 5,
      order: [['id', 'ASC']],
    });
    const equivalentParts = equivalentRows.map((raw) => {
      const ep = toPlain(raw);
      return {
        id: ep.id,
        oem_code: ep.oem_code,
        name: ep.name,
        system_name: ep.system_name,
        reference_usd: Number(ep.reference_usd || 0),
        motorcycle_label: ep.motorcycle
          ? `${ep.motorcycle.brand} ${ep.motorcycle.model} ${ep.motorcycle.year}`
          : null,
        relation:
          targetPart.superseded_by_code && ep.oem_code === targetPart.superseded_by_code
            ? 'Reemplazo directo OEM (Supersession)'
            : 'Equivalente mismo sistema mecánico',
      };
    });

    const targetBikeLabel = targetPart.motorcycle
      ? `${targetPart.motorcycle.brand} ${targetPart.motorcycle.model} (${targetPart.motorcycle.year})`
      : `Modelo ID ${targetPart.motorcycle_id}`;

    let verdict = 'compatible';
    let summary = '';
    if (garageVehicles.length === 0 && !explicitMotoId) {
      verdict = 'sin_motos_en_garaje';
      summary = `Pieza OEM ${targetPart.oem_code} (${targetPart.name}) para ${targetBikeLabel}. Aún no registras motos en tu Garaje para cruce automático. Par de montaje (${torqueSpecs.assembly}): ${torqueSpecs.torque_nm}.`;
    } else if (fitsSelected) {
      verdict = 'compatible';
      summary = `Compatible verificada: ${targetPart.oem_code} (${targetPart.name}) calza exactamente con ${targetBikeLabel}${matchedGarage[0]?.nickname ? ` ("${matchedGarage[0].nickname}")` : ''}. Torque de montaje (${torqueSpecs.assembly}): ${torqueSpecs.torque_nm}. Se identificaron ${equivalentParts.length} pieza(s) equivalente(s)/relacionada(s).`;
    } else {
      verdict = 'no_compatible';
      summary = `No compatible con tu selección: ${targetPart.oem_code} (${targetPart.name}) corresponde a ${targetBikeLabel}, distinto a las motos evaluadas de tu garaje (${garageVehicles.map((v) => `${v.brand} ${v.model}`).join(', ') || `ID ${explicitMotoId}`}). Torque referencia: ${torqueSpecs.torque_nm}.`;
    }

    return {
      agent_key: 'compatibility',
      agent_number: 1,
      agent_name: 'Agente 1 — Compatibilidad y Garaje OEM',
      engine: 'sequelize_orm_determinista',
      latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
      sources_cited: [
        'UserGarage (Sequelize)',
        'OemPart (Sequelize)',
        'MotorcycleCatalog (Sequelize)',
      ],
      summary,
      data: {
        verdict,
        part: {
          id: targetPart.id,
          oem_code: targetPart.oem_code,
          superseded_by_code: targetPart.superseded_by_code || null,
          name: targetPart.name,
          system_name: targetPart.system_name,
          motorcycle_id: targetPart.motorcycle_id,
          motorcycle_label: targetBikeLabel,
        },
        garage_vehicles: garageVehicles,
        matched_vehicles: matchedGarage,
        torque_specs: torqueSpecs,
        equivalent_parts: equivalentParts,
      },
    };
  }

  async function runCustomsAndBccrQuoteAgent(_actorUser, input = {}) {
    const startedAt = performance.now();

    const [part, exchangeRate] = await Promise.all([
      findCandidateOemPart({
        oem_part_id: input.oem_part_id || input.part_id,
        oem_code: input.oem_code,
        query: input.query || input.question || input.message,
        motorcycle_id: input.motorcycle_id,
      }),
      rateService.getCurrentRate(),
    ]);

    const sellRate = Number(exchangeRate?.sell_rate || 512.8);
    const deliveryZone = input.delivery_zone === 'nacional' ? 'nacional' : 'gam';
    const weightKg = Number(input.weight_kg) > 0 ? Number(input.weight_kg) : 1.5;

    let offers = [];
    if (part) {
      const rows = await models.WorkshopInventory.findAll({
        where: {
          oem_part_id: part.id,
          moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION,
          stock_qty: { [Op.gt]: 0 },
        },
        include: [
          {
            model: models.Workshop,
            as: 'workshop',
            attributes: ['id', 'business_name', 'province', 'canton', 'hacienda_verified'],
          },
        ],
        order: [['price_crc', 'ASC']],
      });
      offers = rows.map((raw) => {
        const o = toPlain(raw);
        return {
          inventory_id: o.id,
          workshop_id: o.workshop_id,
          workshop_name: o.workshop?.business_name || `Taller #${o.workshop_id}`,
          location: o.workshop ? `${o.workshop.canton}, ${o.workshop.province}` : 'Costa Rica',
          hacienda_verified: Boolean(o.workshop?.hacienda_verified),
          price_usd: roundCurrency(Number(o.price_usd || 0)),
          price_crc: roundCurrency(Number(o.price_crc || Number(o.price_usd || 0) * sellRate)),
          stock_qty: Number(o.stock_qty || 0),
          delivery_days: Number(o.delivery_days || 2),
          warranty_days: Number(o.warranty_days || 30),
        };
      });
    }

    const bestLocal = offers[0] || null;
    const baseUsd = Number(
      input.part_price_usd || bestLocal?.price_usd || part?.reference_usd || 95.0
    );

    const comparative = await pricingSvc.calculateComparativePricing({
      part_price_usd: baseUsd > 0 ? baseUsd : 95.0,
      ...(bestLocal?.price_crc ? { local_workshop_price_crc: bestLocal.price_crc } : {}),
      weight_kg: weightKg,
      delivery_zone: deliveryZone,
    });

    const freightUsd = calculateAirFreightUsd(weightKg);
    const cifUsd = roundCurrency(baseUsd + freightUsd);
    const dutyUsd = roundCurrency(cifUsd * DEFAULT_DUTY_RATE);
    const iva13Usd = roundCurrency((cifUsd + dutyUsd) * CR_IVA_RATE);
    const deliveryUsd = calculateLocalDeliveryUsd(deliveryZone);

    const customsBreakdown = {
      base_part_usd: roundCurrency(baseUsd),
      base_part_crc: roundCurrency(baseUsd * sellRate),
      air_freight_usd: freightUsd,
      cif_usd: cifUsd,
      import_duty_rate_pct: DEFAULT_DUTY_RATE * 100,
      import_duty_usd: dutyUsd,
      import_duty_crc: roundCurrency(dutyUsd * sellRate),
      iva_rate_pct: CR_IVA_RATE * 100,
      iva_13_usd: iva13Usd,
      iva_13_crc: roundCurrency(iva13Usd * sellRate),
      customs_clearance_usd: CUSTOMS_CLEARANCE_FEE_USD,
      local_delivery_usd: deliveryUsd,
      total_import_usd: comparative.modality_b.total_usd,
      total_import_crc: comparative.modality_b.total_crc,
    };

    const estimatedDeliveryCr = bestLocal
      ? `${bestLocal.delivery_days} día(s) hábil(es) en Costa Rica (${bestLocal.workshop_name} · ${bestLocal.location})`
      : deliveryZone === 'gam'
        ? '7 a 10 días hábiles puerta a puerta en GAM (importación con aduana CR)'
        : '9 a 12 días hábiles en resto del país (importación con aduana CR)';

    const partLabel = part ? `${part.name} (${part.oem_code})` : 'Pieza OEM consultada';
    const summary = bestLocal
      ? `Cotización real BCCR (Venta ₡${sellRate.toFixed(2)}): ${partLabel} disponible en ${bestLocal.workshop_name} (${bestLocal.location}) por $${bestLocal.price_usd} USD (₡${bestLocal.price_crc.toLocaleString('es-CR')}) con entrega en ${bestLocal.delivery_days} día(s). Opción importación integral: $${customsBreakdown.total_import_usd} USD / ₡${customsBreakdown.total_import_crc.toLocaleString('es-CR')} (incluye arancel 10% $${dutyUsd} USD e IVA 13% $${iva13Usd} USD).`
      : `Cotización aduanal CR con BCCR (Venta ₡${sellRate.toFixed(2)}) para ${partLabel}: Base $${baseUsd} USD + Flete $${freightUsd} USD (CIF $${cifUsd} USD) + Arancel 10% ($${dutyUsd} USD) + IVA 13% ($${iva13Usd} USD) + Trámite/Envío = $${customsBreakdown.total_import_usd} USD (₡${customsBreakdown.total_import_crc.toLocaleString('es-CR')}). Tiempo estimado en CR: ${estimatedDeliveryCr}.`;

    return {
      agent_key: 'customs_quote',
      agent_number: 2,
      agent_name: 'Agente 2 — Cotizador y Logística Aduanal CR',
      engine: 'sequelize_bccr_pricing_determinista',
      latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
      sources_cited: [
        'WorkshopInventory (aprobado_produccion)',
        'OemPart (Sequelize)',
        `BCCR (${exchangeRate?.source || 'Oficial'})`,
        'pricingService (IVA 13% + Arancel CR)',
      ],
      summary,
      data: {
        part: part
          ? { id: part.id, oem_code: part.oem_code, name: part.name, reference_usd: part.reference_usd }
          : null,
        exchange_rate: {
          sell_rate: sellRate,
          buy_rate: Number(exchangeRate?.buy_rate || sellRate - 6.5),
          source: exchangeRate?.source || 'BCCR',
          is_fallback: Boolean(exchangeRate?.is_fallback),
        },
        workshop_offers: offers,
        best_local_offer: bestLocal,
        customs_breakdown: customsBreakdown,
        comparative_pricing: comparative,
        estimated_delivery_cr: estimatedDeliveryCr,
      },
    };
  }

  async function runMotorHoursMaintenanceAgent(actorUser, input = {}) {
    const startedAt = performance.now();
    const userId = Number(actorUser?.id || input.user_id || 0);

    let garageEntry = null;
    if (userId > 0) {
      const garageRows = await models.UserGarage.findAll({
        where: {
          user_id: userId,
          ...(input.motorcycle_id ? { motorcycle_id: Number(input.motorcycle_id) } : {}),
        },
        include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
        order: [['id', 'ASC']],
      });
      garageEntry = garageRows[0] ? toPlain(garageRows[0]) : null;
    }

    const motorcycleId = Number(input.motorcycle_id || garageEntry?.motorcycle_id || 0);
    if (!motorcycleId) {
      return {
        agent_key: 'motor_hours_diagnosis',
        agent_number: 3,
        agent_name: 'Agente 3 — Diagnóstico de Horómetro y Mantenimiento',
        engine: 'sequelize_telemetry_determinista',
        latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
        sources_cited: ['UserGarage (Sequelize)', 'MotorHourReading', 'MotorcycleMaintenancePlan'],
        summary:
          'No tienes una motocicleta registrada en Mi Garaje ni seleccionaste un modelo. Registra tu moto para leer su horómetro y plan de mantenimiento OEM.',
        data: {
          motorcycle: null,
          current_hours: 0,
          urgent_services: [],
          upcoming_services: [],
          recommended_oem_parts: [],
        },
      };
    }

    const [bikeRow, readingRow, planRows] = await Promise.all([
      models.MotorcycleCatalog.findByPk(motorcycleId),
      userId > 0
        ? models.MotorHourReading.findOne({
            where: { user_id: userId, motorcycle_id: motorcycleId },
            order: [
              ['recorded_at', 'DESC'],
              ['id', 'DESC'],
            ],
          })
        : Promise.resolve(null),
      models.MotorcycleMaintenancePlan.findAll({
        where: {
          motorcycle_id: motorcycleId,
          is_active: true,
          ...(userId > 0 ? { [Op.or]: [{ user_id: null }, { user_id: userId }] } : {}),
        },
        order: [['interval_hours', 'ASC']],
      }),
    ]);

    const motorcycle = bikeRow ? toPlain(bikeRow) : garageEntry?.motorcycle || { id: motorcycleId };
    const latestReading = readingRow ? toPlain(readingRow) : null;
    const currentHours = Number(
      latestReading?.hours_recorded ?? garageEntry?.total_engine_hours ?? 0
    );

    const evaluated = evaluateMaintenancePlansWear(planRows, currentHours);
    const evaluatedItems = evaluated.plans || evaluated.items || [];
    const urgentServices = evaluatedItems.filter(
      (i) => i.alert_level === 'red' || i.alert_level === 'amber'
    );
    const upcomingServices = evaluatedItems.filter((i) => i.alert_level === 'green');

    const oemCodesFromPlans = Array.from(
      new Set(
        (urgentServices.length > 0 ? urgentServices : evaluatedItems)
          .flatMap((item) => item.recommended_oem_codes || [])
          .filter(Boolean)
      )
    );

    const consumablePartRows = await models.OemPart.findAll({
      where: {
        motorcycle_id: motorcycleId,
        [Op.or]: [
          ...(oemCodesFromPlans.length > 0 ? [{ oem_code: { [Op.in]: oemCodesFromPlans } }] : []),
          { name: { [Op.like]: '%filtro%' } },
          { name: { [Op.like]: '%pist%' } },
          { name: { [Op.like]: '%o-ring%' } },
          { name: { [Op.like]: '%empaque%' } },
          { name: { [Op.like]: '%aceite%' } },
          { name: { [Op.like]: '%buj%' } },
        ],
      },
      limit: 8,
      order: [['id', 'ASC']],
    });

    const recommendedOemParts = consumablePartRows.map((raw) => {
      const p = toPlain(raw);
      return {
        id: p.id,
        oem_code: p.oem_code,
        name: p.name,
        system_name: p.system_name,
        reference_usd: Number(p.reference_usd || 0),
      };
    });

    const bikeLabel = motorcycle.brand
      ? `${motorcycle.brand} ${motorcycle.model} ${motorcycle.year || ''}`.trim()
      : `Motocicleta #${motorcycleId}`;

    let summary = '';
    if (urgentServices.length > 0) {
      const urgentText = urgentServices
        .map(
          (s) =>
            `${s.task_title} (${s.progress_pct}% uso${s.overdue_hours > 0 ? `, vencido por ${s.overdue_hours} h` : `, quedan ${s.hours_remaining} h`})`
        )
        .join('; ');
      summary = `Diagnóstico de horómetro para ${bikeLabel}: ${currentHours} h registradas. Servicios requeridos ahora: ${urgentText}. Repuestos OEM recomendados en catálogo: ${
        recommendedOemParts.length > 0
          ? recommendedOemParts.map((p) => `${p.name} (${p.oem_code})`).join(', ')
          : 'filtros, O-rings, aceite y revisión de pistón según intervalo'
      }.`;
    } else if (evaluatedItems.length > 0) {
      const nextService = upcomingServices[0];
      summary = `Horómetro de ${bikeLabel} en ${currentHours} h dentro de rango normal. Próximo mantenimiento: ${nextService.task_title} cada ${nextService.interval_hours} h (restan ${nextService.hours_remaining} h).`;
    } else {
      summary = `Horómetro actual de ${bikeLabel}: ${currentHours} h. No hay intervalos configurados aún; recuerda verificar filtros de aceite/aire cada 10–15 h y pistón/O-rings cada 50–80 h según uso Enduro/MX.`;
    }

    return {
      agent_key: 'motor_hours_diagnosis',
      agent_number: 3,
      agent_name: 'Agente 3 — Diagnóstico de Horómetro y Mantenimiento',
      engine: 'sequelize_telemetry_determinista',
      latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
      sources_cited: [
        'MotorHourReading (Sequelize)',
        'MotorcycleMaintenancePlan (Sequelize)',
        'OemPart (Sequelize)',
      ],
      summary,
      data: {
        motorcycle: {
          id: motorcycle.id,
          brand: motorcycle.brand || '',
          model: motorcycle.model || '',
          year: motorcycle.year || null,
          label: bikeLabel,
        },
        current_hours: currentHours,
        latest_reading: latestReading
          ? {
              id: latestReading.id,
              hours_recorded: Number(latestReading.hours_recorded),
              capture_method: latestReading.capture_method,
              recorded_at: latestReading.recorded_at,
            }
          : null,
        urgent_services: urgentServices,
        upcoming_services: upcomingServices,
        all_intervals: evaluatedItems,
        recommended_oem_parts: recommendedOemParts,
      },
    };
  }

  async function runComplementaryRecommendationsAgent(actorUser, payload = {}) {
    const startedAt = performance.now();
    const isPrivilegedActor =
      actorUser?.role === USER_ROLES.ADMIN || actorUser?.role === USER_ROLES.AUDITOR;

    let targetUserId = null;
    if (actorUser?.role === USER_ROLES.COMPRADOR) {
      targetUserId = Number(actorUser?.id || 0);
    } else if (isPrivilegedActor && payload.user_id) {
      targetUserId = Number(payload.user_id);
    } else if (isPrivilegedActor) {
      if (models.User && typeof models.User.findOne === 'function') {
        const firstBuyer = await models.User.findOne({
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

    const recPayload = await wishlistSvc.getComplementaryRecommendations(targetUserId, {
      limit: Number(payload.limit || 6),
    });

    const summary = `Recomendador de Deseos y Compra Complementaria para usuario #${targetUserId}: ${recPayload.recommendations.length} repuesto(s) complementarios reales en MySQL (${recPayload.totalOrders} pedidos válidos). ${recPayload.progressMessage}`;

    return {
      agent_key: 'complementary_recommendations',
      agent_number: 17,
      agent_name: 'Recomendador de Deseos y Compra Complementaria',
      engine: 'sequelize_complementary_recommendations',
      latency_ms: Math.max(1, Math.round(performance.now() - startedAt)),
      sources_cited: recPayload.sources_cited || [],
      summary,
      data: recPayload,
    };
  }

  return {
    listSpecializedAgents() {
      return SPECIALIZED_AI_AGENTS;
    },

    runCompatibilityAndGarageAgent,
    runCustomsAndBccrQuoteAgent,
    runMotorHoursMaintenanceAgent,
    runComplementaryRecommendationsAgent,

    async executeSpecializedAgent(actorUser, payload = {}) {
      const startedAt = performance.now();
      const agentKey = String(payload.agent_key || '').trim();
      const matchedSpec = SPECIALIZED_AI_AGENTS.find((a) => a.key === agentKey);
      if (!matchedSpec) {
        throw new AppError(
          'agent_key inválido. Usa compatibility, customs_quote, motor_hours_diagnosis o complementary_recommendations.',
          400,
          'INVALID_SPECIALIZED_AGENT'
        );
      }
      if (!matchedSpec.allowed_roles.includes(actorUser?.role)) {
        throw new AppError(
          `Acceso denegado: tu rol (${actorUser?.role || 'sin_rol'}) no está autorizado para ejecutar este agente.`,
          403,
          'FORBIDDEN'
        );
      }

      if (containsPromptInjection(payload)) {
        await logSafeExecution({
          agentNumber: 1,
          agentName: `Agente Especializado (${agentKey})`,
          actorUser,
          rawInput: payload,
          summary: 'Solicitud bloqueada por política anti-inyección.',
          sourcesCited: [],
          latencyMs: performance.now() - startedAt,
          status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        });
        throw new AppError('Entrada bloqueada por política de seguridad.', 400, 'PROMPT_POLICY_BLOCKED');
      }

      const result =
        agentKey === 'compatibility'
          ? await runCompatibilityAndGarageAgent(actorUser, payload)
          : agentKey === 'customs_quote'
            ? await runCustomsAndBccrQuoteAgent(actorUser, payload)
            : agentKey === 'complementary_recommendations'
              ? await runComplementaryRecommendationsAgent(actorUser, payload)
              : await runMotorHoursMaintenanceAgent(actorUser, payload);

      const llmAnalyzeFn =
        typeof llmService.generateGroundedAgentAnalysis === 'function'
          ? llmService.generateGroundedAgentAnalysis.bind(llmService)
          : llmService.refineSummaryIfAvailable.bind(llmService);
      const synthesized =
        result.sources_cited?.length > 0
          ? await llmAnalyzeFn({
              agentNumber: result.agent_number,
              agentName: result.agent_name,
              layerName: 'Capa 1-2 · Agente Especializado APEX',
              userQuery: payload.query || payload.question || payload.oem_code || agentKey,
              structuredSystemData: result.data,
              deterministicSummary: result.summary,
              citations: result.sources_cited,
            })
          : { text: result.summary, provider: 'deterministic_local', decision: null };

      const groundedSummary = synthesized.text || result.summary;

      const [, actionApplied] = await Promise.all([
        logSafeExecution({
          agentNumber: result.agent_number,
          agentName: result.agent_name,
          actorUser,
          rawInput: payload,
          summary: groundedSummary,
          sourcesCited: result.sources_cited,
          latencyMs: result.latency_ms,
        }),
        persistPriorityAlertIfHigh({
          decision: synthesized.decision || null,
          agentNumber: result.agent_number,
          agentName: result.agent_name,
          actorUser,
        }),
      ]);

      return {
        ...result,
        summary: groundedSummary,
        decision: synthesized.decision || null,
        action_applied: actionApplied,
        execution_mode: 'razonamiento_llm_con_datos',
        engine: `${result.engine} (${synthesized.provider || env.ai.provider})`,
      };
    },

    async handleAssistantChat(actorUser, payload = {}) {
      const startedAt = performance.now();
      if (!VALID_USER_ROLES.includes(actorUser?.role)) {
        throw new AppError(
          `Acceso denegado: tu rol (${actorUser?.role || 'sin_rol'}) no tiene permisos para usar el Asistente APEX.`,
          403,
          'FORBIDDEN'
        );
      }
      const message = String(payload.message || payload.question || payload.query || '').trim();
      if (!message) {
        throw new AppError('Debes enviar un mensaje o consulta técnica.', 400, 'VALIDATION_ERROR');
      }

      if (containsPromptInjection(message)) {
        await logSafeExecution({
          agentNumber: 8,
          agentName: 'Asistente Técnico APEX',
          actorUser,
          rawInput: message,
          summary: 'Mensaje bloqueado por política anti-inyección.',
          sourcesCited: [],
          latencyMs: performance.now() - startedAt,
          status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        });
        throw new AppError('Entrada bloqueada por política de seguridad.', 400, 'PROMPT_POLICY_BLOCKED');
      }

      const userId = Number(actorUser?.id || 0);
      const [garageRows, orderRows] = await Promise.all([
        userId > 0
          ? models.UserGarage.findAll({
              where: { user_id: userId },
              include: [{ model: models.MotorcycleCatalog, as: 'motorcycle' }],
              order: [['id', 'ASC']],
            })
          : Promise.resolve([]),
        userId > 0
          ? models.Order.findAll({
              where: { buyer_id: userId },
              order: [['id', 'DESC']],
              limit: 8,
            })
          : Promise.resolve([]),
      ]);

      const garageBikes = garageRows.map((raw) => {
        const g = toPlain(raw);
        return {
          motorcycle_id: g.motorcycle_id,
          brand: g.motorcycle?.brand || '',
          model: g.motorcycle?.model || '',
          year: g.motorcycle?.year || null,
          total_engine_hours: Number(g.total_engine_hours || 0),
        };
      });

      const allOrders = orderRows.map(toPlain);
      const activeOrders = allOrders.filter(
        (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
      );

      const intent = detectAssistantIntent(message, payload.agent_key);
      let coreResult = null;

      if (intent === 'compatibility') {
        coreResult = await runCompatibilityAndGarageAgent(actorUser, {
          ...payload,
          query: message,
        });
      } else if (intent === 'customs_quote') {
        coreResult = await runCustomsAndBccrQuoteAgent(actorUser, {
          ...payload,
          query: message,
        });
      } else if (intent === 'motor_hours_diagnosis') {
        coreResult = await runMotorHoursMaintenanceAgent(actorUser, {
          ...payload,
          query: message,
        });
      } else if (intent === 'complementary_recommendations') {
        coreResult = await runComplementaryRecommendationsAgent(actorUser, payload);
      } else if (intent === 'orders_status') {
        const summary =
          allOrders.length === 0
            ? 'Aún no tienes pedidos registrados en tu cuenta. Puedes cotizar repuestos locales o de importación desde el Catálogo OEM.'
            : `Tienes ${activeOrders.length} orden(es) activa(s) y ${allOrders.length} pedido(s) totales. Más reciente: ${allOrders[0].order_code || `#${allOrders[0].id}`} en estado "${allOrders[0].status}" por ₡${Math.round(Number(allOrders[0].total_crc || 0)).toLocaleString('es-CR')}${allOrders[0].tracking_number ? ` (Tracking: ${allOrders[0].tracking_number})` : ''}.`;
        coreResult = {
          agent_key: 'orders_status',
          agent_number: 8,
          agent_name: 'Asistente Técnico APEX (Estado de Pedidos)',
          engine: 'sequelize_orders_live',
          summary,
          sources_cited: ['Order (Sequelize)', 'OrderTrackingEvent'],
          data: {
            active_orders: activeOrders.map((o) => ({
              id: o.id,
              order_code: o.order_code,
              status: o.status,
              tracking_number: o.tracking_number,
              total_crc: Number(o.total_crc || 0),
            })),
          },
        };
      } else {
        const rag = await ragRetriever(message, { topK: 3, minScore: 0.16 });
        if (rag.found) {
          const answerText = rag.chunks.map((c) => `${c.content} ${c.citation}`).join('\n\n');
          coreResult = {
            agent_key: 'normative_rag',
            agent_number: 8,
            agent_name: 'Asistente Técnico APEX',
            engine: 'rag_determinista',
            summary: answerText,
            sources_cited: extractCitationLabels(rag),
            data: {
              grounded: true,
              citations: Array.isArray(rag.citations) ? rag.citations : [],
              excerpts: rag.chunks,
            },
          };
        } else {
          const matchedPart = await findCandidateOemPart({
            query: message,
            motorcycle_id: payload.motorcycle_id || garageBikes[0]?.motorcycle_id,
          });
          if (matchedPart) {
            coreResult = await runCustomsAndBccrQuoteAgent(actorUser, {
              ...payload,
              oem_part_id: matchedPart.id,
              query: message,
            });
          } else {
            coreResult = {
              agent_key: 'assistant_context',
              agent_number: 8,
              agent_name: 'Asistente Técnico APEX',
              engine: 'sequelize_contexto_usuario',
              summary: `Contexto actual de tu cuenta: ${garageBikes.length} motocicleta(s) en garaje (${garageBikes.map((b) => `${b.brand} ${b.model}`).join(', ') || 'ninguna registrada'}) y ${activeOrders.length} orden(es) activa(s). Puedes consultarme por compatibilidad de un código OEM, cotización con IVA 13% y BCCR, o diagnóstico de horas de motor.`,
              sources_cited: ['UserGarage (Sequelize)', 'Order (Sequelize)'],
              data: { grounded: true },
            };
          }
        }
      }

      const llmAnalyzeFn =
        typeof llmService.generateGroundedAgentAnalysis === 'function'
          ? llmService.generateGroundedAgentAnalysis.bind(llmService)
          : llmService.refineSummaryIfAvailable.bind(llmService);
      const synthesized =
        coreResult.sources_cited?.length > 0
          ? await llmAnalyzeFn({
              agentNumber: coreResult.agent_number || 8,
              agentName: coreResult.agent_name,
              layerName: 'Capa 1-2 · Asistente Técnico APEX',
              userQuery: message,
              structuredSystemData: coreResult.data,
              deterministicSummary: coreResult.summary,
              citations: coreResult.sources_cited,
            })
          : { text: coreResult.summary, provider: 'deterministic_local', decision: null };

      const finalReply = synthesized.text || coreResult.summary;
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

      const [, actionApplied] = await Promise.all([
        logSafeExecution({
          agentNumber: coreResult.agent_number || 8,
          agentName: coreResult.agent_name || 'Asistente Técnico APEX',
          actorUser,
          rawInput: message,
          summary: finalReply,
          sourcesCited: coreResult.sources_cited,
          latencyMs,
        }),
        persistPriorityAlertIfHigh({
          decision: synthesized.decision || null,
          agentNumber: coreResult.agent_number || 8,
          agentName: coreResult.agent_name || 'Asistente Técnico APEX',
          actorUser,
        }),
      ]);

      return {
        reply: finalReply,
        summary: finalReply,
        decision: synthesized.decision || null,
        action_applied: actionApplied,
        execution_mode: 'razonamiento_llm_con_datos',
        agent_used: coreResult.agent_key,
        agent_name: coreResult.agent_name,
        engine: `${coreResult.engine} (${synthesized.provider || env.ai.provider})`,
        latency_ms: latencyMs,
        sources_cited: coreResult.sources_cited || [],
        user_context: {
          garage_count: garageBikes.length,
          active_orders_count: activeOrders.length,
          garage_bikes: garageBikes,
          active_orders: activeOrders.slice(0, 5).map((o) => ({
            id: o.id,
            order_code: o.order_code,
            status: o.status,
            tracking_number: o.tracking_number || null,
          })),
        },
        data: coreResult.data || null,
      };
    },
  };
}

export const aiAgentService = createAiAgentService();
export default aiAgentService;
