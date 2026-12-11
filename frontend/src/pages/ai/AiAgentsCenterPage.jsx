import { useEffect, useState } from 'react';
import {
  Cpu,
  Sparkles,
  Lock,
  CheckCircle2,
  Send,
  ShieldCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
  History,
  Wrench,
  DollarSign,
  Clock,
  Layers,
  AlertTriangle,
  Database,
  Play,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiError, httpClient } from '../../api/httpClient';
import { catalogService } from '../../services/catalogService.js';
import { integrationService } from '../../services/integrationService.js';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { AiDecisionCard } from '../../components/ui/AiDecisionCard';

const SPECIALIZED_META = [
  {
    key: 'compatibility',
    title: 'Compatibilidad y Garaje OEM',
    subtitle: 'Valida encaje contra UserGarage y OemPart, torque de montaje y equivalentes.',
    icon: Wrench,
  },
  {
    key: 'customs_quote',
    title: 'Cotizador y Logística Aduanal CR',
    subtitle: 'Consulta WorkshopInventory y BCCR para desglose USD/CRC, IVA 13%, arancel y entrega.',
    icon: DollarSign,
  },
  {
    key: 'motor_hours_diagnosis',
    title: 'Diagnóstico de Horómetro y Mantenimiento',
    subtitle: 'Cruza MotorHourReading y MotorcycleMaintenancePlan para recomendar servicio y OEM.',
    icon: Clock,
  },
];

const ARCHITECTURE_LAYERS = [
  {
    layer: 1,
    key: 'discovery_compatibility',
    shortLabel: 'Capa 1 · OEM, 3D & Recomendador',
    title: 'Capa 1 · Descubrimiento, Compatibilidad, Visor 3D y Recomendador',
    summary: 'Agentes 1, 2, 3, 5 y 17 · Reemplazos OEM, garaje, visor 3D, solicitudes y compra complementaria.',
  },
  {
    layer: 2,
    key: 'quoting_workshops_warranty',
    shortLabel: 'Capa 2 · Cotización & RAG',
    title: 'Capa 2 · Cotización BCCR, Talleres y Garantías',
    summary: 'Agentes #4, #6, #7, #8 y #9 · Matriz local/import, kits, pre-moderación y RAG.',
  },
  {
    layer: 3,
    key: 'executive_finance_compliance',
    shortLabel: 'Capa 3 · Dirección & Ley 8968',
    title: 'Capa 3 · Dirección, Finanzas BCCR y Ley N.° 8968',
    summary: 'Agentes #10, #11 y #12 · Cobertura, liquidación talleres/plataforma y score ARCO.',
  },
  {
    layer: 4,
    key: 'autonomous_supervision_ops',
    shortLabel: 'Capa 4 · Autónomos CR',
    title: 'Capa 4 · Motores Autónomos de Riesgo, CRM y Logística',
    summary: 'Agentes #13, #14, #15 y #16 · Autenticidad OEM, mediana, horómetro CRM y SLA 24h/72h.',
  },
];

const AGENT_DEMO_PRESETS = Object.freeze({
  1: {
    tables: ['oem_parts', 'motorcycle_catalog', 'workshop_inventories'],
    businessRule: 'Resuelve búsqueda por código OEM o texto, detecta reemplazos superseded_by_code y resume stock CR.',
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00' },
  },
  2: {
    tables: ['oem_parts', 'user_garages', 'motorcycle_catalog'],
    businessRule: 'Cruza la pieza OEM y su sucesor contra las motos en UserGarage para dictaminar compatibilidad en 4 estados.',
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00' },
  },
  3: {
    tables: ['oem_parts', 'model_3d_assets', 'workshop_inventories'],
    businessRule: 'Combina el nodo 3D seleccionado (mesh_node_id) con piezas adyacentes, citas RAG y stock local.',
    demoQuery: 'Part1',
    demoContext: { oem_code: '5TA-11311-00-00', mesh_node_id: 'Part1' },
  },
  4: {
    tables: ['oem_parts', 'workshop_inventories', 'workshops', 'exchange_rate_logs'],
    businessRule: 'Construye matriz comparativa local CR vs. importación con BCCR, IVA 13% y ahorro en colones.',
    demoQuery: '5TA-11311-00-00',
    demoContext: { oem_code: '5TA-11311-00-00', delivery_zone: 'gam' },
  },
  5: {
    tables: ['oem_parts', 'part_requests', 'motorcycle_catalog'],
    businessRule: 'Clasifica criticidad (inmoviliza_moto vs. preventivo) y sugiere códigos OEM para piezas no publicadas.',
    demoQuery: 'Pistón forjado medida A para motor 250cc',
    demoContext: { part_name: 'Pistón forjado medida A', symptom: 'Pérdida de compresión en cilindro' },
  },
  6: {
    tables: ['oem_parts', 'motorcycle_catalog', 'maintenance_kits', 'exchange_rate_logs'],
    businessRule: 'Arma kits de mantenimiento con piezas de desgaste de la moto y calcula ahorro local vs. importación.',
    demoQuery: 'Yamaha YZ250F',
    demoContext: { motoHint: 'Yamaha YZ250F', delivery_zone: 'gam' },
  },
  7: {
    tables: ['oem_parts', 'workshop_inventories'],
    businessRule: 'Pre-valida formato OEM, evidence_url, desviación >40% frente a referencia y días de entrega.',
    demoQuery: '5TA-11311-00-00',
    demoContext: {
      oem_code: '5TA-11311-00-00',
      availability_type: 'inmediato_cr',
      delivery_days: 2,
      price_usd: 325,
      evidence_url: '/uploads/evidences/factura-oem-demo.pdf',
    },
  },
  8: {
    tables: ['legal_policies', 'oem_parts', 'audit_logs'],
    businessRule: 'Recupera fragmentos RAG técnicos y normativos Ley N.° 8968 con score y sugerencia de escalamiento.',
    demoQuery: '¿Cómo funciona la garantía de repuestos OEM y el programa 4=1 en Costa Rica?',
    demoContext: {
      question: '¿Cómo funciona la garantía de repuestos OEM y el programa 4=1 en Costa Rica?',
    },
  },
  9: {
    tables: ['warranty_claims', 'orders', 'workshops'],
    businessRule: 'Evalúa evidencia, detalle técnico y ventana de garantía en días sin autocerrar el caso (auto_closed: false).',
    demoQuery: 'Auditar reclamos de garantía abiertos y ventana de cobertura',
    demoContext: { warranty_window_days: 30 },
  },
  10: {
    tables: ['users', 'workshops', 'oem_parts', 'motorcycle_catalog', 'orders'],
    businessRule: 'Consolida cobertura de catálogo, tasa de aprobación de talleres y cuello operativo en vivo.',
    demoQuery: 'Consolidar métricas ejecutivas y cuello de botella operativo',
    demoContext: {},
  },
  11: {
    tables: ['orders', 'payment_transactions', 'exchange_rate_logs'],
    businessRule: 'Concilia totales USD/CRC de órdenes contra tasa BCCR, margen plataforma (8%) y liquidación a talleres.',
    demoQuery: 'Conciliación financiera USD/CRC y liquidación de talleres BCCR',
    demoContext: {},
  },
  12: {
    tables: ['legal_policies', 'user_consents', 'users', 'data_deletion_requests'],
    businessRule: 'Calcula compliance_score (0-100) según políticas activas, consentimientos y bajas ARCO Ley 8968.',
    demoQuery: 'Evaluar compliance_score Ley N.° 8968 y solicitudes ARCO',
    demoContext: {},
  },
  13: {
    tables: ['workshop_inventories', 'oem_parts', 'workshops'],
    businessRule: 'Audita cola pendiente_aprobacion verificando vigencia superseded_by_code, factura y logística.',
    demoQuery: 'Auditar autenticidad y evidencia en cola pendiente_aprobacion',
    demoContext: {},
  },
  14: {
    tables: ['workshop_inventories', 'oem_parts'],
    businessRule: 'Calcula mediana por repuesto y marca sobreprecios (>40%) o dumping (<-40%) contra reference_usd.',
    demoQuery: 'Analizar desviación estadística de precios y dumping en ofertas',
    demoContext: {},
  },
  15: {
    tables: ['workshop_inventories', 'user_garages', 'hour_meter_devices', 'crm_leads'],
    businessRule: 'Detecta stock inmediato CR, rebajas y motos con horómetro alto para seguimiento CRM postventa.',
    demoQuery: 'Cruzar stock local CR y horómetros para alertas CRM',
    demoContext: {},
  },
  16: {
    tables: ['orders', 'order_tracking_events'],
    businessRule: 'Monitorea SLA diferenciado (24h local CR vs. 72h importación) en órdenes activas en tránsito.',
    demoQuery: 'Auditar SLA logístico 24h local CR vs. 72h importación',
    demoContext: { local_sla_hours: 24, import_sla_hours: 72 },
  },
  17: {
    tables: ['orders', 'order_items', 'wishlist_alerts', 'user_garages', 'oem_parts'],
    businessRule: 'Analiza compras previas y Wishlist para recomendar piezas OEM complementarias con 12% descuento si >= 3 pedidos.',
    demoQuery: 'Recomendar repuestos complementarios con descuento por 3 pedidos',
    demoContext: { limit: 6 },
  },
});

function inferAgentLayer(agent) {
  if (agent?.architecture_layer) {
    return (
      ARCHITECTURE_LAYERS.find((l) => l.layer === Number(agent.architecture_layer)) ||
      ARCHITECTURE_LAYERS[0]
    );
  }
  const num = Number(agent?.agent_number || 1);
  if ([1, 2, 3, 5, 17].includes(num)) return ARCHITECTURE_LAYERS[0];
  if ([4, 6, 7, 8, 9].includes(num)) return ARCHITECTURE_LAYERS[1];
  if ([10, 11, 12].includes(num)) return ARCHITECTURE_LAYERS[2];
  return ARCHITECTURE_LAYERS[3];
}

function formatModuleTitle(rawName) {
  return String(rawName || 'Módulo Operativo')
    .replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')
    .trim();
}

function buildAgentPayload(agentNumber, rawText, selectedMotoId, selectedPartId, deliveryZone) {
  const text = String(rawText || '').trim();
  const motoIdNum = Number.parseInt(String(selectedMotoId || ''), 10) || undefined;
  const partIdNum = Number.parseInt(String(selectedPartId || ''), 10) || undefined;

  switch (Number(agentNumber)) {
    case 1:
      return { query: text, ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}) };
    case 2:
      return {
        ...(partIdNum ? { oem_part_id: partIdNum } : {}),
        ...(text ? { oem_code: text } : {}),
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
      };
    case 3:
      return { ...(text ? { oem_code: text, mesh_node_id: text } : {}) };
    case 4:
      return {
        ...(partIdNum ? { part_id: partIdNum } : {}),
        delivery_zone: deliveryZone || 'gam',
        query: text,
      };
    case 5:
      return { part_name: text || 'Kit OEM MX', ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}) };
    case 6:
      return { ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}), delivery_zone: deliveryZone || 'gam' };
    case 7:
      return { oem_code: text };
    case 8:
      return { question: text };
    case 9:
      return Number.parseInt(text, 10) ? { claim_id: Number.parseInt(text, 10) } : {};
    case 16: {
      const customHours = Number.parseInt(text, 10);
      return customHours > 0 ? { stale_hours: customHours } : {};
    }
    case 17:
      return {
        limit: 6,
        ...(text ? { query: text } : {}),
        ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}),
      };
    default:
      return text ? { query: text } : {};
  }
}

function StructuredOrchestratorInsights({ data }) {
  if (!data || typeof data !== 'object') return null;

  const verdictStyles = {
    compatible_exacto: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    compatible_por_reemplazo_oem: 'bg-[#F3E8FF] text-[#6D28D9] border-[#6D28D9]/25',
    no_compatible: 'bg-rose-50 text-rose-700 border-rose-200',
    evidencia_insuficiente: 'bg-amber-50 text-amber-800 border-amber-200',
  };

  return (
    <div className="space-y-2.5">
      {/* Dictamen 4 estados (Agente #2) o Criticidad (#5) */}
      {(data.verdict || data.criticality) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5">
          {data.verdict && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                verdictStyles[data.verdict] || verdictStyles.evidencia_insuficiente
              }`}
            >
              Dictamen: {data.verdict}
            </span>
          )}
          {data.evaluated_vehicle?.motorcycle_id && (
            <span className="font-mono-tech text-[11px] text-[#52525B]">
              Vehículo evaluado: {data.evaluated_vehicle.brand || 'Moto'}{' '}
              {data.evaluated_vehicle.model || `#${data.evaluated_vehicle.motorcycle_id}`}
              {data.evaluated_vehicle.year ? ` (${data.evaluated_vehicle.year})` : ''}
            </span>
          )}
          {data.criticality && (
            <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
              Criticidad: {data.criticality}
            </span>
          )}
        </div>
      )}

      {/* Matriz comparativa (#4) o Kit (#6) */}
      {data.comparison_matrix && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 text-[11px]">
          <div>
            <span className="text-[#52525B] block">Oferta más económica</span>
            <strong className="font-mono-tech text-[#09090B]">
              {data.comparison_matrix.cheapest_offer
                ? `₡${Number(data.comparison_matrix.cheapest_offer.comparable_total_crc).toLocaleString('es-CR')}`
                : 'Sin ofertas'}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Entrega más rápida</span>
            <strong className="font-mono-tech text-[#09090B]">
              {data.comparison_matrix.fastest_offer
                ? `${data.comparison_matrix.fastest_offer.delivery_days} días (${data.comparison_matrix.fastest_offer.channel_type})`
                : 'N/D'}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Ahorro / Tiempo</span>
            <strong className="font-mono-tech text-emerald-700">
              ₡{Number(data.comparison_matrix.savings_crc || 0).toLocaleString('es-CR')} · -
              {data.comparison_matrix.days_saved || 0}d
            </strong>
          </div>
        </div>
      )}

      {/* Escalamiento RAG (#8) */}
      {data.escalation_suggestion && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{data.escalation_suggestion.reason}</span>
        </div>
      )}

      {/* KPIs Ejecutivos (#10), Contables (#11) y Cumplimiento (#12) */}
      {(data.catalog_coverage_pct !== undefined ||
        data.reconciliation ||
        data.compliance_score !== undefined) && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          {data.catalog_coverage_pct !== undefined && (
            <>
              <div>
                <span className="text-[#52525B] block">Cobertura Catálogo</span>
                <strong>{data.catalog_coverage_pct}%</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Aprobación Talleres</span>
                <strong>{data.workshop_approval_rate_pct}%</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Cuello de Botella</span>
                <strong className="text-[#6D28D9]">{data.operational_bottleneck}</strong>
              </div>
            </>
          )}
          {data.reconciliation && (
            <>
              <div>
                <span className="text-[#52525B] block">Liquidación Talleres</span>
                <strong>${data.reconciliation.workshop_settlement_usd} USD</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Margen Plataforma</span>
                <strong className="text-[#6D28D9]">
                  ${data.reconciliation.estimated_platform_margin_usd} USD
                </strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Varianza BCCR</span>
                <strong>₡{data.reconciliation.bccr_variance_crc}</strong>
              </div>
            </>
          )}
          {data.compliance_score !== undefined && (
            <>
              <div>
                <span className="text-[#52525B] block">Score Ley N.° 8968</span>
                <strong className="text-[#6D28D9]">{data.compliance_score} / 100</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Consentimientos</span>
                <strong>{data.totalConsents}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">ARCO Pend. / Reten.</span>
                <strong>
                  {data.pendingDeletionRequests} / {data.retainedDeletionRequests}
                </strong>
              </div>
            </>
          )}
        </div>
      )}

      {/* Capa 4: Moderación #13, Precios #14, Horómetro CRM #15 y SLA #16 */}
      {(data.evaluations || data.anomalies || data.garage_maintenance_opportunities || data.sla_policy) && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          {Array.isArray(data.evaluations) && (
            <>
              <div>
                <span className="text-[#52525B] block">En Cola Moderación</span>
                <strong>{data.evaluated_count} ítems</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Riesgo Alto</span>
                <strong className="text-rose-700">{data.high_risk_count}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">OEM Reemplazados</span>
                <strong className="text-[#6D28D9]">{data.obsolete_oem_count ?? 0}</strong>
              </div>
            </>
          )}
          {Array.isArray(data.anomalies) && (
            <>
              <div>
                <span className="text-[#52525B] block">Ofertas Analizadas</span>
                <strong>{data.analyzed_count}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Sobreprecio (&gt;40%)</span>
                <strong className="text-rose-700">{data.overpriced_count ?? 0}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Dumping (&lt;-40%)</span>
                <strong className="text-amber-700">{data.dumping_count ?? 0}</strong>
              </div>
            </>
          )}
          {Array.isArray(data.garage_maintenance_opportunities) && (
            <>
              <div>
                <span className="text-[#52525B] block">Alertas Stock / Precio</span>
                <strong>{data.alerts_count}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Oportunidades Horómetro</span>
                <strong className="text-[#6D28D9]">{data.garage_alerts_count}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Destino CRM</span>
                <strong>postventa_horometro</strong>
              </div>
            </>
          )}
          {data.sla_policy && (
            <>
              <div>
                <span className="text-[#52525B] block">SLA Local / Import</span>
                <strong>
                  {data.sla_policy.local_cr_hours}h / {data.sla_policy.importacion_hours}h
                </strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Riesgo Moderado</span>
                <strong className="text-amber-700">{data.moderate_risk_count ?? 0}</strong>
              </div>
              <div>
                <span className="text-[#52525B] block">Crítico Estancado</span>
                <strong className="text-rose-700">{data.critical_stalled_count ?? 0}</strong>
              </div>
            </>
          )}
        </div>
      )}

      {/* Recomendador de Deseos y Compra Complementaria */}
      {Array.isArray(data.recommendations) && (
        <div className="rounded-xl border border-[#DDD6FE] bg-white p-3 space-y-2 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech">
            <span className="font-bold text-[#6D28D9]">
              Pedidos válidos: {data.totalOrders ?? 0} · Sugerencias: {data.recommendations.length}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                data.discountEligible
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {data.discountEligible
                ? `${data.discountPercent}% Descuento Desbloqueado (3+ pedidos)`
                : `Faltan ${data.ordersRemainingForDiscount ?? 3} pedido(s) para 12% DTO`}
            </span>
          </div>
          {data.recommendations.length > 0 && (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {data.recommendations.slice(0, 4).map((rec) => (
                <div key={rec.part_id || rec.oem_code} className="rounded-lg bg-[#F5F5F7] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-1 font-mono-tech font-bold text-[#09090B]">
                    <span>{rec.oem_code}</span>
                    <span className="text-[#6D28D9]">
                      ${Number(rec.discounted_usd ?? rec.reference_usd ?? 0).toFixed(2)} USD
                    </span>
                  </div>
                  <p className="truncate text-[10px] text-[#52525B]">{rec.name}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AiAgentsCenterPage() {
  const { user, isAdmin, isAuditor } = useAuth();
  const canViewAiLogs = isAdmin || isAuditor;

  const [agents, setAgents] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);

  const [agentGroupTab, setAgentGroupTab] = useState('layers'); // 'layers' | 'specialized'
  const [selectedLayerFilter, setSelectedLayerFilter] = useState(0); // 0 = todas las 4 capas
  const [selectedSpecializedKey, setSelectedSpecializedKey] = useState('compatibility');
  const [selectedAgentNum, setSelectedAgentNum] = useState(1);

  const [selectedMotoId, setSelectedMotoId] = useState('');
  const [selectedPartId, setSelectedPartId] = useState('');
  const [deliveryZone, setDeliveryZone] = useState('gam');
  const [promptInput, setPromptInput] = useState('');
  const [loadingAgents, setLoadingAgents] = useState(true);

  const [executing, setExecuting] = useState(false);
  const [execError, setExecError] = useState('');
  const [execResult, setExecResult] = useState(null);

  const [activeBottomTab, setActiveBottomTab] = useState('response');
  const [aiLogs, setAiLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [agentPage, setAgentPage] = useState(1);
  const [logsPage, setLogsPage] = useState(1);

  const loadWorkspaceData = async () => {
    setLoadingAgents(true);
    try {
      const [agentsRes, vehiclesRes, partsRes] = await Promise.allSettled([
        httpClient.get('/ai/agents'),
        catalogService.listVehicles({ limit: 50 }),
        catalogService.listParts({ limit: 25, page: 1 }),
      ]);

      if (agentsRes.status === 'fulfilled') {
        const list = Array.isArray(agentsRes.value?.data?.data?.agents)
          ? agentsRes.value.data.data.agents
          : [];
        setAgents(list);
        const defaultEnabled = list.find((a) => a.enabled_for_user) || list[0];
        if (defaultEnabled) {
          setSelectedAgentNum(defaultEnabled.agent_number);
        }
      } else {
        const apiErr = extractApiError(agentsRes.reason);
        setExecError(apiErr.message || 'No fue posible cargar el registro de agentes.');
      }

      if (vehiclesRes.status === 'fulfilled') {
        const vList = Array.isArray(vehiclesRes.value?.items) ? vehiclesRes.value.items : [];
        setVehicles(vList);
        if (vList[0]?.id) {
          setSelectedMotoId(String(vList[0].id));
        }
      }

      if (partsRes.status === 'fulfilled') {
        const pList = Array.isArray(partsRes.value?.items) ? partsRes.value.items : [];
        setParts(pList);
        if (pList[0]?.id) {
          setSelectedPartId(String(pList[0].id));
        }
      }
    } finally {
      setLoadingAgents(false);
    }
  };

  const loadLogs = async () => {
    if (!canViewAiLogs) return;
    setLoadingLogs(true);
    try {
      const { data } = await httpClient.get('/ai/logs', { params: { limit: 40 } });
      setAiLogs(Array.isArray(data?.data) ? data.data : []);
    } catch {
      // Silencioso para roles sin acceso
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadWorkspaceData();
    if (canViewAiLogs) {
      loadLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewAiLogs]);

  const selectedAgent =
    agents.find((a) => Number(a.agent_number) === Number(selectedAgentNum)) || null;

  const handleExecute = async (e) => {
    e.preventDefault();
    setExecError('');
    setExecuting(true);
    setActiveBottomTab('response');

    try {
      let result = null;
      if (agentGroupTab === 'specialized') {
        result = await integrationService.executeSpecializedAgent({
          agent_key: selectedSpecializedKey,
          ...(selectedMotoId ? { motorcycle_id: Number(selectedMotoId) } : {}),
          ...(selectedPartId ? { oem_part_id: Number(selectedPartId) } : {}),
          ...(promptInput.trim() ? { query: promptInput.trim() } : {}),
          delivery_zone: deliveryZone,
        });
      } else if (selectedAgent) {
        const payload = buildAgentPayload(
          selectedAgent.agent_number,
          promptInput,
          selectedMotoId,
          selectedPartId,
          deliveryZone
        );
        const { data } = await httpClient.post(
          `/ai/agents/${selectedAgent.agent_number}/execute`,
          payload
        );
        result = data?.data || null;
      }

      setExecResult(result);
      if (canViewAiLogs) {
        loadLogs();
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setExecError(apiErr.message || 'No se pudo ejecutar el agente seleccionado.');
    } finally {
      setExecuting(false);
    }
  };

  const handleRunLiveDemo = async (agent) => {
    const agentNum = Number(agent?.agent_number || 1);
    const preset = AGENT_DEMO_PRESETS[agentNum] || {
      tables: ['oem_parts', 'audit_logs'],
      businessRule: agent?.description || '',
      demoQuery: 'Consulta técnica APEX OEM CR',
      demoContext: {},
    };

    setAgentGroupTab('layers');
    setSelectedAgentNum(agentNum);
    setPromptInput(preset.demoQuery || '');
    setExecError('');
    setExecuting(true);
    setActiveBottomTab('response');

    try {
      const baseContext = { ...(preset.demoContext || {}) };

      // Resolver moto real si aplica (ej. Agente #6 requiere motorcycle_id)
      let resolvedMotoId = selectedMotoId ? Number(selectedMotoId) : undefined;
      if (baseContext.motoHint) {
        const hintWords = String(baseContext.motoHint).toLowerCase().split(/\s+/).filter(Boolean);
        let matchedMoto = vehicles.find((v) =>
          hintWords.every((w) => `${v.brand} ${v.model}`.toLowerCase().includes(w))
        );
        if (!matchedMoto && hintWords[0]) {
          const remoteMotos = await catalogService
            .listVehicles({ brand: hintWords[0], model: hintWords[1] || undefined, limit: 10 })
            .catch(() => null);
          matchedMoto = remoteMotos?.items?.[0] || null;
        }
        if (!matchedMoto) matchedMoto = vehicles[0] || null;
        if (matchedMoto?.id) {
          resolvedMotoId = Number(matchedMoto.id);
          setSelectedMotoId(String(matchedMoto.id));
        }
        delete baseContext.motoHint;
      } else if (agentNum === 6 && !resolvedMotoId && vehicles[0]?.id) {
        resolvedMotoId = Number(vehicles[0].id);
        setSelectedMotoId(String(vehicles[0].id));
      }

      // Resolver repuesto real cuando el agente requiere ID explícito (ej. Agente #2, #4)
      let resolvedPartId = selectedPartId ? Number(selectedPartId) : undefined;
      const targetCode = String(baseContext.oem_code || '').trim();
      if (targetCode) {
        let matchedPart = parts.find(
          (p) => String(p.oem_code || '').toLowerCase() === targetCode.toLowerCase()
        );
        if (!matchedPart) {
          const remoteRes = await catalogService.listParts({ oem_code: targetCode, limit: 1 }).catch(() => null);
          matchedPart = remoteRes?.items?.[0] || null;
        }
        if (matchedPart?.id) {
          resolvedPartId = Number(matchedPart.id);
          setSelectedPartId(String(matchedPart.id));
        } else if (!resolvedPartId && parts[0]?.id) {
          resolvedPartId = Number(parts[0].id);
        }
      } else if (!resolvedPartId && parts[0]?.id) {
        resolvedPartId = Number(parts[0].id);
      }

      const payload = {
        ...buildAgentPayload(
          agentNum,
          preset.demoQuery,
          resolvedMotoId,
          resolvedPartId,
          baseContext.delivery_zone || deliveryZone
        ),
        ...baseContext,
        ...(agentNum === 4 && resolvedPartId ? { part_id: resolvedPartId } : {}),
        ...(agentNum === 6 && resolvedMotoId ? { motorcycle_id: resolvedMotoId } : {}),
      };

      const { data } = await httpClient.post(`/ai/agents/${agentNum}/execute`, payload);
      setExecResult(data?.data || null);
      if (canViewAiLogs) {
        loadLogs();
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setExecError(apiErr.message || `No se pudo probar el Agente #${agentNum} en vivo.`);
    } finally {
      setExecuting(false);
    }
  };

  const shownAgents =
    selectedLayerFilter === 0
      ? agents
      : agents.filter((a) => inferAgentLayer(a).layer === selectedLayerFilter);

  const {
    pageItems: pagedAgents,
    currentPage: safeAgentPage,
    totalPages: totalAgentPages,
    totalItems: totalAgentItems,
  } = paginateItems(shownAgents, agentPage, 4);

  const {
    pageItems: pagedLogs,
    currentPage: safeLogsPage,
    totalPages: totalLogsPages,
    totalItems: totalLogsItems,
  } = paginateItems(aiLogs, logsPage, 4);

  const activeSpecializedMeta =
    SPECIALIZED_META.find((m) => m.key === selectedSpecializedKey) || SPECIALIZED_META[0];
  const activeLayerMeta = inferAgentLayer(selectedAgent);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Encabezado Fijo */}
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
                4 Capas de Arquitectura · {agents.length || 17} Agentes Sequelize + BCCR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] text-[#52525B]">
                <ShieldCheck className="h-3 w-3 text-[#6D28D9]" />
                RBAC + Anti-Inyección · Rol: {user?.role}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Centro de Agentes Técnicos y Auditoría APEX OEM CR
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              loadWorkspaceData();
              if (canViewAiLogs) loadLogs();
            }}
            disabled={loadingAgents}
            className="ios-btn-secondary px-3.5 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAgents ? 'animate-spin' : ''}`} />
            Actualizar datos
          </button>
        </div>
      </section>

      {/* Consola Principal con Scroll Interno Exclusivo */}
      <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
        {/* Columna Izquierda: 4 Capas + 17 Agentes */}
        <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="shrink-0 space-y-2.5">
            <IosSegmentedTabs
              value={agentGroupTab}
              onChange={(val) => {
                setAgentGroupTab(val);
                setAgentPage(1);
                setExecError('');
              }}
              tabs={[
                { id: 'layers', label: `4 Capas (${agents.length || 17} Agentes)` },
                { id: 'specialized', label: 'Consultas Rápidas (3)' },
              ]}
            />

            {agentGroupTab === 'layers' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLayerFilter(0);
                    setAgentPage(1);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    selectedLayerFilter === 0
                      ? 'bg-[#6D28D9] text-white'
                      : 'bg-[#F5F5F7] text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Todas ({agents.length})
                </button>
                {ARCHITECTURE_LAYERS.map((layer) => {
                  const countInLayer = agents.filter(
                    (a) => inferAgentLayer(a).layer === layer.layer
                  ).length;
                  return (
                    <button
                      key={layer.layer}
                      type="button"
                      onClick={() => {
                        setSelectedLayerFilter(layer.layer);
                        setAgentPage(1);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        selectedLayerFilter === layer.layer
                          ? 'bg-[#6D28D9] text-white'
                          : 'bg-[#F5F5F7] text-[#52525B] hover:text-[#09090B]'
                      }`}
                      title={layer.summary}
                    >
                      {layer.shortLabel} ({countInLayer})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {agentGroupTab === 'specialized' ? (
            <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-2.5">
              {SPECIALIZED_META.map((item) => {
                const Icon = item.icon;
                const isSelected = selectedSpecializedKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSelectedSpecializedKey(item.key);
                      setExecError('');
                    }}
                    className={`ios-card flex w-full flex-col gap-1.5 p-4 text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                        <Icon className="h-3.5 w-3.5" />
                        SEQUELIZE MYSQL
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Conectado
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-[#09090B]">{item.title}</h2>
                    <p className="text-xs leading-relaxed text-[#52525B]">{item.subtitle}</p>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-2">
                {selectedLayerFilter > 0 && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#F3E8FF]/60 px-3 py-2 text-[11px] text-[#52525B]">
                    <strong className="text-[#6D28D9]">
                      {ARCHITECTURE_LAYERS.find((l) => l.layer === selectedLayerFilter)?.title}:
                    </strong>{' '}
                    {ARCHITECTURE_LAYERS.find((l) => l.layer === selectedLayerFilter)?.summary}
                  </div>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2 items-start content-start">
                  {pagedAgents.map((agent) => {
                    const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
                    const layerInfo = inferAgentLayer(agent);
                    const preset = AGENT_DEMO_PRESETS[Number(agent.agent_number)] || null;
                    return (
                      <article
                        key={agent.agent_number}
                        className={`ios-card flex h-auto flex-col justify-between gap-2.5 p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                            : 'hover:border-[#6D28D9]/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAgentNum(agent.agent_number);
                            if (preset?.demoQuery) setPromptInput(preset.demoQuery);
                          }}
                          className="text-left w-full"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                              <Layers className="h-3 w-3" />#{agent.agent_number} ·{' '}
                              {layerInfo.shortLabel}
                            </span>
                            {agent.enabled_for_user ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Habilitado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                                <Lock className="h-2.5 w-2.5" />
                                {agent.allowed_roles.join('/')}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1.5 text-xs font-bold text-[#09090B]">
                            {formatModuleTitle(agent.name)}
                          </h3>
                          <p className="mt-1 text-[11px] leading-snug text-[#52525B]">
                            {preset?.businessRule || agent.description}
                          </p>
                        </button>

                        {preset?.tables && (
                          <div className="space-y-1 border-t border-[#E5E7EB]/80 pt-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <Database className="h-3 w-3 shrink-0 text-[#6D28D9]" />
                              {preset.tables.map((tbl) => (
                                <span
                                  key={tbl}
                                  className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold text-[#18181B]"
                                >
                                  {tbl}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={executing || !agent.enabled_for_user}
                          onClick={() => handleRunLiveDemo(agent)}
                          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            agent.enabled_for_user
                              ? 'border border-[#6D28D9]/30 bg-[#F3E8FF]/70 text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white disabled:opacity-50'
                              : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#71717A] cursor-not-allowed'
                          }`}
                        >
                          <Play className="h-3 w-3" />
                          Probar en Vivo (1 Clic)
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>

              <IosPagination
                currentPage={safeAgentPage}
                totalPages={totalAgentPages}
                totalItems={totalAgentItems}
                itemLabel="agentes"
                onPageChange={setAgentPage}
              />
            </>
          )}
        </div>

        {/* Columna Derecha: Parámetros Reales + Resultados */}
        <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="shrink-0 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
                  {agentGroupTab === 'specialized'
                    ? 'Consulta Real ORM'
                    : `#${selectedAgent?.agent_number || ''} · ${activeLayerMeta.shortLabel}`}
                </span>
                <h2 className="text-sm font-bold text-[#09090B]">
                  {agentGroupTab === 'specialized'
                    ? activeSpecializedMeta.title
                    : selectedAgent
                      ? formatModuleTitle(selectedAgent.name)
                      : 'Cargando módulo...'}
                </h2>
              </div>

              {agentGroupTab !== 'specialized' && selectedAgent && !selectedAgent.enabled_for_user && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                  <Lock className="h-3 w-3" />
                  Requiere rol: {selectedAgent.allowed_roles.join(' / ')}
                </span>
              )}
            </div>

            <form onSubmit={handleExecute} className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={selectedMotoId}
                  onChange={(e) => setSelectedMotoId(e.target.value)}
                  aria-label="Seleccionar motocicleta"
                  className="ios-input py-1.5 text-xs"
                >
                  <option value="">Garaje del usuario / Auto</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.brand} {v.model} ({v.year})
                    </option>
                  ))}
                </select>

                <select
                  value={selectedPartId}
                  onChange={(e) => setSelectedPartId(e.target.value)}
                  aria-label="Seleccionar repuesto OEM"
                  className="ios-input py-1.5 text-xs"
                >
                  <option value="">Buscar por consulta de texto</option>
                  {parts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.oem_code} · {p.name}
                    </option>
                  ))}
                </select>

                <select
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value)}
                  aria-label="Zona de entrega CR"
                  className="ios-input py-1.5 text-xs"
                >
                  <option value="gam">Zona GAM (CR)</option>
                  <option value="nacional">Resto del País (CR)</option>
                </select>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="Código OEM, síntoma, nombre de repuesto o consulta normativa..."
                  className="ios-input py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={executing}
                  className="ios-btn-primary shrink-0 px-4 py-2 text-xs"
                >
                  {executing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {executing ? 'Consultando MySQL...' : 'Ejecutar consulta real'}
                </button>
              </div>
            </form>

            {execError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{execError}</span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2">
              <IosSegmentedTabs
                value={activeBottomTab}
                onChange={(val) => {
                  setActiveBottomTab(val);
                  if (val === 'logs') loadLogs();
                }}
                tabs={[
                  { id: 'response', label: 'Resultado ORM y Capas' },
                  ...(canViewAiLogs
                    ? [{ id: 'logs', label: `Bitácora IA (${aiLogs.length})`, icon: History }]
                    : []),
                ]}
              />
            </div>
          </div>

          {activeBottomTab === 'response' ? (
            execResult ? (
              <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 rounded-2xl border border-[#6D28D9]/25 bg-[#F5F5F7] p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                    <Cpu className="h-3.5 w-3.5" />
                    {execResult.layer_name
                      ? `${execResult.layer_name} · ${execResult.agent_name}`
                      : execResult.agent_name || execResult.engine}
                  </span>
                  <span className="font-mono-tech rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#09090B]">
                    {execResult.latency_ms ?? 0} ms
                  </span>
                </div>

                <p className="whitespace-pre-line leading-relaxed text-[#18181B]">
                  {execResult.summary}
                </p>

                <AiDecisionCard
                  decision={execResult.decision}
                  actionApplied={execResult.action_applied}
                  executionMode={execResult.execution_mode}
                  title={`Decisión IA · ${execResult.agent_name || 'Motor APEX'}`}
                />

                {Array.isArray(execResult.sources_cited) && execResult.sources_cited.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {execResult.sources_cited.map((src, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {src}
                      </span>
                    ))}
                  </div>
                )}

                <StructuredOrchestratorInsights data={execResult.data} />

                {execResult.data?.torque_specs && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-white p-3 space-y-1">
                    <div className="font-bold text-[#6D28D9]">
                      Especificación de Montaje · {execResult.data.torque_specs.assembly}
                    </div>
                    <p className="font-mono-tech text-[11px] text-[#09090B]">
                      {execResult.data.torque_specs.torque_nm}
                    </p>
                    <p className="text-[11px] text-[#52525B]">{execResult.data.torque_specs.notes}</p>
                  </div>
                )}

                {execResult.data?.customs_breakdown && (
                  <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
                    <div>
                      <span className="text-[#52525B] block">Tipo cambio BCCR</span>
                      <strong>₡{Number(execResult.data.exchange_rate?.sell_rate || 0).toFixed(2)}</strong>
                    </div>
                    <div>
                      <span className="text-[#52525B] block">IVA 13% + Arancel</span>
                      <strong>
                        ${execResult.data.customs_breakdown.iva_13_usd} + $
                        {execResult.data.customs_breakdown.import_duty_usd}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#52525B] block">Total Importación</span>
                      <strong>
                        ${execResult.data.customs_breakdown.total_import_usd} / ₡
                        {Math.round(execResult.data.customs_breakdown.total_import_crc).toLocaleString('es-CR')}
                      </strong>
                    </div>
                  </div>
                )}

                {execResult.data && (
                  <details className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <summary className="cursor-pointer font-semibold text-[#52525B]">
                      Ver detalle completo de registros Sequelize
                    </summary>
                    <pre className="mt-2 max-h-44 overflow-auto font-mono-tech text-[10px] text-[#18181B]">
                      {JSON.stringify(execResult.data, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                Selecciona una de las 4 capas arquitectónicas (17 agentes), pulsa &quot;Probar en Vivo (1 Clic)&quot; o ejecuta una consulta especializada para analizar compatibilidad, precios, compra complementaria OEM, Ley N.° 8968 o SLA logístico.
              </div>
            )
          ) : (
            <div className="flex flex-1 min-h-0 flex-col justify-between gap-2 overflow-hidden">
              {loadingLogs ? (
                <div className="flex-1 animate-pulse rounded-2xl bg-[#F5F5F7]" />
              ) : aiLogs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] text-xs text-[#52525B]">
                  Sin registros en la bitácora de auditoría.
                </div>
              ) : (
                <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-2">
                  {pagedLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                        <span className="font-bold text-[#6D28D9]">
                          {formatModuleTitle(log.agent_name)} · {log.user_role}
                        </span>
                        <span className="text-[#52525B]">
                          {log.status} · {log.latency_ms}ms
                        </span>
                      </div>
                      <p className="line-clamp-2 text-[11px] text-[#18181B]">{log.output_summary}</p>
                    </div>
                  ))}
                </div>
              )}

              <IosPagination
                currentPage={safeLogsPage}
                totalPages={totalLogsPages}
                totalItems={totalLogsItems}
                itemLabel="ejecuciones IA"
                onPageChange={setLogsPage}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AiAgentsCenterPage;
