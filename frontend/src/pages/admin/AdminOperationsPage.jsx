import { useEffect, useMemo, useState } from 'react';
import {
  Truck,
  ShieldAlert,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Loader2,
  Handshake,
  Ticket,
  FileSearch,
} from 'lucide-react';
import {
  workshopAndAdminController,
  CARRIER_OPTIONS,
  formatCrc,
  formatUsd,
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
import { PartsTraceabilityReportPanel } from '../../components/PartsTraceabilityReportPanel';

const MILESTONE_OPTIONS = [
  { value: 'despacho_origen', label: 'En Preparación / Listo para Envío' },
  { value: 'transito_aereo', label: 'Tránsito Internacional' },
  { value: 'aduana_cr', label: 'Revisión Aduanal CR' },
  { value: 'ruta_local', label: 'Despachada en Ruta' },
  { value: 'entregada', label: 'Entregada' },
];

const CLAIM_RESOLUTION_STATUSES = [
  { value: 'en_revision', label: 'En Revisión' },
  { value: 'aprobado_reposicion', label: 'Aprobado Reposición' },
  { value: 'reembolsado', label: 'Reembolsado' },
  { value: 'cerrado', label: 'Cerrado' },
];

export function AdminOperationsPage() {
  const [activeTab, setActiveTab] = useState('agreements');
  const [orders, setOrders] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [milestone, setMilestone] = useState('aduana_cr');
  const [carrierName, setCarrierName] = useState(CARRIER_OPTIONS[0]);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [locationText, setLocationText] = useState('Aduana Santamaría, Alajuela');
  const [descriptionText, setDescriptionText] = useState('');
  const [submittingMilestone, setSubmittingMilestone] = useState(false);

  const [claimForms, setClaimForms] = useState({});
  const [ordersPage, setOrdersPage] = useState(1);
  const [claimsPage, setClaimsPage] = useState(1);

  const [agreementsData, setAgreementsData] = useState({ workshops: [], vouchers: [], summary: {} });
  const [agreementsPage, setAgreementsPage] = useState(1);
  const [vouchersPage, setVouchersPage] = useState(1);
  const [agreementForms, setAgreementForms] = useState({});
  const [settlingVoucherId, setSettlingVoucherId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ordersRes, claimsRes, agreementsRes] = await Promise.allSettled([
        workshopAndAdminController.service.listAllOrders(),
        workshopAndAdminController.service.listAllClaims(),
        workshopAndAdminController.service.listAgreementsAndSettlements(),
      ]);
      const orderList = ordersRes.status === 'fulfilled' ? ordersRes.value : [];
      const claimList = claimsRes.status === 'fulfilled' ? claimsRes.value : [];
      setOrders(orderList);
      setClaims(claimList);
      if (agreementsRes.status === 'fulfilled' && agreementsRes.value) {
        setAgreementsData(agreementsRes.value);
      }
      if (!selectedOrderId && orderList.length > 0) {
        setSelectedOrderId(orderList[0].id);
      }
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar operaciones y convenios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateWorkshopAgreement = async (ws, nextStatus) => {
    const form = agreementForms[ws.id] || {
      commission_rate: Number(ws.commission_rate || 8),
      loyalty_reimbursement_crc: Number(ws.loyalty_reimbursement_crc || 25000),
      agreement_code: ws.agreement_code || `APEX-CONV-${String(ws.id).padStart(3, '0')}`,
    };
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await workshopAndAdminController.service.updateWorkshopAgreement(ws.id, {
        agreement_status: nextStatus || ws.agreement_status,
        agreement_code: form.agreement_code,
        commission_rate: Number(form.commission_rate),
        loyalty_reimbursement_crc: Number(form.loyalty_reimbursement_crc),
        participates_in_loyalty: true,
      });
      setSuccessMsg(
        `Convenio de "${ws.business_name}" actualizado a ${getFriendlyAgreementStatus(
          nextStatus || ws.agreement_status
        )}.`
      );
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar el convenio del taller.');
    }
  };

  const handleSettleVoucher = async (voucher) => {
    setSettlingVoucherId(voucher.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await workshopAndAdminController.service.settleLoyaltyVoucher(voucher.id, {
        settlement_amount_crc: Number(voucher.settlement_amount_crc || 25000),
      });
      setSuccessMsg(`Cupón ${voucher.voucher_code} marcado como reembolsado al taller.`);
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo liquidar el cupón.');
    } finally {
      setSettlingVoucherId(null);
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSubmittingMilestone(true);
    try {
      await workshopAndAdminController.dispatchWorkshopOrder(selectedOrderId, {
        milestone,
        location: locationText,
        carrier_name: carrierName,
        tracking_number: trackingNumber,
        description: descriptionText,
      });
      setSuccessMsg(
        `Orden #${selectedOrderId} actualizada a "${getFriendlyOrderStatus(milestone)}".`
      );
      setDescriptionText('');
      setTrackingNumber('');
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo registrar la actualización.');
    } finally {
      setSubmittingMilestone(false);
    }
  };

  const handleResolveClaim = async (claim) => {
    const form = claimForms[claim.id] || {
      status: 'en_revision',
      notes: claim.resolution_notes || '',
    };
    if ((form.notes || '').trim().length < 5) {
      setErrorMsg('Ingresa notas de resolución de al menos 5 caracteres.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setClaimForms((prev) => ({
      ...prev,
      [claim.id]: { ...form, saving: true },
    }));

    try {
      await workshopAndAdminController.service.resolveClaim(claim.id, {
        status: form.status,
        resolution_notes: form.notes.trim(),
      });
      setSuccessMsg(`Reclamo #${claim.id} actualizado correctamente.`);
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar el reclamo.');
    } finally {
      setClaimForms((prev) => ({
        ...prev,
        [claim.id]: { ...(prev[claim.id] || form), saving: false },
      }));
    }
  };

  const activeOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;

  const milestonesDistributionData = useMemo(() => {
    if (!Array.isArray(orders) || orders.length === 0) return [];
    const buckets = new Map();
    for (const order of orders) {
      const events = Array.isArray(order.trackingEvents) ? order.trackingEvents : [];
      if (events.length > 0) {
        for (const ev of events) {
          const key = String(ev.milestone || order.status || 'confirmada');
          const cur = buckets.get(key) || {
            milestone: key,
            label: getFriendlyOrderStatus(key),
            count: 0,
          };
          cur.count += 1;
          buckets.set(key, cur);
        }
      } else {
        const key = String(order.status || 'confirmada');
        const cur = buckets.get(key) || {
          milestone: key,
          label: getFriendlyOrderStatus(key),
          count: 0,
        };
        cur.count += 1;
        buckets.set(key, cur);
      }
    }
    return Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  }, [orders]);

  const claimsResolutionData = useMemo(() => {
    if (!Array.isArray(claims) || claims.length === 0) return [];
    const CLAIM_STATUS_LABELS = {
      abierto: 'Abierto',
      en_revision: 'En Revisión',
      aprobado_reposicion: 'Aprobado Reposición',
      reembolsado: 'Reembolsado',
      cerrado: 'Cerrado',
    };
    const buckets = new Map();
    for (const claim of claims) {
      const key = String(claim.status || 'abierto');
      const cur = buckets.get(key) || {
        status: key,
        label: CLAIM_STATUS_LABELS[key] || key,
        count: 0,
      };
      cur.count += 1;
      buckets.set(key, cur);
    }
    return Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  }, [claims]);

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdersPage,
    totalPages: totalOrdersPages,
    totalItems: totalOrdersItems,
  } = paginateItems(orders, ordersPage, 6);

  const {
    pageItems: pagedClaims,
    currentPage: safeClaimsPage,
    totalPages: totalClaimsPages,
    totalItems: totalClaimsItems,
  } = paginateItems(claims, claimsPage, 4);

  const {
    pageItems: pagedWorkshops,
    currentPage: safeAgreementsPage,
    totalPages: totalAgreementsPages,
    totalItems: totalAgreementsItems,
  } = paginateItems(agreementsData.workshops || [], agreementsPage, 4);

  const {
    pageItems: pagedAdminVouchers,
    currentPage: safeAdminVouchersPage,
    totalPages: totalAdminVouchersPages,
    totalItems: totalAdminVouchersItems,
  } = paginateItems(agreementsData.vouchers || [], vouchersPage, 5);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Handshake className="h-3.5 w-3.5" />
              Convenios, Logística y Garantías
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Operaciones Comerciales y Red de Talleres
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                {
                  id: 'agreements',
                  label: `Convenios y 4=1 (${(agreementsData.workshops || []).length})`,
                  icon: Handshake,
                },
                { id: 'orders', label: `Órdenes (${orders.length})`, icon: Truck },
                { id: 'claims', label: `Reclamos (${claims.length})`, icon: ShieldAlert },
                { id: 'traceability', label: 'Trazabilidad Repuestos OEM', icon: FileSearch },
              ]}
            />
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      <div className="flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1">
        {activeTab !== 'traceability' && (
          <section className="grid shrink-0 gap-3 lg:grid-cols-2 print:hidden">
            <ApexBarChartCard
              title="Distribución de Hitos Operativos"
              subtitle="Eventos logísticos reales registrados en órdenes activas e históricas"
              badge={`${orders.length} órdenes`}
              data={milestonesDistributionData}
              labelKey="label"
              valueKey="count"
              valueLabel="Hitos"
              orientation="horizontal"
              loading={loading}
              emptyMessage="Sin hitos logísticos registrados todavía."
            />

            <ApexDonutChartCard
              title="Resolución de Reclamos y Garantías"
              subtitle="Estado real de casos de garantía reportados por compradores"
              badge={`${claims.length} reclamos`}
              data={claimsResolutionData}
              labelKey="label"
              valueKey="count"
              centerLabel="Reclamos"
              loading={loading}
              emptyMessage="Sin reclamos de garantía registrados todavía."
            />
          </section>
        )}

      {activeTab === 'traceability' && <PartsTraceabilityReportPanel />}

      {activeTab === 'orders' && (
        <div className="grid shrink-0 min-h-[420px] gap-4 lg:grid-cols-12 overflow-hidden">
          <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden p-3.5">
            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedOrders.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`ios-card w-full p-3 text-left transition ${
                    Number(order.id) === Number(selectedOrderId)
                      ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                      : 'hover:border-[#6D28D9]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                      {order.order_code}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                      {getFriendlyOrderStatus(order.status)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-[#09090B]">
                    {order.oemPart?.name || `Orden #${order.id}`}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                    {order.buyer?.full_name || '—'} · {order.workshop?.business_name || '—'}
                  </p>
                  <div className="mt-1 font-mono-tech text-xs font-bold text-[#09090B]">
                    {formatCrc(order.total_crc)} ({formatUsd(order.total_usd)})
                  </div>
                </button>
              ))}
            </div>

            <IosPagination
              currentPage={safeOrdersPage}
              totalPages={totalOrdersPages}
              totalItems={totalOrdersItems}
              itemLabel="órdenes"
              onPageChange={setOrdersPage}
            />
          </div>

          {activeOrder && (
            <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
              <div className="shrink-0">
                <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                  {activeOrder.order_code}
                </span>
                <h2 className="text-base font-bold text-[#09090B]">
                  Control de Envío y Trazabilidad Global
                </h2>
              </div>

              <form
                onSubmit={handleAddMilestone}
                className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2.5"
              >
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Etapa de Envío
                    </label>
                    <select
                      value={milestone}
                      onChange={(e) => setMilestone(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    >
                      {MILESTONE_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Transportista
                    </label>
                    <select
                      value={carrierName}
                      onChange={(e) => setCarrierName(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    >
                      {CARRIER_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Número de Guía (opcional)
                    </label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="Ej. CCR-2026-8812"
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Ubicación
                    </label>
                    <input
                      type="text"
                      required
                      value={locationText}
                      onChange={(e) => setLocationText(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={descriptionText}
                    onChange={(e) => setDescriptionText(e.target.value)}
                    placeholder="Detalle operativo (ej. Liberación aduanal completada)..."
                    className="ios-input py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submittingMilestone}
                    className="ios-btn-primary shrink-0 py-1.5 px-4 text-xs"
                  >
                    {submittingMilestone ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Actualizar Envío
                  </button>
                </div>
              </form>

              <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
                {(activeOrder.trackingEvents || []).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#6D28D9]">
                        {getFriendlyOrderStatus(ev.milestone)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#52525B]">
                        <MapPin className="h-3 w-3" />
                        {ev.location}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[#18181B]">{ev.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'claims' && (
        <section className="flex shrink-0 min-h-[420px] flex-col justify-between gap-2.5 overflow-hidden">
          {claims.length === 0 ? (
            <div className="ios-card-lg flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
              No hay reclamos ni casos de garantía registrados.
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
              {pagedClaims.map((claim) => {
                const form = claimForms[claim.id] || {
                  status: claim.status === 'abierto' ? 'en_revision' : claim.status,
                  notes: claim.resolution_notes || '',
                  saving: false,
                };
                return (
                  <article
                    key={claim.id}
                    className="ios-card-lg flex flex-col justify-between p-5 overflow-hidden"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                            Reclamo #{claim.id} · Orden {claim.order?.order_code || `#${claim.order_id}`}
                          </span>
                          <h3 className="mt-1 text-base font-bold text-[#09090B]">{claim.reason}</h3>
                          <p className="text-xs text-[#52525B]">
                            Comprador: {claim.buyer?.full_name || '—'} · Taller:{' '}
                            {claim.workshop?.business_name || '—'}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#F3E8FF] px-3 py-1 text-xs font-bold text-[#6D28D9]">
                          {CLAIM_RESOLUTION_STATUSES.find((s) => s.value === claim.status)?.label || 'Abierto'}
                        </span>
                      </div>

                      <p className="line-clamp-3 text-xs text-[#18181B]">{claim.description}</p>
                    </div>

                    <div className="space-y-2 border-t border-[#E5E7EB] pt-3 mt-3">
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setClaimForms((prev) => ({
                            ...prev,
                            [claim.id]: { ...form, status: e.target.value },
                          }))
                        }
                        className="ios-input py-1.5 text-xs"
                      >
                        {CLAIM_RESOLUTION_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={form.notes}
                          onChange={(e) =>
                            setClaimForms((prev) => ({
                              ...prev,
                              [claim.id]: { ...form, notes: e.target.value },
                            }))
                          }
                          placeholder="Notas de resolución formal..."
                          className="ios-input py-1.5 text-xs"
                        />

                        <button
                          type="button"
                          disabled={form.saving}
                          onClick={() => handleResolveClaim(claim)}
                          className="ios-btn-primary shrink-0 py-1.5 px-4 text-xs"
                        >
                          {form.saving ? 'Guardando...' : 'Actualizar'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <IosPagination
            currentPage={safeClaimsPage}
            totalPages={totalClaimsPages}
            totalItems={totalClaimsItems}
            itemLabel="reclamos"
            onPageChange={setClaimsPage}
          />
        </section>
      )}

      {activeTab === 'agreements' && (
        <div className="grid shrink-0 min-h-[420px] gap-4 lg:grid-cols-12 overflow-hidden">
          <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
            <div className="flex shrink-0 items-center justify-between">
              <h2 className="text-sm font-bold text-[#09090B]">
                Convenios Comerciales y Tarifa de Talleres
              </h2>
              <span className="font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
                Activos: {agreementsData.summary?.active_agreements || 0}
              </span>
            </div>

            <div className="flex-1 min-h-0 space-y-2.5 apple-scroll pb-6 pr-1">
              {pagedWorkshops.map((ws) => {
                const form = agreementForms[ws.id] || {
                  commission_rate: Number(ws.commission_rate ?? 0),
                  loyalty_reimbursement_crc: Number(ws.loyalty_reimbursement_crc ?? 0),
                  agreement_code: ws.agreement_code || `APEX-CONV-${String(ws.id).padStart(3, '0')}`,
                };
                return (
                  <article
                    key={ws.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/75 p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#09090B]">{ws.business_name}</span>
                        <span className="ml-2 font-mono-tech text-[10px] text-[#52525B]">
                          {ws.legal_id} · {ws.province}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          ws.agreement_status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ws.agreement_status === 'suspended'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {getFriendlyAgreementStatus(ws.agreement_status)}
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={form.agreement_code}
                        onChange={(e) =>
                          setAgreementForms((p) => ({
                            ...p,
                            [ws.id]: { ...form, agreement_code: e.target.value },
                          }))
                        }
                        placeholder="Código convenio"
                        className="ios-input py-1 font-mono-tech text-[11px]"
                      />
                      <input
                        type="number"
                        step="0.5"
                        value={form.commission_rate}
                        onChange={(e) =>
                          setAgreementForms((p) => ({
                            ...p,
                            [ws.id]: { ...form, commission_rate: e.target.value },
                          }))
                        }
                        title="Comisión %"
                        className="ios-input py-1 font-mono-tech text-[11px]"
                      />
                      <input
                        type="number"
                        step="500"
                        value={form.loyalty_reimbursement_crc}
                        onChange={(e) =>
                          setAgreementForms((p) => ({
                            ...p,
                            [ws.id]: { ...form, loyalty_reimbursement_crc: e.target.value },
                          }))
                        }
                        title="Reembolso cupón CRC"
                        className="ios-input py-1 font-mono-tech text-[11px]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateWorkshopAgreement(ws, 'active')}
                        className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Aprobar / Activar Convenio
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateWorkshopAgreement(ws, 'suspended')}
                        className="rounded-full border border-red-200 bg-white px-3 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                      >
                        Suspender
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <IosPagination
              currentPage={safeAgreementsPage}
              totalPages={totalAgreementsPages}
              totalItems={totalAgreementsItems}
              itemLabel="talleres"
              onPageChange={setAgreementsPage}
            />
          </div>

          <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-hidden p-4">
            <div className="flex shrink-0 items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#09090B]">
                <Ticket className="h-4 w-4 text-[#6D28D9]" />
                Liquidación Mantenimientos (4=1)
              </h2>
              <span className="font-mono-tech text-[11px] font-bold text-emerald-700">
                {formatCrc(agreementsData.summary?.settled_total_crc || 0)}
              </span>
            </div>

            <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
              {pagedAdminVouchers.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                  No hay cupones pendientes o liquidados todavía.
                </div>
              ) : (
                pagedAdminVouchers.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech font-bold text-[#6D28D9]">
                        {v.voucher_code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          v.voucher_status === 'settled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : v.voucher_status === 'validated'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-[#F3E8FF] text-[#6D28D9]'
                        }`}
                      >
                        {getFriendlyVoucherStatus(v.voucher_status)}
                      </span>
                    </div>

                    <p className="truncate text-[11px] text-[#52525B]">
                      {v.workshop?.business_name || 'Taller CR'} · Cliente: {v.user?.full_name || 'Piloto'}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        {formatCrc(v.settlement_amount_crc ?? 0)}
                      </span>
                      {v.voucher_status === 'validated' && (
                        <button
                          type="button"
                          disabled={settlingVoucherId === v.id}
                          onClick={() => handleSettleVoucher(v)}
                          className="ios-btn-primary px-3 py-1 text-[11px]"
                        >
                          {settlingVoucherId === v.id ? 'Liquidando...' : 'Liquidar Reembolso'}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <IosPagination
              currentPage={safeAdminVouchersPage}
              totalPages={totalAdminVouchersPages}
              totalItems={totalAdminVouchersItems}
              itemLabel="cupones"
              onPageChange={setVouchersPage}
            />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export default AdminOperationsPage;
