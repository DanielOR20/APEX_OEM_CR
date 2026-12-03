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
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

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
  const [auditPage, setAuditPage] = useState(1);
  const [aiPage, setAiPage] = useState(1);
  const [privacyPage, setPrivacyPage] = useState(1);
  const [bccrPage, setBccrPage] = useState(1);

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
    setAuditPage(1);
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

  const pagedAudit = paginateItems(auditLogs, auditPage, 4);
  const pagedAi = paginateItems(aiLogs, aiPage, 4);
  const pagedPrivacy = paginateItems(deletions, privacyPage, 4);
  const pagedBccr = paginateItems(bccrHistory, bccrPage, 4);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera Auditor Solo Lectura */}
      <section className="ios-card-lg shrink-0 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileSearch className="h-3.5 w-3.5" />
              Portal del Auditor · Solo Lectura
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Auditoría Inmutable, Ley N.° 8968 y Trazabilidad IA
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll(filterRole, filterAction)}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="ios-btn-primary px-4 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingCsv ? 'Exportando...' : 'Exportar Bitácora CSV'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* KPIs Globales Compactos */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Bitácora Inmutable</span>
            <div className="font-mono-tech text-xl font-bold text-[#09090B]">
              {loading ? '—' : auditTotal}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Ejecuciones IA</span>
            <div className="font-mono-tech text-xl font-bold text-[#09090B]">
              {loading ? '—' : overview?.ai_executions_total ?? aiLogs.length}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Solicitudes ARCO 8968</span>
            <div className="font-mono-tech text-xl font-bold text-[#09090B]">
              {loading ? '—' : deletions.length}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">BCCR Venta</span>
            <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
              {bccrCurrent ? `₡${Number(bccrCurrent.sell_rate).toFixed(2)}` : '—'}
            </div>
          </div>
        </div>

        {/* Pestañas de Auditoría */}
        <div>
          <IosSegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'audit', label: `Bitácora (${auditTotal})`, icon: ShieldCheck },
              { id: 'ai', label: `Auditoría IA (${aiLogs.length})`, icon: Cpu },
              { id: 'privacy', label: `Ley 8968 (${deletions.length})`, icon: Trash2 },
              { id: 'bccr', label: `BCCR (${bccrHistory.length})`, icon: TrendingUp },
            ]}
          />
        </div>
      </section>

      {/* TAB 1: BITÁCORA INMUTABLE */}
      {activeTab === 'audit' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <form onSubmit={handleFilterSubmit} className="flex shrink-0 flex-wrap items-center gap-2">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              aria-label="Filtrar por rol actor"
              className="ios-input w-40 py-1.5 text-xs"
            >
              <option value="">Todos los roles</option>
              <option value="comprador">comprador</option>
              <option value="colaborador">colaborador</option>
              <option value="admin">admin</option>
              <option value="auditor">auditor</option>
              <option value="system">system</option>
            </select>

            <input
              type="text"
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              placeholder="Acción (ej. ORDER_CREATED, ADMIN_WORKSHOP, LOGIN)..."
              className="ios-input flex-1 min-w-[180px] py-1.5 font-mono-tech text-xs"
            />

            <button type="submit" className="ios-btn-secondary py-1.5 px-4 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Filtrar
            </button>
          </form>

          <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
            {pagedAudit.pageItems.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech font-bold text-[#6D28D9]">{log.action}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#18181B]">
                      {log.actor_role || 'system'}
                    </span>
                    <span className="font-mono-tech text-[11px] text-[#52525B]">
                      {log.entity_type} #{log.entity_id || '—'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                    {formatDate(log.created_at)}
                  </span>
                </div>
                {log.details && (
                  <p className="truncate font-mono-tech text-[10px] text-[#52525B]">
                    {JSON.stringify(log.details)}
                  </p>
                )}
              </div>
            ))}
          </div>

          <IosPagination
            currentPage={pagedAudit.currentPage}
            totalPages={pagedAudit.totalPages}
            totalItems={pagedAudit.totalItems}
            itemLabel="eventos"
            onPageChange={setAuditPage}
          />
        </section>
      )}

      {/* TAB 2: AUDITORÍA IA */}
      {activeTab === 'ai' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
            {pagedAi.pageItems.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech">
                  <span className="font-bold text-[#6D28D9]">
                    {String(log.agent_name || 'Módulo').replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')}
                  </span>
                  <span className="text-[10px] text-[#52525B]">
                    rol: {log.user_role} · {log.status} · {log.latency_ms}ms ·{' '}
                    {formatDate(log.created_at)}
                  </span>
                </div>
                <p className="line-clamp-1 text-[#18181B]">{log.output_summary}</p>
                <p className="truncate font-mono-tech text-[10px] text-[#52525B]">
                  Input sanitizado: {log.sanitized_input}
                </p>
              </div>
            ))}
          </div>

          <IosPagination
            currentPage={pagedAi.currentPage}
            totalPages={pagedAi.totalPages}
            totalItems={pagedAi.totalItems}
            itemLabel="ejecuciones IA"
            onPageChange={setAiPage}
          />
        </section>
      )}

      {/* TAB 3: LEY 8968 */}
      {activeTab === 'privacy' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          {deletions.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
              Sin solicitudes de cancelación o baja registradas.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
              {pagedPrivacy.pageItems.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech font-bold text-[#09090B]">
                      Solicitud #{req.id} · Usuario #{req.user_id}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                      {req.status}
                    </span>
                  </div>
                  <p className="truncate text-[#18181B]">Motivo: {req.reason}</p>
                </div>
              ))}
            </div>
          )}

          <IosPagination
            currentPage={pagedPrivacy.currentPage}
            totalPages={pagedPrivacy.totalPages}
            totalItems={pagedPrivacy.totalItems}
            itemLabel="solicitudes ARCO"
            onPageChange={setPrivacyPage}
          />
        </section>
      )}

      {/* TAB 4: BCCR E INTEGRACIONES */}
      {activeTab === 'bccr' && (
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
          {bccrCurrent && (
            <div className="shrink-0 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 px-4 py-2.5 font-mono-tech text-xs">
              Tasa oficial vigente ({bccrCurrent.source}): Compra ₡
              {Number(bccrCurrent.buy_rate).toFixed(2)} · Venta ₡
              {Number(bccrCurrent.sell_rate).toFixed(2)} · Fecha {bccrCurrent.effective_date}
            </div>
          )}

          <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
            {pagedBccr.pageItems.map((item, idx) => (
              <div
                key={item.id || idx}
                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 font-mono-tech text-xs space-y-0.5"
              >
                <div className="flex justify-between">
                  <span className="font-bold text-[#6D28D9]">
                    {item.action || item.source || 'BCCR'}
                  </span>
                  <span className="text-[11px] text-[#52525B]">
                    {formatDate(item.created_at || item.effective_date)}
                  </span>
                </div>
                <div className="truncate text-[11px] text-[#18181B]">
                  {item.details
                    ? JSON.stringify(item.details)
                    : `Compra ₡${item.buy_rate} · Venta ₡${item.sell_rate}`}
                </div>
              </div>
            ))}
          </div>

          <IosPagination
            currentPage={pagedBccr.currentPage}
            totalPages={pagedBccr.totalPages}
            totalItems={pagedBccr.totalItems}
            itemLabel="registros BCCR"
            onPageChange={setBccrPage}
          />
        </section>
      )}
    </div>
  );
}

export default AuditorDashboardPage;
