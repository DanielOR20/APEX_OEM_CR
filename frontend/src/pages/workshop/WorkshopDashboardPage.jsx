import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Package,
  FileQuestion,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  MapPin,
  ShieldCheck,
  AlertCircle,
  Award,
  Ticket,
  Loader2,
  DollarSign,
} from 'lucide-react';
import {
  workshopAndAdminController,
  formatUsd,
  formatCrc,
  getFriendlyOrderStatus,
  getFriendlyAgreementStatus,
  getFriendlyVoucherStatus,
} from '../../controllers/workshopAndAdminController';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import {
  ApexBarChartCard,
  ApexDonutChartCard,
} from '../../components/ui/ApexCharts';
import { AiDecisionCard } from '../../components/ui/AiDecisionCard';
import { httpClient, extractApiError } from '../../api/httpClient';

export function WorkshopDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('convenio');
  const [reqPage, setReqPage] = useState(1);
  const [ordPage, setOrdPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);

  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [voucherNotesInput, setVoucherNotesInput] = useState('');
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [voucherNotice, setVoucherNotice] = useState('');
  const [voucherError, setVoucherError] = useState('');

  const [copilotOemCode, setCopilotOemCode] = useState('5TA-11311-00-00');
  const [copilotPriceUsd, setCopilotPriceUsd] = useState('295');
  const [copilotAvailability, setCopilotAvailability] = useState('inmediato_cr');
  const [copilotDeliveryDays, setCopilotDeliveryDays] = useState('1');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState('');
  const [copilotResult, setCopilotResult] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await workshopAndAdminController.service.getWorkshopDashboard();
      setDashboard(data);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar el panel del taller.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const workshop = dashboard?.workshop || {};
  const agreement = dashboard?.agreement || {};
  const metrics = dashboard?.metrics || {};
  const voucherSettlements = dashboard?.voucher_settlements || {};
  const workshopVouchers = Array.isArray(voucherSettlements.items)
    ? voucherSettlements.items
    : [];
  const openRequests = Array.isArray(dashboard?.open_part_requests)
    ? dashboard.open_part_requests
    : [];
  const assignedOrders = Array.isArray(dashboard?.assigned_orders)
    ? dashboard.assigned_orders
    : [];
  const myQuotes = Array.isArray(dashboard?.my_quotes) ? dashboard.my_quotes : [];
  const workshopCharts = dashboard?.charts || {};

  const quotesVsOrdersFunnel = useMemo(() => {
    const quotesCount = myQuotes.length;
    const ordersCount = assignedOrders.length;
    const reqCount = openRequests.length;
    if (reqCount === 0 && quotesCount === 0 && ordersCount === 0) return [];

    const quotesByStatus = Array.isArray(workshopCharts.quotesByStatus)
      ? workshopCharts.quotesByStatus
      : [];
    const acceptedQuotes =
      quotesByStatus.find((q) => q.status === 'aceptada')?.count ??
      myQuotes.filter((q) => q.status === 'aceptada').length;
    const sentQuotes =
      quotesByStatus.find((q) => q.status === 'enviada')?.count ??
      myQuotes.filter((q) => q.status === 'enviada').length;
    const pendingDispatch = assignedOrders.filter((o) => o.status !== 'entregada').length;
    const deliveredOrders = assignedOrders.filter((o) => o.status === 'entregada').length;

    return [
      { stage: 'requests', label: 'Solicitudes Abiertas', count: reqCount },
      { stage: 'quotes_sent', label: 'Cotizaciones Enviadas', count: sentQuotes },
      { stage: 'quotes_accepted', label: 'Cotizaciones Aceptadas', count: acceptedQuotes },
      { stage: 'orders_active', label: 'Órdenes en Proceso', count: pendingDispatch },
      { stage: 'orders_delivered', label: 'Órdenes Entregadas', count: deliveredOrders },
    ];
  }, [openRequests, myQuotes, assignedOrders, workshopCharts.quotesByStatus]);

  const {
    pageItems: pagedRequests,
    currentPage: safeReqPage,
    totalPages: totalReqPages,
    totalItems: totalReqItems,
  } = paginateItems(openRequests, reqPage, 4);

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdPage,
    totalPages: totalOrdPages,
    totalItems: totalOrdItems,
  } = paginateItems(assignedOrders, ordPage, 4);

  const {
    pageItems: pagedVouchers,
    currentPage: safeVoucherPage,
    totalPages: totalVoucherPages,
    totalItems: totalVoucherItems,
  } = paginateItems(workshopVouchers, voucherPage, 3);

  const handleValidateVoucher = async (e) => {
    e.preventDefault();
    if (!voucherCodeInput.trim()) return;
    setValidatingVoucher(true);
    setVoucherNotice('');
    setVoucherError('');
    try {
      const resData = await workshopAndAdminController.service.validateLoyaltyVoucher({
        voucher_code: voucherCodeInput.trim().toUpperCase(),
        notes: voucherNotesInput.trim() || undefined,
      });
      setVoucherNotice(
        `Cupón ${resData?.voucher_code || voucherCodeInput.toUpperCase()} validado bajo convenio ${
          resData?.agreement_code || agreement.agreement_code
        }. Reembolso pendiente: ${formatCrc(resData?.settlement_amount_crc || agreement.loyalty_reimbursement_crc)}.`
      );
      setVoucherCodeInput('');
      setVoucherNotesInput('');
      await loadDashboard();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setVoucherError(apiErr.message || 'No se pudo validar el código de mantenimiento.');
    } finally {
      setValidatingVoucher(false);
    }
  };

  const handleRunCopilotCheck = async (e) => {
    e.preventDefault();
    setCopilotLoading(true);
    setCopilotError('');
    try {
      const { data } = await httpClient.post('/ai/agents/7/execute', {
        oem_code: copilotOemCode.trim(),
        price_usd: Number(copilotPriceUsd || 0),
        availability_type: copilotAvailability,
        delivery_days: Number(copilotDeliveryDays || 1),
      });
      setCopilotResult(data?.data ?? data);
    } catch (err) {
      const apiErr = extractApiError(err);
      setCopilotError(apiErr.message || 'No fue posible ejecutar el Copiloto IA del taller.');
    } finally {
      setCopilotLoading(false);
    }
  };

  const pendingReimbursementCrc = Number(
    voucherSettlements.pending_settlement_crc ?? metrics.pending_reimbursement_crc ?? 0
  );
  const settledReimbursementCrc = Number(
    voucherSettlements.settled_total_crc ?? metrics.settled_reimbursement_crc ?? 0
  );

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Cabecera Operativa + Métricas Comerciales */}
      <section className="ios-card-lg shrink-0 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Wrench className="h-3 w-3" />
                Portal Taller Colaborador
              </span>
              {workshop.approval_status && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    workshop.approval_status === 'aprobado'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {workshop.approval_status === 'aprobado'
                    ? 'Habilitado'
                    : workshop.approval_status === 'subsanar'
                      ? 'En Subsanación'
                      : 'Pendiente de Revisión'}
                </span>
              )}
              {workshop.hacienda_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Hacienda CR
                </span>
              )}
              {agreement.agreement_code && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                    agreement.agreement_status === 'active'
                      ? 'bg-[#F3E8FF] text-[#6D28D9]'
                      : agreement.agreement_status === 'suspended'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  <Award className="h-3 w-3" />
                  {agreement.agreement_code} · Convenio {getFriendlyAgreementStatus(agreement.agreement_status)}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                {loading ? 'Cargando Taller...' : workshop.business_name || 'Mi Taller OEM CR'}
              </h1>
              {workshop.legal_id && (
                <span className="flex items-center gap-2 text-xs text-[#52525B]">
                  <span className="font-mono-tech">{workshop.legal_id}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {workshop.canton}, {workshop.province}
                  </span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="ios-btn-secondary px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!loading && workshop.approval_status && workshop.approval_status !== 'aprobado' && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Cuenta en verificación:</strong>{' '}
              {workshop.admin_notes || 'Tus publicaciones quedarán activas al completar la validación del taller.'}
            </span>
          </div>
        )}

        {/* 4 KPIs Comerciales Reales del Taller */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/taller/pedidos" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-[#52525B]">Ventas del Mes</span>
              <div className="font-mono-tech text-xl font-bold text-[#09090B]">
                {loading ? '—' : formatUsd(metrics.monthly_sales_usd || 0)}
              </div>
              <div className="truncate font-mono-tech text-[10px] text-[#6D28D9]">
                {loading
                  ? '—'
                  : `${formatCrc(metrics.monthly_sales_crc || 0)} · ${metrics.monthly_orders_count || 0} órdenes`}
              </div>
            </div>
            <DollarSign className="h-5 w-5 shrink-0 text-emerald-600" />
          </Link>

          <Link to="/taller/pedidos" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Pendientes de Despacho</span>
              <div className="font-mono-tech text-xl font-bold text-[#09090B]">
                {loading ? '—' : metrics.pending_dispatch_count ?? 0}
              </div>
              <div className="text-[10px] text-[#52525B]">
                Total asignadas: {assignedOrders.length}
              </div>
            </div>
            <Truck className="h-5 w-5 shrink-0 text-[#6D28D9]" />
          </Link>

          <Link to="/taller/cotizaciones" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Cotizaciones Abiertas</span>
              <div className="font-mono-tech text-xl font-bold text-[#09090B]">
                {loading ? '—' : metrics.open_quotes_count ?? 0}
              </div>
              <div className="text-[10px] text-[#52525B]">
                {openRequests.length} solicitudes de clientes
              </div>
            </div>
            <FileQuestion className="h-5 w-5 shrink-0 text-[#6D28D9]" />
          </Link>

          <button
            type="button"
            onClick={() => setActiveTab('convenio')}
            className="ios-card flex items-center justify-between p-3 text-left hover:-translate-y-0.5"
          >
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-[#52525B]">Saldo Mantenimientos (4=1)</span>
              <div className="font-mono-tech text-xl font-bold text-[#6D28D9]">
                {loading ? '—' : formatCrc(pendingReimbursementCrc)}
              </div>
              <div className="truncate font-mono-tech text-[10px] text-emerald-700">
                Liquidado: {formatCrc(settledReimbursementCrc)}
              </div>
            </div>
            <Award className="h-5 w-5 shrink-0 text-[#6D28D9]" />
          </button>
        </div>

        {/* Accesos Rápidos */}
        <div className="grid gap-2 md:grid-cols-3">
          <Link
            to="/taller/inventario"
            className="flex items-center justify-between rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/45 px-3 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Inventario y Catálogo OEM
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/taller/cotizaciones"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <FileQuestion className="h-3.5 w-3.5 text-[#6D28D9]" />
              Cotizar Solicitudes de Clientes
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
          <Link
            to="/taller/pedidos"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
              Despacho de Órdenes y Guías
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
        </div>
      {/* Accesos Rápidos y Analítica del Taller */}
      </section>

      <div className="flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1">
        <section className="grid shrink-0 gap-3 lg:grid-cols-3">
          <ApexBarChartCard
            title="Embudo Cotizaciones vs. Órdenes"
            subtitle="Conversión real desde solicitudes hasta entregas"
            badge={`${myQuotes.length} cotiz. · ${assignedOrders.length} órd.`}
            data={quotesVsOrdersFunnel}
            labelKey="label"
            valueKey="count"
            valueLabel="Registros"
            orientation="horizontal"
            loading={loading}
            emptyMessage="Sin solicitudes, cotizaciones ni órdenes registradas todavía."
          />

          <ApexBarChartCard
            title="Inventario OEM por Sistema"
            subtitle="Unidades activas disponibles en tu taller por sistema"
            badge="Stock real"
            data={workshopCharts.topInventorySystems}
            labelKey="label"
            valueKey="stock_units"
            valueLabel="Unidades"
            secondaryKey="offers_count"
            secondaryLabel="Ofertas"
            secondaryFormat="number"
            orientation="horizontal"
            loading={loading}
            emptyMessage="Publica repuestos OEM con stock > 0 para ver su distribución."
          />

          <ApexDonutChartCard
            title="Órdenes del Taller por Estado"
            subtitle="Seguimiento operativo en despacho y entrega"
            badge={`${assignedOrders.length} totales`}
            data={workshopCharts.ordersByStatus}
            labelKey="label"
            valueKey="count"
            centerLabel="Órdenes"
            loading={loading}
            emptyMessage="Aún no tienes órdenes asignadas."
          />
        </section>

      {/* Tabs y Bandejas Operativas */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <IosSegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'convenio', label: `Convenio y Cupones (${workshopVouchers.length})` },
            { id: 'copiloto', label: 'Copiloto IA OEM (#7)' },
            { id: 'solicitudes', label: `Solicitudes Abiertas (${openRequests.length})` },
            { id: 'pedidos', label: `Órdenes Asignadas (${assignedOrders.length})` },
          ]}
        />
        <Link
          to={activeTab === 'solicitudes' ? '/taller/cotizaciones' : '/taller/pedidos'}
          className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
        >
          Abrir módulo completo →
        </Link>
      </div>

      <section className="ios-card-lg flex shrink-0 min-h-[380px] flex-col justify-between gap-3 overflow-hidden p-4">
        {activeTab === 'convenio' ? (
          <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
            {/* Tarjeta de Convenio Oficial */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF5FF] via-white to-[#F3E8FF]/60 p-4 overflow-hidden">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9]">
                    <Award className="h-4 w-4" />
                    Convenio Oficial APEX OEM CR
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      agreement.agreement_status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : agreement.agreement_status === 'suspended'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {getFriendlyAgreementStatus(agreement.agreement_status)}
                  </span>
                </div>

                <div>
                  <div className="font-mono-tech text-base font-bold text-[#09090B]">
                    {agreement.agreement_code || 'Pendiente de asignación'}
                  </div>
                  <p className="text-[11px] text-[#52525B]">
                    {workshop.business_name} · Programa Mantenimiento 4 = 1 Gratis
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <span className="text-[10px] text-[#52525B]">Tarifa de Convenio</span>
                    <div className="font-mono-tech text-sm font-bold text-[#09090B]">
                      {Number(agreement.commission_rate ?? 0).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <span className="text-[10px] text-[#52525B]">Reembolso por Cupón</span>
                    <div className="font-mono-tech text-sm font-bold text-[#6D28D9]">
                      {formatCrc(agreement.loyalty_reimbursement_crc ?? 0)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-[#E5E7EB] pt-2.5 text-xs">
                <div>
                  <span className="text-[10px] text-[#52525B]">
                    Por liquidar ({voucherSettlements.validated_count || 0})
                  </span>
                  <div className="font-mono-tech font-bold text-[#D97706]">
                    {formatCrc(pendingReimbursementCrc)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-[#52525B]">
                    Reembolsado ({voucherSettlements.settled_count || 0})
                  </span>
                  <div className="font-mono-tech font-bold text-emerald-700">
                    {formatCrc(settledReimbursementCrc)}
                  </div>
                </div>
              </div>
            </div>

            {/* Validador de Cupones 4=1 + Historial con scroll interno */}
            <div className="lg:col-span-7 flex min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
              <form
                onSubmit={handleValidateVoucher}
                className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                    <Ticket className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Validar Cupón de Mantenimiento Gratis (4=1)
                  </span>
                  <span className="text-[10px] text-[#52525B]">
                    {agreement.agreement_status === 'active'
                      ? 'Listo para canjear en recepción'
                      : 'Requiere convenio activo'}
                  </span>
                </div>

                {voucherError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                    {voucherError}
                  </div>
                )}
                {voucherNotice && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                    {voucherNotice}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    value={voucherCodeInput}
                    onChange={(e) => setVoucherCodeInput(e.target.value)}
                    placeholder="Código ej. APEX-MANT-A1B2C3"
                    className="ios-input py-1.5 font-mono-tech text-xs uppercase"
                  />
                  <input
                    type="text"
                    value={voucherNotesInput}
                    onChange={(e) => setVoucherNotesInput(e.target.value)}
                    placeholder="Notas del servicio (opcional)"
                    className="ios-input py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={validatingVoucher || agreement.agreement_status !== 'active'}
                    className="ios-btn-primary shrink-0 px-4 py-1.5 text-xs disabled:opacity-50"
                  >
                    {validatingVoucher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Validar Cupón'}
                  </button>
                </div>
              </form>

              <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
                {pagedVouchers.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                    Sin cupones registrados para este taller todavía.
                  </div>
                ) : (
                  pagedVouchers.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech font-bold text-[#6D28D9]">
                            {v.voucher_code}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              v.voucher_status === 'settled'
                                ? 'bg-emerald-50 text-emerald-700'
                                : v.voucher_status === 'validated'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-[#F3E8FF] text-[#6D28D9]'
                            }`}
                          >
                            {getFriendlyVoucherStatus(v.voucher_status)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                          Cliente: {v.user?.full_name || 'Piloto'} · {v.notes || 'Mantenimiento gratis'}
                        </p>
                      </div>
                      <div className="shrink-0 font-mono-tech text-xs font-bold text-[#09090B]">
                        {formatCrc(
                          v.settlement_amount_crc ?? agreement.loyalty_reimbursement_crc ?? 0
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <IosPagination
                currentPage={safeVoucherPage}
                totalPages={totalVoucherPages}
                totalItems={totalVoucherItems}
                itemLabel="cupones"
                onPageChange={setVoucherPage}
              />
            </div>
          </div>
        ) : activeTab === 'copiloto' ? (
          <div className="flex flex-1 min-h-0 flex-col gap-3 overflow-hidden">
            <form
              onSubmit={handleRunCopilotCheck}
              className="shrink-0 grid gap-2.5 rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-3.5 sm:grid-cols-5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6D28D9] mb-1">
                  Código OEM
                </label>
                <input
                  type="text"
                  required
                  value={copilotOemCode}
                  onChange={(e) => setCopilotOemCode(e.target.value)}
                  className="ios-input py-1.5 font-mono-tech text-xs"
                  placeholder="5TA-11311-00-00"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6D28D9] mb-1">
                  Precio USD
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={copilotPriceUsd}
                  onChange={(e) => setCopilotPriceUsd(e.target.value)}
                  className="ios-input py-1.5 font-mono-tech text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6D28D9] mb-1">
                  Disponibilidad
                </label>
                <select
                  value={copilotAvailability}
                  onChange={(e) => setCopilotAvailability(e.target.value)}
                  className="ios-input py-1.5 text-xs"
                >
                  <option value="inmediato_cr">Inmediato CR</option>
                  <option value="pedido_local">Pedido Local</option>
                  <option value="importacion">Importación</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6D28D9] mb-1">
                  Días Entrega
                </label>
                <input
                  type="number"
                  min="1"
                  max="45"
                  required
                  value={copilotDeliveryDays}
                  onChange={(e) => setCopilotDeliveryDays(e.target.value)}
                  className="ios-input py-1.5 font-mono-tech text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={copilotLoading}
                className="ios-btn-primary py-1.5 px-4 text-xs"
              >
                {copilotLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Pre-validar Oferta'}
              </button>
            </form>

            {copilotError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                {copilotError}
              </div>
            )}

            <div className="flex-1 min-h-0 apple-scroll pb-4 pr-1 space-y-2.5">
              {copilotResult ? (
                <>
                  <AiDecisionCard
                    decision={copilotResult.decision}
                    actionApplied={copilotResult.action_applied}
                    executionMode={copilotResult.execution_mode}
                    title="Copiloto Taller Colaborador · Agente #7"
                  />
                  {copilotResult.summary && (
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 text-xs text-[#18181B]">
                      {copilotResult.summary}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                  Ejecuta una pre-validación técnica antes de publicar inventario OEM para obtener clasificación, desviación de tarifa y recomendaciones accionables.
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'solicitudes' ? (
          <>
            {openRequests.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                No hay solicitudes abiertas actualmente.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
                {pagedRequests.map((req) => (
                  <div
                    key={req.id}
                    className="ios-card flex flex-col justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#09090B]">{req.part_name}</span>
                        <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                          {req.status === 'cotizada' ? 'Con Cotizaciones' : 'Abierta'}
                        </span>
                      </div>
                      <p className="mt-1 text-[#52525B]">
                        {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) · Urgencia:{' '}
                        {req.urgency === 'inmediata' ? 'Inmediata' : 'Importación'}
                      </p>
                    </div>
                    <Link
                      to="/taller/cotizaciones"
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                    >
                      Cotizar esta solicitud →
                    </Link>
                  </div>
                ))}
              </div>
            )}
            <IosPagination
              currentPage={safeReqPage}
              totalPages={totalReqPages}
              totalItems={totalReqItems}
              itemLabel="solicitudes"
              onPageChange={setReqPage}
            />
          </>
        ) : (
          <>
            {assignedOrders.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                Sin órdenes asignadas todavía.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
                {pagedOrders.map((order) => (
                  <Link
                    key={order.id}
                    to="/taller/pedidos"
                    className="ios-card flex items-center justify-between bg-[#F5F5F7]/70 p-4 text-xs hover:border-[#6D28D9]/40"
                  >
                    <div className="min-w-0 pr-3">
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        {order.order_code}
                      </span>
                      <p className="mt-0.5 truncate text-[#52525B]">
                        {order.oemPart?.name || 'Orden OEM'} · {getFriendlyOrderStatus(order.status)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono-tech text-sm font-bold text-[#6D28D9]">
                      {formatCrc(order.total_crc)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
            <IosPagination
              currentPage={safeOrdPage}
              totalPages={totalOrdPages}
              totalItems={totalOrdItems}
              itemLabel="órdenes"
              onPageChange={setOrdPage}
            />
          </>
        )}
      </section>
      </div>
    </div>
  );
}

export default WorkshopDashboardPage;
