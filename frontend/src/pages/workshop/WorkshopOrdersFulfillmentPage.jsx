import { useEffect, useState } from 'react';
import {
  Truck,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  AlertCircle,
  Loader2,
  FileCheck2,
  Printer,
  X,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';

const MILESTONE_OPTIONS = [
  { value: 'despacho_origen', label: 'Despacho en Origen' },
  { value: 'transito_aereo', label: 'Tránsito Aéreo Internacional' },
  { value: 'aduana_cr', label: 'Aduana Costa Rica' },
  { value: 'ruta_local', label: 'En Ruta Local CR' },
  { value: 'entregada', label: 'Entregada al Comprador' },
];

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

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

export function WorkshopOrdersFulfillmentPage() {
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form hito logístico (POST /orders/:id/tracking)
  const [milestone, setMilestone] = useState('despacho_origen');
  const [locationText, setLocationText] = useState('Curridabat, San José');
  const [descriptionText, setDescriptionText] = useState('');
  const [submittingMilestone, setSubmittingMilestone] = useState(false);

  // Modal comprobante
  const [receiptModal, setReceiptModal] = useState(null);

  const loadOrders = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get('/workshops/me/orders');
      const list = Array.isArray(data?.data) ? data.data : [];
      setOrders(list);
      if (!selectedOrderId && list.length > 0) {
        setSelectedOrderId(list[0].id);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar los pedidos asignados.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSubmittingMilestone(true);

    try {
      const { data } = await httpClient.post(`/orders/${selectedOrderId}/tracking`, {
        milestone,
        location: locationText.trim(),
        description: descriptionText.trim(),
      });

      setSuccessMsg(
        `Hito "${data?.data?.new_status || milestone}" registrado y notificado al comprador.`
      );
      setDescriptionText('');
      await loadOrders();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo registrar el hito logístico.');
    } finally {
      setSubmittingMilestone(false);
    }
  };

  const handleOpenReceipt = async (orderId) => {
    try {
      const { data } = await httpClient.get(`/orders/${orderId}/receipt`);
      setReceiptModal(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo obtener el comprobante.');
    }
  };

  const activeOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;
  const events = Array.isArray(activeOrder?.trackingEvents) ? activeOrder.trackingEvents : [];

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Truck className="h-3.5 w-3.5" />
              Despacho y Trazabilidad del Taller · UI-31 y UI-32
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Pedidos Asignados y Hitos Logísticos
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Registra avances reales de empaque, tránsito, aduana CR o entrega en sucursal para mantener sincronizado el tracking del comprador.
            </p>
          </div>

          <button
            type="button"
            onClick={loadOrders}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {loading ? (
        <div className="ios-card h-56 animate-pulse p-6" />
      ) : orders.length === 0 ? (
        <div className="ios-card p-10 text-center text-sm text-[#52525B]">
          Tu taller todavía no tiene pedidos asignados.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Lista de pedidos asignados */}
          <div className="space-y-3 lg:col-span-5">
            {orders.map((order) => {
              const isSelected = Number(order.id) === Number(selectedOrderId);
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`ios-card w-full p-4 text-left transition ${
                    isSelected
                      ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                      : 'hover:border-[#6D28D9]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                      {order.order_code}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                      {order.status}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-bold text-[#09090B]">
                    {order.oemPart?.name || `Orden #${order.id}`}
                  </p>

                  <div className="mt-2 flex items-center justify-between text-xs text-[#52525B]">
                    <span>{order.acquisition_mode}</span>
                    <span className="font-mono-tech font-bold text-[#09090B]">
                      {formatCrc(order.total_crc)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Panel de despacho y nuevo hito */}
          {activeOrder && (
            <div className="ios-card-lg p-6 space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                <div>
                  <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                    {activeOrder.order_code}
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-[#09090B]">
                    {activeOrder.oemPart?.name || 'Detalle del Pedido'}
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Estado actual:{' '}
                    <span className="font-mono-tech font-semibold text-[#09090B]">
                      {activeOrder.status}
                    </span>{' '}
                    · {formatUsd(activeOrder.total_usd)} ({formatCrc(activeOrder.total_crc)})
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenReceipt(activeOrder.id)}
                  className="ios-btn-secondary px-3.5 py-2 text-xs"
                >
                  <FileCheck2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Ver Comprobante
                </button>
              </div>

              {/* Registrar Nuevo Hito Logístico */}
              <form
                onSubmit={handleAddMilestone}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 sm:p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-[#09090B]">
                  Registrar Nuevo Hito Logístico
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                      Hito / Estado de Avance
                    </label>
                    <select
                      value={milestone}
                      onChange={(e) => setMilestone(e.target.value)}
                      className="ios-input text-xs"
                    >
                      {MILESTONE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                      Ubicación Actual
                    </label>
                    <input
                      type="text"
                      required
                      value={locationText}
                      onChange={(e) => setLocationText(e.target.value)}
                      placeholder="Ej. Curridabat, San José"
                      className="ios-input text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Descripción del evento (mín. 3 caracteres)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={descriptionText}
                    onChange={(e) => setDescriptionText(e.target.value)}
                    placeholder="Ej. Repuesto OEM verificado y entregado al servicio de mensajería local."
                    className="ios-input text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingMilestone}
                  className="ios-btn-primary py-2.5 px-5 text-xs"
                >
                  {submittingMilestone ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {submittingMilestone ? 'Registrando hito...' : 'Registrar Hito en Tracking'}
                </button>
              </form>

              {/* Historial de hitos de la orden */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                  Bitácora de Hitos ({events.length})
                </p>
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech font-bold text-[#6D28D9]">
                          {ev.milestone}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#52525B]">
                          <MapPin className="h-3 w-3" />
                          {ev.location}
                        </span>
                      </div>
                      <p className="mt-1 text-[#18181B]">{ev.description}</p>
                    </div>
                    <span className="shrink-0 font-mono-tech text-[10px] text-[#52525B]">
                      {formatDate(ev.event_date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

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
              <div className="break-all pt-2 text-[11px] text-[#6D28D9]">
                SHA-256: {receiptModal.verification_hash}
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

export default WorkshopOrdersFulfillmentPage;
