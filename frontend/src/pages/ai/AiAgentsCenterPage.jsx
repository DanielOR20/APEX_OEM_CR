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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../api/httpClient';
import { catalogService } from '../../services/catalogService.js';
import { integrationService } from '../../services/integrationService.js';
import { httpClient } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const SPECIALIZED_META = [
  {
    key: 'compatibility',
    title: 'Agente 1 — Compatibilidad y Garaje OEM',
    subtitle: 'Valida encaje contra UserGarage y OemPart, torque de montaje y equivalentes.',
    icon: Wrench,
  },
  {
    key: 'customs_quote',
    title: 'Agente 2 — Cotizador y Logística Aduanal CR',
    subtitle: 'Consulta WorkshopInventory y BCCR para desglose USD/CRC, IVA 13%, arancel y entrega.',
    icon: DollarSign,
  },
  {
    key: 'motor_hours_diagnosis',
    title: 'Agente 3 — Diagnóstico de Horómetro y Mantenimiento',
    subtitle: 'Cruza MotorHourReading y MotorcycleMaintenancePlan para recomendar servicio y OEM.',
    icon: Clock,
  },
];

function formatModuleTitle(rawName) {
  return String(rawName || 'Módulo Operativo')
    .replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')
    .replace(/\bRAG\b/gi, 'Normativo')
    .trim();
}

function buildAgentPayload(agentNumber, rawText, selectedMotoId, selectedPartId) {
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
      return { ...(partIdNum ? { part_id: partIdNum } : {}), query: text };
    case 5:
      return { part_name: text, ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}) };
    case 6:
      return { ...(motoIdNum ? { motorcycle_id: motoIdNum } : {}), delivery_zone: 'gam' };
    case 7:
      return { oem_code: text };
    case 8:
      return { question: text };
    case 9:
      return Number.parseInt(text, 10) ? { claim_id: Number.parseInt(text, 10) } : {};
    case 16:
      return { stale_hours: Number.parseInt(text, 10) || 48 };
    default:
      return text ? { query: text } : {};
  }
}

export function AiAgentsCenterPage() {
  const { user, isAdmin, isAuditor } = useAuth();
  const canViewAiLogs = isAdmin || isAuditor;

  const [agents, setAgents] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);

  const [agentGroupTab, setAgentGroupTab] = useState('specialized'); // 'specialized' | 'interactive' | 'background'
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
        const defaultEnabled =
          list.find((a) => a.enabled_for_user) || list[0];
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
          selectedPartId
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

  const interactiveAgents = agents.filter((a) => a.visibility === 'visible');
  const backgroundAgents = agents.filter((a) => a.visibility !== 'visible');
  const shownAgents = agentGroupTab === 'interactive' ? interactiveAgents : backgroundAgents;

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

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Encabezado Fijo */}
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
                Agentes Técnicos Reales · Sequelize ORM + BCCR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] text-[#52525B]">
                <ShieldCheck className="h-3 w-3 text-[#6D28D9]" />
                Datos Protegidos · Perfil: {user?.role}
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
        {/* Columna Izquierda: Selector de Agentes */}
        <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
          <div className="shrink-0">
            <IosSegmentedTabs
              value={agentGroupTab}
              onChange={(val) => {
                setAgentGroupTab(val);
                setAgentPage(1);
                setExecError('');
              }}
              tabs={[
                { id: 'specialized', label: '3 Agentes Reales' },
                { id: 'interactive', label: `Operativos (${interactiveAgents.length})` },
                { id: 'background', label: `Autónomos (${backgroundAgents.length})` },
              ]}
            />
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
              <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
                <div className="grid gap-2.5 sm:grid-cols-2 items-start content-start">
                  {pagedAgents.map((agent) => {
                    const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
                    return (
                      <button
                        key={agent.agent_number}
                        type="button"
                        onClick={() => setSelectedAgentNum(agent.agent_number)}
                        className={`ios-card flex h-auto flex-col justify-between p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                            : 'hover:border-[#6D28D9]/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                              {agent.visibility === 'visible' ? 'OPERATIVO' : 'CONTROL'}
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
                          <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-[#52525B]">
                            {agent.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <IosPagination
                currentPage={safeAgentPage}
                totalPages={totalAgentPages}
                totalItems={totalAgentItems}
                itemLabel="módulos"
                onPageChange={setAgentPage}
              />
            </>
          )}
        </div>

        {/* Columna Derecha: Parámetros Reales + Resultados */}
        <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="shrink-0 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
                  {agentGroupTab === 'specialized' ? 'Consulta Real ORM' : 'Módulo Auditable'}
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
                  { id: 'response', label: 'Resultado ORM y BCCR' },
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
                    {execResult.agent_name || execResult.engine}
                  </span>
                  <span className="font-mono-tech rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#09090B]">
                    {execResult.latency_ms ?? 0} ms
                  </span>
                </div>

                <p className="whitespace-pre-line leading-relaxed text-[#18181B]">
                  {execResult.summary}
                </p>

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
                Selecciona una motocicleta o repuesto real y ejecuta la consulta para inspeccionar compatibilidad OEM, cotización BCCR con IVA 13% o diagnóstico por horómetro.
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
