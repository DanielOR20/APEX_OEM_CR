import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Package,
  Clock,
  AlertTriangle,
  FileQuestion,
  Truck,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  MapPin,
  Award,
  Ticket,
  Loader2,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function WorkshopDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('solicitudes');
  const [reqPage, setReqPage] = useState(1);
  const [ordPage, setOrdPage] = useState(1);
  const [voucherPage, setVoucherPage] = useState(1);

  // Validador de cupones APEX Pass
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [voucherNotesInput, setVoucherNotesInput] = useState('');
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [voucherNotice, setVoucherNotice] = useState('');
  const [voucherError, setVoucherError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get('/workshops/me/dashboard');
      setDashboard(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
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
  const voucherSettlements = dashboard?.voucher_settlements || {};
  const workshopVouchers = Array.isArray(voucherSettlements.items)
    ? voucherSettlements.items
    : [];
  const byStatus = dashboard?.inventory_by_status || {};
  const openRequests = Array.isArray(dashboard?.open_part_requests)
    ? dashboard.open_part_requests
    : [];
  const assignedOrders = Array.isArray(dashboard?.assigned_orders)
    ? dashboard.assigned_orders
    : [];

  const approvedCount = (byStatus.aprobado_produccion || []).length;
  const pendingCount = (byStatus.pendiente_aprobacion || []).length;
  const observedCount = (byStatus.observado || []).length;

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
  } = paginateItems(workshopVouchers, voucherPage, 2);

  const handleValidateVoucher = async (e) => {
    e.preventDefault();
    if (!voucherCodeInput.trim()) return;
    setValidatingVoucher(true);
    setVoucherNotice('');
    setVoucherError('');
    try {
      const { data } = await httpClient.post('/workshop/loyalty/validate-voucher', {
        voucher_code: voucherCodeInput.trim().toUpperCase(),
        notes: voucherNotesInput.trim() || undefined,
      });
      const resData = data?.data || {};
      setVoucherNotice(
        `Cupón ${resData.voucher_code} validado contra convenio ${resData.agreement_code || agreement.agreement_code}. Liquidación pendiente: ${formatCrc(resData.settlement_amount_crc)}.`
      );
      setVoucherCodeInput('');
      setVoucherNotesInput('');
      await loadDashboard();
    } catch (err) {
      const apiErr = extractApiError(err);
      setVoucherError(apiErr.message || 'No se pudo validar el código de cupón.');
    } finally {
      setValidatingVoucher(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera Operativa + KPIs + Accesos Compactos */}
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
                  className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                    workshop.approval_status === 'aprobado'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  Estado: {workshop.approval_status}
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
                  {agreement.agreement_code} · {agreement.agreement_status === 'active' ? 'Convenio Activo' : agreement.agreement_status}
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
              <strong>Taller pendiente de aprobación:</strong>{' '}
              {workshop.admin_notes || 'Publicaciones bloqueadas hasta aprobación administrativa.'}
            </span>
          </div>
        )}

        {/* 4 Métricas + 3 Accesos Rápidos */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/taller/inventario" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Aprobado Producción</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : approvedCount}
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </Link>

          <Link to="/taller/inventario" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Pendientes / Observados</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : `${pendingCount} / ${observedCount}`}
              </div>
            </div>
            <Clock className="h-5 w-5 text-[#6D28D9]" />
          </Link>

          <Link to="/taller/cotizaciones" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Solicitudes Abiertas</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : openRequests.length}
              </div>
            </div>
            <FileQuestion className="h-5 w-5 text-[#6D28D9]" />
          </Link>

          <Link to="/taller/pedidos" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Pedidos Asignados</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : assignedOrders.length}
              </div>
            </div>
            <Truck className="h-5 w-5 text-[#6D28D9]" />
          </Link>
        </div>

        <div className="grid gap-2 md:grid-cols-3">
          <Link
            to="/taller/inventario"
            className="flex items-center justify-between rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/45 px-3 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Inventario y Validación OEM
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/taller/cotizaciones"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <FileQuestion className="h-3.5 w-3.5 text-[#6D28D9]" />
              Cotizar Solicitudes
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
          <Link
            to="/taller/pedidos"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
              Pedidos y Hitos Logísticos
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
        </div>
      </section>

      {/* Tabs y Listado Paginado Sin Scroll */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <IosSegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'solicitudes', label: `Solicitudes Abiertas (${openRequests.length})` },
            { id: 'pedidos', label: `Pedidos Asignados (${assignedOrders.length})` },
            { id: 'convenio', label: `Convenio y Cupones (${workshopVouchers.length})` },
          ]}
        />
        <Link
          to={activeTab === 'solicitudes' ? '/taller/cotizaciones' : '/taller/pedidos'}
          className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
        >
          Abrir módulo completo →
        </Link>
      </div>

      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {activeTab === 'solicitudes' ? (
          <>
            {openRequests.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                No hay solicitudes abiertas actualmente.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
                {pagedRequests.map((req) => (
                  <div
                    key={req.id}
                    className="ios-card flex flex-col justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#09090B]">{req.part_name}</span>
                        <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[#52525B]">
                        {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) · Urgencia:{' '}
                        {req.urgency}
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
        ) : activeTab === 'pedidos' ? (
          <>
            {assignedOrders.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                Sin órdenes asignadas todavía.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
                {pagedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="ios-card flex items-center justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        {order.order_code}
                      </span>
                      <p className="mt-0.5 text-[#52525B]">
                        {order.oemPart?.name || 'Cotización aceptada'} · {order.status}
                      </p>
                    </div>
                    <span className="font-mono-tech text-sm font-bold text-[#6D28D9]">
                      {formatCrc(order.total_crc)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <IosPagination
              currentPage={safeOrdPage}
              totalPages={totalOrdPages}
              totalItems={totalOrdItems}
              itemLabel="pedidos"
              onPageChange={setOrdPage}
            />
          </>
        ) : (
          /* Tab Convenio Oficial y Liquidación de Cupones */
          <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
            {/* Tarjeta de Convenio Oficial APEX OEM CR */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF5FF] via-white to-[#F3E8FF]/60 p-4 overflow-hidden">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9]">
                    <Award className="h-4 w-4" />
                    Convenio Oficial APEX OEM CR
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                      agreement.agreement_status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : agreement.agreement_status === 'suspended'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {agreement.agreement_status === 'active'
                      ? 'ACTIVO'
                      : agreement.agreement_status === 'suspended'
                        ? 'SUSPENDIDO'
                        : 'PENDIENTE'}
                  </span>
                </div>

                <div>
                  <div className="font-mono-tech text-base font-bold text-[#09090B]">
                    {agreement.agreement_code || 'Pendiente de asignación'}
                  </div>
                  <p className="text-[11px] text-[#52525B]">
                    {workshop.business_name} · Programa APEX Pass (4 = 1 Gratis)
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <span className="text-[10px] text-[#52525B]">Tarifa Preferencial</span>
                    <div className="font-mono-tech text-sm font-bold text-[#09090B]">
                      {Number(agreement.commission_rate || 8).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <span className="text-[10px] text-[#52525B]">Reembolso Cupón</span>
                    <div className="font-mono-tech text-sm font-bold text-[#6D28D9]">
                      {formatCrc(agreement.loyalty_reimbursement_crc || 25000)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-[#E5E7EB] pt-2.5 text-xs">
                <div>
                  <span className="text-[10px] text-[#52525B]">Por liquidar ({voucherSettlements.validated_count || 0})</span>
                  <div className="font-mono-tech font-bold text-[#D97706]">
                    {formatCrc(voucherSettlements.pending_settlement_crc || 0)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-[#52525B]">Liquidado ({voucherSettlements.settled_count || 0})</span>
                  <div className="font-mono-tech font-bold text-emerald-700">
                    {formatCrc(voucherSettlements.settled_total_crc || 0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Validador de Códigos + Lista Paginada */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-2.5 overflow-hidden">
              <form
                onSubmit={handleValidateVoucher}
                className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                    <Ticket className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Validar Código de Mantenimiento Gratis de Cliente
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
                    placeholder="Notas técnicas (opcional)"
                    className="ios-input py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={validatingVoucher || agreement.agreement_status !== 'active'}
                    className="ios-btn-primary shrink-0 px-4 py-1.5 text-xs disabled:opacity-50"
                  >
                    {validatingVoucher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Validar'}
                  </button>
                </div>
              </form>

              <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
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
                            {v.voucher_status}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                          Cliente: {v.user?.full_name || 'Piloto APEX'} · {v.notes || 'Mantenimiento gratis'}
                        </p>
                      </div>
                      <div className="shrink-0 font-mono-tech text-xs font-bold text-[#09090B]">
                        {formatCrc(v.settlement_amount_crc || agreement.loyalty_reimbursement_crc || 25000)}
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
        )}
      </section>
    </div>
  );
}

export default WorkshopDashboardPage;
