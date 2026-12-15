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
  Filter,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { httpClient } from '../../api/httpClient';
import {
  formatDateTime,
  workshopAndAdminController,
} from '../../controllers/workshopAndAdminController';
import {
  ApexBarChartCard,
  ApexDonutChartCard,
  ApexTrendLineChartCard,
} from '../../components/ui/ApexCharts';
import {
  IosPagination,
  paginateItems,
  scrollWindowToTop,
} from '../../components/ui/IosUiControls';

const STATUS_BADGES = Object.freeze({
  exitoso: {
    label: 'Exitoso',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  bloqueado_politica: {
    label: 'Bloqueado Política',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  fallback: {
    label: 'Respaldo Local',
    className: 'bg-blue-50 text-blue-700 border border-blue-200',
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

export function AdminAiMetricsPage() {
  const [metrics, setMetrics] = useState(null);
  const [agentOptions, setAgentOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [agentFilter, setAgentFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [daysWindow, setDaysWindow] = useState('14');
  const [logsPage, setLogsPage] = useState(1);

  const loadMetrics = useCallback(
    async ({
      agent = agentFilter,
      role = roleFilter,
      status = statusFilter,
      days = daysWindow,
      scrollUp = false,
    } = {}) => {
      setLoading(true);
      setErrorMsg('');
      try {
        const params = { days: Number(days) || 14, limit: 60 };
        if (agent) params.agent_number = agent;
        if (role) params.user_role = role;
        if (status) params.status = status;

        const [metricsRes, agentsRes] = await Promise.allSettled([
          workshopAndAdminController.service.getAiMetrics(params),
          agentOptions.length === 0 ? httpClient.get('/ai/agents') : Promise.resolve(null),
        ]);

        if (metricsRes.status === 'fulfilled') {
          setMetrics(metricsRes.value || null);
        } else {
          const apiErr = workshopAndAdminController.extractError(metricsRes.reason);
          setErrorMsg(apiErr.message || 'No fue posible cargar las métricas de IA desde MySQL.');
        }

        if (agentsRes.status === 'fulfilled' && agentsRes.value) {
          const list = agentsRes.value?.data?.data?.agents;
          if (Array.isArray(list)) {
            setAgentOptions(list);
          }
        }
      } catch (err) {
        const apiErr = workshopAndAdminController.extractError(err);
        setErrorMsg(apiErr.message || 'No fue posible cargar las métricas de IA.');
      } finally {
        setLoading(false);
        if (scrollUp) {
          scrollWindowToTop('smooth');
        }
      }
    },
    [agentFilter, roleFilter, statusFilter, daysWindow, agentOptions.length]
  );

  useEffect(() => {
    loadMetrics({ days: '14' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setLogsPage(1);
    loadMetrics({
      agent: agentFilter,
      role: roleFilter,
      status: statusFilter,
      days: daysWindow,
      scrollUp: true,
    });
  };

  const handleResetFilters = () => {
    setAgentFilter('');
    setRoleFilter('');
    setStatusFilter('');
    setDaysWindow('14');
    setLogsPage(1);
    loadMetrics({ agent: '', role: '', status: '', days: '14', scrollUp: true });
  };

  const totalExecutions = Number(metrics?.total_executions || 0);
  const statusBreakdown = metrics?.status_breakdown || {};
  const latency = metrics?.latency || { avg_ms: 0, min_ms: 0, max_ms: 0 };
  const ioMetrics = metrics?.io_metrics || {
    sample_size: 0,
    total_input_chars: 0,
    total_output_chars: 0,
    avg_input_chars: 0,
    avg_output_chars: 0,
    estimated_input_tokens: 0,
    estimated_output_tokens: 0,
    with_citations_count: 0,
    citation_rate_pct: 0,
  };
  const charts = metrics?.charts || {};
  const recentLogs = Array.isArray(metrics?.recent_logs) ? metrics.recent_logs : [];
  const pagedLogs = paginateItems(recentLogs, logsPage, 6);

  return (
    <div className="flex flex-1 flex-col gap-4 pb-4">
      <section className="ios-card-lg shrink-0 space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Activity className="h-3.5 w-3.5" />
                Telemetría Real IA · Sequelize AiExecutionLog
              </span>
              {metrics?.runtime?.provider && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold text-[#18181B]">
                  <Sparkles className="h-3 w-3 text-[#6D28D9]" />
                  Motor: {metrics.runtime.provider}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Métricas de IA (Entradas y Salidas)
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Observabilidad real de prompts sanitizados, respuestas generadas, latencia, tasa de citas RAG y bloqueos anti-inyección.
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

        <form
          onSubmit={handleApplyFilters}
          className="grid gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
        >
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Agente IA
            </label>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="ios-input py-1.5 text-xs"
            >
              <option value="">Todos los agentes</option>
              {agentOptions.map((ag) => (
                <option key={ag.agent_number} value={ag.agent_number}>
                  #{ag.agent_number} · {ag.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Rol Usuario
            </label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="ios-input py-1.5 text-xs"
            >
              <option value="">Todos los roles</option>
              <option value="comprador">Comprador</option>
              <option value="colaborador">Taller Colaborador</option>
              <option value="admin">Administrador</option>
              <option value="auditor">Auditor</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Estado
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ios-input py-1.5 text-xs"
            >
              <option value="">Todos los estados</option>
              <option value="exitoso">Exitoso</option>
              <option value="bloqueado_politica">Bloqueado por Política</option>
              <option value="fallback">Respaldo Local</option>
              <option value="error">Error</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Ventana Tendencia
            </label>
            <select
              value={daysWindow}
              onChange={(e) => setDaysWindow(e.target.value)}
              className="ios-input py-1.5 text-xs"
            >
              <option value="7">Últimos 7 días activos</option>
              <option value="14">Últimos 14 días activos</option>
              <option value="30">Últimos 30 días activos</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button type="submit" disabled={loading} className="ios-btn-primary flex-1 py-1.5 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Filtrar
            </button>
            {(agentFilter || roleFilter || statusFilter || daysWindow !== '14') && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ios-btn-secondary py-1.5 px-3 text-xs"
              >
                Limpiar
              </button>
            )}
          </div>
        </form>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* KPIs Reales Entradas / Salidas / Latencia / Seguridad */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Ejecuciones IA</span>
            <Cpu className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : totalExecutions}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-emerald-700">
            Éxito: {loading ? '—' : `${metrics?.success_rate_pct ?? 0}%`} ({statusBreakdown.exitoso ?? 0})
          </p>
        </div>

        <div className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Volumen Entradas</span>
            <ArrowDownLeft className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `${ioMetrics.avg_input_chars} ch`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            ~{ioMetrics.estimated_input_tokens} tok est. (muestra {ioMetrics.sample_size})
          </p>
        </div>

        <div className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Volumen Salidas</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `${ioMetrics.avg_output_chars} ch`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            ~{ioMetrics.estimated_output_tokens} tok est. · Citas {ioMetrics.citation_rate_pct}%
          </p>
        </div>

        <div className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Latencia Media</span>
            <Clock className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : `${latency.avg_ms} ms`}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            Min {latency.min_ms}ms · Máx {latency.max_ms}ms
          </p>
        </div>

        <div className="ios-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>Defensa Anti-Inyección</span>
            <ShieldAlert className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-[#09090B]">
            {loading ? '—' : statusBreakdown.bloqueado_politica ?? 0}
          </div>
          <p className="mt-0.5 font-mono-tech text-[11px] text-[#52525B]">
            Errores: {statusBreakdown.error ?? 0} · Bloqueos {metrics?.blocked_rate_pct ?? 0}%
          </p>
        </div>
      </section>

      {/* Gráficas Interactivas Sequelize */}
      <section className="grid gap-3 lg:grid-cols-2">
        <ApexTrendLineChartCard
          title="Tendencia Diaria de Ejecuciones IA"
          subtitle="Consultas procesadas y latencia promedio por día activo"
          badge={`Últimos ${daysWindow} días`}
          data={charts.dailyTrend}
          labelKey="label"
          valueKey="count"
          valueLabel="Ejecuciones"
          secondaryKey="avg_latency_ms"
          secondaryLabel="Latencia prom. ms"
          secondaryFormat="number"
          loading={loading}
          emptyMessage="Sin ejecuciones IA registradas en esta ventana."
        />

        <ApexDonutChartCard
          title="Distribución por Estado de Ejecución"
          subtitle="Proporción de éxitos, respaldos locales y bloqueos de política"
          badge={`${totalExecutions} totales`}
          data={charts.statusBreakdown}
          labelKey="label"
          valueKey="count"
          centerLabel="Ejecuciones"
          loading={loading}
          emptyMessage="Sin registros de estado en AiExecutionLog."
        />

        <ApexBarChartCard
          title="Actividad por Agente IA (#1 al #17)"
          subtitle="Total de ejecuciones y efectividad por módulo especializado"
          badge={`${(charts.byAgent || []).length} activos`}
          data={charts.byAgent}
          labelKey="label"
          valueKey="total"
          valueLabel="Ejecuciones"
          secondaryKey="avg_latency_ms"
          secondaryLabel="Prom. ms"
          secondaryFormat="number"
          orientation="horizontal"
          loading={loading}
          emptyMessage="Sin ejecuciones por agente en MySQL todavía."
        />

        <ApexBarChartCard
          title="Consumo de IA por Rol"
          subtitle="Distribución de consultas por Comprador, Taller, Admin y Auditor"
          badge={`${(charts.byRole || []).length} roles`}
          data={charts.byRole}
          labelKey="label"
          valueKey="count"
          valueLabel="Consultas"
          orientation="vertical"
          loading={loading}
          emptyMessage="Sin actividad registrada por rol todavía."
        />
      </section>

      {/* Registro Detallado de Entradas y Salidas */}
      <section className="ios-card-lg space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#09090B]">
              Historial de Entradas y Salidas Sanitizadas ({recentLogs.length})
            </h2>
            <p className="text-xs text-[#52525B]">
              Cada registro protege PII automáticamente (Ley N.° 8968) y conserva las fuentes OEM/SQL citadas en la respuesta.
            </p>
          </div>
          <span className="ios-pill bg-[#F5F5F7] font-mono-tech text-[11px] text-[#6D28D9]">
            <ShieldCheck className="h-3.5 w-3.5" />
            PII Redactado · Datos Reales MySQL
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((slot) => (
              <div key={slot} className="ios-card h-28 animate-pulse p-4" />
            ))}
          </div>
        ) : recentLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F5F5F7]/70 p-8 text-center text-xs text-[#52525B]">
            No existen registros en <code>AiExecutionLog</code> con los filtros aplicados.
          </div>
        ) : (
          <div className="space-y-3">
            {pagedLogs.pageItems.map((log) => {
              const badge = STATUS_BADGES[log.status] || STATUS_BADGES.exitoso;
              return (
                <article
                  key={log.id}
                  className="ios-card space-y-2.5 bg-white p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                        Agente #{log.agent_number}
                      </span>
                      <span className="font-bold text-[#09090B]">{log.agent_name}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] text-[#52525B]">
                      <span>
                        {log.user_name ? `${log.user_name} · ` : ''}
                        {ROLE_LABELS[log.user_role] || log.user_role}
                      </span>
                      <span>· {log.latency_ms} ms</span>
                      <span>· {formatDateTime(log.created_at)}</span>
                    </div>
                  </div>

                  <div className="grid gap-2.5 md:grid-cols-2">
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/80 p-3 space-y-1">
                      <div className="flex items-center justify-between font-mono-tech text-[10px] font-bold uppercase text-[#6D28D9]">
                        <span className="inline-flex items-center gap-1">
                          <ArrowDownLeft className="h-3 w-3" />
                          Entrada (Prompt Sanitizado)
                        </span>
                        <span className="text-[#52525B]">
                          {log.input_chars} ch · ~{log.estimated_input_tokens} tok
                        </span>
                      </div>
                      <p className="break-words font-mono-tech text-[11px] leading-relaxed text-[#18181B]">
                        {log.sanitized_input || '— Sin payload de entrada —'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 p-3 space-y-1">
                      <div className="flex items-center justify-between font-mono-tech text-[10px] font-bold uppercase text-emerald-700">
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpRight className="h-3 w-3" />
                          Salida (Respuesta Generada)
                        </span>
                        <span className="text-[#52525B]">
                          {log.output_chars} ch · ~{log.estimated_output_tokens} tok
                        </span>
                      </div>
                      <p className="break-words text-[11px] leading-relaxed text-[#18181B]">
                        {log.output_summary || '— Sin resumen registrado —'}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(log.sources_cited) && log.sources_cited.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#52525B]">
                        <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                        Fuentes verificadas:
                      </span>
                      {log.sources_cited.slice(0, 6).map((src, idx) => (
                        <span
                          key={`${log.id}-src-${idx}`}
                          className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 font-mono-tech text-[10px] text-[#18181B]"
                        >
                          {typeof src === 'string' ? src : src?.title || src?.source || JSON.stringify(src)}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <IosPagination
          currentPage={pagedLogs.currentPage}
          totalPages={pagedLogs.totalPages}
          totalItems={pagedLogs.totalItems}
          itemLabel="registros IA"
          onPageChange={setLogsPage}
        />
      </section>
    </div>
  );
}

export default AdminAiMetricsPage;
