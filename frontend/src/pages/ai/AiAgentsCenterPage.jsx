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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const SUGGESTED_PROMPTS = [
  {
    agentNumber: 8,
    label: 'Asistente Privacidad y Aduanas',
    prompt: '¿Cómo se calculan el IVA 13% en logística integral y mis derechos Ley 8968?',
  },
  {
    agentNumber: 1,
    label: 'Búsqueda Inteligente OEM KTM',
    prompt: 'Filtro de aceite o Disco freno 260mm KTM',
  },
  {
    agentNumber: 11,
    label: 'Conciliación Contable BCCR',
    prompt: 'Conciliación total USD y CRC de órdenes',
  },
  {
    agentNumber: 12,
    label: 'Auditoría Ley N.° 8968',
    prompt: 'Auditar políticas activas, consentimientos y bajas ARCO',
  },
];

function formatModuleTitle(rawName) {
  return String(rawName || 'Módulo Operativo')
    .replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')
    .replace(/\bRAG\b/gi, 'Normativo')
    .trim();
}

function buildAgentPayload(agentNumber, rawText) {
  const text = String(rawText || '').trim();
  switch (Number(agentNumber)) {
    case 1:
      return { query: text || 'KTM' };
    case 2:
      return { oem_code: text || '5TA-11311-00-00', motorcycle_id: 2 };
    case 3:
      return { mesh_node_id: text || 'mesh_ktm_front_disc_260', oem_code: '79013060000' };
    case 4:
      return { part_id: Number.parseInt(text, 10) || 1 };
    case 5:
      return { part_name: text || 'Empaque tapa embrague', symptom: text || 'Fuga leve' };
    case 6:
      return { motorcycle_id: Number.parseInt(text, 10) || 1, delivery_zone: 'gam' };
    case 7:
      return { oem_code: text || '5TA-11311-00-00' };
    case 8:
      return {
        question:
          text || '¿Qué cubre la garantía OEM y cómo opera la modalidad logística integral?',
      };
    case 9:
      return Number.parseInt(text, 10) ? { claim_id: Number.parseInt(text, 10) } : {};
    case 16:
      return { stale_hours: Number.parseInt(text, 10) || 48 };
    default:
      return {};
  }
}

export function AiAgentsCenterPage() {
  const { user, isAdmin, isAuditor } = useAuth();
  const canViewAiLogs = isAdmin || isAuditor;

  const [agents, setAgents] = useState([]);
  const [selectedAgentNum, setSelectedAgentNum] = useState(8);
  const [promptInput, setPromptInput] = useState(
    '¿Cómo se calculan el IVA 13% en logística integral y mis derechos Ley 8968?'
  );
  const [loadingAgents, setLoadingAgents] = useState(true);

  const [executing, setExecuting] = useState(false);
  const [execError, setExecError] = useState('');
  const [execResult, setExecResult] = useState(null);

  const [activeBottomTab, setActiveBottomTab] = useState('response'); // 'response' | 'logs'
  const [aiLogs, setAiLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [agentGroupTab, setAgentGroupTab] = useState('interactive');
  const [agentPage, setAgentPage] = useState(1);
  const [logsPage, setLogsPage] = useState(1);

  const loadAgents = async () => {
    setLoadingAgents(true);
    try {
      const { data } = await httpClient.get('/ai/agents');
      const list = Array.isArray(data?.data?.agents) ? data.data.agents : [];
      setAgents(list);
      const defaultEnabled =
        list.find((a) => a.agent_number === 8 && a.enabled_for_user) ||
        list.find((a) => a.enabled_for_user) ||
        list[0];
      if (defaultEnabled) {
        setSelectedAgentNum(defaultEnabled.agent_number);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setExecError(apiErr.message || 'No fue posible cargar el registro de módulos operativos.');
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
    loadAgents();
    if (canViewAiLogs) {
      loadLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewAiLogs]);

  const selectedAgent =
    agents.find((a) => Number(a.agent_number) === Number(selectedAgentNum)) || null;

  const handleExecute = async (e) => {
    e.preventDefault();
    if (!selectedAgent) return;

    setExecError('');
    setExecuting(true);
    setActiveBottomTab('response');

    try {
      const payload = buildAgentPayload(selectedAgent.agent_number, promptInput);
      const { data } = await httpClient.post(
        `/ai/agents/${selectedAgent.agent_number}/execute`,
        payload
      );
      setExecResult(data?.data || null);
      if (canViewAiLogs) {
        loadLogs();
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setExecError(apiErr.message || 'No se pudo ejecutar el módulo seleccionado.');
    } finally {
      setExecuting(false);
    }
  };

  const handleUseSuggestedPrompt = (item) => {
    setSelectedAgentNum(item.agentNumber);
    setPromptInput(item.prompt);
    setExecError('');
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
  } = paginateItems(aiLogs, logsPage, 3);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Encabezado Compacto Centro Automatización */}
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
                Orquestación Inteligente Auditable
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] text-[#52525B]">
                <ShieldCheck className="h-3 w-3 text-[#6D28D9]" />
                Datos Protegidos · Perfil: {user?.role}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Centro de Automatización y Auditoría APEX OEM CR
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              loadAgents();
              if (canViewAiLogs) loadLogs();
            }}
            disabled={loadingAgents}
            className="ios-btn-secondary px-3.5 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAgents ? 'animate-spin' : ''}`} />
            Actualizar registro
          </button>
        </div>
      </section>

      {/* Consola de Ejecución en Vivo + Selector Paginado */}
      <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
        {/* Catálogo de 16 Agentes con Tabs + Paginación */}
        <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
          <div className="shrink-0 space-y-2">
            <IosSegmentedTabs
              value={agentGroupTab}
              onChange={(val) => {
                setAgentGroupTab(val);
                setAgentPage(1);
              }}
              tabs={[
                { id: 'interactive', label: `Módulos Operativos (${interactiveAgents.length})` },
                { id: 'background', label: `Controles Autónomos (${backgroundAgents.length})` },
              ]}
            />
          </div>

          <div className="grid flex-1 min-h-0 gap-2.5 sm:grid-cols-2 overflow-hidden">
            {pagedAgents.map((agent) => {
              const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
              return (
                <button
                  key={agent.agent_number}
                  type="button"
                  onClick={() => setSelectedAgentNum(agent.agent_number)}
                  className={`ios-card flex h-full flex-col justify-between p-3.5 text-left transition ${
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

          <IosPagination
            currentPage={safeAgentPage}
            totalPages={totalAgentPages}
            totalItems={totalAgentItems}
            itemLabel="módulos"
            onPageChange={setAgentPage}
          />
        </div>

        {/* Panel Derecho: Ejecución en Vivo y Resultados */}
        <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="shrink-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
                  {selectedAgent?.visibility === 'visible' ? 'Operativo' : 'Auditoría'}
                </span>
                <h2 className="text-sm font-bold text-[#09090B]">
                  {selectedAgent ? formatModuleTitle(selectedAgent.name) : 'Cargando módulo...'}
                </h2>
              </div>
              {selectedAgent && !selectedAgent.enabled_for_user && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                  <Lock className="h-3 w-3" />
                  Requiere rol: {selectedAgent.allowed_roles.join(' / ')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((item) => (
                <button
                  key={item.agentNumber}
                  type="button"
                  onClick={() => handleUseSuggestedPrompt(item)}
                  className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-medium text-[#18181B] hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF]/60 hover:text-[#6D28D9]"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleExecute} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Escribe tu consulta técnica, código OEM o pregunta normativa..."
                className="ios-input py-2 text-xs"
              />
              <button
                type="submit"
                disabled={executing || !selectedAgent}
                className="ios-btn-primary shrink-0 px-4 py-2 text-xs"
              >
                {executing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {executing ? 'Analizando...' : 'Ejecutar análisis'}
              </button>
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
                  { id: 'response', label: 'Resultado en Vivo' },
                  ...(canViewAiLogs
                    ? [{ id: 'logs', label: `Bitácora IA (${aiLogs.length})`, icon: History }]
                    : []),
                ]}
              />
            </div>
          </div>

          {activeBottomTab === 'response' ? (
            execResult ? (
              <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[#6D28D9]/25 bg-[#F5F5F7] p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                    <Cpu className="h-3.5 w-3.5" />
                    {execResult.engine}
                  </span>
                  <span className="font-mono-tech rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#09090B]">
                    {execResult.latency_ms} ms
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

                {execResult.data && (
                  <details className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <summary className="cursor-pointer font-semibold text-[#52525B]">
                      Ver detalle técnico del resultado
                    </summary>
                    <pre className="mt-2 max-h-40 overflow-auto font-mono-tech text-[10px] text-[#18181B]">
                      {JSON.stringify(execResult.data, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                Ejecuta cualquier módulo habilitado para inspeccionar su respuesta verificable y fuentes consultadas en tiempo real.
              </div>
            )
          ) : (
            <div className="flex flex-1 min-h-0 flex-col justify-between gap-2 overflow-hidden">
              {loadingLogs ? (
                <div className="flex-1 animate-pulse rounded-2xl bg-[#F5F5F7]" />
              ) : aiLogs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] text-xs text-[#52525B]">
                  Sin registros en la bitácora de análisis.
                </div>
              ) : (
                <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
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
