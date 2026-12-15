import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  DollarSign,
  Eye,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { httpClient } from '../../api/httpClient';
import {
  formatCrc,
  formatDateTime,
  workshopAndAdminController,
} from '../../controllers/workshopAndAdminController';
import {
  ApexBarChartCard,
  ApexDonutChartCard,
  ApexTrendLineChartCard,
} from '../../components/ui/ApexCharts';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
  scrollWindowToTop,
} from '../../components/ui/IosUiControls';

const STATUS_BADGES = Object.freeze({
  exitoso: {
    label: 'Exitoso',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  fallback: {
    label: 'Respaldo Local',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  bloqueado_politica: {
    label: 'Bloqueado Política',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  error: {
    label: 'Error',
    className: 'bg-red-50 text-red-700 border border-red-200',
  },
});

const ROLE_LABELS = Object.freeze({
  comprador: 'Comprador',
  colaborador: 'Taller Colaborador',
  admin: 'Administrador',
  auditor: 'Auditor',
});

function formatEstimatedUsd(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num <= 0) return '$0.00';
  if (num < 0.01) return `$${num.toFixed(6)}`;
  if (num < 1) return `$${num.toFixed(4)}`;
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export function AdminAiMetricsPage() {
  const [metrics, setMetrics] = useState(null);
  const [agentOptions, setAgentOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [agentFilter, setAgentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [daysWindow, setDaysWindow] = useState('14');
  const [logsPage, setLogsPage] = useState(1);
  const [detailLog, setDetailLog] = useState(null);

  const loadMetrics = useCallback(
    async ({
      agent = agentFilter,
      status = statusFilter,
      days = daysWindow,
      scrollUp = false,
    } = {}) => {
      setLoading(true);
      setErrorMsg('');
      try {
        const params = { days: Number(days) || 14, limit: 100 };
        if (agent) params.agent_number = agent;
        if (status) params.status = status;

        const [metricsRes, agentsRes] = await Promise.allSettled([
          workshopAndAdminController.service.getAiMetrics(params),
          agentOptions.length === 0 ? httpClient.get('/ai/agents') : Promise.resolve(null),
        ]);

        if (metricsRes.status === 'fulfilled') {
          setMetrics(metricsRes.value || null);
        } else {
          const apiErr = workshopAndAdminController.extractError(metricsRes.reason);
          setErrorMsg(
            apiErr.message || 'No fue posible consultar las métricas de IA desde MySQL.'
          );
        }

        if (agentsRes.status === 'fulfilled' && agentsRes.value) {
          const list = agentsRes.value?.data?.data?.agents;
          if (Array.isArray(list)) {
            setAgentOptions(list);
          }
        }
      } catch (err) {
        const apiErr = workshopAndAdminController.extractError(err);
        setErrorMsg(apiErr.message || 'No fue posible consultar las métricas de IA.');
      } finally {
        setLoading(false);
        if (scrollUp) {
          scrollWindowToTop('smooth');
        }
      }
    },
    [agentFilter, statusFilter, daysWindow, agentOptions.length]
  );

  useEffect(() => {
    loadMetrics({ days: '14' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStatusTabChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setLogsPage(1);
    loadMetrics({
      agent: agentFilter,
      status: nextStatus,
      days: daysWindow,
      scrollUp: true,
    });
  };

  const handleAgentChange = (nextAgent) => {
    setAgentFilter(nextAgent);
    setLogsPage(1);
    loadMetrics({
      agent: nextAgent,
      status: statusFilter,
      days: daysWindow,
      scrollUp: true,
    });
  };

  const handleDaysChange = (nextDays) => {
    setDaysWindow(nextDays);
    setLogsPage(1);
    loadMetrics({
      agent: agentFilter,
      status: statusFilter,
      days: nextDays,
      scrollUp: true,
    });
  };

  const totalExecutions = Number(metrics?.total_executions || 0);
  const statusBreakdown = metrics?.status_breakdown || {};
  const latency = metrics?.latency || { avg_ms: 0, min_ms: 0, max_ms: 0 };
  const ioMetrics = metrics?.io_metrics || {
    sample_size: 0,
    tokens_estimated: true,
    total_input_chars: 0,
    total_output_chars: 0,
    avg_input_chars: 0,
    avg_output_chars: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    avg_input_tokens: 0,
    avg_output_tokens: 0,
    input_output_ratio: 0,
    with_citations_count: 0,
    citation_rate_pct: 0,
    estimated_cost_usd: 0,
    estimated_cost_crc: null,
    exchange_rate_sell: null,
  };
  const charts = metrics?.charts || {};
  const byAgent = Array.isArray(charts.byAgent) ? charts.byAgent : [];
  const byModel = Array.isArray(charts.byModel) ? charts.byModel : [];
  const dailyTrend = Array.isArray(charts.dailyTrend) ? charts.dailyTrend : [];
  const recentLogs = Array.isArray(metrics?.recent_logs) ? metrics.recent_logs : [];
  const pagedLogs = paginateItems(recentLogs, logsPage, 8);

  const maxAgentTokens = Math.max(
    1,
    ...byAgent.map((a) => Math.max(Number(a.input_tokens || 0), Number(a.output_tokens || 0)))
  );

  return (
    <div className="flex flex-1 flex-col gap-4 pb-6">
      {/* Encabezado y Filtros Rápidos */}
      <section className="ios-card-lg space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Activity className="h-3.5 w-3.5" />
                Observabilidad IA · Sequelize AiExecutionLog
              </span>
              {metrics?.runtime?.active_model && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold text-[#18181B]">
                  <Sparkles className="h-3 w-3 text-[#6D28D9]" />
                  {metrics.runtime.provider}: {metrics.runtime.active_model}
                </span>
              )}
              {ioMetrics.tokens_estimated && (
                <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-medium text-[#52525B]">
                  Tokens estimados (~4 chars/token)
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Métricas de IA — Entradas y Salidas
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Monitoreo en tiempo real de volumen de prompts (entrada), respuestas generadas (salida), latencia, costo estimado y cumplimiento Ley N.° 8968.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/ia" className="ios-btn-secondary px-3 py-1.5 text-xs">
              <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
              Consola de Agentes
            </Link>
            <button
              type="button"
              onClick={() => loadMetrics()}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3">
          <IosSegmentedTabs
            value={statusFilter}
            onChange={handleStatusTabChange}
            tabs={[
              { id: '', label: 'Todos' },
              { id: 'exitoso', label: 'Exitosos' },
              { id: 'fallidos', label: 'Fallidos' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por agente IA"
              value={agentFilter}
              onChange={(e) => handleAgentChange(e.target.value)}
              className="ios-input w-56 py-1.5 text-xs"
            >
              <option value="">Todos los agentes</option>
              {agentOptions.map((ag) => (
                <option key={ag.agent_number} value={String(ag.agent_number)}>
                  #{ag.agent_number} · {ag.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Ventana de días"
              value={daysWindow}
              onChange={(e) => handleDaysChange(e.target.value)}
              className="ios-input w-40 py-1.5 text-xs"
            >
              <option value="7">Últimos 7 días</option>
              <option value="14">Últimos 14 días</option>
              <option value="30">Últimos 30 días</option>
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => loadMetrics()}
              className="rounded-lg border border-red-300 bg-white px-3 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              Reintentar
            </button>
          </div>
        )}
      </section>

      {/* Tarjetas KPI Superiores */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <article className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Ejecuciones Totales</span>
            <Cpu className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : totalExecutions}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-emerald-700">
            Éxito: {loading ? '—' : `${metrics?.success_rate_pct ?? 0}%`} · Fallos/Respaldo:{' '}
            {metrics?.failed_total_count ?? 0}
          </p>
        </article>

        <article className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Entradas (Tokens est.)</span>
            <ArrowDownLeft className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `~${Number(ioMetrics.total_input_tokens || 0).toLocaleString('es-CR')}`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            Prom. {ioMetrics.avg_input_tokens || 0} tok/sol · {ioMetrics.total_input_chars || 0} ch
          </p>
        </article>

        <article className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Salidas (Tokens est.)</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `~${Number(ioMetrics.total_output_tokens || 0).toLocaleString('es-CR')}`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            Prom. {ioMetrics.avg_output_tokens || 0} tok/sol · Ratio E/S {ioMetrics.input_output_ratio || 0}
          </p>
        </article>

        <article className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Latencia Promedio</span>
            <Clock className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `${latency.avg_ms} ms`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            Min {latency.min_ms}ms · Máx {latency.max_ms}ms
          </p>
        </article>

        <article className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Costo Estimado</span>
            <DollarSign className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : formatEstimatedUsd(ioMetrics.estimated_cost_usd)}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#6D28D9]">
            {ioMetrics.estimated_cost_crc !== null && ioMetrics.estimated_cost_crc !== undefined
              ? `~${formatCrc(ioMetrics.estimated_cost_crc)} (${ioMetrics.exchange_rate_source || 'BCCR'})`
              : `Citas RAG: ${ioMetrics.citation_rate_pct ?? 0}%`}
          </p>
        </article>
      </section>

      {/* Gráficos de Entradas vs Salidas y Distribución por Agente / Modelo */}
      <section className="grid gap-3 lg:grid-cols-2">
        <ApexTrendLineChartCard
          title="Consumo Temporal: Entradas vs Salidas por Día"
          subtitle="Tokens de salida diarios y volumen de ejecuciones en la ventana seleccionada"
          badge={`${dailyTrend.length} días activos`}
          data={dailyTrend}
          labelKey="label"
          valueKey="output_tokens"
          valueLabel="Salida (tok est.)"
          secondaryKey="input_tokens"
          secondaryLabel="Entrada (tok est.)"
          secondaryFormat="number"
          loading={loading}
          emptyMessage="Todavía no hay serie temporal registrada en AiExecutionLog."
        />

        <ApexBarChartCard
          title="Ejecuciones y Latencia por Agente IA"
          subtitle="Volumen total y latencia promedio (ms) por agente registrado"
          badge={`${byAgent.length} agentes`}
          data={byAgent}
          labelKey="label"
          valueKey="executions"
          valueLabel="Ejecuciones"
          secondaryKey="avg_latency_ms"
          secondaryLabel="Prom. ms"
          secondaryFormat="number"
          orientation="horizontal"
          loading={loading}
          emptyMessage="Sin ejecuciones por agente registradas todavía."
        />

        {/* Comparativa Visual Entradas vs Salidas por Agente */}
        <article className="ios-card-lg flex flex-col justify-between gap-3 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#09090B]">
                Comparativa Entradas vs Salidas por Agente
              </h3>
              <p className="mt-0.5 text-[11px] text-[#52525B]">
                Proporción de tokens estimados enviados (Entrada) vs respuestas generadas (Salida)
              </p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-semibold">
              <span className="inline-flex items-center gap-1 text-[#6D28D9]">
                <span className="h-2 w-2 rounded-full bg-[#6D28D9]" />
                Entrada
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-[#059669]" />
                Salida
              </span>
            </div>
          </div>

          {loading ? (
            <div className="h-44 animate-pulse rounded-xl bg-[#F5F5F7]" />
          ) : byAgent.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/70 p-4 text-center text-xs text-[#52525B]">
              Sin actividad de entradas/salidas registrada en MySQL todavía.
            </div>
          ) : (
            <div className="space-y-2.5">
              {byAgent.slice(0, 7).map((item) => {
                const inPct = Math.min(100, Math.round(((item.input_tokens || 0) / maxAgentTokens) * 100));
                const outPct = Math.min(100, Math.round(((item.output_tokens || 0) / maxAgentTokens) * 100));
                return (
                  <div key={item.agent_number} className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#09090B]">{item.label}</span>
                      <span className="shrink-0 font-mono-tech text-[10px] text-[#52525B]">
                        In ~{item.input_tokens} tok · Out ~{item.output_tokens} tok
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-full bg-[#F5F5F7]">
                        <div
                          className="h-2 rounded-full bg-[#6D28D9]"
                          style={{ width: `${Math.max(item.input_tokens > 0 ? 4 : 0, inPct)}%` }}
                        />
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F5F5F7]">
                        <div
                          className="h-2 rounded-full bg-[#059669]"
                          style={{ width: `${Math.max(item.output_tokens > 0 ? 4 : 0, outPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <ApexDonutChartCard
          title="Distribución por Estado de Ejecución"
          subtitle={`Exitosos (${statusBreakdown.exitoso ?? 0}) · Bloqueados (${statusBreakdown.bloqueado_politica ?? 0}) · Respaldos (${statusBreakdown.fallback ?? 0}) · Errores (${statusBreakdown.error ?? 0})`}
          badge={`${totalExecutions} totales`}
          data={charts.statusBreakdown}
          labelKey="label"
          valueKey="count"
          centerLabel="Ejecuciones"
          loading={loading}
          emptyMessage="Sin registros de estado en AiExecutionLog."
        />
      </section>

      {/* Desglose por Modelo */}
      <section className="ios-card-lg space-y-3 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#09090B]">
              Desglose por Modelo y Motor de Ejecución
            </h2>
            <p className="text-xs text-[#52525B]">
              Rendimiento agrupado por modelo LLM activo y motores locales deterministas / seguridad.
            </p>
          </div>
          <span className="font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
            {byModel.length} modelos registrados
          </span>
        </div>

        {byModel.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/70 p-4 text-center text-xs text-[#52525B]">
            Sin ejecuciones agrupadas por modelo todavía.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {byModel.map((m) => (
              <div
                key={m.model_name}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech font-bold text-[#09090B] truncate">
                    {m.model_name}
                  </span>
                  <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                    {m.provider}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between font-mono-tech text-[11px] text-[#52525B]">
                  <span>Ejec.: {m.executions}</span>
                  <span>Éxito: {m.success_rate_pct}%</span>
                  <span>Lat.: {m.avg_latency_ms}ms</span>
                </div>
                <div className="flex flex-wrap items-center justify-between font-mono-tech text-[10px] text-[#52525B]">
                  <span>
                    In ~{m.input_tokens} / Out ~{m.output_tokens} tok
                  </span>
                  <span className="font-semibold text-[#09090B]">
                    {formatEstimatedUsd(m.estimated_cost_usd)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tabla / Inspector de Entradas y Salidas Recientes */}
      <section className="ios-card-lg space-y-3 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#09090B]">
              Inspector de Entradas y Salidas Recientes ({recentLogs.length})
            </h2>
            <p className="text-xs text-[#52525B]">
              PII y credenciales redactadas automáticamente según Ley N.° 8968. Pulsa &quot;Ver detalle&quot; para comparar entrada y salida lado a lado.
            </p>
          </div>
          <span className="ios-pill bg-[#F5F5F7] font-mono-tech text-[11px] text-[#6D28D9]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Entradas y Salidas Sanitizadas
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((slot) => (
              <div key={slot} className="ios-card h-16 animate-pulse p-4" />
            ))}
          </div>
        ) : recentLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/70 p-8 text-center text-xs text-[#52525B]">
            No hay ejecuciones registradas en <code>AiExecutionLog</code> para los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wide text-[#71717A]">
                  <th className="pb-2.5 pr-3">Fecha</th>
                  <th className="pb-2.5 pr-3">Agente</th>
                  <th className="pb-2.5 pr-3">Modelo</th>
                  <th className="pb-2.5 pr-3">Estado</th>
                  <th className="pb-2.5 pr-3">Entrada</th>
                  <th className="pb-2.5 pr-3">Salida</th>
                  <th className="pb-2.5 pr-3 text-right">Latencia</th>
                  <th className="pb-2.5 text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {pagedLogs.pageItems.map((log) => {
                  const badge = STATUS_BADGES[log.status] || STATUS_BADGES.exitoso;
                  return (
                    <tr key={log.id} className="align-top transition hover:bg-[#F5F5F7]/65">
                      <td className="py-3 pr-3 whitespace-nowrap font-mono-tech text-[11px] text-[#52525B]">
                        {formatDateTime(log.created_at)}
                      </td>

                      <td className="py-3 pr-3 max-w-[180px]">
                        <div className="font-semibold text-[#09090B]">
                          #{log.agent_number} · {log.agent_name}
                        </div>
                        <div className="text-[10px] text-[#52525B]">
                          {log.user_name ? `${log.user_name} · ` : ''}
                          {ROLE_LABELS[log.user_role] || log.user_role}
                        </div>
                      </td>

                      <td className="py-3 pr-3 whitespace-nowrap font-mono-tech text-[11px] text-[#18181B]">
                        {log.model_name}
                      </td>

                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 pr-3 max-w-[220px]">
                        <div className="font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                          ~{log.input_tokens} tok · {log.input_chars} ch
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#18181B]">
                          {log.input_preview || '—'}
                        </p>
                      </td>

                      <td className="py-3 pr-3 max-w-[240px]">
                        <div className="font-mono-tech text-[10px] font-semibold text-emerald-700">
                          ~{log.output_tokens} tok · {log.output_chars} ch
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#18181B]">
                          {log.output_preview || '—'}
                        </p>
                      </td>

                      <td className="py-3 pr-3 whitespace-nowrap text-right font-mono-tech font-semibold text-[#09090B]">
                        {log.latency_ms} ms
                      </td>

                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailLog(log)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] transition hover:border-[#6D28D9]/40 hover:bg-[#FAF5FF]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver detalle
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <IosPagination
          currentPage={pagedLogs.currentPage}
          totalPages={pagedLogs.totalPages}
          totalItems={pagedLogs.totalItems}
          itemLabel="ejecuciones IA"
          onPageChange={setLogsPage}
        />
      </section>

      {/* Modal Lado a Lado: Entrada vs Salida */}
      <IosModal
        open={Boolean(detailLog)}
        onClose={() => setDetailLog(null)}
        title={
          detailLog
            ? `Detalle Ejecución #${detailLog.id} · Agente #${detailLog.agent_number}`
            : 'Detalle de Ejecución IA'
        }
        subtitle={
          detailLog
            ? `${detailLog.agent_name} · Modelo ${detailLog.model_name} · ${formatDateTime(detailLog.created_at)}`
            : ''
        }
        maxWidth="max-w-4xl"
      >
        {detailLog && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-4 py-2.5 font-mono-tech text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    (STATUS_BADGES[detailLog.status] || STATUS_BADGES.exitoso).className
                  }`}
                >
                  {(STATUS_BADGES[detailLog.status] || STATUS_BADGES.exitoso).label}
                </span>
                <span>Latencia: {detailLog.latency_ms} ms</span>
                <span>Costo est.: {formatEstimatedUsd(detailLog.estimated_cost_usd)}</span>
              </div>
              <span className="text-[#52525B]">
                Usuario: {detailLog.user_name || 'Sistema'} ({ROLE_LABELS[detailLog.user_role] || detailLog.user_role})
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF]/70 p-4 space-y-2">
                <div className="flex items-center justify-between font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                  <span className="inline-flex items-center gap-1">
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    Entrada Enviada (Sanitizada)
                  </span>
                  <span>
                    ~{detailLog.input_tokens} tok est. · {detailLog.input_chars} chars
                  </span>
                </div>
                <pre className="whitespace-pre-wrap break-words font-mono-tech text-[11px] leading-relaxed text-[#18181B]">
                  {detailLog.sanitized_input || '— Sin payload de entrada registrado —'}
                </pre>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/55 p-4 space-y-2">
                <div className="flex items-center justify-between font-mono-tech text-[11px] font-bold text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Salida Generada (Sanitizada)
                  </span>
                  <span>
                    ~{detailLog.output_tokens} tok est. · {detailLog.output_chars} chars
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[#18181B]">
                  {detailLog.output_summary || '— Sin respuesta registrada —'}
                </p>
              </div>
            </div>

            {Array.isArray(detailLog.sources_cited) && detailLog.sources_cited.length > 0 ? (
              <div className="space-y-1.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5">
                <span className="inline-flex items-center gap-1 font-semibold text-[#09090B]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Fuentes y Tablas Citadas ({detailLog.sources_cited.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {detailLog.sources_cited.map((src, idx) => (
                    <span
                      key={`${detailLog.id}-modal-src-${idx}`}
                      className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 font-mono-tech text-[10px] text-[#18181B]"
                    >
                      {typeof src === 'string' ? src : src?.title || src?.source || JSON.stringify(src)}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-[11px] text-[#52525B]">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                Esta ejecución no registró fuentes externas adicionales en <code>sources_cited</code>.
              </div>
            )}
          </div>
        )}
      </IosModal>
    </div>
  );
}

export default AdminAiMetricsPage;
