import { USER_ROLES } from '../../config/constants.js';

const ALL_AUTHENTICATED_ROLES = [
  USER_ROLES.COMPRADOR,
  USER_ROLES.COLABORADOR,
  USER_ROLES.ADMIN,
  USER_ROLES.AUDITOR,
];

export const ARCHITECTURE_LAYERS = Object.freeze([
  {
    layer: 1,
    key: 'discovery_compatibility',
    name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    short_label: 'Capa 1 · OEM & 3D',
  },
  {
    layer: 2,
    key: 'quoting_workshops_warranty',
    name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    short_label: 'Capa 2 · Cotización & Talleres',
  },
  {
    layer: 3,
    key: 'executive_finance_compliance',
    name: 'Capa 3 · Dirección, Finanzas BCCR y Ley 8968',
    short_label: 'Capa 3 · Finanzas & Ley 8968',
  },
  {
    layer: 4,
    key: 'autonomous_supervision_ops',
    name: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    short_label: 'Capa 4 · Autónomos CR',
  },
]);

export const AGENT_REGISTRY = Object.freeze([
  {
    agent_number: 1,
    name: 'Buscador Inteligente OEM',
    visibility: 'visible',
    architecture_layer: 1,
    layer_key: 'discovery_compatibility',
    layer_name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Busca piezas en OemPart por código, texto o síntoma, resuelve cadenas de reemplazo superseded_by_code y resume disponibilidad local CR vs. importación.',
  },
  {
    agent_number: 2,
    name: 'Validador de Compatibilidad por Moto/Año',
    visibility: 'visible',
    architecture_layer: 1,
    layer_key: 'discovery_compatibility',
    layer_name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Cruza UserGarage y reemplazos OEM para dictaminar compatible_exacto, compatible_por_reemplazo_oem, no_compatible o evidencia_insuficiente.',
  },
  {
    agent_number: 3,
    name: 'Asistente Contextual dentro del Visor 3D',
    visibility: 'visible',
    architecture_layer: 1,
    layer_key: 'discovery_compatibility',
    layer_name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Combina nodo 3D (mesh_node_id), piezas adyacentes del ensamble, citas técnicas RAG y stock activo en Costa Rica.',
  },
  {
    agent_number: 4,
    name: 'Comparador Inteligente Local vs. Importación',
    visibility: 'visible',
    architecture_layer: 2,
    layer_key: 'quoting_workshops_warranty',
    layer_name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Construye matriz comparativa con pricingService (cheapest_offer, fastest_offer, savings_crc y days_saved) sobre ofertas aprobadas.',
  },
  {
    agent_number: 5,
    name: 'Asistente de Solicitudes de Piezas No Publicadas',
    visibility: 'visible',
    architecture_layer: 1,
    layer_key: 'discovery_compatibility',
    layer_name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    allowed_roles: [USER_ROLES.COMPRADOR, USER_ROLES.ADMIN],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Detecta códigos OEM candidatos o reemplazados, clasifica criticidad (inmoviliza_moto vs. preventivo) y prepara estructura para PartRequest.',
  },
  {
    agent_number: 6,
    name: 'Cotizador y Armador Inteligente de Kits de Mantenimiento',
    visibility: 'visible',
    architecture_layer: 2,
    layer_key: 'quoting_workshops_warranty',
    layer_name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    allowed_roles: [USER_ROLES.COMPRADOR, USER_ROLES.COLABORADOR, USER_ROLES.ADMIN],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Filtra piezas de desgaste/mantenimiento por motocicleta (con respaldo del catálogo vehicular) y calcula kit local vs. importación y ahorro.',
  },
  {
    agent_number: 7,
    name: 'Copiloto del Taller Colaborador',
    visibility: 'visible',
    architecture_layer: 2,
    layer_key: 'quoting_workshops_warranty',
    layer_name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    allowed_roles: [USER_ROLES.COLABORADOR, USER_ROLES.ADMIN],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Pre-valida formato OEM, evidence_url, desviación de tarifa >40% antes de moderación y coherencia de días de entrega.',
  },
  {
    agent_number: 8,
    name: 'Asistente Conversacional con RAG Técnico y de Políticas',
    visibility: 'visible',
    architecture_layer: 2,
    layer_key: 'quoting_workshops_warranty',
    layer_name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Sintetiza evidencia RAG con citas verificables, puntaje de respaldo y sugerencia de derivación a Agente #5 o #9 según intención.',
  },
  {
    agent_number: 9,
    name: 'Analista de Reclamos y Garantías',
    visibility: 'visible',
    architecture_layer: 2,
    layer_key: 'quoting_workshops_warranty',
    layer_name: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Analiza WarrantyClaim cruzando evidencia, detalle técnico y ventana de garantía sin cerrar automáticamente el caso (auto_closed: false).',
  },
  {
    agent_number: 10,
    name: 'Analista de Reportes Ejecutivos',
    visibility: 'visible',
    architecture_layer: 3,
    layer_key: 'executive_finance_compliance',
    layer_name: 'Capa 3 · Dirección, Finanzas BCCR y Ley 8968',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Consolida métricas operativas e indicadores compuestos (catalog_coverage_pct, workshop_approval_rate_pct y operational_bottleneck).',
  },
  {
    agent_number: 11,
    name: 'Asistente Contable y de Conciliación',
    visibility: 'visible',
    architecture_layer: 3,
    layer_key: 'executive_finance_compliance',
    layer_name: 'Capa 3 · Dirección, Finanzas BCCR y Ley 8968',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Desglosa conciliación USD/CRC (pieza, flete, aduana, entrega, margen plataforma vs. liquidación a talleres) contra tasa oficial BCCR.',
  },
  {
    agent_number: 12,
    name: 'Auditor de Cumplimiento Ley N.° 8968',
    visibility: 'segundo_plano',
    architecture_layer: 3,
    layer_key: 'executive_finance_compliance',
    layer_name: 'Capa 3 · Dirección, Finanzas BCCR y Ley 8968',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Calcula compliance_score (0-100) evaluando políticas vigentes, consentimientos, usuarios anonimizados y solicitudes ARCO pendientes/retenidas.',
  },
  {
    agent_number: 13,
    name: 'Moderador Automático de Originalidad y Publicaciones',
    visibility: 'segundo_plano',
    architecture_layer: 4,
    layer_key: 'autonomous_supervision_ops',
    layer_name: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    allowed_roles: [USER_ROLES.ADMIN],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Evalúa autenticidad OEM, vigencia superseded_by_code, validez documental de evidence_url y coherencia logística availability_type vs. delivery_days en cola pendiente_aprobacion.',
  },
  {
    agent_number: 14,
    name: 'Detector de Anomalías de Precios y Fraude',
    visibility: 'segundo_plano',
    architecture_layer: 4,
    layer_key: 'autonomous_supervision_ops',
    layer_name: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Realiza análisis estadístico de precios comparando desviación vs. reference_usd y mediana entre talleres para detectar sobreprecio (>40%) y dumping_subvaloracion (<-40%).',
  },
  {
    agent_number: 15,
    name: 'Orquestador de Alertas de Stock Local, Rebajas y Horómetro CRM',
    visibility: 'segundo_plano',
    architecture_layer: 4,
    layer_key: 'autonomous_supervision_ops',
    layer_name: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.COLABORADOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Detecta stock inmediato en Costa Rica, rebajas bajo referencia OEM y cruza motos en UserGarage con horómetro alto para alimentar postventa CRM.',
  },
  {
    agent_number: 16,
    name: 'Monitor Predictivo de Trazabilidad Logística',
    visibility: 'segundo_plano',
    architecture_layer: 4,
    layer_key: 'autonomous_supervision_ops',
    layer_name: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    allowed_roles: [USER_ROLES.ADMIN, USER_ROLES.AUDITOR],
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Aplica SLA diferenciado (24h local CR vs. 72h importación) sobre órdenes en_transito para clasificar riesgo_moderado y critico_estancado.',
  },
  {
    agent_number: 17,
    name: 'Recomendador de Deseos y Compra Complementaria',
    visibility: 'visible',
    architecture_layer: 1,
    layer_key: 'discovery_compatibility',
    layer_name: 'Capa 1 · Descubrimiento, Compatibilidad y Visor 3D',
    allowed_roles: ALL_AUTHENTICATED_ROLES,
    engine: 'razonamiento_llm_con_datos',
    execution_mode: 'razonamiento_llm_con_datos',
    description:
      'Analiza pedidos, WishlistAlert y UserGarage para sugerir repuestos OEM complementarios en MySQL y otorgar descuento automático por cliente frecuente (3+ pedidos) del 12%.',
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
