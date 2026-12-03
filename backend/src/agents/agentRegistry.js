import { USER_ROLES } from '../config/constants.js';

const ALL_AUTHENTICATED_ROLES = [
  USER_ROLES.COMPRADOR,
  USER_ROLES.COLABORADOR,
  USER_ROLES.ADMIN,
  USER_ROLES.AUDITOR,
];

export const AGENT_REGISTRY = Object.freeze([
  {
    agent_number: 1,
    name: 'Buscador Inteligente OEM',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Busca piezas OEM en OemPart por código, texto o síntoma técnico.',
  },
  {
    agent_number: 2,
    name: 'Validador de Compatibilidad por Moto/Año',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Cruza el garaje del comprador contra el catálogo OEM para dictaminar compatibilidad.',
  },
  {
    agent_number: 3,
    name: 'Asistente Contextual dentro del Visor 3D',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Explica función técnica, montaje y piezas adyacentes del nodo 3D seleccionado.',
  },
  {
    agent_number: 4,
    name: 'Comparador Inteligente Local vs. Importación',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Resume ofertas reales aprobadas delegando cálculos monetarios a pricingService.',
  },
  {
    agent_number: 5,
    name: 'Asistente de Solicitudes de Piezas No Publicadas',
    visibility: 'visible',
    allowed_roles: [USER_ROLES.COMPRADOR, USER_ROLES.ADMIN],
    engine: 'determinista_con_llm',
    description: 'Estructura solicitudes técnicas de piezas no publicadas y sugiere códigos OEM.',
  },
  {
    agent_number: 6,
    name: 'Cotizador y Armador Inteligente de Kits de Mantenimiento',
    visibility: 'visible',
    allowed_roles: [USER_ROLES.COMPRADOR, USER_ROLES.COLABORADOR, USER_ROLES.ADMIN],
    engine: 'determinista_con_llm',
    description: 'Agrupa piezas de mantenimiento por motocicleta y calcula totales vía pricingService.',
  },
  {
    agent_number: 7,
    name: 'Copiloto del Taller Colaborador',
    visibility: 'visible',
    allowed_roles: [USER_ROLES.COLABORADOR, USER_ROLES.ADMIN],
    engine: 'determinista_con_llm',
    description: 'Estandariza ficha técnica de inventario y valida formato de código OEM antes de moderación.',
  },
  {
    agent_number: 8,
    name: 'Asistente Conversacional con RAG Técnico y de Políticas',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Responde consultas con citas verificables de ragKnowledgeBase o declara falta de evidencia.',
  },
  {
    agent_number: 9,
    name: 'Analista de Reclamos y Garantías',
    visibility: 'visible',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'determinista_con_llm',
    description: 'Clasifica evidencia de WarrantyClaim y sugiere acción sin cerrar el caso automáticamente.',
  },
  {
    agent_number: 10,
    name: 'Analista de Reportes Ejecutivos',
    visibility: 'visible',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'determinista_con_llm',
    description: 'Consolida métricas de catálogo, talleres y órdenes para dirección y auditoría.',
  },
  {
    agent_number: 11,
    name: 'Asistente Contable y de Conciliación',
    visibility: 'visible',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'determinista_con_llm',
    description: 'Concilia ingresos, fletes, tributos y montos USD/CRC con exchangeRateService.',
  },
  {
    agent_number: 12,
    name: 'Auditor de Cumplimiento Ley N.° 8968',
    visibility: 'segundo_plano',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'determinista_con_llm',
    description: 'Verifica consentimientos activos y solicitudes ARCO de baja pendientes o retenidas.',
  },
  {
    agent_number: 13,
    name: 'Moderador Automático de Originalidad y Publicaciones',
    visibility: 'segundo_plano',
    allowed_roles: [USER_ROLES.ADMIN],
    engine: 'determinista_con_llm',
    description: 'Evalúa ítems en pendiente_aprobacion por coherencia OEM, precio y evidencia antes de producción.',
  },
  {
    agent_number: 14,
    name: 'Detector de Anomalías de Precios y Fraude',
    visibility: 'segundo_plano',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'determinista_con_llm',
    description: 'Detecta desviaciones de precio >40% respecto al valor de referencia OEM.',
  },
  {
    agent_number: 15,
    name: 'Orquestador de Alertas de Precio y Disponibilidad',
    visibility: 'segundo_plano',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.COLABORADOR],
    engine: 'determinista_con_llm',
    description: 'Identifica stock local inmediato o reducciones de precio para alertas a compradores.',
  },
  {
    agent_number: 16,
    name: 'Monitor Predictivo de Trazabilidad Logística',
    visibility: 'segundo_plano',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'determinista_con_llm',
    description: 'Detecta órdenes en tránsito sin actualización reciente de hitos logísticos.',
  },
]);

export function getAgentDefinition(agentNumber) {
  const num = Number.parseInt(String(agentNumber), 10);
  return AGENT_REGISTRY.find((agent) => agent.agent_number === num) || null;
}

export function listAgentsForRole(userRole) {
  return AGENT_REGISTRY.map((agent) => ({
    ...agent,
    enabled_for_user: agent.allowed_roles.includes(userRole),
  }));
}
