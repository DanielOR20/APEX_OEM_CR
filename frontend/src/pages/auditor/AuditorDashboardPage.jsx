import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileSearch,
  Download,
  RefreshCw,
  ShieldCheck,
  Scale,
  Cpu,
  TrendingUp,
  Trash2,
  AlertCircle,
  Filter,
  CreditCard,
  Activity,
  Award,
  AlertTriangle,
} from 'lucide-react';
import {
  workshopAndAdminController,
  formatUsd,
  formatCrc,
  formatDateTime,
  getFriendlyPaymentMethod,
  getFriendlyVoucherStatus,
} from '../../controllers/workshopAndAdminController';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import {
  ApexBarChartCard,
  ApexTrendLineChartCard,
} from '../../components/ui/ApexCharts';
import { AiDecisionCard } from '../../components/ui/AiDecisionCard';
import { PartsTraceabilityReportPanel } from '../../components/PartsTraceabilityReportPanel';
import { httpClient } from '../../api/httpClient';

export function AuditorDashboardPage() {
  const [activeTab, setActiveTab] = useState('audit');
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [integrity, setIntegrity] = useState(null);
  const [deletions, setDeletions] = useState([]);
  const [bccrCurrent, setBccrCurrent] = useState(null);
  const [bccrHistory, setBccrHistory] = useState([]);

  const [filterRole, setFilterRole] = useState('');
  const [filterAction, setFilterAction] = useState('');

  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [auditPage, setAuditPage] = useState(1);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [telemetryPage, setTelemetryPage] = useState(1);
  const [loyaltyPage, setLoyaltyPage] = useState(1);
  const [consultasPage, setConsultasPage] = useState(1);
  const [privacyPage, setPrivacyPage] = useState(1);
  const [bccrPage, setBccrPage] = useState(1);

  const [complianceDecisionLoading, setComplianceDecisionLoading] = useState(false);
  const [complianceDecisionResult, setComplianceDecisionResult] = useState(null);
  const [complianceDecisionError, setComplianceDecisionError] = useState('');

  const handleRunComplianceAuditAgent = async () => {
    setComplianceDecisionLoading(true);
    setComplianceDecisionError('');
    try {
      const { data } = await httpClient.post('/ai/agents/12/execute', {});
      setComplianceDecisionResult(data?.data ?? data);
      await loadAll(filterRole, filterAction);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setComplianceDecisionError(apiErr.message || 'No fue posible ejecutar el Auditor IA Ley N.° 8968.');
    } finally {
      setComplianceDecisionLoading(false);
    }
  };

  const loadAll = async (roleParam = filterRole, actionParam = filterAction) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await workshopAndAdminController.loadAuditorWorkspace({
        actor_role: roleParam,
        action: actionParam,
      });
      setAuditLogs(result.auditLogs);
      setAuditTotal(result.auditTotal);
      setIntegrity(result.integrity);
      setDeletions(result.deletions);
      setBccrCurrent(result.bccrCurrent);
      setBccrHistory(result.bccrHistory);
      if (result.auditError) {
        setErrorMsg(result.auditError);
      }
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar el tablero de auditoría.');
    } finally {
      setLoading(false);
    }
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

      const blobData = await workshopAndAdminController.service.exportAuditCsvBlob(params);
      const blob = new Blob([blobData], { type: 'text/csv;charset=utf-8;' });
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
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible descargar el archivo CSV oficial.');
    } finally {
      setExportingCsv(false);
    }
  };

  const paymentTransactions = Array.isArray(integrity?.payment_transactions)
    ? integrity.payment_transactions
    : [];
  const telemetryAnomalies = Array.isArray(integrity?.telemetry_anomalies)
    ? integrity.telemetry_anomalies
    : [];
  const loyaltyRedemptions = Array.isArray(integrity?.loyalty_redemptions)
    ? integrity.loyalty_redemptions
    : [];
  const sanitizedLogs = Array.isArray(integrity?.sanitized_ai_logs)
    ? integrity.sanitized_ai_logs
    : [];
  const auditCharts = integrity?.charts || {};

  const pagedAudit = paginateItems(auditLogs, auditPage, 6);
  const pagedPayments = paginateItems(paymentTransactions, paymentsPage, 6);
  const pagedTelemetry = paginateItems(telemetryAnomalies, telemetryPage, 6);
  const pagedLoyalty = paginateItems(loyaltyRedemptions, loyaltyPage, 6);
  const pagedConsultas = paginateItems(sanitizedLogs, consultasPage, 6);
  const pagedPrivacy = paginateItems(deletions, privacyPage, 6);
  const pagedBccr = paginateItems(bccrHistory, bccrPage, 6);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileSearch className="h-3.5 w-3.5" />
              Portal del Auditor · Solo Lectura
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Integridad Transaccional, Telemetría, Lealtad y Bitácora
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/legal"
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <Scale className="h-3.5 w-3.5" />
              Marco Legal y Seguridad
            </Link>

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

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Bitácora Inmutable</span>
            <div className="font-mono-tech text-xl font-bold text-[#09090B]">
              {loading ? '—' : auditTotal}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Transacciones de Pago</span>
            <div className="font-mono-tech text-xl font-bold text-[#09090B]">
              {loading ? '—' : paymentTransactions.length}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Anomalías Horómetro</span>
            <div className="font-mono-tech text-xl font-bold text-amber-700">
              {loading ? '—' : integrity?.summary?.telemetry_flagged_count ?? telemetryAnomalies.length}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">Canjes Lealtad 4=1</span>
            <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
              {loading ? '—' : loyaltyRedemptions.length}
            </div>
          </div>

          <div className="ios-card p-3">
            <span className="text-[11px] font-semibold text-[#52525B]">BCCR Venta</span>
            <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
              {bccrCurrent ? `₡${Number(bccrCurrent.sell_rate).toFixed(2)}` : '—'}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pb-0.5">
          <IosSegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'audit', label: `Bitácora (${auditTotal})`, icon: ShieldCheck },
              { id: 'traceability', label: 'Trazabilidad Repuestos OEM', icon: FileSearch },
              { id: 'payments', label: `Pagos (${paymentTransactions.length})`, icon: CreditCard },
              { id: 'telemetry', label: `Horómetro (${telemetryAnomalies.length})`, icon: Activity },
              { id: 'loyalty', label: `Lealtad (${loyaltyRedemptions.length})`, icon: Award },
              { id: 'consultas', label: `Consultas (${sanitizedLogs.length})`, icon: Cpu },
              { id: 'privacy', label: `Ley 8968 (${deletions.length})`, icon: Trash2 },
              { id: 'bccr', label: `BCCR (${bccrHistory.length})`, icon: TrendingUp },
            ]}
          />
        </div>
      </section>

      <div className="flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1">
        {activeTab !== 'traceability' && (
          <section className="grid shrink-0 gap-3 lg:grid-cols-3 print:hidden">
            <ApexBarChartCard
              title="Eventos por Tipo de Acción"
              subtitle="Acciones más frecuentes en la bitácora inmutable"
              badge={`${auditTotal} totales`}
              data={auditCharts.eventsByAction}
              labelKey="label"
              valueKey="count"
              valueLabel="Eventos"
              orientation="horizontal"
              loading={loading}
              emptyMessage="Sin eventos registrados en AuditLog todavía."
            />

            <ApexTrendLineChartCard
              title="Tendencia Diaria de Trazabilidad"
              subtitle="Volumen de auditoría por fecha en MySQL"
              badge="Últimos 14 días activos"
              data={auditCharts.dailyActivityTrend}
              labelKey="label"
              valueKey="count"
              valueLabel="Registros"
              loading={loading}
              emptyMessage="Sin actividad diaria registrada en AuditLog."
            />

            <ApexBarChartCard
              title="Efectividad de Agentes IA"
              subtitle="Porcentaje de ejecuciones exitosas sobre logs reales"
              badge={`${(auditCharts.aiExecutionsByAgent || []).length} agentes`}
              data={auditCharts.aiExecutionsByAgent}
              labelKey="label"
              valueKey="success_rate_pct"
              valueLabel="Efectividad"
              valueFormat="pct"
              maxValue={100}
              secondaryKey="total"
              secondaryLabel="Ejecuciones"
              secondaryFormat="number"
              orientation="horizontal"
              colorByItem={(item) => (Number(item?.error || 0) > Number(item?.success || 0) ? '#D97706' : '#059669')}
              loading={loading}
              emptyMessage="Sin ejecuciones de agentes IA registradas en MySQL."
            />
          </section>
        )}

      {activeTab === 'traceability' && <PartsTraceabilityReportPanel />}

      {activeTab === 'audit' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          <form onSubmit={handleFilterSubmit} className="flex shrink-0 flex-wrap items-center gap-2">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              aria-label="Filtrar por rol actor"
              className="ios-input w-44 py-1.5 text-xs"
            >
              <option value="">Todos los roles</option>
              <option value="comprador">Comprador</option>
              <option value="colaborador">Taller Colaborador</option>
              <option value="admin">Administrador</option>
              <option value="auditor">Auditor</option>
              <option value="system">Sistema</option>
            </select>

            <input
              type="text"
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              placeholder="Filtrar por acción (ej. ORDER_CREATED, ADMIN_WORKSHOP, LOGIN)..."
              className="ios-input flex-1 min-w-[180px] py-1.5 font-mono-tech text-xs"
            />

            <button type="submit" className="ios-btn-secondary py-1.5 px-4 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Filtrar
            </button>
          </form>

          <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
            {pagedAudit.pageItems.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech font-bold text-[#6D28D9]">{log.action}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#18181B]">
                      {log.actor_role || 'sistema'}
                    </span>
                    <span className="font-mono-tech text-[11px] text-[#52525B]">
                      {log.entity_type} #{log.entity_id || '—'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                    {formatDateTime(log.created_at)}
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

      {activeTab === 'payments' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          {paymentTransactions.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
              No hay transacciones de pago registradas todavía.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedPayments.pageItems.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech font-bold text-[#6D28D9]">
                        {tx.order?.order_code || `Orden #${tx.order_id}`}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#09090B]">
                        {getFriendlyPaymentMethod(tx.method)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          tx.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : tx.status === 'authorized'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[#52525B]">
                      Cliente: {tx.user?.full_name || '—'} · Ref.: {tx.provider_reference || '—'} ·
                      Tasa BCCR: ₡{Number(tx.exchange_rate_bccr || 0).toFixed(2)}
                    </p>
                  </div>

                  <div className="shrink-0 text-right font-mono-tech">
                    <div className="font-bold text-[#09090B]">{formatUsd(tx.amount_usd)}</div>
                    <div className="text-[11px] text-[#6D28D9]">{formatCrc(tx.amount_crc)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <IosPagination
            currentPage={pagedPayments.currentPage}
            totalPages={pagedPayments.totalPages}
            totalItems={pagedPayments.totalItems}
            itemLabel="transacciones"
            onPageChange={setPaymentsPage}
          />
        </section>
      )}

      {activeTab === 'telemetry' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          {telemetryAnomalies.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] text-xs text-[#52525B]">
              Sin lecturas marcadas como anomalía de horómetro actualmente.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedTelemetry.pageItems.map((reading) => (
                <div
                  key={reading.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/45 p-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      <span className="font-bold text-[#09090B]">
                        {reading.motorcycle
                          ? `${reading.motorcycle.brand} ${reading.motorcycle.model} (${reading.motorcycle.year})`
                          : `Motocicleta #${reading.motorcycle_id}`}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-amber-900">
                        {reading.hours_recorded} h registradas
                      </span>
                    </div>
                    <span className="font-mono-tech text-[10px] text-[#52525B]">
                      {formatDateTime(reading.recorded_at)}
                    </span>
                  </div>
                  <p className="text-[#18181B]">
                    Motivo: {reading.anomaly_reason || 'Lectura atípica detectada automáticamente'}
                  </p>
                  <p className="text-[11px] text-[#52525B]">
                    Piloto: {reading.user?.full_name || `Usuario #${reading.user_id}`} · Método:{' '}
                    {reading.capture_method}
                  </p>
                </div>
              ))}
            </div>
          )}

          <IosPagination
            currentPage={pagedTelemetry.currentPage}
            totalPages={pagedTelemetry.totalPages}
            totalItems={pagedTelemetry.totalItems}
            itemLabel="alertas de horómetro"
            onPageChange={setTelemetryPage}
          />
        </section>
      )}

      {activeTab === 'loyalty' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          {loyaltyRedemptions.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
              No hay registros de mantenimientos o canjes de lealtad 4=1 todavía.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedLoyalty.pageItems.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech font-bold text-[#6D28D9]">
                        {log.voucher_code || `Servicio #${log.id}`}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#09090B]">
                        {log.voucher_status
                          ? getFriendlyVoucherStatus(log.voucher_status)
                          : log.service_type}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[#52525B]">
                      Cliente: {log.user?.full_name || '—'} · Taller:{' '}
                      {log.workshop?.business_name || 'No asignado'}
                    </p>
                  </div>

                  <div className="shrink-0 text-right font-mono-tech">
                    <div className="font-bold text-[#09090B]">
                      {log.settlement_amount_crc ? formatCrc(log.settlement_amount_crc) : '—'}
                    </div>
                    <div className="text-[10px] text-[#52525B]">
                      {formatDateTime(log.service_date)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <IosPagination
            currentPage={pagedLoyalty.currentPage}
            totalPages={pagedLoyalty.totalPages}
            totalItems={pagedLoyalty.totalItems}
            itemLabel="registros de lealtad"
            onPageChange={setLoyaltyPage}
          />
        </section>
      )}

      {activeTab === 'consultas' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-3">
            <div>
              <span className="text-xs font-bold text-[#09090B]">
                Auditor Autónomo de Cumplimiento Ley N.° 8968 (Agente #12)
              </span>
              <p className="text-[11px] text-[#52525B]">
                Evalúa políticas activas, consentimientos, solicitudes ARCO pendientes/retenidas y registra alertas prioritarias en AuditLog.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunComplianceAuditAgent}
              disabled={complianceDecisionLoading}
              className="ios-btn-primary shrink-0 px-3.5 py-1.5 text-xs"
            >
              <Cpu className={`h-3.5 w-3.5 ${complianceDecisionLoading ? 'animate-spin' : ''}`} />
              {complianceDecisionLoading ? 'Auditando...' : 'Evaluar Cumplimiento IA (#12)'}
            </button>
          </div>

          {complianceDecisionError && (
            <div className="shrink-0 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              {complianceDecisionError}
            </div>
          )}

          {complianceDecisionResult?.decision && (
            <AiDecisionCard
              decision={complianceDecisionResult.decision}
              actionApplied={complianceDecisionResult.action_applied}
              executionMode={complianceDecisionResult.execution_mode}
              title="Dictamen IA Cumplimiento Ley N.° 8968 · Agente #12"
              className="shrink-0"
            />
          )}

          {sanitizedLogs.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
              Sin registros de consultas automatizadas todavía.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedConsultas.pageItems.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech">
                    <span className="font-bold text-[#6D28D9]">
                      {String(log.agent_name || 'Asistente').replace(/^Agente\s*\d+\s*[-·:]?\s*/i, '')}
                    </span>
                    <span className="text-[10px] text-[#52525B]">
                      rol: {log.user_role} · {log.status} · {log.latency_ms}ms ·{' '}
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[#18181B]">{log.output_summary}</p>
                </div>
              ))}
            </div>
          )}

          <IosPagination
            currentPage={pagedConsultas.currentPage}
            totalPages={pagedConsultas.totalPages}
            totalItems={pagedConsultas.totalItems}
            itemLabel="consultas"
            onPageChange={setConsultasPage}
          />
        </section>
      )}

      {activeTab === 'privacy' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          {deletions.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[#52525B]">
              Sin solicitudes de cancelación o baja registradas.
            </div>
          ) : (
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedPrivacy.pageItems.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech font-bold text-[#09090B]">
                      Solicitud #{req.id} · Usuario #{req.user_id}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">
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

      {activeTab === 'bccr' && (
        <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-2.5 overflow-hidden p-4">
          {bccrCurrent && (
            <div className="shrink-0 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 px-4 py-2.5 font-mono-tech text-xs">
              Tasa oficial vigente ({bccrCurrent.source}): Compra ₡
              {Number(bccrCurrent.buy_rate).toFixed(2)} · Venta ₡
              {Number(bccrCurrent.sell_rate).toFixed(2)} · Fecha {bccrCurrent.effective_date}
            </div>
          )}

          <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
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
                    {formatDateTime(item.created_at || item.effective_date)}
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
    </div>
  );
}

export default AuditorDashboardPage;
