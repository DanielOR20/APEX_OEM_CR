import { useEffect, useState } from 'react';
import {
  FileQuestion,
  Send,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Loader2,
  Truck,
  MapPin,
  Plus,
  FileCheck2,
  Printer,
  X,
} from 'lucide-react';
import {
  workshopAndAdminController,
  CARRIER_OPTIONS,
  WORKSHOP_DISPATCH_STAGES,
  formatUsd,
  formatCrc,
  formatDateTime,
  getFriendlyOrderStatus,
} from '../../controllers/workshopAndAdminController';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

function getFriendlyQuoteStatus(status) {
  switch (status) {
    case 'aceptada':
      return 'Aceptada';
    case 'rechazada':
      return 'No Seleccionada';
    default:
      return 'Enviada';
  }
}

export function WorkshopQuotesOrdersPage({ defaultTab = 'solicitudes' }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [openRequests, setOpenRequests] = useState([]);
  const [myQuotes, setMyQuotes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Estados de formulario por requestId
  const [quoteForms, setQuoteForms] = useState({});

  // Formulario de despacho
  const [milestone, setMilestone] = useState('despacho_origen');
  const [carrierName, setCarrierName] = useState(CARRIER_OPTIONS[0]);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [locationText, setLocationText] = useState('Curridabat, San José');
  const [descriptionText, setDescriptionText] = useState('');
  const [submittingDispatch, setSubmittingDispatch] = useState(false);

  const [receiptModal, setReceiptModal] = useState(null);
  const [openPage, setOpenPage] = useState(1);
  const [quotesPage, setQuotesPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { dashboard, quotes } = await workshopAndAdminController.loadWorkshopWorkspace();
      setOpenRequests(
        Array.isArray(dashboard?.open_part_requests) ? dashboard.open_part_requests : []
      );
      const assigned = Array.isArray(dashboard?.assigned_orders) ? dashboard.assigned_orders : [];
      setOrders(assigned);
      if (!selectedOrderId && assigned.length > 0) {
        setSelectedOrderId(assigned[0].id);
      }
      setMyQuotes(Array.isArray(quotes) ? quotes : []);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar solicitudes, cotizaciones y despachos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getFormState = (req) =>
    quoteForms[req.id] || {
      price_usd: '',
      oem_code_reference: req.requested_oem_code || '',
      availability_type: req.urgency === 'importacion' ? 'importacion' : 'inmediato_cr',
      delivery_days: req.urgency === 'importacion' ? '12' : '2',
      warranty_days: '60',
      originality_declared: false,
      loading: false,
    };

  const updateFormField = (req, field, value) => {
    setQuoteForms((prev) => ({
      ...prev,
      [req.id]: {
        ...getFormState(req),
        ...prev[req.id],
        [field]: value,
      },
    }));
  };

  const handleSubmitQuote = async (e, req) => {
    e.preventDefault();
    const form = getFormState(req);
    setErrorMsg('');
    setSuccessMsg('');

    if (!form.originality_declared) {
      setErrorMsg('Debes marcar la declaración de originalidad OEM para enviar tu cotización.');
      return;
    }

    updateFormField(req, 'loading', true);
    try {
      await workshopAndAdminController.service.submitWorkshopQuote({
        request_id: req.id,
        oem_code_reference: form.oem_code_reference?.trim() || undefined,
        availability_type: form.availability_type,
        price_usd: Number(form.price_usd),
        delivery_days: Number(form.delivery_days),
        warranty_days: Number(form.warranty_days),
        originality_declared: true,
      });

      setSuccessMsg(
        `Cotización enviada para "${req.part_name}" (${formatUsd(form.price_usd)}).`
      );
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo enviar la cotización.');
    } finally {
      updateFormField(req, 'loading', false);
    }
  };

  const handleDispatchOrder = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSubmittingDispatch(true);
    try {
      const res = await workshopAndAdminController.dispatchWorkshopOrder(selectedOrderId, {
        milestone,
        location: locationText,
        carrier_name: carrierName,
        tracking_number: trackingNumber,
        description: descriptionText,
      });
      setSuccessMsg(
        `Despacho actualizado a "${getFriendlyOrderStatus(res?.new_status || milestone)}" (${carrierName}).`
      );
      setDescriptionText('');
      setTrackingNumber('');
      await loadData();
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo registrar la actualización de despacho.');
    } finally {
      setSubmittingDispatch(false);
    }
  };

  const handleOpenReceipt = async (orderId) => {
    try {
      const receipt = await workshopAndAdminController.service.getOrderReceipt(orderId);
      setReceiptModal(receipt);
    } catch (err) {
      const apiErr = workshopAndAdminController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo obtener el comprobante.');
    }
  };

  const activeOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;
  const events = Array.isArray(activeOrder?.trackingEvents) ? activeOrder.trackingEvents : [];

  const {
    pageItems: pagedOpenRequests,
    currentPage: safeOpenPage,
    totalPages: totalOpenPages,
    totalItems: totalOpenItems,
  } = paginateItems(openRequests, openPage, 4);

  const {
    pageItems: pagedQuotes,
    currentPage: safeQuotesPage,
    totalPages: totalQuotesPages,
    totalItems: totalQuotesItems,
  } = paginateItems(myQuotes, quotesPage, 6);

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdersPage,
    totalPages: totalOrdersPages,
    totalItems: totalOrdersItems,
  } = paginateItems(orders, ordersPage, 6);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileQuestion className="h-3.5 w-3.5" />
              Gestión Comercial y Logística del Taller
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Cotizaciones a Clientes y Despacho de Órdenes
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'solicitudes', label: `Solicitudes (${openRequests.length})` },
                { id: 'cotizaciones', label: `Cotizaciones (${myQuotes.length})` },
                { id: 'despacho', label: `Despacho de Órdenes (${orders.length})` },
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
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="ios-card flex-1 animate-pulse p-6" />
        ) : activeTab === 'solicitudes' ? (
          <>
            {openRequests.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
                No hay solicitudes abiertas de clientes en este momento.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
                {pagedOpenRequests.map((req) => {
                  const form = getFormState(req);
                  return (
                    <article
                      key={req.id}
                      className="ios-card-lg flex flex-col justify-between gap-3 p-4 overflow-hidden"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            SOLICITUD #{req.id}
                          </span>
                          <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-semibold text-[#52525B]">
                            {req.urgency === 'inmediata' ? 'Urgencia Inmediata' : 'Importación'}
                          </span>
                        </div>
                        <h3 className="truncate text-base font-bold text-[#09090B]">
                          {req.part_name}
                        </h3>
                        <p className="text-xs text-[#52525B]">
                          {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year})
                          {req.requested_oem_code ? ` · Código ref.: ${req.requested_oem_code}` : ''}
                        </p>
                        {req.description && (
                          <p className="line-clamp-2 text-xs text-[#18181B]">{req.description}</p>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => handleSubmitQuote(e, req)}
                        className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2.5"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Código OEM
                            </label>
                            <input
                              type="text"
                              value={form.oem_code_reference}
                              onChange={(e) =>
                                updateFormField(req, 'oem_code_reference', e.target.value)
                              }
                              placeholder="Ej. 5TJ-11631-00"
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Disponibilidad
                            </label>
                            <select
                              value={form.availability_type}
                              onChange={(e) =>
                                updateFormField(req, 'availability_type', e.target.value)
                              }
                              className="ios-input py-1.5 text-xs"
                            >
                              <option value="inmediato_cr">Stock Inmediato CR</option>
                              <option value="pedido_local">Pedido Local CR</option>
                              <option value="importacion">Importación</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Precio USD
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              required
                              value={form.price_usd}
                              onChange={(e) => updateFormField(req, 'price_usd', e.target.value)}
                              placeholder="125.00"
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Entrega (días)
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={form.delivery_days}
                              onChange={(e) => updateFormField(req, 'delivery_days', e.target.value)}
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Garantía (días)
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={form.warranty_days}
                              onChange={(e) => updateFormField(req, 'warranty_days', e.target.value)}
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#18181B]">
                          <input
                            type="checkbox"
                            checked={form.originality_declared}
                            onChange={(e) =>
                              updateFormField(req, 'originality_declared', e.target.checked)
                            }
                            className="mt-0.5 h-3.5 w-3.5 rounded border-[#E5E7EB] text-[#6D28D9]"
                          />
                          <span>Certifico que el repuesto cotizado es 100% original OEM.</span>
                        </label>

                        <button
                          type="submit"
                          disabled={form.loading}
                          className="ios-btn-primary w-full py-2 text-xs"
                        >
                          {form.loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          {form.loading ? 'Enviando...' : 'Enviar Cotización Formal'}
                        </button>
                      </form>
                    </article>
                  );
                })}
              </div>
            )}

            <IosPagination
              currentPage={safeOpenPage}
              totalPages={totalOpenPages}
              totalItems={totalOpenItems}
              itemLabel="solicitudes"
              onPageChange={setOpenPage}
            />
          </>
        ) : activeTab === 'cotizaciones' ? (
          <>
            {myQuotes.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
                Aún no has enviado cotizaciones.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 items-start content-start apple-scroll pb-6 pr-1">
                {pagedQuotes.map((quote) => (
                  <div
                    key={quote.id}
                    className="ios-card flex items-center justify-between bg-[#FFFFFF] p-4 text-xs"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          Cotización #{quote.id}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            quote.status === 'aceptada'
                              ? 'bg-emerald-50 text-emerald-700'
                              : quote.status === 'rechazada'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-[#F3E8FF] text-[#6D28D9]'
                          }`}
                        >
                          {getFriendlyQuoteStatus(quote.status)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[#52525B]">
                        {quote.partRequest?.part_name || `Solicitud #${quote.request_id}`} ·{' '}
                        {quote.partRequest?.motorcycle?.brand} {quote.partRequest?.motorcycle?.model}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#52525B]">
                        Entrega: {quote.delivery_days}d · Garantía: {quote.warranty_days}d
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono-tech">
                      <div className="font-bold text-[#09090B]">{formatUsd(quote.price_usd)}</div>
                      <div className="text-[11px] text-[#6D28D9]">{formatCrc(quote.price_crc)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <IosPagination
              currentPage={safeQuotesPage}
              totalPages={totalQuotesPages}
              totalItems={totalQuotesItems}
              itemLabel="cotizaciones"
              onPageChange={setQuotesPage}
            />
          </>
        ) : orders.length === 0 ? (
          <div className="ios-card flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
            Tu taller todavía no tiene órdenes asignadas para despacho.
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
            {/* Lista de órdenes asignadas */}
            <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden p-3.5">
              <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
                {pagedOrders.map((order) => {
                  const isSelected = Number(order.id) === Number(selectedOrderId);
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => setSelectedOrderId(order.id)}
                      className={`ios-card w-full p-3 text-left transition ${
                        isSelected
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

                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#52525B]">
                        <span>
                          {order.carrier_name ? `${order.carrier_name}` : 'Sin guía asignada'}
                          {order.tracking_number ? ` · ${order.tracking_number}` : ''}
                        </span>
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          {formatCrc(order.total_crc)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <IosPagination
                currentPage={safeOrdersPage}
                totalPages={totalOrdersPages}
                totalItems={totalOrdersItems}
                itemLabel="órdenes"
                onPageChange={setOrdersPage}
              />
            </div>

            {/* Formulario de Despacho y Bitácora */}
            {activeOrder && (
              <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
                <div className="flex shrink-0 flex-wrap items-start justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                        {activeOrder.order_code}
                      </span>
                      <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#18181B]">
                        {getFriendlyOrderStatus(activeOrder.status)}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#09090B]">
                      {activeOrder.oemPart?.name || 'Despacho de Orden OEM'}
                    </h2>
                    <p className="text-xs text-[#52525B]">
                      {formatUsd(activeOrder.total_usd)} ({formatCrc(activeOrder.total_crc)})
                      {activeOrder.carrier_name ? ` · ${activeOrder.carrier_name}` : ''}
                      {activeOrder.tracking_number ? ` · Guía: ${activeOrder.tracking_number}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenReceipt(activeOrder.id)}
                    className="ios-btn-secondary px-3 py-1.5 text-xs"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Comprobante
                  </button>
                </div>

                <form
                  onSubmit={handleDispatchOrder}
                  className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2.5"
                >
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                        Estado de Despacho
                      </label>
                      <select
                        value={milestone}
                        onChange={(e) => setMilestone(e.target.value)}
                        className="ios-input py-1.5 text-xs"
                      >
                        {WORKSHOP_DISPATCH_STAGES.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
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

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                        Número de Guía
                      </label>
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="Ej. CCR-2026-99412"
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
                        placeholder="Ej. Curridabat, San José"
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
                      placeholder="Detalle de despacho para el cliente (mín. 3 caracteres)..."
                      className="ios-input py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={submittingDispatch}
                      className="ios-btn-primary shrink-0 py-1.5 px-4 text-xs"
                    >
                      {submittingDispatch ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Truck className="h-3.5 w-3.5" />
                      )}
                      {submittingDispatch ? 'Guardando...' : 'Actualizar Despacho'}
                    </button>
                  </div>
                </form>

                <div className="flex flex-1 min-h-0 flex-col gap-1.5 overflow-hidden">
                  <p className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                    Historial de Seguimiento ({events.length})
                  </p>
                  <div className="flex-1 min-h-0 space-y-2 apple-scroll pb-6 pr-1">
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#6D28D9]">
                              {getFriendlyOrderStatus(ev.milestone)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#52525B]">
                              <MapPin className="h-3 w-3" />
                              {ev.location}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[#18181B]">{ev.description}</p>
                        </div>
                        <span className="shrink-0 font-mono-tech text-[10px] text-[#52525B]">
                          {formatDateTime(ev.event_date)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="ios-card-lg w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-bold text-[#09090B]">
                Comprobante {receiptModal.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="rounded-full p-1 text-[#52525B] hover:bg-[#F5F5F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] p-4 font-mono-tech text-xs space-y-1">
              <div>Comprador: {receiptModal.buyer?.full_name}</div>
              <div>
                Total: {formatCrc(receiptModal.financial_breakdown?.total_crc)} (
                {formatUsd(receiptModal.financial_breakdown?.total_usd)})
              </div>
              {receiptModal.carrier_name && (
                <div>Transportista: {receiptModal.carrier_name}</div>
              )}
              {receiptModal.tracking_number && (
                <div>Guía: {receiptModal.tracking_number}</div>
              )}
              <div className="break-all pt-2 text-[11px] text-[#6D28D9]">
                Referencia de verificación: {receiptModal.verification_hash}
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="ios-btn-primary w-full py-2 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Comprobante
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default WorkshopQuotesOrdersPage;
