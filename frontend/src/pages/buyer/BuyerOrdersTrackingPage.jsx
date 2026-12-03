import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  Cpu,
  Clock,
  CheckCircle2,
  MapPin,
  FileCheck2,
  Printer,
  X,
  RefreshCw,
  AlertCircle,
  Loader2,
  Upload,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';

const TRACKING_STEPS = [
  { id: 'confirmada', label: 'Confirmada' },
  { id: 'despacho_origen', label: 'Despacho Origen' },
  { id: 'transito_aereo', label: 'Tránsito Aéreo' },
  { id: 'aduana_cr', label: 'Aduana CR' },
  { id: 'ruta_local', label: 'Ruta Local CR' },
  { id: 'entregada', label: 'Entregada' },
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

export function BuyerOrdersTrackingPage() {
  const [searchParams] = useSearchParams();
  const queryOrderId = searchParams.get('orderId');

  const [orders, setOrders] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(queryOrderId ? Number(queryOrderId) : null);
  const [trackingDetail, setTrackingDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingTracking, setLoadingTracking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Modal Comprobante SHA-256
  const [receiptModal, setReceiptModal] = useState(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  // Formulario Reclamo / Garantía Postventa (UI-24)
  const [claimReason, setClaimReason] = useState('Defecto de fabricación / incompatibilidad');
  const [claimDesc, setClaimDesc] = useState('');
  const [claimEvidenceUrl, setClaimEvidenceUrl] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [claimSuccessMsg, setClaimSuccessMsg] = useState('');

  // Agente 09 (Analista de Garantías)
  const [agent9Loading, setAgent9Loading] = useState(false);
  const [agent9Result, setAgent9Result] = useState(null);

  const loadOrdersAndClaims = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ordersRes, claimsRes] = await Promise.all([
        httpClient.get('/orders/my-orders'),
        httpClient.get('/orders/my-claims'),
      ]);
      const orderList = Array.isArray(ordersRes.data?.data) ? ordersRes.data.data : [];
      const claimList = Array.isArray(claimsRes.data?.data) ? claimsRes.data.data : [];
      setOrders(orderList);
      setClaims(claimList);

      if (!selectedOrderId && orderList.length > 0) {
        setSelectedOrderId(orderList[0].id);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar tus órdenes y garantías.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrdersAndClaims();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    async function loadTracking() {
      if (!selectedOrderId) return;
      setLoadingTracking(true);
      try {
        const { data } = await httpClient.get(`/orders/${selectedOrderId}/tracking`);
        if (active) setTrackingDetail(data?.data || null);
      } catch (err) {
        if (active) {
          const apiErr = extractApiError(err);
          setErrorMsg(apiErr.message || 'No fue posible cargar el detalle de tracking.');
        }
      } finally {
        if (active) setLoadingTracking(false);
      }
    }
    loadTracking();
    return () => {
      active = false;
    };
  }, [selectedOrderId]);

  const handleOpenReceipt = async (orderId) => {
    setLoadingReceipt(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get(`/orders/${orderId}/receipt`);
      setReceiptModal(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible obtener el comprobante oficial.');
    } finally {
      setLoadingReceipt(false);
    }
  };

  const handleUploadClaimFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingEvidence(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await httpClient.post('/uploads/evidence', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setClaimEvidenceUrl(data?.data?.url || '');
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo subir el archivo de evidencia.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleCreateClaim = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setErrorMsg('');
    setClaimSuccessMsg('');

    if (claimDesc.trim().length < 10) {
      setErrorMsg('La descripción del reclamo debe tener al menos 10 caracteres.');
      return;
    }

    setSubmittingClaim(true);
    try {
      const { data } = await httpClient.post('/orders/claims', {
        order_id: Number(selectedOrderId),
        reason: claimReason.trim(),
        description: claimDesc.trim(),
        evidence_url: claimEvidenceUrl.trim() || undefined,
      });
      setClaimDesc('');
      setClaimEvidenceUrl('');
      setClaimSuccessMsg(
        `Reclamo #${data?.data?.id} registrado en estado "${data?.data?.status || 'abierto'}".`
      );
      await loadOrdersAndClaims();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo enviar el reclamo de garantía.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleRunAgent9 = async (claimId = undefined) => {
    setAgent9Loading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.post('/ai/agents/9/execute', {
        claim_id: claimId,
      });
      setAgent9Result(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar al Agente 09.');
    } finally {
      setAgent9Loading(false);
    }
  };

  const activeOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;
  const trackingEvents = Array.isArray(trackingDetail?.trackingEvents)
    ? trackingDetail.trackingEvents
    : [];
  const completedMilestones = new Set(trackingEvents.map((ev) => ev.milestone));

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <PackageCheck className="h-3.5 w-3.5" />
              Órdenes, Tracking y Garantías · UI-23 y UI-24
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Mis Órdenes y Trazabilidad Logística
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Consulta cada hito de importación o despacho local, descarga tu comprobante SHA-256 o abre una solicitud de garantía postventa.
            </p>
          </div>

          <button
            type="button"
            onClick={loadOrdersAndClaims}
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
      </section>

      {loading ? (
        <div className="ios-card-lg h-64 animate-pulse p-8" />
      ) : orders.length === 0 ? (
        <div className="ios-card-lg p-10 text-center text-sm text-[#52525B]">
          Todavía no registras órdenes confirmadas en la plataforma.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Lista izquierda de órdenes */}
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
                    {order.oemPart?.name || `Orden de cotización #${order.id}`}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs text-[#52525B]">
                    <span>{order.workshop?.business_name || 'Taller CR'}</span>
                    <span className="font-mono-tech font-bold text-[#09090B]">
                      {formatCrc(order.total_crc)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detalle derecha: Tracking + Comprobante + Reclamo Garantía */}
          <div className="space-y-6 lg:col-span-7">
            {activeOrder && (
              <div className="ios-card-lg p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                  <div>
                    <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                      {activeOrder.order_code}
                    </span>
                    <h2 className="mt-1 text-lg font-bold text-[#09090B]">
                      Línea de Tiempo Logística
                    </h2>
                    <p className="text-xs text-[#52525B]">
                      Modalidad: {activeOrder.acquisition_mode} · Total:{' '}
                      <span className="font-mono-tech font-semibold text-[#09090B]">
                        {formatCrc(activeOrder.total_crc)} ({formatUsd(activeOrder.total_usd)})
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenReceipt(activeOrder.id)}
                    disabled={loadingReceipt}
                    className="ios-btn-secondary px-3.5 py-2 text-xs"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Comprobante SHA-256
                  </button>
                </div>

                {/* Progreso de hitos */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TRACKING_STEPS.map((step) => {
                    const done =
                      completedMilestones.has(step.id) ||
                      (step.id === 'confirmada' && completedMilestones.has('contacto_habilitado'));
                    return (
                      <div
                        key={step.id}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                          done
                            ? 'border-[#6D28D9]/30 bg-[#F3E8FF]/60 text-[#6D28D9]'
                            : 'border-[#E5E7EB] bg-[#F5F5F7] text-[#52525B]'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        )}
                        <span>{step.label}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Eventos cronológicos */}
                {loadingTracking ? (
                  <div className="h-24 animate-pulse rounded-2xl bg-[#F5F5F7]" />
                ) : (
                  <div className="space-y-2.5">
                    {trackingEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 text-xs"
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
                )}

                {/* Reclamo / Garantía Postventa UI-24 */}
                <div className="border-t border-[#E5E7EB] pt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-[#6D28D9]" />
                      <h3 className="text-sm font-bold text-[#09090B]">
                        Garantía y Reclamo Postventa (UI-24)
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRunAgent9()}
                      disabled={agent9Loading}
                      className="ios-btn-secondary py-1.5 px-3 text-xs"
                    >
                      {agent9Loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                      ) : (
                        <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
                      )}
                      Analizar con Agente 09
                    </button>
                  </div>

                  {agent9Result && (
                    <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3.5 text-xs space-y-1.5">
                      <p className="font-bold text-[#6D28D9]">Dictamen Agente 09 (Garantías)</p>
                      <p className="text-[#18181B]">{agent9Result.summary}</p>
                      {Array.isArray(agent9Result.sources_cited) && (
                        <p className="text-[10px] text-[#52525B]">
                          Fuentes: {agent9Result.sources_cited.join(' · ')}
                        </p>
                      )}
                    </div>
                  )}

                  {claimSuccessMsg && (
                    <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>{claimSuccessMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleCreateClaim} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                          Motivo del reclamo
                        </label>
                        <input
                          type="text"
                          required
                          value={claimReason}
                          onChange={(e) => setClaimReason(e.target.value)}
                          className="ios-input text-xs"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                          Subir foto / factura evidencia (opcional)
                        </label>
                        <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-dashed border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2.5 text-xs text-[#52525B] hover:border-[#6D28D9]">
                          <span className="truncate">
                            {uploadingEvidence
                              ? 'Subiendo evidencia...'
                              : claimEvidenceUrl
                              ? `Adjunto: ${claimEvidenceUrl.split('/').pop()}`
                              : 'JPG, PNG, WEBP o PDF'}
                          </span>
                          <Upload className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf"
                            onChange={handleUploadClaimFile}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                        Descripción detallada del caso (mín. 10 caracteres)
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={claimDesc}
                        onChange={(e) => setClaimDesc(e.target.value)}
                        placeholder="Describe el fallo técnico, defecto de empaque o discrepancia OEM..."
                        className="ios-input resize-none text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingClaim}
                      className="ios-btn-primary py-2.5 px-5 text-xs"
                    >
                      {submittingClaim ? 'Registrando reclamo...' : 'Abrir Reclamo de Garantía'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Historial de Reclamos del Comprador */}
            <div className="ios-card-lg p-6 space-y-3">
              <h3 className="text-base font-bold text-[#09090B]">
                Mis Reclamos de Garantía ({claims.length})
              </h3>
              {claims.length === 0 ? (
                <p className="text-xs text-[#52525B]">
                  No tienes reclamos abiertos ni históricos.
                </p>
              ) : (
                claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        Reclamo #{claim.id} · Orden {claim.order?.order_code || `#${claim.order_id}`}
                      </span>
                      <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                        {claim.status}
                      </span>
                    </div>
                    <p className="font-semibold text-[#18181B]">{claim.reason}</p>
                    <p className="text-[#52525B]">{claim.description}</p>
                    {claim.resolution_notes && (
                      <p className="pt-1 font-medium text-emerald-700">
                        Resolución: {claim.resolution_notes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Comprobante Oficial SHA-256 */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="ios-card-lg max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                  Comprobante Digital Oficial
                </span>
                <h3 className="mt-0.5 text-lg font-bold text-[#09090B]">
                  Orden {receiptModal.order_code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="rounded-full p-1.5 text-[#52525B] hover:bg-[#F5F5F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 font-mono-tech text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#52525B]">Taller:</span>
                <span className="font-semibold text-[#09090B]">
                  {receiptModal.workshop_fiscal?.business_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Cédula Jurídica:</span>
                <span>{receiptModal.workshop_fiscal?.legal_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Total USD:</span>
                <span className="font-bold">
                  {formatUsd(receiptModal.financial_breakdown?.total_usd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Total CRC (BCCR):</span>
                <span className="font-bold text-[#6D28D9]">
                  {formatCrc(receiptModal.financial_breakdown?.total_crc)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#6D28D9]/30 bg-[#F3E8FF]/55 p-4 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <ShieldCheck className="h-4 w-4" />
                Hash {receiptModal.verification_algorithm}
              </div>
              <p className="mt-1 break-all font-mono-tech text-[11px] text-[#09090B]">
                {receiptModal.verification_hash}
              </p>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="ios-btn-primary px-4 py-2 text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BuyerOrdersTrackingPage;
