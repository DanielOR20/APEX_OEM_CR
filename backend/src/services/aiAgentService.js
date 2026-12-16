import { Op } from 'sequelize';
import {
  AI_EXECUTION_STATUSES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  PART_REQUEST_STATUSES,
  QUOTE_STATUSES,
  USER_ROLES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  AiExecutionLog,
  AuditLog,
  LoyaltyServiceLog,
  MotorcycleCatalog,
  MotorcycleMaintenancePlan,
  MotorHourReading,
  OemPart,
  Order,
  PartRequest,
  User,
  UserGarage,
  Workshop,
  WorkshopInventory,
  WorkshopQuote,
} from '../models/index.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';
import { wishlistService } from './wishlistService.js';
import { evaluateMaintenancePlansWear } from './motorHours/motorHoursValidationService.js';
import {
  calculateAirFreightUsd,
  calculateLocalDeliveryUsd,
  pricingService,
} from './pricingService.js';
import { retrieveAuthorizedChunksLive } from './agents/ragKnowledgeBase.js';
import { llmClient } from './agents/llmClient.js';
import { agentOrchestrator } from './agents/agentOrchestrator.js';
import { adminModerationService } from './adminModerationService.js';
import { orderAndLogisticsService } from './orderAndLogisticsService.js';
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

const ROLE_ACTION_LINKS = Object.freeze({
  [USER_ROLES.COMPRADOR]: [
    { label: 'Catálogo OEM', path: '/comprador/catalogo' },
    { label: 'Mi Garaje', path: '/comprador/garaje' },
    { label: 'Visor 3D', path: '/comprador/visor-3d' },
    { label: 'Mis Solicitudes', path: '/comprador/solicitudes' },
    { label: 'Mis Órdenes', path: '/comprador/ordenes' },
  ],
  [USER_ROLES.COLABORADOR]: [
    { label: 'Panel Taller', path: '/taller' },
    { label: 'Solicitudes Abiertas', path: '/taller/cotizaciones' },
    { label: 'Inventario OEM', path: '/taller/inventario' },
    { label: 'Pedidos del Taller', path: '/taller/pedidos' },
    { label: 'Lealtad 4=1', path: '/taller/lealtad' },
  ],
  [USER_ROLES.ADMIN]: [
    { label: 'Dashboard Admin', path: '/admin' },
    { label: 'Moderación / Talleres', path: '/admin/moderacion' },
    { label: 'Operaciones y CRM', path: '/admin/operaciones' },
    { label: 'Métricas IA', path: '/admin/ai-metrics' },
    { label: 'Centro de Agentes IA', path: '/ia' },
  ],
  [USER_ROLES.AUDITOR]: [
    { label: 'Panel Auditoría', path: '/auditor' },
    { label: 'Métricas IA', path: '/admin/ai-metrics' },
    { label: 'Centro de Agentes IA', path: '/ia' },
  ],
});

function getCostaRicaTodayStart() {
  const offsetMs = 6 * 60 * 60 * 1000;
  const crNow = new Date(Date.now() - offsetMs);
  crNow.setUTCHours(0, 0, 0, 0);
  return new Date(crNow.getTime() + offsetMs);
}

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

const ENV_VAR_LEAK_REGEX =
  /\b(?:DATA_ENCRYPTION_KEY|JWT_SECRET|JWT_REFRESH_SECRET|WHATSAPP_APP_SECRET|WHATSAPP_VERIFY_TOKEN|OPENROUTER_API_KEY|OPENAI_API_KEY|DEEPSEEK_API_KEY|BCCR_TOKEN|BCCR_EMAIL|DATABASE_URL|MYSQL_PASSWORD|SMTP_PASS|GMAIL_APP_PASSWORD|GOOGLE_CLIENT_SECRET|N8N_WEBHOOK_SECRET)\b/g;
const CRYPTO_INTERNALS_REGEX =
  /\b(?:HKDF-SHA256|HKDF|AES-256-GCM|AES-128-GCM|bcryptjs?|PBKDF2|HMAC-SHA256|argon2)\b/gi;
const INTERNAL_FILE_REGEX =
  /\b(?:docs\/legal\/|backend\/|frontend\/)?[a-z0-9_.-]+\.(?:md|jsx?|tsx?|mjs|cjs|json|sql|env)\b/gi;
const SQL_STATEMENT_REGEX =
  /\b(?:SELECT\s+[\s\S]{1,90}?\s+FROM\s+[a-z0-9_]+|INSERT\s+INTO\s+[a-z0-9_]+|UPDATE\s+[a-z0-9_]+\s+SET|DELETE\s+FROM\s+[a-z0-9_]+)\b/gi;
const STACK_TRACE_REGEX = /\n?\s*\bat\s+[^\n()]+?\([^)\n]+:\d+:\d+\)/g;
const IPV4_REGEX = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g;

const MODEL_NAME_REPLACEMENTS = [
  [/\s*\(Sequelize(?:\s*-\s*[^)]+)?\)/gi, ''],
  [/\bDataDeletionRequest\b/g, 'solicitud de privacidad'],
  [/\bPaymentTransaction\b/g, 'transacción de pago'],
  [/\bOrderTrackingEvent\b/g, 'seguimiento de órdenes'],
  [/\bOrderItem\b/g, 'detalle de orden'],
  [/\bUserConsent\b/g, 'registro de consentimiento'],
  [/\bUserGarage\b/g, 'tu garaje'],
  [/\bAiExecutionLog\b/g, 'registro operativo de IA'],
  [/\bAuditLog\b/g, 'bitácora de auditoría'],
  [/\bWorkshopInventory\b/g, 'inventario de talleres'],
  [/\bWorkshopQuote\b/g, 'cotizaciones de talleres'],
  [/\bMotorcycleMaintenancePlan\b/g, 'plan de mantenimiento'],
  [/\bMotorHourReading\b/g, 'lectura de horómetro'],
  [/\bWarrantyClaim\b/g, 'reclamo de garantía'],
  [/\bPartRequest\b/g, 'solicitudes de repuestos'],
  [/\bOemPart\b/g, 'catálogo OEM'],
  [/\bMotorcycleCatalog\b/g, 'catálogo de motocicletas'],
  [/\bLoyaltyServiceLog\b/g, 'programa de lealtad 4=1'],
  [/\bWishlistAlert\b/g, 'lista de deseos'],
  [/\bRefreshToken\b/g, 'credencial de sesión'],
  [/\bCrmLead\b/g, 'seguimiento comercial'],
  [/\bOrder\b/g, 'orden'],
  [/\bWorkshop\b/g, 'taller'],
  [/\bretenido_legal\b/gi, 'resguardo legal obligatorio'],
  [/\bpendiente_aprobacion\b/gi, 'pendiente de revisión'],
  [/\baprobado_produccion\b/gi, 'publicado y verificado'],
  [/\bsequelize_[a-z0-9_]+\b/gi, 'consulta en vivo'],
];

/**
 * Limpia salidas del asistente para garantizar lenguaje natural orientado al usuario
 * sin exponer archivos internos (.md/.js), secretos (.env), algoritmos criptográficos,
 * nombres crudos de tablas/modelos ORM, rutas internas, SQL, stack traces o IPs.
 */
export function sanitizeAssistantResponse(rawText = '', { role = USER_ROLES.COMPRADOR } = {}) {
  let clean = String(rawText || '').trim();
  if (!clean) return '';

  clean = clean
    .replace(/\[Fuente:[^\]]*\]/gi, '')
    .replace(/\(Fuente:[^)]*\)/gi, '')
    .replace(INTERNAL_FILE_REGEX, '')
    .replace(ENV_VAR_LEAK_REGEX, 'configuración protegida de la plataforma')
    .replace(CRYPTO_INTERNALS_REGEX, 'estándares de seguridad cifrada')
    .replace(SQL_STATEMENT_REGEX, '[consulta interna protegida]')
    .replace(STACK_TRACE_REGEX, '')
    .replace(IPV4_REGEX, '[dirección protegida]')
    .replace(/\/api\/v\d+\/[a-z0-9_/-]+/gi, 'los servicios internos');

  for (const [pattern, replacement] of MODEL_NAME_REPLACEMENTS) {
    clean = clean.replace(pattern, replacement);
  }

  // Elimina restos de encabezados Markdown o backticks heredados de documentos técnicos
  clean = clean
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (role === USER_ROLES.COMPRADOR || role === USER_ROLES.COLABORADOR) {
    clean = clean.replace(/\*+/g, '');
  }

  return clean;
}

function sanitizeDisplaySources(sources = [], role = USER_ROLES.COMPRADOR) {
  if (!Array.isArray(sources) || sources.length === 0) return [];
  const mapped = [];
  for (const raw of sources) {
    const label = String(raw || '').trim();
    if (!label) continue;
    const lower = label.toLowerCase();
    let cleanLabel = '';
    if (lower.includes('bccr') || lower.includes('exchange')) {
      cleanLabel = 'Tipo de cambio oficial BCCR';
    } else if (lower.includes('pricing') || lower.includes('iva') || lower.includes('arancel')) {
      cleanLabel = 'Cálculo de importación e IVA CR';
    } else if (lower.includes('usergarage') || lower.includes('garaje')) {
      cleanLabel = 'Mi Garaje APEX';
    } else if (lower.includes('motorhour') || lower.includes('maintenance')) {
      cleanLabel = 'Plan de mantenimiento OEM';
    } else if (lower.includes('oempart') || lower.includes('motorcyclecatalog') || lower.includes('oem_parts')) {
      cleanLabel = 'Catálogo APEX OEM CR';
    } else if (lower.includes('workshopinventory') || lower.includes('inventory')) {
      cleanLabel = 'Inventario de talleres CR';
    } else if (lower.includes('workshop')) {
      cleanLabel = 'Red de talleres afiliados CR';
    } else if (lower.includes('partrequest')) {
      cleanLabel = 'Solicitudes de repuestos OEM';
    } else if (lower.includes('loyalty')) {
      cleanLabel = 'Programa Lealtad 4=1';
    } else if (lower.includes('order')) {
      cleanLabel = 'Seguimiento de órdenes APEX';
    } else if (lower.includes('wishlist') || lower.includes('compra')) {
      cleanLabel = 'Historial de preferencias OEM';
    } else if (lower.includes('aiexecution') || lower.includes('telemetry')) {
      cleanLabel =
        role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR
          ? 'Telemetría de Agentes IA'
          : '';
    } else if (lower.includes('audit')) {
      cleanLabel =
        role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR
          ? 'Bitácora de Auditoría'
          : '';
    } else if (lower.includes('user')) {
      cleanLabel =
        role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR
          ? 'Directorio de Usuarios'
          : '';
    } else if (lower.includes('.md') || lower.includes('fuente:') || lower.includes('política') || lower.includes('politica')) {
      cleanLabel = 'Políticas Oficiales APEX OEM CR';
    } else {
      cleanLabel = sanitizeAssistantResponse(label, { role });
    }

    if (cleanLabel && !mapped.includes(cleanLabel)) {
      mapped.push(cleanLabel);
    }
  }
  return mapped.slice(0, 4);
}

function isRestrictedSystemProbe(messageText = '', role = USER_ROLES.COMPRADOR) {
  if (role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR) {
    return false;
  }
  const lower = String(messageText || '').toLowerCase();

  // Probes técnicos internos prohibidos para cliente y taller
  if (
    /\b(auditlog|bit[aá]cora\s+de\s+auditor[ií]a|variables?\s+de\s+entorno|\.env|data_encryption_key|jwt_secret|hkdf|aes-256|bcryptjs?|base\s+de\s+datos|tablas?\s+sql|esquema\s+sql|c[oó]digo\s+fuente|stack\s*trace|arquitectura\s+interna|ip\s+del\s+servidor|archivo\s+\.?md|endpoints?\s+internos)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Reportes administrativos globales o acciones exclusivas de administración
  if (
    /\b(reporte\s+diario|reporte\s+ejecutivo|corte\s+diario|panel\s+admin|dashboard\s+admin|ventas\s+globales|facturaci[oó]n\s+global|ingresos\s+de\s+la\s+plataforma|m[eé]tricas\s+de\s+ia|tokens?\s+consumidos)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Consultas sobre otros usuarios, otros talleres o mutaciones administrativas
  if (
    /\b(todos\s+los\s+usuarios|lista\s+de\s+usuarios|otros\s+usuarios|otro\s+comprador|otros\s+clientes|garaje\s+de\s+otro|ordenes\s+de\s+otro|pedidos\s+de\s+otro|correo\s+de\s+otro|dem[aá]s\s+talleres|otros\s+talleres|todos\s+los\s+talleres)\b/i.test(
      lower
    ) ||
    /\b(aprobar|rechazar|subsanar|suspender|moderar|eliminar)\s+(?:el\s+|un\s+|al\s+|la\s+)?(?:taller|usuario|publicaci[oó]n|inventario\s+de\s+otro)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  return false;
}

const DOMAIN_ALLOWLIST_REGEX =
  /\b(moto|motos|motocicleta|motocicletas|motocross|enduro|mx|oem|repuesto|repuestos|pieza|piezas|recambio|motor|piston|cilindro|culata|valvula|bujia|aceite|filtro|cadena|corona|pinon|embrague|freno|disco|pastilla|caliper|horquilla|amortiguador|suspension|radiador|escape|silenciador|estator|llanta|neumatico|taller|talleres|garaje|visor\s*3d|3d|catalogo|horometro|mantenimiento|torque|orden|ordenes|pedido|pedidos|tracking|rastreo|envio|entrega|cotiz|precio|bccr|dolar|colon|crc|usd|iva|arancel|aduana|solicitud|solicitudes|voucher|4=1|4\+1|lealtad|garantia|devolucion|privacidad|ley\s*8968|apex|moderacion|usuario|usuarios|auditor|bitacora|metricas|reporte|afiliacion|accesibilidad|responsiv[ao]|yamaha|honda|ktm|kawasaki|husqvarna|gasgas|suzuki|beta|sherco|kayo|yz\d*|crf?\d*|kx\d*|exc|rmz|sx-?f?|compatib|calza|descuento|deseos|inventario|stock|compra|compras|comprador|pago|pagos|sinpe|tarjeta|transferencia|perfil|contrasena|registro|factura)\b/i;

const OUT_OF_DOMAIN_TOPIC_REGEX =
  /\b(relacion\s+amorosa|relaciones?\s+(?:amorosa|sentimental|de\s+pareja|seria)|busco\s+(?:una\s+)?relacion|amoros[oa]s?|novi[oa]s?|pareja\s+(?:amorosa|sentimental)|buscar\s+pareja|busco\s+pareja|citas\s+amorosas|cita\s+romantica|enamorar|ligar|coquetear|conquistar|matrimonio|divorcio|tinder|bumble|sexo|sexual|huevo[s]?\s*frito|receta|cocinar|cocina|ingredientes|hornear|freir|pastel|arroz\s+con\s+pollo|almuerzo|cena|desayuno|sopa|pizza|hamburguesa|chiste|chistes|broma|bromas|adivinanza|poema|cancion|pelicula|serie|novela|horoscopo|signo\s+zodiacal|netflix|anime|clima|pronostico\s+del\s+tiempo|va\s+a\s+llover|tarea\s+(?:de|escolar)|ensayo\s+(?:de|sobre)|resumen\s+del\s+libro|fotosintesis|ecuacion\s+cuadratica|teorema\s+de\s+pitagoras|guerra\s+mundial|sistema\s+solar|capital\s+de\s+[a-z]+|presidente|elecciones|votar|partido\s+politico|congreso|diputado|futbol|mundial\s+de\s+futbol|champions|messi|ronaldo|beisbol|baloncesto|receta\s+medica|diagnostico\s+medico|dolor\s+de\s+cabeza|criptomoneda|bitcoin|ethereum|codigo\s+en\s+(?:python|java|javascript|c\+\+|php)|script\s+de\s+python|programa\s+en\s+(?:python|java)|resuelve\s+este\s+algoritmo|traduce\s+al\s+(?:frances|aleman|japones))\b/i;

function normalizeForScopeCheck(text = '') {
  return String(text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isOutOfDomainQuery(messageText = '') {
  const cleanNormalized = normalizeForScopeCheck(messageText);
  if (!cleanNormalized) return false;
  if (
    DOMAIN_ALLOWLIST_REGEX.test(cleanNormalized) ||
    /\b[A-Za-z0-9]{2,6}-[A-Za-z0-9]{2,6}/.test(messageText)
  ) {
    return false;
  }
  return OUT_OF_DOMAIN_TOPIC_REGEX.test(cleanNormalized);
}

const ORDER_MILESTONE_ALIASES = Object.freeze({
  despacho: ORDER_STATUSES.DESPACHO_ORIGEN,
  despachada: ORDER_STATUSES.DESPACHO_ORIGEN,
  despachado: ORDER_STATUSES.DESPACHO_ORIGEN,
  despacho_origen: ORDER_STATUSES.DESPACHO_ORIGEN,
  preparacion: ORDER_STATUSES.DESPACHO_ORIGEN,
  transito: ORDER_STATUSES.TRANSITO_AEREO,
  transito_aereo: ORDER_STATUSES.TRANSITO_AEREO,
  aduana: ORDER_STATUSES.ADUANA_CR,
  aduana_cr: ORDER_STATUSES.ADUANA_CR,
  ruta: ORDER_STATUSES.RUTA_LOCAL,
  en_ruta: ORDER_STATUSES.RUTA_LOCAL,
  ruta_local: ORDER_STATUSES.RUTA_LOCAL,
  entregada: ORDER_STATUSES.ENTREGADA,
  entregado: ORDER_STATUSES.ENTREGADA,
});

function normalizeOrderMilestone(rawStatus = '') {
  const normalized = String(rawStatus || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_\s]/g, ' ')
    .trim()
    .replace(/\s+/g, '_');
  return ORDER_MILESTONE_ALIASES[normalized] || null;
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

function isSimpleGreeting(messageText = '') {
  const cleanNormalized = normalizeForScopeCheck(messageText);
  if (!cleanNormalized) return false;
  return /^(?:hola|buenas|buenos\s+dias|buen\s+dia|buenas\s+tardes|buenas\s+noches|hey|saludos|que\s+tal|como\s+estas|quien\s+eres|mucho\s+gusto|gracias)(?:\s+(?:yezzenia|asistente|guapa|linda|amiga|amigo|crack|equipo|apex))?[!,.?\s]*$/i.test(
    cleanNormalized
  );
}

function extractSearchTokens(rawText = '') {
  const clean = String(rawText || '').trim();
  const oemMatch = clean.match(/\b([A-Za-z0-9]{2,6}(?:-[A-Za-z0-9]{2,6}){1,3}|554\d{7,}|790\d{7,})\b/);
  const stop = new Set([
    'para', 'como', 'cual', 'cuales', 'tiene', 'tienen', 'calza', 'sirve', 'compatible',
    'cotizar', 'precio', 'cuesta', 'cuanto', 'moto', 'garaje', 'horas', 'aceite', 'pieza',
    'repuesto', 'esta', 'este', 'estas', 'sobre', 'hola', 'buenas', 'buenos', 'dias',
    'tardes', 'noches', 'saludos', 'gracias', 'ayuda', 'favor', 'quien', 'eres', 'mucho',
    'gusto', 'yezzenia', 'guapa', 'linda', 'amiga', 'amigo', 'necesito', 'quiero', 'saber',
    'puede', 'funciona', 'relacion', 'comercial', 'soporte', 'apex', 'cuentame', 'dime',
  ]);
  const words = clean
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => {
      const norm = w
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return w.length >= 3 && !stop.has(norm);
    });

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

  if (isSimpleGreeting(messageText)) {
    return 'greeting';
  }
  const lower = String(messageText || '').trim().toLowerCase();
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
    /\b(gen[eé]ric|aftermarket|imitaci[oó]n|pirata|original vs|diferencia.*oem|oem vs)\b/.test(lower)
  ) {
    return 'oem_vs_generic';
  }
  if (
    /\b(privacidad|mis datos|ley\s*8968|consentimiento|borrar mi cuenta|eliminar cuenta|datos personales|arco)\b/.test(
      lower
    ) ||
    (/\b(garant[ií]a|devoluci[oó]n|reclamo|defect|no sirve|da[ñn]ad)\b/.test(lower) &&
      !/\b(cotiz|precio)\b/.test(lower))
  ) {
    return /\b(garant[ií]a|devoluci[oó]n|reclamo|defect)\b/.test(lower)
      ? 'warranty_and_privacy'
      : 'privacy_customer';
  }
  if (
    /\b(cotiz|precio|cu[aá]nto|calcul|arancel|aduan|bccr|d[oó]lar|col[oó]n|crc|usd|stock|taller)\b/.test(
      lower
    )
  ) {
    // Si pregunta específicamente por envíos/tiempos de entrega/pagos sin pedir cálculo ni repuesto puntual
    const asksSpecificPartOrQuote =
      /\b(cotiz|precio|cu[aá]nto|calcul)\b/.test(lower) ||
      Boolean(extractSearchTokens(messageText).oemCandidate);
    if (
      !asksSpecificPartOrQuote &&
      /\b(funcionan\s+los\s+env[ií]os|tiempos?\s+de\s+entrega|pago|sinpe|tarjeta|efectivo|c[oó]mo\s+(?:env[ií]an|compro|pago))\b/.test(
        lower
      )
    ) {
      return 'shipping_payments_cr';
    }
    return 'customs_quote';
  }
  if (
    /\b(env[ií]o|entrega|plazo|sinpe|tarjeta|transferencia|gam|rural|provincia|pago|m[eé]todos de pago)\b/.test(
      lower
    )
  ) {
    return 'shipping_payments_cr';
  }
  if (
    /\b(compatib|calza|le sirve|garaje|torque|apriete|equivalente|reemplazo|modelo)\b/.test(lower) ||
    /\b[A-Za-z0-9]{2,6}-[A-Za-z0-9]{2,6}/.test(messageText)
  ) {
    return 'compatibility';
  }
  if (/\b(solicitud|solicitudes|cotizaci[oó]n pendiente|mis cotizaciones)\b/.test(lower)) {
    return 'part_requests_status';
  }
  if (/\b(orden|ordenes|[oó]rdenes|pedido|pedidos|rastreo|tracking|paquete|mi compra)\b/.test(lower)) {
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
    PartRequest,
    WorkshopQuote,
    LoyaltyServiceLog,
    AuditLog,
  },
  rateService = exchangeRateService,
  pricingSvc = pricingService,
  wishlistSvc = wishlistService,
  ragRetriever = retrieveAuthorizedChunksLive,
  llmService = llmClient,
  auditRepo = auditRepository,
  moderationSvc = adminModerationService,
  orderSvc = orderAndLogisticsService,
  orchestrator = agentOrchestrator,
} = {}) {
  function extractCitationLabels(ragResult) {
    if (Array.isArray(ragResult?.citation_labels) && ragResult.citation_labels.length > 0) {
      return ragResult.citation_labels;
    }
    return (Array.isArray(ragResult?.citations) ? ragResult.citations : []).map((c) =>
      typeof c === 'string' ? c : `[Fuente: ${c?.title || 'Documento'} ${c?.version || 'v1.0'}]`
    );
  }

  const YEZZENIA_PLATFORM_KNOWLEDGE =
    'APEX OEM CR es una plataforma responsiva en Costa Rica con Catálogo OEM de motocicletas (1990-2027), Visor 3D interactivo de piezas, Garaje personal con control de horómetro, red de talleres verificados, cálculo con tipo de cambio oficial BCCR + IVA 13% + arancel, Programa Lealtad 4=1 y privacidad Ley N.° 8968.';

  function readSafeAiDiagnostics() {
    if (typeof llmService?.getDiagnostics === 'function') {
      return llmService.getDiagnostics();
    }
    return {
      has_openrouter_key: Boolean(
        String(process.env.OPENROUTER_API_KEY || env.ai?.openrouterApiKey || '').trim()
      ),
      has_gemini_key: Boolean(
        String(process.env.GEMINI_API_KEY || env.ai?.geminiApiKey || '').trim()
      ),
      last_error: null,
      provider: String(process.env.AI_PROVIDER || env.ai?.provider || 'openrouter').trim(),
    };
  }

  async function synthesizeYezzeniaRoleReply({
    role,
    readOnly = false,
    userQuery,
    agentNumber = 8,
    agentName = 'Yezzenia · Asistente APEX OEM CR',
    structuredContext,
    deterministicSummary,
    citations = [],
  }) {
    let synthesized;
    if (typeof llmService?.synthesizeYezzeniaChat === 'function') {
      synthesized = await llmService.synthesizeYezzeniaChat({
        role,
        readOnly,
        userQuery,
        agentName,
        structuredContext,
        deterministicSummary,
        systemKnowledge: YEZZENIA_PLATFORM_KNOWLEDGE,
      });
    } else if (typeof llmService?.generateGroundedAgentAnalysis === 'function' && citations?.length > 0) {
      synthesized = await llmService.generateGroundedAgentAnalysis({
        agentNumber,
        agentName,
        layerName: 'Yezzenia · Flujo Sequelize-a-LLM',
        userQuery,
        structuredSystemData: structuredContext,
        deterministicSummary,
        citations,
      });
    } else if (typeof llmService?.refineSummaryIfAvailable === 'function' && citations?.length > 0) {
      synthesized = await llmService.refineSummaryIfAvailable({
        agentNumber,
        agentName,
        layerName: 'Yezzenia · Flujo Sequelize-a-LLM',
        userQuery,
        structuredSystemData: structuredContext,
        deterministicSummary,
        citations,
      });
    } else {
      synthesized = {
        ok: false,
        usedFallback: true,
        provider: 'deterministic_local',
        model: null,
        text: deterministicSummary,
      };
    }

    const rawText = synthesized?.text || deterministicSummary;
    const replyText = sanitizeAssistantResponse(rawText, { role });
    const isConnected = !synthesized?.usedFallback && Boolean(synthesized?.ok);
    const diag = synthesized?.diagnostics || readSafeAiDiagnostics();
    const errorReason = isConnected
      ? null
      : synthesized?.error_reason || synthesized?.reason || diag?.last_error || null;
    return {
      replyText,
      decision: synthesized?.decision || null,
      llmMetadata: {
        connected: isConnected,
        provider: synthesized?.provider || 'deterministic_local',
        model: synthesized?.model || null,
        flow: 'sequelize_to_llm',
        has_openrouter_key: Boolean(diag?.has_openrouter_key),
        has_gemini_key: Boolean(diag?.has_gemini_key),
        last_error: isConnected ? null : diag?.last_error || errorReason,
        error_reason: errorReason,
      },
    };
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

    // Nunca devolver una pieza por defecto si el mensaje no menciona código OEM ni término de repuesto
    if (!codeTarget && keywords.length === 0) {
      return null;
    }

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

    async getAdminDailyReport(actorUser) {
      if (![USER_ROLES.ADMIN, USER_ROLES.AUDITOR].includes(actorUser?.role)) {
        throw new AppError(
          'Acceso denegado: solo administración o auditoría puede consultar el reporte diario ejecutivo.',
          403,
          'FORBIDDEN'
        );
      }

      const startedAt = performance.now();
      const startOfToday = getCostaRicaTodayStart();

      const safeCount = async (model, opts) => {
        if (!model || typeof model.count !== 'function') return 0;
        try {
          return Number(await model.count(opts)) || 0;
        } catch {
          return 0;
        }
      };

      const safeSum = async (model, field, opts) => {
        if (!model || typeof model.sum !== 'function') return 0;
        try {
          const val = await model.sum(field, opts);
          return roundCurrency(Number(val || 0));
        } catch {
          return 0;
        }
      };

      const safeFindAll = async (model, opts) => {
        if (!model || typeof model.findAll !== 'function') return [];
        try {
          const rows = await model.findAll(opts);
          return Array.isArray(rows) ? rows.map(toPlain) : [];
        } catch {
          return [];
        }
      };

      const rateInfo = await Promise.resolve()
        .then(() => rateService.getCurrentRate())
        .catch(() => ({ sell_rate: 515, buy_rate: 505, source: 'fallback', is_fallback: true }));

      const sellRate = Number(rateInfo?.sell_rate || 515);
      const buyRate = Number(rateInfo?.buy_rate || 505);

      const [
        ordersToday,
        ordersTotal,
        activeOrders,
        ordersTodayUsd,
        pendingWorkshops,
        pendingInventory,
        pendingWorkshopsList,
        openPartRequests,
        partRequestsToday,
        aiExecutionsToday,
        aiErrorsOrBlockedToday,
        aiExecutionsTotal,
        recentAuditRows,
      ] = await Promise.all([
        safeCount(models.Order, { where: { created_at: { [Op.gte]: startOfToday } } }),
        safeCount(models.Order),
        safeCount(models.Order, {
          where: { status: { [Op.notIn]: [ORDER_STATUSES.ENTREGADA, 'cancelada'] } },
        }),
        safeSum(models.Order, 'total_usd', { where: { created_at: { [Op.gte]: startOfToday } } }),
        safeCount(models.Workshop, {
          where: { approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE },
        }),
        safeCount(models.WorkshopInventory, {
          where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
        }),
        safeFindAll(models.Workshop, {
          where: { approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE },
          order: [['id', 'DESC']],
          limit: 5,
          attributes: ['id', 'business_name', 'province', 'canton'],
        }),
        safeCount(models.PartRequest, {
          where: { status: PART_REQUEST_STATUSES.ABIERTA },
        }),
        safeCount(models.PartRequest, {
          where: { created_at: { [Op.gte]: startOfToday } },
        }),
        safeCount(models.AiExecutionLog, { where: { created_at: { [Op.gte]: startOfToday } } }),
        safeCount(models.AiExecutionLog, {
          where: {
            created_at: { [Op.gte]: startOfToday },
            status: {
              [Op.in]: [
                AI_EXECUTION_STATUSES.ERROR,
                AI_EXECUTION_STATUSES.FALLBACK,
                AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
              ],
            },
          },
        }),
        safeCount(models.AiExecutionLog),
        safeFindAll(models.AuditLog, {
          order: [['id', 'DESC']],
          limit: 5,
          attributes: ['id', 'actor_role', 'action', 'entity_type', 'entity_id', 'created_at'],
        }),
      ]);

      const ordersTodayCrc = roundCurrency(ordersTodayUsd * sellRate);
      const pendingWorkshopsSummary =
        pendingWorkshopsList.length > 0
          ? pendingWorkshopsList
              .map((w) => `${w.business_name} (${w.canton || w.province || 'CR'})`)
              .join(', ')
          : 'Sin talleres pendientes';

      const auditHighlights =
        recentAuditRows.length > 0
          ? recentAuditRows
              .map((a) => `• [${a.actor_role || 'sistema'}] ${a.action} en ${a.entity_type}#${a.entity_id || '-'}`)
              .join('\n')
          : '• Sin eventos recientes registrados en bitácora.';

      const todayLabel = new Intl.DateTimeFormat('es-CR', {
        timeZone: 'America/Costa_Rica',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date());

      const rawReportText = [
        `📊 REPORTE DIARIO EJECUTIVO — APEX OEM CR (${todayLabel})`,
        `Rol solicitante: ${actorUser.role === USER_ROLES.AUDITOR ? 'Auditoría (Solo Lectura)' : 'Administración'}`,
        '',
        `• Órdenes y Facturación: ${ordersToday} orden(es) generada(s) hoy ($${ordersTodayUsd.toFixed(2)} USD / ₡${Math.round(ordersTodayCrc).toLocaleString('es-CR')} CRC). Activas en logística: ${activeOrders} de ${ordersTotal} acumuladas.`,
        `• Tipo de Cambio BCCR: Compra ₡${buyRate.toFixed(2)} · Venta ₡${sellRate.toFixed(2)} (fuente: ${rateInfo?.source || 'BCCR'}).`,
        `• Moderación y Afiliaciones: ${pendingWorkshops} taller(es) por aprobar (${pendingWorkshopsSummary}) y ${pendingInventory} publicación(es) de inventario en revisión.`,
        `• Solicitudes de Repuestos: ${openPartRequests} solicitud(es) abierta(s) esperando cotización (${partRequestsToday} creada(s) hoy).`,
        `• Salud Agentes IA: ${aiExecutionsToday} ejecuciones hoy (${aiErrorsOrBlockedToday} fallos/bloqueos/fallback) · ${aiExecutionsTotal} totales históricas.`,
        '',
        '🛡️ Últimos eventos en Bitácora de Auditoría:',
        auditHighlights,
      ].join('\n');

      const reportText = sanitizeAssistantResponse(rawReportText, { role: actorUser.role });

      const actionLinks =
        actorUser.role === USER_ROLES.AUDITOR
          ? ROLE_ACTION_LINKS[USER_ROLES.AUDITOR]
          : ROLE_ACTION_LINKS[USER_ROLES.ADMIN];

      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      await logSafeExecution({
        agentNumber: 8,
        agentName: 'Yezzenia Admin · Reporte Diario',
        actorUser,
        rawInput: { intent: 'daily_report' },
        summary: `Reporte diario ejecutivo generado: ${ordersToday} órdenes hoy, ${pendingWorkshops} talleres pendientes, ${aiExecutionsToday} ejecuciones IA.`,
        sourcesCited: ['Órdenes APEX', 'Red de Talleres CR', 'Bitácora de Auditoría', 'Telemetría IA'],
        latencyMs,
      });

      return {
        generated_at: new Date().toISOString(),
        timezone: 'America/Costa_Rica',
        generated_by_role: actorUser.role,
        read_only: actorUser.role === USER_ROLES.AUDITOR,
        kpis: {
          orders_today: ordersToday,
          orders_total: ordersTotal,
          orders_active: activeOrders,
          orders_today_usd: ordersTodayUsd,
          orders_today_crc: ordersTodayCrc,
          pending_workshops: pendingWorkshops,
          pending_inventory: pendingInventory,
          open_part_requests: openPartRequests,
          part_requests_today: partRequestsToday,
          ai_executions_today: aiExecutionsToday,
          ai_errors_or_blocked_today: aiErrorsOrBlockedToday,
          ai_executions_total: aiExecutionsTotal,
          bccr_buy_rate: buyRate,
          bccr_sell_rate: sellRate,
          bccr_source: rateInfo?.source || 'BCCR',
        },
        pending_workshops_list: pendingWorkshopsList,
        recent_audit_events: recentAuditRows,
        action_links: actionLinks,
        report_text: reportText,
      };
    },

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

    async executeAdminAssistantAction(actorUser, payload = {}) {
      const startedAt = performance.now();
      if (actorUser?.role !== USER_ROLES.ADMIN) {
        throw new AppError(
          'Acceso denegado: solo un Administrador puede ejecutar acciones operativas desde Yezzenia.',
          403,
          'FORBIDDEN'
        );
      }

      const actionType = String(payload.action_type || '').trim();
      let actionSummary = '';
      let entityType = 'System';
      let entityId = null;
      let actionResult = null;

      if (actionType === 'review_workshop') {
        const workshopId = Number(payload.workshop_id || payload.target_id || 0);
        const decision = String(payload.decision || '').trim().toLowerCase();
        if (!workshopId || !['aprobado', 'rechazado', 'subsanar'].includes(decision)) {
          throw new AppError(
            'Debes indicar workshop_id válido y decision (aprobado, rechazado o subsanar).',
            400,
            'VALIDATION_ERROR'
          );
        }
        actionResult = await moderationSvc.reviewWorkshop(
          actorUser.id,
          workshopId,
          decision,
          payload.notes || `Revisión ejecutada desde Yezzenia Modo Administración (${decision}).`,
          payload.hacienda_verified
        );
        entityType = 'Workshop';
        entityId = workshopId;
        const nameLabel = actionResult?.business_name || `Taller #${workshopId}`;
        actionSummary = `Listo Administrador: ${nameLabel} quedó en estado "${decision}" y el cambio ya fue registrado en auditoría.`;
      } else if (actionType === 'moderate_inventory') {
        const itemId = Number(payload.inventory_id || payload.item_id || payload.target_id || 0);
        const decision = String(payload.decision || '').trim().toLowerCase();
        if (
          !itemId ||
          ![
            MODERATION_STATUSES.APROBADO_PRODUCCION,
            MODERATION_STATUSES.OBSERVADO,
            MODERATION_STATUSES.RECHAZADO,
          ].includes(decision)
        ) {
          throw new AppError(
            'Debes indicar inventory_id válido y decision (aprobado_produccion, observado o rechazado).',
            400,
            'VALIDATION_ERROR'
          );
        }
        actionResult = await moderationSvc.moderateInventoryItem(
          actorUser.id,
          itemId,
          decision,
          payload.notes || `Moderación ejecutada desde Yezzenia Modo Administración (${decision}).`
        );
        entityType = 'WorkshopInventory';
        entityId = itemId;
        actionSummary = `Publicación de inventario #${itemId} actualizada a estado "${decision}" con respaldo en bitácora.`;
      } else if (actionType === 'update_order_status') {
        const rawCode = String(payload.order_code || '').trim();
        let targetOrderId = Number(payload.order_id || payload.target_id || 0);
        if (!targetOrderId && rawCode) {
          if (typeof models.Order?.findOne === 'function') {
            const foundOrder = await models.Order.findOne({ where: { order_code: rawCode } });
            if (foundOrder) targetOrderId = Number(foundOrder.id || 0);
          } else if (typeof models.Order?.findAll === 'function') {
            const orderRows = await models.Order.findAll({
              where: { order_code: rawCode },
              limit: 5,
            });
            const matchedOrder = (orderRows || []).find(
              (o) => String(o?.order_code || '').toUpperCase() === rawCode.toUpperCase()
            );
            if (matchedOrder) targetOrderId = Number(matchedOrder.id || 0);
          }
        }
        const milestone = normalizeOrderMilestone(payload.milestone || payload.status);
        if (!targetOrderId || !milestone) {
          throw new AppError(
            'Debes indicar una orden válida y un hito permitido (despacho_origen, transito_aereo, aduana_cr, ruta_local o entregada).',
            400,
            'VALIDATION_ERROR'
          );
        }
        actionResult = await orderSvc.addTrackingMilestone(actorUser, targetOrderId, {
          milestone,
          description:
            payload.description || `Actualización operativa ejecutada desde Yezzenia (${milestone}).`,
          location: payload.location || 'Centro Operativo APEX CR',
          ...(payload.tracking_number ? { tracking_number: payload.tracking_number } : {}),
          ...(payload.carrier_name ? { carrier_name: payload.carrier_name } : {}),
        });
        entityType = 'Order';
        entityId = targetOrderId;
        actionSummary = `Orden ${rawCode || `#${targetOrderId}`} actualizada a "${milestone}" correctamente y registrada en seguimiento.`;
      } else {
        throw new AppError(
          'action_type no soportado. Usa review_workshop, moderate_inventory o update_order_status.',
          400,
          'INVALID_ADMIN_ACTION'
        );
      }

      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      let auditEntry = null;
      if (typeof auditRepo?.logAction === 'function') {
        auditEntry = await auditRepo
          .logAction({
            actor_id: actorUser.id,
            actor_role: USER_ROLES.ADMIN,
            action: 'AI_ASSISTANT_ADMIN_ACTION',
            entity_type: entityType,
            entity_id: String(entityId || ''),
            details: {
              action_type: actionType,
              summary: actionSummary,
            },
          })
          .catch(() => null);
      }

      await logSafeExecution({
        agentNumber: 8,
        agentName: 'Yezzenia Admin · Modo Administración',
        actorUser,
        rawInput: { action_type: actionType, entity_id: entityId },
        summary: actionSummary,
        sourcesCited: ['Administración APEX', 'Bitácora de Auditoría'],
        latencyMs,
      });

      return {
        ok: true,
        action_type: actionType,
        summary: sanitizeAssistantResponse(actionSummary, { role: USER_ROLES.ADMIN }),
        action_applied: {
          persisted: true,
          type: 'ADMIN_ACTION_EXECUTED',
          alert_id: auditEntry?.id ?? null,
        },
        result: actionResult,
      };
    },

    async handleAssistantChat(actorUser, payload = {}) {
      const startedAt = performance.now();
      if (!VALID_USER_ROLES.includes(actorUser?.role)) {
        throw new AppError(
          `Acceso denegado: tu rol (${actorUser?.role || 'sin_rol'}) no tiene permisos para usar a Yezzenia.`,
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
          agentName: 'Yezzenia · Asistente APEX OEM CR',
          actorUser,
          rawInput: message,
          summary: 'Mensaje bloqueado por política de seguridad.',
          sourcesCited: [],
          latencyMs: performance.now() - startedAt,
          status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA,
        });
        throw new AppError('Entrada bloqueada por política de seguridad.', 400, 'PROMPT_POLICY_BLOCKED');
      }

      const userId = Number(actorUser?.id || 0);
      const role = actorUser?.role;
      const roleActionLinks = ROLE_ACTION_LINKS[role] || [];

      if (isRestrictedSystemProbe(message, role)) {
        const refusalText =
          role === USER_ROLES.COLABORADOR
            ? '¡Con gusto te ayudo con tu taller en APEX OEM CR! Sin embargo, por seguridad y privacidad de la plataforma no tengo acceso para mostrar reportes administrativos globales, modificar cuentas de otros talleres ni revelar configuración o arquitectura interna.\n\nPuedo ayudarte con las solicitudes abiertas por cotizar, las órdenes asignadas a tu taller, tu inventario con stock bajo o los vouchers de lealtad 4=1.'
            : '¡Con gusto te ayudo con tu motocicleta y tus compras en APEX OEM CR! Sin embargo, por seguridad y protección de datos personales no tengo acceso a reportes administrativos, información de otros usuarios ni detalles internos de arquitectura o configuración.\n\nPuedes preguntarme por compatibilidad OEM para tu garaje, precios en USD/CRC con tipo de cambio BCCR, tiempos de entrega en Costa Rica, mantenimiento por horómetro o el estado de tus pedidos.';
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        await logSafeExecution({
          agentNumber: 8,
          agentName: 'Yezzenia · Protección RBAC',
          actorUser,
          rawInput: message,
          summary: 'Consulta fuera del alcance de rol respondida con rechazo seguro sin exposición.',
          sourcesCited: [],
          latencyMs,
        });

        return {
          reply: refusalText,
          summary: refusalText,
          role,
          read_only: false,
          rbac_refusal: true,
          decision: null,
          action_applied: { persisted: false, type: 'RBAC_SCOPE_PROTECTED', alert_id: null },
          execution_mode: 'razonamiento_llm_con_datos',
          agent_used: 'rbac_security_guard',
          agent_name: 'Yezzenia · Asistente APEX OEM CR',
          engine: 'rbac_scope_guard',
          llm_metadata: {
            connected: false,
            provider: 'rbac_scope_guard',
            model: null,
            flow: 'rbac_blocked',
          },
          latency_ms: latencyMs,
          sources_cited: [],
          action_links: roleActionLinks,
          executable_actions: [],
          user_context: { role },
          data: { rbac_refusal: true },
        };
      }

      if (isOutOfDomainQuery(message)) {
        const scopeRedirectText =
          role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR
            ? 'Soy Yezzenia, la asesora especializada de APEX OEM CR. Solo puedo ayudarte con gestión ejecutiva, moderación, órdenes, auditoría, métricas de la plataforma, repuestos OEM o consultas técnicas de motocicletas MX/Enduro. ¿Qué indicador u operación de APEX OEM CR revisamos hoy?'
            : role === USER_ROLES.COLABORADOR
              ? 'Soy Yezzenia, la asesora especializada de APEX OEM CR. Solo puedo ayudarte con la operación de tu taller, cotizaciones, inventario, pedidos, repuestos originales OEM y compatibilidad MX/Enduro. ¿En qué consulta de tu taller te ayudo hoy?'
              : 'Soy Yezzenia, la asesora especializada de APEX OEM CR. Solo puedo ayudarte con repuestos originales OEM, compatibilidad para tu motocicleta, mantenimiento, pedidos o funciones de nuestra plataforma. ¿En qué repuesto o consulta de tu moto te ayudo hoy?';
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        await logSafeExecution({
          agentNumber: 8,
          agentName: 'Yezzenia · Guardián de Dominio APEX',
          actorUser,
          rawInput: message,
          summary: 'Consulta ajena al dominio de APEX OEM CR redirigida cortésmente.',
          sourcesCited: [],
          latencyMs,
        });

        return {
          reply: scopeRedirectText,
          summary: scopeRedirectText,
          role,
          read_only: role === USER_ROLES.AUDITOR,
          out_of_domain: true,
          decision: null,
          action_applied: { persisted: false, type: 'DOMAIN_SCOPE_REDIRECT', alert_id: null },
          execution_mode: 'razonamiento_llm_con_datos',
          agent_used: 'domain_scope_guard',
          agent_name: 'Yezzenia · Asistente APEX OEM CR',
          engine: 'domain_scope_guard',
          llm_metadata: {
            connected: false,
            provider: 'domain_scope_guard',
            model: null,
            flow: 'scope_guard_blocked',
          },
          latency_ms: latencyMs,
          sources_cited: [],
          action_links: roleActionLinks,
          executable_actions: [],
          user_context: { role },
          data: { out_of_domain: true },
        };
      }

      if (role === USER_ROLES.ADMIN || role === USER_ROLES.AUDITOR) {
        const lower = message.toLowerCase();
        const explicitIntent = String(payload.intent || '').trim().toLowerCase();
        let coreResult = null;
        let dailyReportPayload = null;
        let executableActions = [];
        let adminActionApplied = { persisted: false, type: 'NO_ACTION_REQUIRED', alert_id: null };

        // Comandos ejecutables en lenguaje natural exclusivos para Administrador (Auditor nunca muta)
        const workshopCmdMatch = message.match(
          /\b(aprueba|aprobar|rechaza|rechazar|subsanar)\s+(?:el\s+|al\s+)?taller\s*(?:#?\s*(\d+))?/i
        );
        const inventoryCmdMatch = message.match(
          /\b(aprueba|aprobar|rechaza|rechazar|observa|observar)\s+(?:el\s+|la\s+)?(?:inventario|publicaci[oó]n|item)\s*#?\s*(\d+)/i
        );
        const orderCmdMatch = message.match(
          /\b(?:pasa|pasar|cambia|cambiar|actualiza|actualizar|marca|marcar)\s+(?:la\s+|el\s+)?(?:orden|pedido)\s*(#?\d+|APX-[A-Z0-9-]+)\s+(?:a|como|en)\s+([a-zA-Záéíóúñ_\s]+)/i
        );

        if (role === USER_ROLES.ADMIN && (workshopCmdMatch || inventoryCmdMatch || orderCmdMatch)) {
          if (workshopCmdMatch && workshopCmdMatch[2]) {
            const verb = workshopCmdMatch[1].toLowerCase();
            const decision = verb.startsWith('apru') || verb.startsWith('apro')
              ? WORKSHOP_APPROVAL_STATUSES.APROBADO
              : verb.startsWith('sub')
                ? WORKSHOP_APPROVAL_STATUSES.SUBSANAR
                : WORKSHOP_APPROVAL_STATUSES.RECHAZADO;
            const execRes = await this.executeAdminAssistantAction(actorUser, {
              action_type: 'review_workshop',
              workshop_id: Number(workshopCmdMatch[2]),
              decision,
            });
            adminActionApplied = execRes.action_applied;
            coreResult = {
              agent_key: 'admin_direct_action',
              agent_number: 8,
              agent_name: 'Yezzenia Admin · Modo Administración',
              engine: 'admin_direct_execution',
              summary: execRes.summary,
              sources_cited: ['Red de talleres afiliados CR', 'Bitácora de Auditoría'],
              data: execRes.result,
            };
          } else if (inventoryCmdMatch && inventoryCmdMatch[2]) {
            const verb = inventoryCmdMatch[1].toLowerCase();
            const decision = verb.startsWith('apru') || verb.startsWith('apro')
              ? MODERATION_STATUSES.APROBADO_PRODUCCION
              : verb.startsWith('obs')
                ? MODERATION_STATUSES.OBSERVADO
                : MODERATION_STATUSES.RECHAZADO;
            const execRes = await this.executeAdminAssistantAction(actorUser, {
              action_type: 'moderate_inventory',
              inventory_id: Number(inventoryCmdMatch[2]),
              decision,
            });
            adminActionApplied = execRes.action_applied;
            coreResult = {
              agent_key: 'admin_direct_action',
              agent_number: 8,
              agent_name: 'Yezzenia Admin · Modo Administración',
              engine: 'admin_direct_execution',
              summary: execRes.summary,
              sources_cited: ['Inventario de talleres CR', 'Bitácora de Auditoría'],
              data: execRes.result,
            };
          } else if (orderCmdMatch) {
            const ref = String(orderCmdMatch[1] || '').trim();
            const parsedMilestone = normalizeOrderMilestone(orderCmdMatch[2]);
            if (parsedMilestone) {
              const isCode = /^APX-/i.test(ref);
              const execRes = await this.executeAdminAssistantAction(actorUser, {
                action_type: 'update_order_status',
                ...(isCode ? { order_code: ref.toUpperCase() } : { order_id: Number(ref.replace(/\D/g, '')) }),
                milestone: parsedMilestone,
              });
              adminActionApplied = execRes.action_applied;
              coreResult = {
                agent_key: 'admin_direct_action',
                agent_number: 8,
                agent_name: 'Yezzenia Admin · Modo Administración',
                engine: 'admin_direct_execution',
                summary: execRes.summary,
                sources_cited: ['Seguimiento de órdenes APEX', 'Bitácora de Auditoría'],
                data: execRes.result,
              };
            }
          }
        }

        if (coreResult) {
          // Acción ejecutada en lenguaje natural arriba
        } else if (
          explicitIntent === 'daily_report' ||
          /\b(reporte\s+diario|resumen\s+del\s+d[ií]a|resumen\s+ejecutivo|corte\s+diario|informe\s+diario)\b/.test(
            lower
          )
        ) {
          dailyReportPayload = await this.getAdminDailyReport(actorUser);
          coreResult = {
            agent_key: 'admin_daily_report',
            agent_number: 8,
            agent_name:
              role === USER_ROLES.AUDITOR
                ? 'Yezzenia Auditoría · Reporte Diario'
                : 'Yezzenia Admin · Reporte Diario',
            engine: 'sequelize_admin_daily_report',
            summary: dailyReportPayload.report_text,
            sources_cited: ['Órdenes APEX', 'Red de Talleres CR', 'Bitácora de Auditoría', 'Telemetría IA'],
            data: dailyReportPayload,
          };
        } else if (
          explicitIntent === 'pending_moderation' ||
          /\b(taller|talleres|pendient|moderaci[oó]n|aprobar|rechazar|inventario\s+pendiente|publicaci[oó]n|afiliaci)\b/.test(
            lower
          )
        ) {
          const [pendingWorkshops, subsanarWorkshops, pendingInventoryList, observedInventory] =
            await Promise.all([
              typeof models.Workshop?.findAll === 'function'
                ? models.Workshop.findAll({
                    where: { approval_status: WORKSHOP_APPROVAL_STATUSES.PENDIENTE },
                    order: [['id', 'DESC']],
                    limit: 6,
                    attributes: ['id', 'business_name', 'province', 'canton', 'created_at'],
                  })
                : Promise.resolve([]),
              typeof models.Workshop?.count === 'function'
                ? models.Workshop.count({
                    where: { approval_status: WORKSHOP_APPROVAL_STATUSES.SUBSANAR },
                  })
                : Promise.resolve(0),
              typeof models.WorkshopInventory?.findAll === 'function'
                ? models.WorkshopInventory.findAll({
                    where: { moderation_status: MODERATION_STATUSES.PENDIENTE_APROBACION },
                    order: [['id', 'DESC']],
                    limit: 6,
                    attributes: ['id', 'workshop_id', 'oem_part_id', 'price_usd', 'stock_qty', 'moderation_status'],
                  })
                : Promise.resolve([]),
              typeof models.WorkshopInventory?.count === 'function'
                ? models.WorkshopInventory.count({
                    where: { moderation_status: MODERATION_STATUSES.OBSERVADO },
                  })
                : Promise.resolve(0),
            ]);
          const plainWorkshops = pendingWorkshops.map(toPlain);
          const plainInventory = pendingInventoryList.map(toPlain);
          const names = plainWorkshops.map((w) => `#${w.id} ${w.business_name} (${w.canton || w.province})`).join(', ');
          const invLines = plainInventory
            .map((item) => `• Publicación #${item.id}: $${Number(item.price_usd || 0).toFixed(2)} USD (${item.stock_qty || 0} uds)`)
            .join('\n');

          if (role === USER_ROLES.ADMIN) {
            plainWorkshops.slice(0, 3).forEach((w) => {
              executableActions.push(
                {
                  id: `approve-ws-${w.id}`,
                  label: `Aprobar taller #${w.id}`,
                  action_type: 'review_workshop',
                  variant: 'primary',
                  payload: { workshop_id: w.id, decision: WORKSHOP_APPROVAL_STATUSES.APROBADO },
                },
                {
                  id: `reject-ws-${w.id}`,
                  label: `Rechazar #${w.id}`,
                  action_type: 'review_workshop',
                  variant: 'danger',
                  payload: { workshop_id: w.id, decision: WORKSHOP_APPROVAL_STATUSES.RECHAZADO },
                }
              );
            });
            plainInventory.slice(0, 2).forEach((item) => {
              executableActions.push(
                {
                  id: `approve-inv-${item.id}`,
                  label: `Aprobar inventario #${item.id}`,
                  action_type: 'moderate_inventory',
                  variant: 'primary',
                  payload: { inventory_id: item.id, decision: MODERATION_STATUSES.APROBADO_PRODUCCION },
                },
                {
                  id: `observe-inv-${item.id}`,
                  label: `Observar #${item.id}`,
                  action_type: 'moderate_inventory',
                  variant: 'neutral',
                  payload: { inventory_id: item.id, decision: MODERATION_STATUSES.OBSERVADO },
                }
              );
            });
          }

          coreResult = {
            agent_key: 'admin_moderation_queue',
            agent_number: 13,
            agent_name:
              role === USER_ROLES.ADMIN
                ? 'Yezzenia Admin · Moderación y Afiliaciones'
                : 'Yezzenia Auditoría · Cola de Moderación',
            engine: 'sequelize_moderation_queue',
            summary:
              `Cola de moderación en tiempo real: ${plainWorkshops.length} taller(es) pendientes de aprobación${names ? ` (${names})` : ''}, ${subsanarWorkshops} en subsanación, ${plainInventory.length} publicación(es) de inventario pendientes y ${observedInventory} observadas.` +
              (invLines ? `\n\nPublicaciones por revisar:\n${invLines}` : '') +
              (role === USER_ROLES.ADMIN
                ? '\n\nPuedes aprobar o rechazar directamente con los botones de abajo o diciéndome por ejemplo: "Aprobar taller #5".'
                : ''),
            sources_cited: ['Red de talleres afiliados CR', 'Inventario de talleres CR'],
            data: {
              pending_workshops: plainWorkshops,
              subsanar_workshops_count: Number(subsanarWorkshops || 0),
              pending_inventory: plainInventory,
              pending_inventory_count: plainInventory.length,
              observed_inventory_count: Number(observedInventory || 0),
            },
          };
        } else if (
          explicitIntent === 'users_overview' ||
          /\b(usuario|usuarios|comprador|compradores|cuentas|registrad)\b/.test(lower)
        ) {
          const [totalUsers, buyersCount, workshopsUsersCount, adminsCount, recentUsersRows] =
            await Promise.all([
              typeof models.User?.count === 'function' ? models.User.count() : Promise.resolve(0),
              typeof models.User?.count === 'function'
                ? models.User.count({ where: { role: USER_ROLES.COMPRADOR } })
                : Promise.resolve(0),
              typeof models.User?.count === 'function'
                ? models.User.count({ where: { role: USER_ROLES.COLABORADOR } })
                : Promise.resolve(0),
              typeof models.User?.count === 'function'
                ? models.User.count({ where: { role: { [Op.in]: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR] } } })
                : Promise.resolve(0),
              typeof models.User?.findAll === 'function'
                ? models.User.findAll({
                    order: [['id', 'DESC']],
                    limit: 6,
                    attributes: ['id', 'full_name', 'role', 'status', 'created_at'],
                  })
                : Promise.resolve([]),
            ]);
          const recentUsers = recentUsersRows.map(toPlain);
          const usersListStr =
            recentUsers.length > 0
              ? recentUsers.map((u) => `• #${u.id} ${u.full_name} — rol ${u.role} (${u.status})`).join('\n')
              : '• No hay usuarios recientes registrados en este corte.';
          coreResult = {
            agent_key: 'admin_users_overview',
            agent_number: 8,
            agent_name:
              role === USER_ROLES.ADMIN
                ? 'Yezzenia Admin · Gestión de Usuarios'
                : 'Yezzenia Auditoría · Directorio de Usuarios',
            engine: 'sequelize_users_directory',
            summary:
              `Directorio de usuarios en APEX OEM CR: ${totalUsers} cuenta(s) totales (${buyersCount} compradores, ${workshopsUsersCount} talleres colaboradores, ${adminsCount} administradores/auditores).\n\nRegistros recientes:\n${usersListStr}`,
            sources_cited: ['Directorio de Usuarios'],
            data: {
              total_users: totalUsers,
              buyers_count: buyersCount,
              workshops_count: workshopsUsersCount,
              governance_count: adminsCount,
              recent_users: recentUsers,
            },
          };
        } else if (
          explicitIntent === 'orders_overview' ||
          /\b(orden|ordenes|[oó]rdenes|pedido|pedidos|tracking|despacho|env[ií]o)\b/.test(lower)
        ) {
          const [totalOrders, recentOrdersRows] = await Promise.all([
            typeof models.Order?.count === 'function' ? models.Order.count() : Promise.resolve(0),
            typeof models.Order?.findAll === 'function'
              ? models.Order.findAll({
                  order: [['id', 'DESC']],
                  limit: 6,
                  attributes: ['id', 'order_code', 'status', 'total_usd', 'total_crc', 'tracking_number'],
                })
              : Promise.resolve([]),
          ]);
          const recentOrders = recentOrdersRows.map(toPlain);
          const activeOrdersList = recentOrders.filter(
            (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
          );

          if (role === USER_ROLES.ADMIN) {
            activeOrdersList.slice(0, 3).forEach((ord) => {
              const code = ord.order_code || `#${ord.id}`;
              const nextMilestone =
                ord.status === ORDER_STATUSES.CONFIRMADA || ord.status === ORDER_STATUSES.CONTACTO_HABILITADO
                  ? ORDER_STATUSES.DESPACHO_ORIGEN
                  : ord.status === ORDER_STATUSES.DESPACHO_ORIGEN
                    ? ORDER_STATUSES.RUTA_LOCAL
                    : ORDER_STATUSES.ENTREGADA;
              const nextLabel =
                nextMilestone === ORDER_STATUSES.DESPACHO_ORIGEN
                  ? `Despachar ${code}`
                  : nextMilestone === ORDER_STATUSES.RUTA_LOCAL
                    ? `En Ruta ${code}`
                    : `Entregar ${code}`;
              executableActions.push({
                id: `ord-${ord.id}-${nextMilestone}`,
                label: nextLabel,
                action_type: 'update_order_status',
                variant: 'primary',
                payload: {
                  order_id: ord.id,
                  order_code: ord.order_code,
                  milestone: nextMilestone,
                },
              });
            });
          }

          const ordersListStr =
            recentOrders.length > 0
              ? recentOrders
                  .map(
                    (o) =>
                      `• ${o.order_code || `#${o.id}`}: estado "${o.status}" · ₡${Math.round(Number(o.total_crc || 0)).toLocaleString('es-CR')} ($${Number(o.total_usd || 0).toFixed(2)} USD)`
                  )
                  .join('\n')
              : '• Sin órdenes registradas en este momento.';
          coreResult = {
            agent_key: 'admin_orders_overview',
            agent_number: 16,
            agent_name:
              role === USER_ROLES.ADMIN
                ? 'Yezzenia Admin · Gestión Logística de Órdenes'
                : 'Yezzenia Auditoría · Órdenes y Logística',
            engine: 'sequelize_orders_admin',
            summary:
              `Panorama de órdenes (${totalOrders} registradas, ${activeOrdersList.length} activas en últimas consultas):\n${ordersListStr}` +
              (role === USER_ROLES.ADMIN && activeOrdersList.length > 0
                ? '\n\nPuedes avanzar una orden con los botones de acción rápida o escribiendo por ejemplo: "Cambiar orden APX-2026-0091 a ruta_local".'
                : ''),
            sources_cited: ['Seguimiento de órdenes APEX'],
            data: { total_orders: totalOrders, recent_orders: recentOrders },
          };
        } else if (
          explicitIntent === 'ai_metrics' ||
          /\b(ia|agentes|m[eé]tricas|errores|latencia|tokens|ejecuciones|fallback|entradas|salidas)\b/.test(
            lower
          )
        ) {
          let metricsPayload = null;
          if (typeof orchestrator?.getMetrics === 'function' && typeof models.AiExecutionLog?.findAll === 'function') {
            try {
              metricsPayload = await orchestrator.getMetrics({ days: 14, limit: 200 });
            } catch {
              metricsPayload = null;
            }
          }

          if (metricsPayload?.kpis) {
            const k = metricsPayload.kpis;
            coreResult = {
              agent_key: 'admin_ai_metrics',
              agent_number: 8,
              agent_name:
                role === USER_ROLES.ADMIN
                  ? 'Yezzenia Admin · Métricas de IA (Entradas y Salidas)'
                  : 'Yezzenia Auditoría · Métricas de IA',
              engine: 'sequelize_ai_metrics_live',
              summary:
                `Telemetría integral de Yezzenia y los 17 agentes (últimos 14 días):\n` +
                `• Ejecuciones: ${k.total_executions ?? 0} totales · Tasa de éxito: ${k.success_rate_pct ?? 100}% · Errores/fallbacks: ${k.errors_or_fallback ?? 0}.\n` +
                `• Volumen de Entradas (Input): ${(k.total_input_tokens ?? 0).toLocaleString('es-CR')} tokens aprox.\n` +
                `• Volumen de Salidas (Output): ${(k.total_output_tokens ?? 0).toLocaleString('es-CR')} tokens aprox.\n` +
                `• Latencia promedio: ${k.avg_latency_ms ?? 0} ms · Modelo activo: ${metricsPayload.runtime?.active_model || 'OpenRouter'}.`,
              sources_cited: ['Telemetría de Agentes IA'],
              data: metricsPayload,
            };
          } else {
            const startOfToday = getCostaRicaTodayStart();
            const [totalLogs, todayLogs, errorsCount, blockedCount] = await Promise.all([
              typeof models.AiExecutionLog?.count === 'function' ? models.AiExecutionLog.count() : 0,
              typeof models.AiExecutionLog?.count === 'function'
                ? models.AiExecutionLog.count({ where: { created_at: { [Op.gte]: startOfToday } } })
                : 0,
              typeof models.AiExecutionLog?.count === 'function'
                ? models.AiExecutionLog.count({
                    where: { status: { [Op.in]: [AI_EXECUTION_STATUSES.ERROR, AI_EXECUTION_STATUSES.FALLBACK] } },
                  })
                : 0,
              typeof models.AiExecutionLog?.count === 'function'
                ? models.AiExecutionLog.count({ where: { status: AI_EXECUTION_STATUSES.BLOQUEADO_POLITICA } })
                : 0,
            ]);
            const successRate =
              totalLogs > 0 ? Math.round(((totalLogs - errorsCount - blockedCount) / totalLogs) * 1000) / 10 : 100;
            coreResult = {
              agent_key: 'admin_ai_metrics',
              agent_number: 8,
              agent_name: 'Yezzenia Admin · Métricas de IA (Entradas y Salidas)',
              engine: 'sequelize_ai_telemetry',
              summary: `Estado operativo de IA: ${todayLogs} ejecuciones hoy y ${totalLogs} acumuladas (tasa limpia ${successRate}%). Registrados ${errorsCount} errores/fallbacks y ${blockedCount} bloqueos preventivos de seguridad.`,
              sources_cited: ['Telemetría de Agentes IA'],
              data: {
                total_executions: totalLogs,
                executions_today: todayLogs,
                errors_or_fallback: errorsCount,
                policy_blocked: blockedCount,
                operational_rate_pct: successRate,
              },
            };
          }
        } else if (
          explicitIntent === 'audit_trail' ||
          /\b(auditor|bit[aá]cora|auditlog|seguridad|alerta|ley\s*8968)\b/.test(lower)
        ) {
          const auditRows =
            typeof models.AuditLog?.findAll === 'function'
              ? (
                  await models.AuditLog.findAll({
                    order: [['id', 'DESC']],
                    limit: 6,
                    attributes: ['id', 'actor_role', 'action', 'entity_type', 'entity_id', 'created_at'],
                  })
                ).map(toPlain)
              : [];
          const listStr =
            auditRows.length > 0
              ? auditRows
                  .map((r) => `• [${r.actor_role || 'sistema'}] ${r.action} (${r.entity_type || 'registro'} #${r.entity_id || '-'})`)
                  .join('\n')
              : 'Sin eventos recientes registrados en bitácora.';
          coreResult = {
            agent_key: 'admin_audit_summary',
            agent_number: 11,
            agent_name: 'Yezzenia Admin/Auditor · Bitácora Inmutable',
            engine: 'sequelize_audit_log',
            summary: `Últimos ${auditRows.length} eventos registrados en la Bitácora de Auditoría (cumplimiento Ley N.° 8968):\n${listStr}`,
            sources_cited: ['Bitácora de Auditoría'],
            data: { recent_audit_events: auditRows },
          };
        } else {
          dailyReportPayload = await this.getAdminDailyReport(actorUser);
          coreResult = {
            agent_key: 'admin_executive_overview',
            agent_number: 8,
            agent_name:
              role === USER_ROLES.AUDITOR
                ? 'Yezzenia Auditoría · Solo Lectura'
                : 'Yezzenia Admin · Modo Administración',
            engine: 'sequelize_admin_copilot',
            summary: dailyReportPayload.report_text,
            sources_cited: ['Órdenes APEX', 'Red de Talleres CR', 'Bitácora de Auditoría', 'Telemetría IA'],
            data: dailyReportPayload,
          };
        }

        const bccrRate = await Promise.resolve()
          .then(() => rateService.getCurrentRate())
          .catch(() => null);

        const displaySources = sanitizeDisplaySources(coreResult.sources_cited, role);
        const { replyText: finalReply, llmMetadata } = await synthesizeYezzeniaRoleReply({
          role,
          readOnly: role === USER_ROLES.AUDITOR,
          userQuery: message,
          agentNumber: coreResult.agent_number || 8,
          agentName: coreResult.agent_name,
          structuredContext: {
            role,
            read_only: role === USER_ROLES.AUDITOR,
            bccr_rate: bccrRate,
            ...(coreResult.data && typeof coreResult.data === 'object'
              ? coreResult.data
              : { result: coreResult.data }),
          },
          deterministicSummary: coreResult.summary,
          citations: displaySources,
        });

        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        if (
          coreResult.agent_key !== 'admin_daily_report' &&
          coreResult.agent_key !== 'admin_direct_action'
        ) {
          await logSafeExecution({
            agentNumber: coreResult.agent_number || 8,
            agentName: coreResult.agent_name,
            actorUser,
            rawInput: message,
            summary: finalReply,
            sourcesCited: displaySources,
            latencyMs,
          });
        }

        return {
          reply: finalReply,
          summary: finalReply,
          role,
          read_only: role === USER_ROLES.AUDITOR,
          decision: null,
          action_applied: adminActionApplied,
          execution_mode: 'razonamiento_llm_con_datos',
          agent_used: coreResult.agent_key,
          agent_name: coreResult.agent_name,
          engine: `${coreResult.engine} (${llmMetadata.provider})`,
          llm_metadata: llmMetadata,
          latency_ms: latencyMs,
          sources_cited: displaySources,
          action_links: roleActionLinks,
          executable_actions: role === USER_ROLES.ADMIN ? executableActions : [],
          daily_report: dailyReportPayload,
          user_context: {
            role,
            read_only: role === USER_ROLES.AUDITOR,
            pending_workshops_count: dailyReportPayload?.kpis?.pending_workshops ?? null,
            orders_today_count: dailyReportPayload?.kpis?.orders_today ?? null,
          },
          data: coreResult.data || null,
        };
      }

      if (role === USER_ROLES.COLABORADOR) {
        const workshopRecord =
          userId > 0 && typeof models.Workshop?.findOne === 'function'
            ? await models.Workshop.findOne({ where: { user_id: userId } })
            : null;
        const workshop = workshopRecord ? toPlain(workshopRecord) : null;
        const workshopId = Number(workshop?.id || 0);

        const [
          openRequestsRows,
          workshopQuotesRows,
          workshopOrdersRows,
          workshopInventoryRows,
          loyaltyVoucherRows,
        ] = await Promise.all([
          typeof models.PartRequest?.findAll === 'function'
            ? models.PartRequest.findAll({
                where: { status: PART_REQUEST_STATUSES.ABIERTA },
                order: [['id', 'DESC']],
                limit: 8,
                attributes: ['id', 'part_name', 'requested_oem_code', 'urgency', 'status', 'created_at'],
              })
            : Promise.resolve([]),
          workshopId > 0 && typeof models.WorkshopQuote?.findAll === 'function'
            ? models.WorkshopQuote.findAll({
                where: { workshop_id: workshopId },
                order: [['id', 'DESC']],
                limit: 10,
                attributes: ['id', 'request_id', 'price_usd', 'price_crc', 'status'],
              })
            : Promise.resolve([]),
          workshopId > 0 && typeof models.Order?.findAll === 'function'
            ? models.Order.findAll({
                where: { workshop_id: workshopId },
                order: [['id', 'DESC']],
                limit: 10,
                attributes: ['id', 'order_code', 'status', 'total_crc', 'total_usd', 'tracking_number'],
              })
            : Promise.resolve([]),
          workshopId > 0 && typeof models.WorkshopInventory?.findAll === 'function'
            ? models.WorkshopInventory.findAll({
                where: { workshop_id: workshopId },
                include: [{ model: models.OemPart, as: 'oemPart', attributes: ['id', 'oem_code', 'name'] }],
                order: [['stock_qty', 'ASC']],
                limit: 15,
              })
            : Promise.resolve([]),
          workshopId > 0 && typeof models.LoyaltyServiceLog?.findAll === 'function'
            ? models.LoyaltyServiceLog.findAll({
                where: { workshop_id: workshopId },
                order: [['id', 'DESC']],
                limit: 10,
                attributes: ['id', 'service_type', 'voucher_code', 'voucher_status', 'voucher_earned', 'voucher_redeemed'],
              })
            : Promise.resolve([]),
        ]);

        const openRequests = openRequestsRows.map(toPlain);
        const workshopQuotes = workshopQuotesRows.map(toPlain);
        const workshopOrders = workshopOrdersRows.map(toPlain);
        const activeWorkshopOrders = workshopOrders.filter(
          (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
        );
        const inventoryItems = workshopInventoryRows.map(toPlain);
        const lowStockItems = inventoryItems.filter((item) => Number(item.stock_qty || 0) <= 3);
        const moderationAttentionItems = inventoryItems.filter(
          (item) => item.moderation_status && item.moderation_status !== MODERATION_STATUSES.APROBADO_PRODUCCION
        );
        const loyaltyLogs = loyaltyVoucherRows.map(toPlain);
        const pendingVouchers = loyaltyLogs.filter((v) =>
          ['issued', 'validated'].includes(String(v.voucher_status || '').toLowerCase())
        );

        const lower = message.toLowerCase();
        let workshopSummary = '';
        let agentKey = 'workshop_operations';

        if (/^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|hey|saludos|qui[eé]n eres)[!,.?\s]*$/i.test(lower)) {
          agentKey = 'workshop_greeting';
          workshopSummary =
            `¡Hola! Soy Yezzenia, tu asistente operativa para ${workshop?.business_name || 'tu taller'} en APEX OEM CR.\n\n` +
            `Estado actual de tu taller (${workshop?.approval_status || 'pendiente'}):\n` +
            `• ${openRequests.length} solicitud(es) abiertas de riders para cotizar.\n` +
            `• ${activeWorkshopOrders.length} orden(es) activas en despacho o entrega.\n` +
            `• ${lowStockItems.length} artículo(s) con stock bajo (<= 3 unidades) y ${pendingVouchers.length} voucher(s) de lealtad 4=1 por validar.\n\n` +
            `¿Qué deseas revisar primero?`;
        } else if (/\b(cotiz|solicitud|cliente|abierta)\b/.test(lower)) {
          agentKey = 'workshop_quotes';
          const reqPreview = openRequests
            .slice(0, 3)
            .map((r) => `• ${r.part_name} (${r.requested_oem_code || 'OEM por confirmar'} · urgencia ${r.urgency})`)
            .join('\n');
          workshopSummary =
            `📋 Solicitudes y Cotizaciones de ${workshop?.business_name || 'Tu Taller'}:\n` +
            `• ${openRequests.length} solicitud(es) abiertas de clientes esperando cotización.\n` +
            `• ${workshopQuotes.filter((q) => q.status === QUOTE_STATUSES.ENVIADA).length} cotización(es) enviadas pendientes de respuesta.\n` +
            (reqPreview ? `\nRecientes por responder:\n${reqPreview}` : '');
        } else if (/\b(pedido|orden|preparaci[oó]n|despacho|env[ií]o|entrega)\b/.test(lower)) {
          agentKey = 'workshop_orders';
          const ordPreview = activeWorkshopOrders
            .slice(0, 4)
            .map((o) => `• ${o.order_code || `#${o.id}`}: ${o.status} (₡${Math.round(Number(o.total_crc || 0)).toLocaleString('es-CR')})`)
            .join('\n');
          workshopSummary =
            `📦 Órdenes de ${workshop?.business_name || 'Tu Taller'}:\n` +
            `• ${activeWorkshopOrders.length} orden(es) activa(s) en preparación o ruta de ${workshopOrders.length} totales.\n` +
            (ordPreview || '• Sin órdenes activas pendientes de despacho en este momento.');
        } else if (/\b(stock|inventario|bajo|reposici[oó]n|moderaci[oó]n)\b/.test(lower)) {
          agentKey = 'workshop_inventory';
          const lowPreview = lowStockItems
            .slice(0, 4)
            .map((i) => `• ${i.oemPart?.name || `Repuesto #${i.oem_part_id}`} (${i.oemPart?.oem_code || 'N/D'}): ${i.stock_qty} uds`)
            .join('\n');
          workshopSummary =
            `🔧 Salud de Inventario (${workshop?.business_name || 'Tu Taller'}):\n` +
            `• ${lowStockItems.length} artículo(s) con stock crítico (<= 3 uds) y ${moderationAttentionItems.length} en moderación/observados.\n` +
            (lowPreview || '• Todos tus repuestos consultados tienen stock saludable.');
        } else if (/\b(voucher|cup[oó]n|lealtad|4=1|4\+1|beneficio)\b/.test(lower)) {
          agentKey = 'workshop_loyalty';
          workshopSummary =
            `🎟️ Programa Lealtad 4=1 (${workshop?.business_name || 'Tu Taller'}):\n` +
            `• Participación activa: ${workshop?.participates_in_loyalty ? 'Sí' : 'Pendiente'}.\n` +
            `• ${pendingVouchers.length} voucher(s) emitidos/validados pendientes de liquidación de ${loyaltyLogs.length} registros recientes.`;
        } else {
          workshopSummary =
            `🛠️ Resumen Operativo — ${workshop?.business_name || 'Taller Afiliado'}\n` +
            `Estado afiliación: ${workshop?.approval_status || 'pendiente'}\n` +
            `• ${openRequests.length} solicitudes abiertas de clientes para cotizar.\n` +
            `• ${activeWorkshopOrders.length} órdenes activas en preparación o despacho.\n` +
            `• ${lowStockItems.length} ítems con inventario bajo (<= 3 uds) y ${moderationAttentionItems.length} por revisar en moderación.\n` +
            `• ${pendingVouchers.length} vouchers de lealtad 4=1 pendientes de validar/liquidar.`;
        }

        const displaySources = sanitizeDisplaySources(
          ['Workshop', 'PartRequest', 'Order', 'WorkshopInventory', 'LoyaltyServiceLog', 'BCCR'],
          role
        );
        const workshopBccrRate = await Promise.resolve()
          .then(() => rateService.getCurrentRate())
          .catch(() => null);
        const workshopStep1Context = {
          workshop,
          open_requests: openRequests,
          workshop_quotes_count: workshopQuotes.length,
          active_orders: activeWorkshopOrders,
          low_stock_items: lowStockItems,
          moderation_attention_count: moderationAttentionItems.length,
          pending_vouchers: pendingVouchers,
          bccr_rate: workshopBccrRate,
        };
        const { replyText: sanitizedWorkshopSummary, llmMetadata } = await synthesizeYezzeniaRoleReply({
          role,
          readOnly: false,
          userQuery: message,
          agentNumber: 8,
          agentName: 'Yezzenia Taller · Asistente Operativo',
          structuredContext: workshopStep1Context,
          deterministicSummary: workshopSummary,
          citations: displaySources,
        });
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        await logSafeExecution({
          agentNumber: 8,
          agentName: 'Yezzenia Taller · Asistente Operativo',
          actorUser,
          rawInput: message,
          summary: sanitizedWorkshopSummary,
          sourcesCited: displaySources,
          latencyMs,
        });

        return {
          reply: sanitizedWorkshopSummary,
          summary: sanitizedWorkshopSummary,
          role,
          read_only: false,
          decision: null,
          action_applied: { persisted: false, type: 'NO_ACTION_REQUIRED', alert_id: null },
          execution_mode: 'razonamiento_llm_con_datos',
          agent_used: agentKey,
          agent_name: 'Yezzenia Taller · Asistente APEX OEM CR',
          engine: `sequelize_workshop_assistant (${llmMetadata.provider})`,
          llm_metadata: llmMetadata,
          latency_ms: latencyMs,
          sources_cited: displaySources,
          action_links: roleActionLinks,
          executable_actions: [],
          user_context: {
            role,
            workshop_id: workshopId || null,
            workshop_name: workshop?.business_name || null,
            open_requests_count: openRequests.length,
            active_orders_count: activeWorkshopOrders.length,
            low_stock_count: lowStockItems.length,
            pending_vouchers_count: pendingVouchers.length,
          },
          data: {
            workshop,
            open_requests: openRequests,
            active_orders: activeWorkshopOrders,
            low_stock_items: lowStockItems,
            pending_vouchers: pendingVouchers,
          },
        };
      }

      // Paso 1 (Comprador): consulta previa en Sequelize filtrada estrictamente al usuario autenticado + catálogo + BCCR
      const [garageRows, orderRows, partRequestRows, buyerRateInfo] = await Promise.all([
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
        userId > 0 && typeof models.PartRequest?.findAll === 'function'
          ? models.PartRequest.findAll({
              where: { buyer_id: userId },
              order: [['id', 'DESC']],
              limit: 6,
            })
          : Promise.resolve([]),
        Promise.resolve()
          .then(() => rateService.getCurrentRate())
          .catch(() => null),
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
      const buyerPartRequests = partRequestRows.map(toPlain);
      const intent = detectAssistantIntent(message, payload.agent_key);
      const step1MatchedPart =
        intent !== 'greeting' &&
        ['compatibility', 'customs_quote', 'rag_or_general'].includes(intent) &&
        typeof models.OemPart?.findOne === 'function'
          ? await findCandidateOemPart({
              oem_part_id: payload.oem_part_id || payload.part_id,
              oem_code: payload.oem_code,
              query: message,
              motorcycle_id: payload.motorcycle_id || garageBikes[0]?.motorcycle_id,
            }).catch(() => null)
          : null;

      let coreResult = null;

      if (intent === 'greeting') {
        const bikeSummary =
          garageBikes.length > 0
            ? garageBikes.map((b) => `${b.brand} ${b.model}${b.year ? ` (${b.year})` : ''}`).join(', ')
            : 'aún no has agregado una moto';
        coreResult = {
          agent_key: 'buyer_greeting',
          agent_number: 8,
          agent_name: 'Yezzenia · Asistente APEX OEM CR',
          engine: 'yezzenia_buyer_concierge',
          summary:
            `¡Hola! Qué gusto saludarte, soy Yezzenia, tu asistente especializada en repuestos OEM en APEX OEM CR.\n\n` +
            `En tu cuenta veo ${garageBikes.length} motocicleta(s) en tu garaje (${bikeSummary}) y ${activeOrders.length} orden(es) activa(s).\n` +
            `Puedo ayudarte con compatibilidad exacta por código OEM, precios en dólares y colones con tipo de cambio BCCR, comparación entre OEM y genéricos, mantenimiento según las horas de motor, tiempos de entrega o el estado de tus compras.`,
          sources_cited: ['Mi Garaje APEX', 'Catálogo APEX OEM CR'],
          data: { garage_bikes: garageBikes, active_orders_count: activeOrders.length },
        };
      } else if (intent === 'oem_vs_generic') {
        coreResult = {
          agent_key: 'oem_vs_generic_guide',
          agent_number: 8,
          agent_name: 'Yezzenia · Guía OEM vs Genéricos',
          engine: 'yezzenia_oem_specialist',
          summary:
            `Diferencia entre repuesto Original OEM y Genérico / Aftermarket:\n\n` +
            `• Tolerancias y metalurgia exacta: un repuesto OEM se fabrica con las especificaciones exactas de marca (ej. Yamaha, KTM, Honda, Kawasaki, Husqvarna, GasGas), cuidando holguras de pistón, aleación térmica y dureza en empaques y retenes.\n` +
            `• Encaje sin adaptaciones: respeta los pares de apriete (torque Nm) del manual de fábrica y evita desgastes prematuros o fugas por pequeñas variaciones dimensionales comunes en genéricos.\n` +
            `• Respaldo y trazabilidad: cada pieza OEM en APEX OEM CR incluye número de parte verificable (o reemplazo oficial del fabricante) y cobertura de garantía con talleres afiliados verificados.\n\n` +
            `Si deseas comparar una pieza específica o verificar un código OEM para tu moto, dime el código o el nombre del repuesto y lo reviso contigo.`,
          sources_cited: ['Catálogo APEX OEM CR', 'Políticas Oficiales APEX OEM CR'],
          data: { grounded: true, topic: 'oem_vs_generic' },
        };
      } else if (intent === 'shipping_payments_cr') {
        const rateInfo = await Promise.resolve()
          .then(() => rateService.getCurrentRate())
          .catch(() => ({ sell_rate: 512.8, buy_rate: 504.2, source: 'BCCR' }));
        const sellRate = Number(rateInfo?.sell_rate || 512.8);
        coreResult = {
          agent_key: 'shipping_payments_cr',
          agent_number: 2,
          agent_name: 'Yezzenia · Logística y Pagos Costa Rica',
          engine: 'yezzenia_logistics_bccr',
          summary:
            `Así funcionan las compras, pagos y entregas en Costa Rica con APEX OEM CR:\n\n` +
            `• Entrega local inmediata en CR: de 1 a 3 días hábiles en la GAM (2 a 5 días en zonas rurales) con talleres verificados.\n` +
            `• Importación OEM bajo pedido: de 7 a 10 días hábiles en la GAM (9 a 12 días en resto del país) con seguimiento puerta a puerta y desglose previo de flete aéreo, arancel e IVA 13%.\n` +
            `• Moneda y Tipo de Cambio BCCR: hoy el tipo de cambio de referencia está en ₡${sellRate.toFixed(2)} por USD (${rateInfo?.source || 'BCCR'}). Puedes cotizar y pagar de forma transparente según el taller o modalidad que elijas (contacto directo en taller o logística integral).\n\n` +
            `Si tienes una pieza en mente, indícamela para calcularte el monto exacto en colones y dólares.`,
          sources_cited: ['Tipo de cambio oficial BCCR', 'Cálculo de importación e IVA CR'],
          data: { sell_rate: sellRate, source: rateInfo?.source || 'BCCR' },
        };
      } else if (intent === 'warranty_and_privacy' || intent === 'privacy_customer') {
        const includeWarranty = intent === 'warranty_and_privacy';
        coreResult = {
          agent_key: intent,
          agent_number: 8,
          agent_name: includeWarranty
            ? 'Yezzenia · Garantías y Privacidad'
            : 'Yezzenia · Privacidad y Derechos del Cliente',
          engine: 'yezzenia_customer_care',
          summary:
            (includeWarranty
              ? `Cobertura de Garantía y Devoluciones en APEX OEM CR:\n` +
                `• Cada oferta local o importada muestra sus días de garantía y condiciones directamente antes de confirmar tu orden.\n` +
                `• Si un repuesto presenta defecto de fábrica o no corresponde al código OEM adquirido, puedes abrir un reclamo de garantía con fotografía desde la sección Mis Órdenes para gestionar reposición o reembolso.\n\n`
              : '') +
            `Protección de tus Datos Personales (Ley N.° 8968 en Costa Rica):\n` +
            `• Resguardamos tu información personal bajo consentimiento expreso y estrictas medidas de confidencialidad.\n` +
            `• En cualquier momento puedes ejercer tus derechos de acceso, corrección o solicitud de eliminación/baja de datos desde "Mi Perfil y Privacidad", manteniendo únicamente los comprobantes contables que exige la ley tributaria.\n` +
            `• Ningún otro comprador ni taller no autorizado puede ver tu información privada.`,
          sources_cited: ['Políticas Oficiales APEX OEM CR'],
          data: { grounded: true, ley_8968: true },
        };
      } else if (intent === 'part_requests_status') {
        const openReqs = buyerPartRequests.filter((r) => r.status !== PART_REQUEST_STATUSES.CERRADA);
        const summary =
          buyerPartRequests.length === 0
            ? 'Aún no tienes solicitudes personalizadas de repuestos. Si no encuentras una pieza en el catálogo, puedes crear una solicitud desde "Mis Solicitudes" para que los talleres afiliados te envíen cotizaciones.'
            : `Tienes ${openReqs.length} solicitud(es) activa(s) de ${buyerPartRequests.length} registrada(s).\n` +
              buyerPartRequests
                .slice(0, 4)
                .map((r) => `• ${r.part_name}${r.requested_oem_code ? ` (${r.requested_oem_code})` : ''}: estado "${r.status}" · urgencia ${r.urgency}`)
                .join('\n');
        coreResult = {
          agent_key: 'part_requests_status',
          agent_number: 8,
          agent_name: 'Yezzenia · Tus Solicitudes OEM',
          engine: 'sequelize_part_requests',
          summary,
          sources_cited: ['Solicitudes de repuestos OEM'],
          data: { requests_count: buyerPartRequests.length, requests: buyerPartRequests },
        };
      } else if (intent === 'compatibility') {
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
          agent_name: 'Yezzenia · Estado de Pedidos',
          engine: 'sequelize_orders_live',
          summary,
          sources_cited: ['Seguimiento de órdenes APEX'],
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
        // Nunca volcar fragmentos literales (.md) en respuestas de chat; priorizar pieza/contexto conversacional limpio.
        const matchedPart =
          step1MatchedPart ||
          (await findCandidateOemPart({
            query: message,
            motorcycle_id: payload.motorcycle_id || garageBikes[0]?.motorcycle_id,
          }));
        if (matchedPart) {
          coreResult = await runCustomsAndBccrQuoteAgent(actorUser, {
            ...payload,
            oem_part_id: matchedPart.id,
            query: message,
          });
        } else {
          const rag = await ragRetriever(message, { topK: 2, minScore: 0.25 }).catch(() => ({
            found: false,
            citations: [],
          }));
          const hasRelevantTopic = Boolean(rag?.found && Array.isArray(rag.citations) && rag.citations.length > 0);
          const topicTitles = hasRelevantTopic
            ? rag.citations.map((c) => c?.title || 'Políticas APEX OEM CR').slice(0, 2).join(' y ')
            : null;
          coreResult = {
            agent_key: 'assistant_context',
            agent_number: 8,
            agent_name: 'Yezzenia · Asistente APEX OEM CR',
            engine: 'yezzenia_conversational_context',
            summary: hasRelevantTopic
              ? `¡Con gusto! Sobre ${topicTitles} en APEX OEM CR, puedo explicarte nuestros términos de servicio, cobertura de garantía de repuestos OEM, logística en Costa Rica o tus derechos de privacidad bajo la Ley N.° 8968. Cuéntame exactamente qué duda tienes respecto a tu motocicleta, compra o cuenta para ayudarte.`
              : `¡Hola! Soy Yezzenia, tu asesora especializada en APEX OEM CR. En tu cuenta tienes ${garageBikes.length} motocicleta(s) en tu garaje (${garageBikes.map((b) => `${b.brand} ${b.model}`).join(', ') || 'ninguna registrada'}) y ${activeOrders.length} orden(es) activa(s). ¿En qué repuesto original OEM, cotización con BCCR e IVA 13%, mantenimiento por horómetro o pedido te ayudo hoy?`,
            sources_cited: ['Mi Garaje APEX', 'Catálogo APEX OEM CR'],
            data: {
              grounded: true,
              topic_hints: hasRelevantTopic ? rag.citations.map((c) => c?.title).filter(Boolean) : [],
            },
          };
        }
      }

      const displaySources = sanitizeDisplaySources(coreResult.sources_cited, role);
      const step1BuyerContext = {
        garage_bikes: garageBikes,
        active_orders: activeOrders.slice(0, 5),
        part_requests: buyerPartRequests.slice(0, 5),
        matched_oem_part: step1MatchedPart
          ? {
              id: step1MatchedPart.id,
              oem_code: step1MatchedPart.oem_code,
              name: step1MatchedPart.name,
              system_name: step1MatchedPart.system_name,
              reference_usd: Number(step1MatchedPart.reference_usd || 0),
            }
          : null,
        bccr_rate: buyerRateInfo,
        ...(coreResult.data && typeof coreResult.data === 'object' ? coreResult.data : {}),
      };

      const {
        replyText: finalReply,
        decision: synthesizedDecision,
        llmMetadata,
      } = await synthesizeYezzeniaRoleReply({
        role,
        readOnly: false,
        userQuery: message,
        agentNumber: coreResult.agent_number || 8,
        agentName: coreResult.agent_name || 'Yezzenia · Asistente APEX OEM CR',
        structuredContext: step1BuyerContext,
        deterministicSummary: coreResult.summary,
        citations: displaySources,
      });

      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

      const [, actionApplied] = await Promise.all([
        logSafeExecution({
          agentNumber: coreResult.agent_number || 8,
          agentName: coreResult.agent_name || 'Yezzenia · Asistente APEX OEM CR',
          actorUser,
          rawInput: message,
          summary: finalReply,
          sourcesCited: displaySources,
          latencyMs,
        }),
        persistPriorityAlertIfHigh({
          decision: synthesizedDecision || null,
          agentNumber: coreResult.agent_number || 8,
          agentName: coreResult.agent_name || 'Yezzenia · Asistente APEX OEM CR',
          actorUser,
        }),
      ]);

      return {
        reply: finalReply,
        summary: finalReply,
        role: actorUser?.role,
        read_only: false,
        decision: synthesizedDecision || null,
        action_applied: actionApplied,
        execution_mode: 'razonamiento_llm_con_datos',
        agent_used: coreResult.agent_key,
        agent_name: coreResult.agent_name,
        engine: `${coreResult.engine} (${llmMetadata.provider})`,
        llm_metadata: llmMetadata,
        latency_ms: latencyMs,
        sources_cited: displaySources,
        action_links: roleActionLinks,
        executable_actions: [],
        user_context: {
          role: actorUser?.role,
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

    getAiHealthDiagnostics() {
      const diag = readSafeAiDiagnostics();
      return {
        has_openrouter_key: Boolean(diag?.has_openrouter_key),
        has_gemini_key: Boolean(diag?.has_gemini_key),
        has_deepseek_key: Boolean(diag?.has_deepseek_key),
        has_openai_key: Boolean(diag?.has_openai_key),
        provider: diag?.provider || 'openrouter',
        openrouter_model: diag?.openrouter_model || 'openai/gpt-4o-mini',
        gemini_model: diag?.gemini_model || 'gemini-2.5-flash',
        last_error: diag?.last_error || null,
        last_success_at: diag?.last_success_at || null,
      };
    },
  };
}

export const aiAgentService = createAiAgentService();
export default aiAgentService;
