import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  History,
  Info,
  Layers,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiError, httpClient } from '../../api/httpClient';
import { catalogService } from '../../services/catalogService.js';
import { integrationService } from '../../services/integrationService.js';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
  scrollWindowToTop,
} from '../../components/ui/IosUiControls';
import { AiDecisionCard } from '../../components/ui/AiDecisionCard';
import {
  ARCHITECTURE_LAYERS,
  SPECIALIZED_AGENT_SPECS,
  buildAgentPayload,
  formatModuleTitle,
  getAgentUiSpec,
  inferAgentLayer,
} from './agentSpecsCatalog.js';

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
      {/* Agente #1: Resumen candidatos OEM */}
      {data.availability_summary && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          <div>
            <span className="text-[#52525B] block">Candidatos OEM</span>
            <strong>{data.availability_summary.total_candidates ?? 0}</strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Con Ofertas Aprobadas</span>
            <strong className="text-emerald-700">
              {data.availability_summary.with_approved_offers ?? 0}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Con Reemplazo Vigente</span>
            <strong className="text-[#6D28D9]">
              {data.availability_summary.with_superseded_chain ?? 0}
            </strong>
          </div>
        </div>
      )}

      {/* Agente #2 o #5: Dictamen o Criticidad */}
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
              Vehículo: {data.evaluated_vehicle.brand || 'Moto'}{' '}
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

      {/* Agente #3: Contexto 3D */}
      {data.local_stock_summary && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          <div>
            <span className="text-[#52525B] block">Pieza 3D</span>
            <strong className="truncate block">
              {data.selected_part?.oem_code || 'Sin nodo directo'}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Piezas Adyacentes</span>
            <strong>{Array.isArray(data.adjacent_parts) ? data.adjacent_parts.length : 0}</strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Ofertas Activas CR</span>
            <strong className="text-emerald-700">
              {data.local_stock_summary.selected_approved_offers ?? 0}
            </strong>
          </div>
        </div>
      )}

      {/* Agente #4: Matriz comparativa */}
      {data.comparison_matrix && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 text-[11px]">
          <div>
            <span className="text-[#52525B] block">Oferta más económica</span>
            <strong className="font-mono-tech text-[#09090B]">
              {data.comparison_matrix.cheapest_offer
                ? `₡${Number(data.comparison_matrix.cheapest_offer.comparable_total_crc).toLocaleString('es-CR')}`
                : 'Sin ofertas CR'}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Entrega más rápida</span>
            <strong className="font-mono-tech text-[#09090B]">
              {data.comparison_matrix.fastest_offer
                ? `${data.comparison_matrix.fastest_offer.delivery_days} días`
                : 'Según importación'}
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

      {/* Agente #6: Kit de Mantenimiento */}
      {Array.isArray(data.kit_parts) && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          <div>
            <span className="text-[#52525B] block">Piezas del Kit</span>
            <strong>{data.kit_parts.length} componentes</strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Local vs. Importación</span>
            <strong>
              ₡{Number(data.local_total_crc || 0).toLocaleString('es-CR')} vs. ₡
              {Number(data.import_total_crc || 0).toLocaleString('es-CR')}
            </strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Ahorro Local Est.</span>
            <strong className="text-emerald-700">
              ₡{Number(data.estimated_savings_crc || 0).toLocaleString('es-CR')}
            </strong>
          </div>
        </div>
      )}

      {/* Agente #7: Pre-validación del taller */}
      {data.ready_for_moderation !== undefined && (
        <div className="rounded-xl border border-[#DDD6FE] bg-white p-3 space-y-2 text-[11px]">
          <div className="grid gap-2 sm:grid-cols-3 font-mono-tech">
            <div>
              <span className="text-[#52525B] block">Apto Moderación</span>
              <strong className={data.ready_for_moderation ? 'text-emerald-700' : 'text-amber-700'}>
                {data.ready_for_moderation ? 'Listo' : 'Con observaciones'}
              </strong>
            </div>
            <div>
              <span className="text-[#52525B] block">Desviación Tarifa</span>
              <strong className={data.price_warning_over_40pct ? 'text-rose-700' : 'text-[#09090B]'}>
                {data.price_deviation_pct ?? 0}%
              </strong>
            </div>
            <div>
              <span className="text-[#52525B] block">Logística</span>
              <strong className={data.delivery_coherent ? 'text-emerald-700' : 'text-rose-700'}>
                {data.delivery_coherent ? 'Coherente' : data.delivery_issue || 'Incoherente'}
              </strong>
            </div>
          </div>
          {Array.isArray(data.observations) && data.observations.length > 0 && (
            <ul className="list-disc pl-4 text-[#52525B] space-y-0.5">
              {data.observations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Agente #8: RAG & Escalamiento */}
      {data.escalation_suggestion && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{data.escalation_suggestion.reason}</span>
        </div>
      )}

      {/* Agente #9: Garantías */}
      {Array.isArray(data.analyzed_claims) && (
        <div className="grid gap-2 sm:grid-cols-3 rounded-xl border border-[#DDD6FE] bg-white p-3 font-mono-tech text-[11px]">
          <div>
            <span className="text-[#52525B] block">Reclamos Evaluados</span>
            <strong>{data.analyzed_claims.length}</strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Con Evidencia</span>
            <strong>{data.analyzed_claims.filter((c) => c.has_evidence).length}</strong>
          </div>
          <div>
            <span className="text-[#52525B] block">Cierre Automático</span>
            <strong className="text-[#6D28D9]">{data.auto_closed ? 'Sí' : 'No (Humano)'}</strong>
          </div>
        </div>
      )}

      {/* Agentes #10, #11, #12 */}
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

      {/* Capa 4: Agentes #13, #14, #15, #16 */}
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

      {/* Agente #17: Recomendador de Deseos y Compra Complementaria */}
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

function AgentInfoModal({
  infoContext,
  executing,
  onClose,
  onRunExample,
}) {
  useEffect(() => {
    if (!infoContext) return undefined;
    const handleEsc = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [infoContext, onClose]);

  if (!infoContext) return null;

  const { mode, agent, spec } = infoContext;
  const isEnabled = mode === 'specialized' ? true : Boolean(agent?.enabled_for_user);
  const badgeLabel =
    mode === 'specialized'
      ? `Consulta Rápida #${spec.agent_number}`
      : `Agente #${agent?.agent_number} · ${inferAgentLayer(agent).shortLabel}`;
  const titleText =
    mode === 'specialized' ? spec.title : formatModuleTitle(agent?.name);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha técnica de ${titleText}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-card-lg flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                {badgeLabel}
              </span>
              {mode === 'agent' && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    isEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-[#52525B]'
                  }`}
                >
                  {isEnabled ? 'Habilitado para tu rol' : `Roles: ${agent?.allowed_roles?.join(' / ')}`}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-[#09090B]">{titleText}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha técnica"
            className="rounded-full border border-[#E5E7EB] p-1.5 text-[#52525B] transition hover:bg-[#F5F5F7] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 space-y-4 overflow-y-auto p-6 text-xs">
          <section className="space-y-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              ¿Qué hace este agente?
            </h3>
            <p className="leading-relaxed text-[#18181B]">{spec.whatItDoes}</p>
          </section>

          <section className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              Entradas que necesita (Inputs)
            </h3>
            <ul className="space-y-2">
              {(spec.inputs || []).map((inp, idx) => (
                <li
                  key={idx}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#E5E7EB]/80 bg-[#F5F5F7]/50 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-[#09090B]">{inp.name}</span>
                    <p className="mt-0.5 text-[11px] text-[#52525B]">{inp.description}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      inp.required
                        ? 'bg-[#F3E8FF] text-[#6D28D9]'
                        : 'bg-white border border-[#E5E7EB] text-[#52525B]'
                    }`}
                  >
                    {inp.required ? 'Obligatorio' : 'Opcional'}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-1.5 rounded-2xl border border-[#E5E7EB] bg-white p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              Salida esperada (Output)
            </h3>
            <p className="leading-relaxed text-[#18181B]">{spec.expectedOutput}</p>
          </section>

          <section className="space-y-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF]/70 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              Cómo ejecutar la prueba manualmente (paso a paso)
            </h3>
            <ol className="space-y-1.5 list-decimal pl-4 text-[#18181B]">
              {(spec.manualSteps || []).map((stepText, idx) => (
                <li key={idx} className="leading-relaxed">
                  {stepText}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F5F5F7]/60 px-6 py-3.5">
          <button type="button" onClick={onClose} className="ios-btn-secondary px-4 py-2 text-xs">
            Cerrar
          </button>
          <button
            type="button"
            disabled={executing || !isEnabled}
            onClick={() => onRunExample(infoContext)}
            className="ios-btn-primary px-4 py-2 text-xs"
          >
            {executing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {isEnabled
              ? 'Cargar este ejemplo y probar ahora'
              : `Requiere rol ${agent?.allowed_roles?.join(' / ')}`}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

export function AiAgentsCenterPage() {
  const { user, isAdmin, isAuditor } = useAuth();
  const canViewAiLogs = isAdmin || isAuditor;

  const [agents, setAgents] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);

  const [agentGroupTab, setAgentGroupTab] = useState('layers'); // 'layers' | 'specialized'
  const [selectedLayerFilter, setSelectedLayerFilter] = useState(0);
  const [selectedSpecializedKey, setSelectedSpecializedKey] = useState('compatibility');
  const [selectedAgentNum, setSelectedAgentNum] = useState(1);

  const [selectedMotoId, setSelectedMotoId] = useState('');
  const [selectedPartId, setSelectedPartId] = useState('');
  const [deliveryZone, setDeliveryZone] = useState('gam');
  const [promptInput, setPromptInput] = useState('5TA-11311-00-00');
  const [offerPriceUsd, setOfferPriceUsd] = useState('325');
  const [offerAvailability, setOfferAvailability] = useState('inmediato_cr');
  const [offerDeliveryDays, setOfferDeliveryDays] = useState('2');
  const [loadingAgents, setLoadingAgents] = useState(true);

  const [executing, setExecuting] = useState(false);
  const [execError, setExecError] = useState('');
  const [execResult, setExecResult] = useState(null);
  const [infoModalContext, setInfoModalContext] = useState(null);

  const [activeBottomTab, setActiveBottomTab] = useState('response');
  const [aiLogs, setAiLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [agentPage, setAgentPage] = useState(1);
  const [logsPage, setLogsPage] = useState(1);

  const resolveExampleTargets = async (baseContext = {}, forceMotoId, forcePartId) => {
    let resolvedMotoId = forceMotoId || selectedMotoId;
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
        resolvedMotoId = String(matchedMoto.id);
      }
    } else if (!resolvedMotoId && vehicles[0]?.id) {
      resolvedMotoId = String(vehicles[0].id);
    }

    let resolvedPartId = forcePartId || selectedPartId;
    let resolvedPartCode = '';
    const targetCode = String(baseContext.oem_code || '').trim();
    if (targetCode) {
      let matchedPart = parts.find(
        (p) => String(p.oem_code || '').toLowerCase() === targetCode.toLowerCase()
      );
      if (!matchedPart) {
        const remoteRes = await catalogService
          .listParts({ oem_code: targetCode, limit: 1 })
          .catch(() => null);
        matchedPart = remoteRes?.items?.[0] || null;
      }
      if (matchedPart?.id) {
        resolvedPartId = String(matchedPart.id);
        resolvedPartCode = matchedPart.oem_code || targetCode;
      } else {
        resolvedPartCode = targetCode;
        if (!resolvedPartId && parts[0]?.id) {
          resolvedPartId = String(parts[0].id);
        }
      }
    } else {
      const existingPart =
        parts.find((p) => String(p.id) === String(resolvedPartId)) || parts[0] || null;
      if (existingPart?.id) {
        resolvedPartId = String(existingPart.id);
        resolvedPartCode = existingPart.oem_code || '';
      }
    }

    return {
      resolvedMotoId,
      resolvedPartId,
      resolvedPartCode,
    };
  };

  const applyPresetToForm = (spec, resolvedTargets) => {
    const baseContext = spec?.demoContext || {};
    if (resolvedTargets?.resolvedMotoId) {
      setSelectedMotoId(resolvedTargets.resolvedMotoId);
    }
    if (resolvedTargets?.resolvedPartId) {
      setSelectedPartId(resolvedTargets.resolvedPartId);
    }
    if (baseContext.delivery_zone) {
      setDeliveryZone(baseContext.delivery_zone);
    }
    if (baseContext.price_usd !== undefined) {
      setOfferPriceUsd(String(baseContext.price_usd));
    }
    if (baseContext.availability_type) {
      setOfferAvailability(baseContext.availability_type);
    }
    if (baseContext.delivery_days !== undefined) {
      setOfferDeliveryDays(String(baseContext.delivery_days));
    }
    setPromptInput(spec?.demoQuery ?? '');
  };

  const loadWorkspaceData = async () => {
    setLoadingAgents(true);
    try {
      const [agentsRes, vehiclesRes, partsRes] = await Promise.allSettled([
        httpClient.get('/ai/agents'),
        catalogService.listVehicles({ limit: 50 }),
        catalogService.listParts({ limit: 25, page: 1 }),
      ]);

      let defaultAgent = null;
      if (agentsRes.status === 'fulfilled') {
        const list = Array.isArray(agentsRes.value?.data?.data?.agents)
          ? agentsRes.value.data.data.agents
          : [];
        setAgents(list);
        defaultAgent = list.find((a) => a.enabled_for_user) || list[0] || null;
        if (defaultAgent) {
          setSelectedAgentNum(defaultAgent.agent_number);
          const initSpec = getAgentUiSpec(defaultAgent);
          setPromptInput(initSpec.demoQuery ?? '');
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
      // Silencioso si no aplica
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
  const activeSpecializedSpec =
    SPECIALIZED_AGENT_SPECS.find((m) => m.key === selectedSpecializedKey) ||
    SPECIALIZED_AGENT_SPECS[0];
  const activeSpec =
    agentGroupTab === 'specialized' ? activeSpecializedSpec : getAgentUiSpec(selectedAgent);
  const activeLayerMeta = inferAgentLayer(selectedAgent);
  const selectedPartObj = parts.find((p) => String(p.id) === String(selectedPartId)) || null;

  const handleSelectAgentCard = async (agent) => {
    const num = Number(agent?.agent_number || 1);
    const spec = getAgentUiSpec(agent);
    setAgentGroupTab('layers');
    setSelectedAgentNum(num);
    setExecError('');
    const resolved = await resolveExampleTargets(spec.demoContext || {});
    applyPresetToForm(spec, resolved);
  };

  const handleSelectSpecializedCard = async (spec) => {
    setAgentGroupTab('specialized');
    setSelectedSpecializedKey(spec.key);
    setExecError('');
    const resolved = await resolveExampleTargets(spec.demoContext || {});
    applyPresetToForm(spec, resolved);
  };

  const handleRunLiveDemo = async (agent) => {
    const agentNum = Number(agent?.agent_number || 1);
    const spec = getAgentUiSpec(agent);

    setAgentGroupTab('layers');
    setSelectedAgentNum(agentNum);
    setExecError('');
    setExecuting(true);
    setActiveBottomTab('response');

    try {
      const resolved = await resolveExampleTargets(spec.demoContext || {});
      applyPresetToForm(spec, resolved);

      const baseContext = { ...(spec.demoContext || {}) };
      delete baseContext.motoHint;

      const payload = {
        ...buildAgentPayload(agentNum, {
          promptInput: spec.demoQuery ?? '',
          selectedMotoId: resolved.resolvedMotoId,
          selectedPartId: resolved.resolvedPartId,
          selectedPartCode: resolved.resolvedPartCode,
          deliveryZone: baseContext.delivery_zone || deliveryZone,
          offerPriceUsd: baseContext.price_usd ?? offerPriceUsd,
          offerAvailability: baseContext.availability_type ?? offerAvailability,
          offerDeliveryDays: baseContext.delivery_days ?? offerDeliveryDays,
        }),
        ...baseContext,
        ...(agentNum === 2 && resolved.resolvedPartId ? { oem_part_id: Number(resolved.resolvedPartId) } : {}),
        ...(agentNum === 4 && resolved.resolvedPartId ? { part_id: Number(resolved.resolvedPartId) } : {}),
        ...(agentNum === 6 && resolved.resolvedMotoId
          ? { motorcycle_id: Number(resolved.resolvedMotoId) }
          : {}),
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

  const handleRunSpecializedExample = async (spec) => {
    setAgentGroupTab('specialized');
    setSelectedSpecializedKey(spec.key);
    setExecError('');
    setExecuting(true);
    setActiveBottomTab('response');

    try {
      const resolved = await resolveExampleTargets(spec.demoContext || {});
      applyPresetToForm(spec, resolved);

      const result = await integrationService.executeSpecializedAgent({
        agent_key: spec.key,
        ...(resolved.resolvedMotoId ? { motorcycle_id: Number(resolved.resolvedMotoId) } : {}),
        ...(resolved.resolvedPartId ? { oem_part_id: Number(resolved.resolvedPartId) } : {}),
        ...(spec.demoQuery ? { query: spec.demoQuery } : {}),
        delivery_zone: spec.demoContext?.delivery_zone || deliveryZone,
      });

      setExecResult(result);
      if (canViewAiLogs) {
        loadLogs();
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setExecError(apiErr.message || 'No se pudo ejecutar la consulta rápida.');
    } finally {
      setExecuting(false);
    }
  };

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
        const payload = buildAgentPayload(selectedAgent.agent_number, {
          promptInput,
          selectedMotoId,
          selectedPartId,
          selectedPartCode: selectedPartObj?.oem_code || '',
          deliveryZone,
          offerPriceUsd,
          offerAvailability,
          offerDeliveryDays,
        });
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

  const handleRunFromInfoModal = async (context) => {
    setInfoModalContext(null);
    if (context?.mode === 'specialized') {
      await handleRunSpecializedExample(context.spec);
    } else if (context?.agent) {
      await handleRunLiveDemo(context.agent);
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
  } = paginateItems(shownAgents, agentPage, 6);

  const {
    pageItems: pagedLogs,
    currentPage: safeLogsPage,
    totalPages: totalLogsPages,
    totalItems: totalLogsItems,
  } = paginateItems(aiLogs, logsPage, 5);

  const fields = activeSpec?.fields || {};
  const isCurrentRunnable =
    agentGroupTab === 'specialized' ? true : Boolean(selectedAgent?.enabled_for_user);

  return (
    <div className="flex flex-1 flex-col gap-4 pb-6">
      {/* Encabezado */}
      <section className="ios-card-lg shrink-0 p-4 sm:p-5">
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
            <p className="mt-0.5 text-xs text-[#52525B]">
              Explora cada módulo con su ficha <strong className="text-[#09090B]">Info</strong> o ejecuta pruebas en vivo con parámetros adaptados al agente seleccionado.
            </p>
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

      {/* Consola Principal: 7 cols listado espacioso + 5 cols consola sticky */}
      <div className="grid gap-5 xl:grid-cols-12 items-start">
        {/* Columna Izquierda: Listado de Agentes / Consultas Rápidas */}
        <section className="xl:col-span-7 space-y-4">
          <div className="ios-card-lg space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <IosSegmentedTabs
                value={agentGroupTab}
                onChange={(val) => {
                  setAgentGroupTab(val);
                  setAgentPage(1);
                  setExecError('');
                  scrollWindowToTop('smooth');
                }}
                tabs={[
                  { id: 'layers', label: `4 Capas (${agents.length || 17} Agentes)` },
                  { id: 'specialized', label: 'Consultas Rápidas (3)' },
                ]}
              />
              <span className="font-mono-tech text-[11px] text-[#52525B]">
                {agentGroupTab === 'layers'
                  ? `${shownAgents.length} agente(s)`
                  : `${SPECIALIZED_AGENT_SPECS.length} consultas`}
              </span>
            </div>

            {agentGroupTab === 'layers' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLayerFilter(0);
                      setAgentPage(1);
                      scrollWindowToTop('smooth');
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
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
                          scrollWindowToTop('smooth');
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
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

                {selectedLayerFilter > 0 && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3.5 py-2 text-xs text-[#52525B]">
                    <strong className="text-[#6D28D9]">
                      {ARCHITECTURE_LAYERS.find((l) => l.layer === selectedLayerFilter)?.title}:
                    </strong>{' '}
                    {ARCHITECTURE_LAYERS.find((l) => l.layer === selectedLayerFilter)?.summary}
                  </div>
                )}
              </div>
            )}
          </div>

          {agentGroupTab === 'specialized' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SPECIALIZED_AGENT_SPECS.map((spec) => {
                const isSelected = selectedSpecializedKey === spec.key;
                return (
                  <article
                    key={spec.key}
                    className={`ios-card flex flex-col justify-between gap-3 p-4 transition ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#FAF5FF]/55 ring-2 ring-[#6D28D9]/20'
                        : 'bg-white hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSpecializedCard(spec)}
                      className="text-left w-full space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                          #{spec.agent_number} · Consulta Directa
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Habilitado
                        </span>
                      </div>

                      <h2 className="text-sm font-bold text-[#09090B]">{spec.title}</h2>
                      <p className="line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#52525B]">
                        {spec.shortSummary}
                      </p>
                    </button>

                    <div className="grid grid-cols-2 gap-2 border-t border-[#E5E7EB]/80 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setInfoModalContext({ mode: 'specialized', agent: null, spec })
                        }
                        className="ios-btn-secondary w-full py-1.5 text-xs"
                      >
                        <Info className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Info
                      </button>
                      <button
                        type="button"
                        disabled={executing}
                        onClick={() => handleRunSpecializedExample(spec)}
                        className="ios-btn-primary w-full py-1.5 text-xs"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Probar
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : loadingAgents ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((slot) => (
                <div key={slot} className="ios-card h-44 animate-pulse p-4" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pagedAgents.map((agent) => {
                  const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
                  const layerInfo = inferAgentLayer(agent);
                  const spec = getAgentUiSpec(agent);
                  return (
                    <article
                      key={agent.agent_number}
                      className={`ios-card flex flex-col justify-between gap-3 p-4 transition ${
                        isSelected
                          ? 'border-[#6D28D9] bg-[#FAF5FF]/55 ring-2 ring-[#6D28D9]/20'
                          : 'bg-white hover:border-[#6D28D9]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectAgentCard(agent)}
                        className="text-left w-full space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                            <Layers className="h-3 w-3" />#{agent.agent_number} · {layerInfo.shortLabel}
                          </span>

                          {agent.enabled_for_user ? (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Habilitado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]">
                              <Lock className="h-2.5 w-2.5" />
                              {agent.allowed_roles.join('/')}
                            </span>
                          )}
                        </div>

                        <h2 className="text-sm font-bold leading-snug text-[#09090B]">
                          {formatModuleTitle(agent.name)}
                        </h2>
                        <p className="line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#52525B]">
                          {spec.shortSummary}
                        </p>
                      </button>

                      <div className="grid grid-cols-2 gap-2 border-t border-[#E5E7EB]/80 pt-3">
                        <button
                          type="button"
                          onClick={() => setInfoModalContext({ mode: 'agent', agent, spec })}
                          className="ios-btn-secondary w-full py-1.5 text-xs"
                        >
                          <Info className="h-3.5 w-3.5 text-[#6D28D9]" />
                          Info
                        </button>
                        <button
                          type="button"
                          disabled={executing || !agent.enabled_for_user}
                          onClick={() => handleRunLiveDemo(agent)}
                          className="ios-btn-primary w-full py-1.5 text-xs"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Probar
                        </button>
                      </div>
                    </article>
                  );
                })}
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
        </section>

        {/* Columna Derecha: Consola de Prueba en Vivo Sticky */}
        <aside className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
          <div className="ios-card-lg space-y-3.5 bg-white p-4 sm:p-5">
            {/* Cabecera del agente activo */}
            <div className="space-y-1.5 border-b border-[#E5E7EB] pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                      {agentGroupTab === 'specialized'
                        ? 'Consola Rápida ORM'
                        : `Consola Agente #${selectedAgent?.agent_number || ''} · ${activeLayerMeta.shortLabel}`}
                    </span>
                    {!isCurrentRunnable && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        <Lock className="h-2.5 w-2.5" />
                        Solo {selectedAgent?.allowed_roles?.join(' / ')}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-base font-bold text-[#09090B]">
                    {agentGroupTab === 'specialized'
                      ? activeSpecializedSpec.title
                      : selectedAgent
                        ? formatModuleTitle(selectedAgent.name)
                        : 'Consola de Prueba en Vivo'}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setInfoModalContext({
                      mode: agentGroupTab === 'specialized' ? 'specialized' : 'agent',
                      agent: selectedAgent,
                      spec: activeSpec,
                    })
                  }
                  className="ios-btn-secondary shrink-0 px-2.5 py-1.5 text-xs"
                  title="Ver ficha técnica e instrucciones de prueba"
                >
                  <Info className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Info
                </button>
              </div>

              <p className="text-xs text-[#52525B]">
                {fields.paramSummary || activeSpec?.shortSummary}
              </p>
            </div>

            {/* Formulario dinámico adaptado a los inputs reales del agente */}
            <form onSubmit={handleExecute} className="space-y-3">
              {(fields.showMoto || fields.showPart || fields.showZone) && (
                <div
                  className={`grid gap-2.5 ${
                    [fields.showMoto, fields.showPart, fields.showZone].filter(Boolean).length === 1
                      ? 'grid-cols-1'
                      : 'sm:grid-cols-2'
                  }`}
                >
                  {fields.showMoto && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                        Motocicleta {fields.motoRequired ? '(obligatoria)' : '(opcional)'}
                      </label>
                      <select
                        value={selectedMotoId}
                        onChange={(e) => setSelectedMotoId(e.target.value)}
                        required={Boolean(fields.motoRequired)}
                        aria-label="Seleccionar motocicleta"
                        className="ios-input py-1.5 text-xs"
                      >
                        {!fields.motoRequired && (
                          <option value="">Garaje del usuario / Auto</option>
                        )}
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.brand} {v.model} ({v.year})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {fields.showPart && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                        Pieza OEM {fields.partRequired ? '(obligatoria)' : '(catálogo)'}
                      </label>
                      <select
                        value={selectedPartId}
                        onChange={(e) => setSelectedPartId(e.target.value)}
                        required={Boolean(fields.partRequired && !promptInput.trim())}
                        aria-label="Seleccionar repuesto OEM"
                        className="ios-input py-1.5 text-xs"
                      >
                        {!fields.partRequired && (
                          <option value="">Usar texto / código escrito</option>
                        )}
                        {parts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.oem_code} · {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {fields.showZone && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                        Zona de entrega en Costa Rica
                      </label>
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
                  )}
                </div>
              )}

              {fields.showOfferPrecheck && (
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-[#52525B]">
                      Precio USD
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={offerPriceUsd}
                      onChange={(e) => setOfferPriceUsd(e.target.value)}
                      className="ios-input py-1 font-mono-tech text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-[#52525B]">
                      Disponibilidad
                    </label>
                    <select
                      value={offerAvailability}
                      onChange={(e) => setOfferAvailability(e.target.value)}
                      className="ios-input py-1 text-xs"
                    >
                      <option value="inmediato_cr">Inmediato CR</option>
                      <option value="pedido_local">Pedido Local</option>
                      <option value="importacion">Importación</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-[#52525B]">
                      Días entrega
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={offerDeliveryDays}
                      onChange={(e) => setOfferDeliveryDays(e.target.value)}
                      className="ios-input py-1 font-mono-tech text-xs"
                    />
                  </div>
                </div>
              )}

              {fields.showText && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                    {fields.textLabel || 'Consulta o parámetro'}
                  </label>
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder={
                      fields.textPlaceholder ||
                      'Código OEM, síntoma, nombre de repuesto o consulta normativa...'
                    }
                    className="ios-input py-2 text-xs"
                  />
                </div>
              )}

              {fields.noInputNote && (
                <div className="rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 py-2.5 text-xs text-[#52525B]">
                  {fields.noInputNote}
                </div>
              )}

              <button
                type="submit"
                disabled={executing || !isCurrentRunnable}
                className="ios-btn-primary w-full py-2.5 text-xs"
              >
                {executing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {executing ? 'Consultando MySQL...' : 'Ejecutar consulta real'}
              </button>
            </form>

            {execError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{execError}</span>
              </div>
            )}

            <div className="border-t border-[#E5E7EB] pt-3">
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

            {activeBottomTab === 'response' ? (
              execResult ? (
                <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F5F5F7] p-3.5 space-y-3 text-xs">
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
                        Ver detalle completo de registros Sequelize (JSON)
                      </summary>
                      <pre className="mt-2 max-h-52 overflow-auto font-mono-tech text-[10px] text-[#18181B]">
                        {JSON.stringify(execResult.data, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/70 p-6 text-center text-xs text-[#52525B] space-y-2">
                  <p>
                    Pulsa <strong className="text-[#09090B]">Probar</strong> en cualquier tarjeta de la izquierda o <strong className="text-[#6D28D9]">Ejecutar consulta real</strong> aquí arriba para inspeccionar resultados vivos desde MySQL.
                  </p>
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9]">
                    ¿Dudas sobre un agente? Toca el botón Info <ArrowRight className="h-3 w-3" />
                  </p>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                {loadingLogs ? (
                  <div className="h-44 animate-pulse rounded-2xl bg-[#F5F5F7]" />
                ) : aiLogs.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                    Sin registros en la bitácora de auditoría todavía.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {pagedLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                          <span className="font-bold text-[#6D28D9]">
                            #{log.agent_number} · {formatModuleTitle(log.agent_name)}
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
        </aside>
      </div>

      {/* Modal "Info" Portaled en body con z-[9999] */}
      <AgentInfoModal
        infoContext={infoModalContext}
        executing={executing}
        onClose={() => setInfoModalContext(null)}
        onRunExample={handleRunFromInfoModal}
      />
    </div>
  );
}

export default AiAgentsCenterPage;
