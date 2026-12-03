import { useEffect, useState } from 'react';
import {
  FileSearch,
  Download,
  RefreshCw,
  ShieldCheck,
  Cpu,
  TrendingUp,
  Trash2,
  AlertCircle,
  Filter,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-CR', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditorDashboardPage() {
  const [activeTab, setActiveTab] = useState('audit'); // 'audit' | 'ai' | 'privacy' | 'bccr'
  const [overview, setOverview] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [aiLogs, setAiLogs] = useState([]);
  const [deletions, setDeletions] = useState([]);
  const [bccrCurrent, setBccrCurrent] = useState(null);
  const [bccrHistory, setBccrHistory] = useState([]);

  // Filtros bitácora inmutable
  const [filterRole, setFilterRole] = useState('');
  const [filterAction, setFilterAction] = useState('');

  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = async (roleParam = filterRole, actionParam = filterAction) => {
    setLoading(true);
    setErrorMsg('');

    const auditParams = { limit: 60, page: 1 };
    if (roleParam) auditParams.actor_role = roleParam;
    if (actionParam.trim()) auditParams.action = actionParam.trim();

    const [ovRes, auditRes, aiRes, delRes, bccrHistRes, bccrCurrRes, intLogsRes] =
      await Promise.allSettled([
        httpClient.get('/admin/overview'),
        httpClient.get('/audit/logs', { params: auditParams }),
        httpClient.get('/ai/logs', { params: { limit: 60 } }),
        httpClient.get('/privacy/deletion-requests'),
        httpClient.get('/integrations/bccr/history'),
        httpClient.get('/integrations/bccr/current'),
        httpClient.get('/integrations/logs', { params: { limit: 40 } }),
      ]);

    if (ovRes.status === 'fulfilled') {
      setOverview(ovRes.value.data?.data || null);
    }

    if (auditRes.status === 'fulfilled') {
      const payload = auditRes.value.data?.data || {};
      setAuditLogs(Array.isArray(payload.items) ? payload.items : []);
      setAuditTotal(Number(payload.total || 0));
    } else {
      const apiErr = extractApiError(auditRes.reason);
      setErrorMsg(apiErr.message || 'No fue posible consultar la bitácora de auditoría.');
    }

    if (aiRes.status === 'fulfilled') {
      setAiLogs(Array.isArray(aiRes.value.data?.data) ? aiRes.value.data.data : []);
    }

    if (delRes.status === 'fulfilled') {
      setDeletions(Array.isArray(delRes.value.data?.data) ? delRes.value.data.data : []);
    }

    if (bccrCurrRes.status === 'fulfilled') {
      setBccrCurrent(bccrCurrRes.value.data?.data || null);
    }

    // Usa /integrations/bccr/history si existe, y respalda con /integrations/logs
    if (bccrHistRes.status === 'fulfilled' && Array.isArray(bccrHistRes.value.data?.data)) {
      setBccrHistory(bccrHistRes.value.data.data);
    } else if (intLogsRes.status === 'fulfilled') {
      const logs = Array.isArray(intLogsRes.value.data?.data) ? intLogsRes.value.data.data : [];
      setBccrHistory(logs);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadAll('', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    loadAll(filterRole, filterAction);
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setErrorMsg('');
    try {
      const params = {};
      if (filterRole) params.actor_role = filterRole;
      if (filterAction.trim()) params.action = filterAction.trim();

      const response = await httpClient.get('/audit/export/csv', {
        params,
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `apex-oem-cr-audit-${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible descargar el archivo CSV oficial.');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera Auditor Solo Lectura */}
      <section className="ios-card-lg p-7 sm:p-9 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileSearch className="h-3.5 w-3.5" />
              Portal del Auditor · Solo Lectura · UI-51 a UI-56
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Auditoría Inmutable, Ley N.° 8968 y Trazabilidad IA
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Inspección independiente sin capacidad de mutación sobre eventos del sistema, ejecuciones IA con PII redactado, derechos ARCO y referencias BCCR.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll(filterRole, filterAction)}
              disabled={loading}
              className="ios-btn-secondary px-4 py-2.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="ios-btn-primary px-5 py-2.5 text-xs"
            >
              <Download className="h-4 w-4" />
              {exportingCsv ? 'Exportando...' : 'Exportar Bitácora Oficial CSV (RF-24)'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* KPIs Globales de Cumplimiento */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="ios-card p-5">
            <span className="text-xs font-semibold text-[#52525B]">Eventos en Bitácora</span>
            <div className="mt-2 font-mono-tech text-2xl font-bold text-[#09090B]">
              {loading ? '—' : auditTotal}
            </div>
            <p className="mt-1 text-[11px] text-[#52525B]">Append-only inmutable</p>
          </div>

          <div className="ios-card p-5">
            <span className="text-xs font-semibold text-[#52525B]">Ejecuciones IA Auditadas</span>
            <div className="mt-2 font-mono-tech text-2xl font-bold text-[#09090B]">
              {loading ? '—' : overview?.ai_executions_total ?? aiLogs.length}
            </div>
            <p className="mt-1 text-[11px] text-[#52525B]">Entradas con PII redactado</p>
          </div>

          <div className="ios-card p-5">
            <span className="text-xs font-semibold text-[#52525B]">Solicitudes ARCO Ley 8968</span>
            <div className="mt-2 font-mono-tech text-2xl font-bold text-[#09090B]">
              {loading ? '—' : deletions.length}
            </div>
            <p className="mt-1 text-[11px] text-[#52525B]">
              Retenidas/procesadas bajo control
            </p>
          </div>

          <div className="ios-card p-5">
            <span className="text-xs font-semibold text-[#52525B]">Tipo de Cambio BCCR Venta</span>
            <div className="mt-2 font-mono-tech text-2xl font-bold text-[#6D28D9]">
              {bccrCurrent ? `₡${Number(bccrCurrent.sell_rate).toFixed(2)}` : '—'}
            </div>
            <p className="mt-1 text-[11px] text-[#52525B]">
              Compra:{' '}
              <span className="font-mono-tech">
                {bccrCurrent ? `₡${Number(bccrCurrent.buy_rate).toFixed(2)}` : '—'}
              </span>
            </p>
          </div>
        </div>

        {/* Pestañas de Auditoría */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1.5">
          {[
            { id: 'audit', label: `Bitácora Inmutable (${auditTotal})`, icon: ShieldCheck },
            { id: 'ai', label: `Auditoría IA (${aiLogs.length})`, icon: Cpu },
            { id: 'privacy', label: `Ley N.° 8968 (${deletions.length})`, icon: Trash2 },
            { id: 'bccr', label: `BCCR e Integraciones (${bccrHistory.length})`, icon: TrendingUp },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-white text-[#09090B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#6D28D9]" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: BITÁCORA INMUTABLE */}
      {activeTab === 'audit' && (
        <section className="ios-card-lg p-6 sm:p-8 space-y-5">
          <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Filtrar por rol actor
              </label>
              <select
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                className="ios-input w-44 py-2 text-xs"
              >
                <option value="">Todos los roles</option>
                <option value="comprador">comprador</option>
                <option value="colaborador">colaborador</option>
                <option value="admin">admin</option>
                <option value="auditor">auditor</option>
                <option value="system">system</option>
              </select>
            </div>

            <div className="flex-1 min-w-[200px]">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Filtrar por acción (contiene)
              </label>
              <input
                type="text"
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                placeholder="Ej. ORDER_CREATED, ADMIN_WORKSHOP, LOGIN..."
                className="ios-input py-2 font-mono-tech text-xs"
              />
            </div>

            <button type="submit" className="ios-btn-secondary py-2 px-4 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Filtrar
            </button>
          </form>

          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech font-bold text-[#6D28D9]">{log.action}</span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#18181B]">
                      {log.actor_role || 'system'}
                    </span>
                    <span className="font-mono-tech text-[11px] text-[#52525B]">
                      {log.entity_type} #{log.entity_id || '—'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[11px] text-[#52525B]">
                    {formatDate(log.created_at)}
                  </span>
                </div>
                {log.details && (
                  <pre className="overflow-x-auto font-mono-tech text-[11px] text-[#52525B]">
                    {JSON.stringify(log.details)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 2: AUDITORÍA IA */}
      {activeTab === 'ai' && (
        <section className="ios-card-lg p-6 sm:p-8 space-y-3">
          {aiLogs.map((log) => (
            <div
              key={log.id}
              className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech">
                <span className="font-bold text-[#6D28D9]">
                  AG-{String(log.agent_number).padStart(2, '0')} · {log.agent_name}
                </span>
                <span className="text-[11px] text-[#52525B]">
                  rol: {log.user_role} · {log.status} · {log.latency_ms}ms ·{' '}
                  {formatDate(log.created_at)}
                </span>
              </div>
              <p className="text-[#18181B]">{log.output_summary}</p>
              <p className="font-mono-tech text-[11px] text-[#52525B]">
                Input sanitizado: {log.sanitized_input}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* TAB 3: LEY 8968 */}
      {activeTab === 'privacy' && (
        <section className="ios-card-lg p-6 sm:p-8 space-y-3">
          {deletions.length === 0 ? (
            <p className="text-xs text-[#52525B]">
              Sin solicitudes de cancelación o baja registradas.
            </p>
          ) : (
            deletions.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech font-bold text-[#09090B]">
                    Solicitud #{req.id} · Usuario #{req.user_id}
                  </span>
                  <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                    {req.status}
                  </span>
                </div>
                <p className="text-[#18181B]">Motivo: {req.reason}</p>
                {req.resolution_notes && (
                  <p className="text-[11px] text-[#52525B]">{req.resolution_notes}</p>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB 4: BCCR E INTEGRACIONES */}
      {activeTab === 'bccr' && (
        <section className="ios-card-lg p-6 sm:p-8 space-y-4">
          {bccrCurrent && (
            <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-4 font-mono-tech text-xs">
              Tasa oficial vigente ({bccrCurrent.source}): Compra ₡
              {Number(bccrCurrent.buy_rate).toFixed(2)} · Venta ₡
              {Number(bccrCurrent.sell_rate).toFixed(2)} · Fecha {bccrCurrent.effective_date}
            </div>
          )}

          <div className="space-y-2">
            {bccrHistory.map((item, idx) => (
              <div
                key={item.id || idx}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-4 font-mono-tech text-xs space-y-1"
              >
                <div className="flex justify-between">
                  <span className="font-bold text-[#6D28D9]">
                    {item.action || item.source || 'BCCR'}
                  </span>
                  <span className="text-[#52525B]">
                    {formatDate(item.created_at || item.effective_date)}
                  </span>
                </div>
                <div className="text-[11px] text-[#18181B]">
                  {item.details
                    ? JSON.stringify(item.details)
                    : `Compra ₡${item.buy_rate} · Venta ₡${item.sell_rate}`}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default AuditorDashboardPage;
