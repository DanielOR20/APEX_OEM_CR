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

const SUGGESTED_PROMPTS = [
  {
    agentNumber: 8,
    label: 'Agente 08 · RAG Privacidad y Aduanas',
    prompt: '¿Cómo se calculan el IVA 13% en logística integral y mis derechos Ley 8968?',
  },
  {
    agentNumber: 1,
    label: 'Agente 01 · Búsqueda OEM KTM',
    prompt: 'Filtro de aceite o Disco freno 260mm KTM',
  },
  {
    agentNumber: 11,
    label: 'Agente 11 · Conciliación Contable BCCR',
    prompt: 'Conciliación total USD y CRC de órdenes',
  },
  {
    agentNumber: 12,
    label: 'Agente 12 · Auditoría Ley N.° 8968',
    prompt: 'Auditar políticas activas, consentimientos y bajas ARCO',
  },
];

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
      setExecError(apiErr.message || 'No fue posible cargar el registro de los 16 agentes IA.');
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
      setExecError(apiErr.message || 'No se pudo ejecutar el agente seleccionado.');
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

  return (
    <div className="space-y-6">
      {/* Encabezado Centro IA */}
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
              Orquestación Multi-Agente Auditable · UI-41 a UI-50
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Centro de los 16 Agentes de IA APEX OEM CR
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Ejecuta agentes interactivos con citas verificables (RAG) y agentes autónomos de gobernanza según los permisos RBAC de tu rol ({user?.role}).
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              loadAgents();
              if (canViewAiLogs) loadLogs();
            }}
            disabled={loadingAgents}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAgents ? 'animate-spin' : ''}`} />
            Actualizar registro
          </button>
        </div>

        {/* Recordatorio Protección PII */}
        <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/55 px-4 py-3 text-xs text-[#18181B]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#6D28D9]" />
          <span>
            <strong>Protección PII y Anti-Inyección activa:</strong> Toda entrada se sanitiza y redacta automáticamente (correos, teléfonos +506 y tokens) antes de persistirse en{' '}
            <span className="font-mono-tech font-semibold">AiExecutionLog</span>.
          </span>
        </div>
      </section>

      {/* Consola de Ejecución en Vivo + Selector */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Catálogo de 16 Agentes */}
        <div className="space-y-5 lg:col-span-6">
          <div className="ios-card-lg p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#09090B]">
              11 Agentes Interactivos (01–11)
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {interactiveAgents.map((agent) => {
                const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
                return (
                  <button
                    key={agent.agent_number}
                    type="button"
                    onClick={() => setSelectedAgentNum(agent.agent_number)}
                    className={`ios-card p-3.5 text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                        AG-{String(agent.agent_number).padStart(2, '0')}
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
                    <h3 className="mt-1.5 text-xs font-bold text-[#09090B]">{agent.name}</h3>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#52525B]">
                      {agent.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ios-card-lg p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#52525B]">
              5 Agentes Autónomos de Gobernanza (12–16)
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {backgroundAgents.map((agent) => {
                const isSelected = Number(agent.agent_number) === Number(selectedAgentNum);
                return (
                  <button
                    key={agent.agent_number}
                    type="button"
                    onClick={() => setSelectedAgentNum(agent.agent_number)}
                    className={`ios-card p-3.5 text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                        AG-{String(agent.agent_number).padStart(2, '0')}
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
                    <h3 className="mt-1.5 text-xs font-bold text-[#09090B]">{agent.name}</h3>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#52525B]">
                      {agent.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Panel Derecho: Ejecución en Vivo y Resultados */}
        <div className="ios-card-lg p-6 sm:p-7 lg:col-span-6 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                Agente {String(selectedAgentNum).padStart(2, '0')} seleccionado
              </span>
              {selectedAgent && !selectedAgent.enabled_for_user && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                  <Lock className="h-3.5 w-3.5" />
                  Requiere rol: {selectedAgent.allowed_roles.join(' / ')}
                </span>
              )}
            </div>

            <h2 className="mt-2.5 text-xl font-bold text-[#09090B]">
              {selectedAgent?.name || 'Cargando agente...'}
            </h2>
            <p className="mt-1 text-xs text-[#52525B]">{selectedAgent?.description}</p>
          </div>

          {/* Prompts sugeridos */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              Prompts realistas sugeridos
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((item) => (
                <button
                  key={item.agentNumber}
                  type="button"
                  onClick={() => handleUseSuggestedPrompt(item)}
                  className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-1 text-[11px] font-medium text-[#18181B] hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF]/60 hover:text-[#6D28D9]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleExecute} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Consulta o parámetro de entrada
              </label>
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Escribe tu consulta técnica, código OEM o pregunta normativa..."
                className="ios-input resize-none text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={executing || !selectedAgent}
              className="ios-btn-primary w-full py-2.5 text-xs"
            >
              {executing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {executing
                ? 'Ejecutando orquestador IA...'
                : `Ejecutar Agente ${String(selectedAgentNum).padStart(2, '0')}`}
            </button>
          </form>

          {execError && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{execError}</span>
            </div>
          )}

          {/* Pestañas Respuesta vs Bitácora IA */}
          <div className="flex items-center gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={() => setActiveBottomTab('response')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeBottomTab === 'response'
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#F5F5F7] text-[#52525B]'
              }`}
            >
              Resultado en Vivo
            </button>
            {canViewAiLogs && (
              <button
                type="button"
                onClick={() => {
                  setActiveBottomTab('logs');
                  loadLogs();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeBottomTab === 'logs'
                    ? 'bg-[#6D28D9] text-white'
                    : 'bg-[#F5F5F7] text-[#52525B]'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Bitácora IA ({aiLogs.length})
              </button>
            )}
          </div>

          {activeBottomTab === 'response' ? (
            execResult ? (
              <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F5F5F7] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                    <Cpu className="h-3.5 w-3.5" />
                    {execResult.engine}
                  </span>
                  <span className="font-mono-tech rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#09090B]">
                    {execResult.latency_ms} ms
                  </span>
                </div>

                <p className="whitespace-pre-line leading-relaxed text-[#18181B]">
                  {execResult.summary}
                </p>

                {Array.isArray(execResult.sources_cited) && execResult.sources_cited.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {execResult.sources_cited.map((src, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {src}
                      </span>
                    ))}
                  </div>
                )}

                {execResult.data && (
                  <details className="rounded-xl border border-[#E5E7EB] bg-white p-3">
                    <summary className="cursor-pointer font-semibold text-[#52525B]">
                      Ver payload estructurado JSON
                    </summary>
                    <pre className="mt-2 max-h-56 overflow-auto font-mono-tech text-[11px] text-[#18181B]">
                      {JSON.stringify(execResult.data, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                Ejecuta cualquier agente habilitado para inspeccionar su respuesta verificable, citas y latencia en tiempo real.
              </div>
            )
          ) : (
            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {loadingLogs ? (
                <div className="h-32 animate-pulse rounded-2xl bg-[#F5F5F7]" />
              ) : aiLogs.length === 0 ? (
                <p className="text-xs text-[#52525B]">Sin registros en AiExecutionLog.</p>
              ) : (
                aiLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                      <span className="font-bold text-[#6D28D9]">
                        AG-{String(log.agent_number).padStart(2, '0')} · {log.user_role}
                      </span>
                      <span className="text-[#52525B]">
                        {log.status} · {log.latency_ms}ms
                      </span>
                    </div>
                    <p className="font-semibold text-[#09090B]">{log.agent_name}</p>
                    <p className="line-clamp-2 text-[#18181B]">{log.output_summary}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AiAgentsCenterPage;
