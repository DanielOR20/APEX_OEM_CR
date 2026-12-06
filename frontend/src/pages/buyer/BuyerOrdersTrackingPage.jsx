import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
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
  Mail,
  Truck,
  Package,
  Award,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import { checkoutAndLoyaltyController } from '../../controllers/checkoutAndLoyaltyController.js';
import { useAuth } from '../../context/AuthContext';
import { PartImage } from '../../components/PartImage';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const TRACKING_STEPS = [
  { id: 'confirmada', label: 'Confirmada' },
  { id: 'en_preparacion', label: 'En Preparación' },
  { id: 'despacho_origen', label: 'Despachada en Ruta' },
  { id: 'entregada', label: 'Entregada' },
];

const PAYMENT_METHOD_LABELS = {
  card: 'Tarjeta Crédito / Débito',
  paypal: 'PayPal',
  cash_on_delivery: 'Efectivo al Recibir',
};

const DISPATCHED_STATUSES = new Set([
  'despacho_origen',
  'transito_aereo',
  'aduana_cr',
  'ruta_local',
  'contacto_habilitado',
]);

function resolveOrderStatusMeta(status = '') {
  switch (status) {
    case 'entregada':
      return {
        label: 'Entregada',
        pillClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      };
    case 'despacho_origen':
    case 'transito_aereo':
    case 'aduana_cr':
    case 'ruta_local':
      return {
        label: 'Despachada en Ruta',
        pillClass: 'bg-blue-50 text-blue-700 border border-blue-200',
      };
    case 'contacto_habilitado':
      return {
        label: 'En Preparación',
        pillClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      };
    case 'confirmada':
    default:
      return {
        label: 'Confirmada',
        pillClass: 'bg-[#F3E8FF] text-[#6D28D9] border border-[#6D28D9]/25',
      };
  }
}

function resolveMilestoneTitle(ev = {}) {
  if (ev.title) return ev.title;
  switch (ev.milestone || ev.status) {
    case 'entregada':
    case 'delivered':
      return 'Entrega confirmada al comprador';
    case 'ruta_local':
      return 'Despachada en Ruta Local CR';
    case 'aduana_cr':
      return 'En revisión aduanal en Costa Rica';
    case 'transito_aereo':
      return 'En tránsito aéreo internacional';
    case 'despacho_origen':
      return 'Despachada en Ruta desde origen';
    case 'contacto_habilitado':
      return 'Orden confirmada y en preparación';
    case 'confirmada':
    case 'confirmed':
    default:
      return 'Orden confirmada y en preparación';
  }
}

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
  const { refreshProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const queryOrderId = searchParams.get('orderId');

  const [orders, setOrders] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(queryOrderId ? Number(queryOrderId) : null);
  const [trackingDetail, setTrackingDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingTracking, setLoadingTracking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionToast, setActionToast] = useState('');

  // Modal Comprobante Verificable
  const [receiptModal, setReceiptModal] = useState(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  const [resendingMailId, setResendingMailId] = useState(null);
  const [confirmingDeliveryId, setConfirmingDeliveryId] = useState(null);

  // Formulario Reclamo / Garantía Postventa
  const [claimReason, setClaimReason] = useState('Defecto de fabricación / incompatibilidad');
  const [claimDesc, setClaimDesc] = useState('');
  const [claimEvidenceUrl, setClaimEvidenceUrl] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [claimSuccessMsg, setClaimSuccessMsg] = useState('');

  // Consultor de Garantías + UI sin scroll global
  const [agent9Loading, setAgent9Loading] = useState(false);
  const [agent9Result, setAgent9Result] = useState(null);
  const [activeTab, setActiveTab] = useState('tracking');
  const [ordersPage, setOrdersPage] = useState(1);
  const [claimsPage, setClaimsPage] = useState(1);
  const [claimModalOpen, setClaimModalOpen] = useState(false);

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

  const refreshSelectedTracking = async (orderId = selectedOrderId) => {
    if (!orderId) return;
    setLoadingTracking(true);
    try {
      const detail = await checkoutAndLoyaltyController.getOrderTrackingDetail(orderId);
      setTrackingDetail(detail || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar el detalle de tracking.');
    } finally {
      setLoadingTracking(false);
    }
  };

  useEffect(() => {
    refreshSelectedTracking(selectedOrderId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrderId]);

  const handleOpenReceipt = async (orderId) => {
    setLoadingReceipt(true);
    setErrorMsg('');
    try {
      const data = await checkoutAndLoyaltyController.getOrderOfficialReceipt(orderId);
      setReceiptModal(data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible obtener el comprobante oficial.');
    } finally {
      setLoadingReceipt(false);
    }
  };

  const handleResendConfirmationEmail = async (order) => {
    if (!order?.id) return;
    setResendingMailId(order.id);
    setErrorMsg('');
    setActionToast('');
    try {
      await checkoutAndLoyaltyController.resendOrderConfirmationEmail(order);
      setActionToast(`Comprobante de orden ${order.order_code} reenviado a tu correo electrónico.`);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible reenviar el comprobante por correo.');
    } finally {
      setResendingMailId(null);
    }
  };

  const handleConfirmDelivery = async (order) => {
    if (!order?.id) return;
    setConfirmingDeliveryId(order.id);
    setErrorMsg('');
    setActionToast('');
    try {
      const res = await checkoutAndLoyaltyController.confirmBuyerOrderDelivery(order.id);
      const trustCount = res?.trust_progress?.completed_orders_count;
      const isTrusted = res?.trust_progress?.is_trusted_customer;
      const stamps = res?.loyalty_metrics?.stamps_completed_in_cycle;

      const extras = [];
      if (Number.isFinite(trustCount)) {
        extras.push(
          isTrusted
            ? 'Nivel Cliente de Confianza activo'
            : `Progreso de confianza: ${Math.min(trustCount, 3)} / 3 compras completadas`
        );
      }
      if (Number.isFinite(stamps)) {
        extras.push(`Sellos de lealtad: ${stamps}/4`);
      }

      setActionToast(
        `Entrega de orden ${order.order_code} confirmada.${
          extras.length > 0 ? ` ${extras.join(' · ')}.` : ''
        }`
      );
      await Promise.all([
        loadOrdersAndClaims(),
        refreshSelectedTracking(order.id),
        refreshProfile?.(),
      ]);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible confirmar la recepción del pedido.');
    } finally {
      setConfirmingDeliveryId(null);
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
      setClaimModalOpen(false);
      setActiveTab('garantias');
      setClaimsPage(1);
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
      setErrorMsg(apiErr.message || 'No fue posible consultar la cobertura de garantía.');
    } finally {
      setAgent9Loading(false);
    }
  };

  const listedActiveOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;
  const activeOrder = trackingDetail?.id === selectedOrderId ? trackingDetail : listedActiveOrder;
  const trackingEvents = Array.isArray(trackingDetail?.trackingEvents)
    ? trackingDetail.trackingEvents
    : Array.isArray(activeOrder?.trackingEvents)
      ? activeOrder.trackingEvents
      : [];
  const completedMilestones = new Set(trackingEvents.map((ev) => ev.milestone));

  const primaryOrderItem =
    Array.isArray(activeOrder?.items) && activeOrder.items.length > 0
      ? activeOrder.items[0]
      : null;
  const displayPart = primaryOrderItem?.oemPart || activeOrder?.oemPart || null;
  const paymentRecord =
    Array.isArray(activeOrder?.paymentTransactions) && activeOrder.paymentTransactions.length > 0
      ? activeOrder.paymentTransactions[0]
      : null;
  const isDispatchedForConfirmation =
    Boolean(activeOrder) && DISPATCHED_STATUSES.has(activeOrder.status);

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdersPage,
    totalPages: totalOrderPages,
    totalItems: totalOrdersCount,
  } = paginateItems(orders, ordersPage, 6);

  const {
    pageItems: pagedClaims,
    currentPage: safeClaimsPage,
    totalPages: totalClaimPages,
    totalItems: totalClaimsCount,
  } = paginateItems(claims, claimsPage, 4);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <PackageCheck className="h-3.5 w-3.5" />
              Órdenes, Seguimiento y Garantías
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Mis Órdenes ({orders.length}) y Trazabilidad Logística
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'tracking', label: `Seguimiento (${orders.length})` },
                { id: 'garantias', label: `Garantías (${claims.length})` },
              ]}
            />

            {activeOrder && (
              <button
                type="button"
                onClick={() => setClaimModalOpen(true)}
                className="ios-btn-primary px-3 py-1.5 text-xs"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Reclamo Garantía
              </button>
            )}

            <button
              type="button"
              onClick={loadOrdersAndClaims}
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

        {(claimSuccessMsg || actionToast) && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{actionToast || claimSuccessMsg}</span>
          </div>
        )}
      </section>

      {loading ? (
        <div className="ios-card-lg flex-1 animate-pulse p-8" />
      ) : activeTab === 'tracking' ? (
        orders.length === 0 ? (
          <div className="ios-card-lg flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
            Todavía no registras órdenes confirmadas en la plataforma.
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
            {/* Lista izquierda paginada con scroll interno */}
            <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden p-3.5">
              <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
                <div className="space-y-2.5 content-start">
                  {pagedOrders.map((order) => {
                    const isSelected = Number(order.id) === Number(selectedOrderId);
                    const statusMeta = resolveOrderStatusMeta(order.status);
                    const itemMeta =
                      Array.isArray(order.items) && order.items.length > 0 ? order.items[0] : null;
                    const methodLabel =
                      PAYMENT_METHOD_LABELS[order.payment_method] || 'Pago Registrado';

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
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.pillClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-[#09090B]">
                          {itemMeta?.part_name ||
                            order.oemPart?.name ||
                            `Orden de repuesto OEM #${order.id}`}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#52525B]">
                          <span className="truncate">
                            {order.workshop?.business_name || 'Taller CR'} · {methodLabel}
                          </span>
                          <span className="shrink-0 font-mono-tech font-bold text-[#09090B]">
                            {formatCrc(order.total_crc)}
                          </span>
                        </div>
                        {order.tracking_number && (
                          <p className="mt-1 truncate font-mono-tech text-[10px] text-[#6D28D9]">
                            Guía: {order.carrier_name ? `${order.carrier_name} · ` : ''}
                            {order.tracking_number}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <IosPagination
                currentPage={safeOrdersPage}
                totalPages={totalOrderPages}
                totalItems={totalOrdersCount}
                itemLabel="órdenes"
                onPageChange={setOrdersPage}
              />
            </div>

            {/* Detalle derecha: Resumen, Guía, Línea de Tiempo Vertical Apple y Botones */}
            <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col overflow-hidden p-4">
              {activeOrder && (
                <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 space-y-3.5">
                  {/* Encabezado de orden y acciones rápidas */}
                  <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#E5E7EB] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                          {activeOrder.order_code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            resolveOrderStatusMeta(activeOrder.status).pillClass
                          }`}
                        >
                          {resolveOrderStatusMeta(activeOrder.status).label}
                        </span>
                        <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#18181B]">
                          {PAYMENT_METHOD_LABELS[activeOrder.payment_method] || 'Pago Confirmado'}
                        </span>
                      </div>
                      <h2 className="mt-1 text-base font-bold text-[#09090B]">
                        Seguimiento y Comprobante de Orden
                      </h2>
                      <p className="text-xs text-[#52525B]">
                        Total:{' '}
                        <strong className="font-mono-tech text-[#09090B]">
                          {formatCrc(activeOrder.total_crc)}
                        </strong>{' '}
                        <span className="font-mono-tech">({formatUsd(activeOrder.total_usd)} USD)</span>
                        {paymentRecord?.provider_reference
                          ? ` · Ref: ${paymentRecord.provider_reference}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleResendConfirmationEmail(activeOrder)}
                        disabled={resendingMailId === activeOrder.id}
                        className="ios-btn-secondary px-3 py-1.5 text-xs"
                      >
                        {resendingMailId === activeOrder.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                        ) : (
                          <Mail className="h-3.5 w-3.5 text-[#6D28D9]" />
                        )}
                        Reenviar Comprobante por Correo
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenReceipt(activeOrder.id)}
                        disabled={loadingReceipt}
                        className="ios-btn-secondary px-3 py-1.5 text-xs"
                      >
                        <FileCheck2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Ver Comprobante
                      </button>
                    </div>
                  </div>

                  {/* Tarjeta del repuesto comprado + taller + guía de transporte */}
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-7 flex items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3">
                      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                        <PartImage
                          part={displayPart}
                          alt={primaryOrderItem?.part_name || displayPart?.name || 'Repuesto OEM'}
                          fit="cover"
                          compact
                          showBrandBadge={false}
                          className="h-full w-full border-0"
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                          {primaryOrderItem?.oem_code || displayPart?.oem_code || activeOrder.order_code}
                        </span>
                        <p className="truncate text-xs font-bold text-[#09090B]">
                          {primaryOrderItem?.part_name || displayPart?.name || 'Repuesto OEM Verificado'}
                        </p>
                        <p className="truncate text-[11px] text-[#52525B]">
                          {primaryOrderItem?.quantity || 1}x · {activeOrder.workshop?.business_name || 'Taller CR'}
                        </p>
                      </div>
                    </div>

                    <div className="sm:col-span-5 flex flex-col justify-center rounded-2xl border border-[#E5E7EB] bg-white p-3 text-xs">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#09090B]">
                        <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Guía de Transporte
                      </div>
                      {activeOrder.tracking_number ? (
                        <div className="mt-1">
                          <p className="text-[11px] text-[#52525B]">
                            {activeOrder.carrier_name || 'Transportista Asignado CR'}
                          </p>
                          <p className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                            {activeOrder.tracking_number}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-1 text-[11px] text-[#52525B]">
                          El taller asignará el número de guía al despachar el paquete.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Acción de Confirmación de Entrega + Lealtad */}
                  {activeOrder.status === 'entregada' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                      <div className="flex items-center gap-2 font-semibold">
                        <Award className="h-4 w-4 text-emerald-600" />
                        <span>
                          Entrega confirmada · Orden sumada a Cliente de Confianza y Programa de Lealtad
                        </span>
                      </div>
                      {activeOrder.delivered_at && (
                        <span className="font-mono-tech text-[10px]">
                          {formatDate(activeOrder.delivered_at)}
                        </span>
                      )}
                    </div>
                  ) : isDispatchedForConfirmation ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#6D28D9]/30 bg-[#F3E8FF]/65 p-3.5">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[#09090B]">
                          ¿Ya recibiste tu repuesto OEM?
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          Confirma la recepción para cerrar la orden, avanzar a Cliente de Confianza y sumar un sello de lealtad.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleConfirmDelivery(activeOrder)}
                        disabled={confirmingDeliveryId === activeOrder.id}
                        className="ios-btn-primary shrink-0 px-4 py-2 text-xs"
                      >
                        {confirmingDeliveryId === activeOrder.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <PackageCheck className="h-3.5 w-3.5" />
                        )}
                        {confirmingDeliveryId === activeOrder.id
                          ? 'Confirmando...'
                          : 'Confirmar Entrega Recibida'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-3.5 py-2.5 text-[11px] text-[#52525B]">
                      <Package className="h-4 w-4 shrink-0 text-[#6D28D9]" />
                      <span>
                        Tu orden está confirmada y en preparación en taller. Cuando sea despachada podrás confirmar la entrega recibida aquí.
                      </span>
                    </div>
                  )}

                  {/* Barra de etapas resumidas */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {TRACKING_STEPS.map((step) => {
                      let done = false;
                      if (step.id === 'confirmada') {
                        done = true;
                      } else if (step.id === 'en_preparacion') {
                        done =
                          completedMilestones.has('confirmada') ||
                          completedMilestones.has('contacto_habilitado') ||
                          completedMilestones.has('despacho_origen') ||
                          activeOrder.status !== 'confirmada';
                      } else if (step.id === 'despacho_origen') {
                        done =
                          DISPATCHED_STATUSES.has(activeOrder.status) ||
                          activeOrder.status === 'entregada';
                      } else if (step.id === 'entregada') {
                        done = activeOrder.status === 'entregada';
                      }

                      return (
                        <div
                          key={step.id}
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${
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
                          <span className="truncate">{step.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Línea de tiempo vertical estilo Apple con eventos reales */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                      Línea de Tiempo del Envío ({trackingEvents.length})
                    </p>

                    {loadingTracking ? (
                      <div className="h-24 animate-pulse rounded-xl bg-[#F5F5F7]" />
                    ) : trackingEvents.length === 0 ? (
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                        Sin eventos adicionales registrados en la bitácora de esta orden.
                      </div>
                    ) : (
                      <div className="relative ml-2.5 border-l-2 border-[#E5E7EB] pl-5 space-y-3 py-1">
                        {trackingEvents.map((ev, index) => {
                          const isDeliveredEvent =
                            ev.milestone === 'entregada' || ev.status === 'delivered';
                          const isLatest = index === trackingEvents.length - 1;
                          return (
                            <div key={ev.id || index} className="relative">
                              <span
                                className={`absolute -left-[27px] top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 bg-white ${
                                  isDeliveredEvent
                                    ? 'border-emerald-600'
                                    : isLatest
                                      ? 'border-[#6D28D9]'
                                      : 'border-[#A1A1AA]'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isDeliveredEvent
                                      ? 'bg-emerald-600'
                                      : isLatest
                                        ? 'bg-[#6D28D9]'
                                        : 'bg-[#A1A1AA]'
                                  }`}
                                />
                              </span>

                              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#09090B]">
                                    {resolveMilestoneTitle(ev)}
                                  </span>
                                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                                    {formatDate(ev.event_date)}
                                  </span>
                                </div>
                                {ev.description && (
                                  <p className="mt-1 text-[#18181B] leading-relaxed">
                                    {ev.description}
                                  </p>
                                )}
                                {ev.location && (
                                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#52525B]">
                                    <MapPin className="h-3 w-3 text-[#6D28D9]" />
                                    {ev.location}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      ) : (
        /* TAB GARANTÍAS Y RECLAMOS POSTVENTA */
        <div className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#09090B]">
                Mis Reclamos de Garantía ({claims.length})
              </h2>
              <p className="text-xs text-[#52525B]">
                Consulta resoluciones postventa o solicita una revisión preliminar de cobertura.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleRunAgent9()}
                disabled={agent9Loading}
                className="ios-btn-secondary py-1.5 px-3 text-xs"
              >
                {agent9Loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                )}
                Consultar garantía y cobertura
              </button>
              {activeOrder && (
                <button
                  type="button"
                  onClick={() => setClaimModalOpen(true)}
                  className="ios-btn-primary py-1.5 px-3.5 text-xs"
                >
                  + Nuevo Reclamo
                </button>
              )}
            </div>
          </div>

          {agent9Result && (
            <div className="shrink-0 rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-xs space-y-1">
              <p className="font-bold text-[#6D28D9]">Revisión de Garantía APEX</p>
              <p className="text-[#18181B]">{agent9Result.summary}</p>
            </div>
          )}

          {claims.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
              No tienes reclamos abiertos ni históricos.
            </div>
          ) : (
            <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
              <div className="grid gap-3 md:grid-cols-2 items-start content-start">
                {pagedClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="ios-card flex h-auto flex-col justify-between p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          Reclamo #{claim.id} · Orden {claim.order?.order_code || `#${claim.order_id}`}
                        </span>
                        <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                          {claim.status}
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-[#18181B]">{claim.reason}</p>
                      <p className="mt-1 line-clamp-2 text-[#52525B]">{claim.description}</p>
                    </div>
                    {claim.resolution_notes && (
                      <p className="mt-2 border-t border-[#E5E7EB] pt-1.5 font-medium text-emerald-700">
                        Resolución: {claim.resolution_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <IosPagination
            currentPage={safeClaimsPage}
            totalPages={totalClaimPages}
            totalItems={totalClaimsCount}
            itemLabel="reclamos"
            onPageChange={setClaimsPage}
          />
        </div>
      )}

      {/* Modal Apple: Abrir Reclamo de Garantía */}
      <IosModal
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        title={`Garantía Postventa · Orden ${activeOrder?.order_code || ''}`}
        subtitle="Adjunta evidencia opcional y describe el fallo técnico para revisión"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateClaim} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              Orden seleccionada
            </label>
            <select
              value={selectedOrderId || ''}
              onChange={(e) => setSelectedOrderId(Number(e.target.value))}
              className="ios-input text-xs"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_code} · {o.oemPart?.name || `Orden #${o.id}`}
                </option>
              ))}
            </select>
          </div>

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
                Evidencia (JPG, PNG, WEBP, PDF)
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2.5 text-xs text-[#52525B] hover:border-[#6D28D9]">
                <span className="truncate">
                  {uploadingEvidence
                    ? 'Subiendo evidencia...'
                    : claimEvidenceUrl
                    ? `Adjunto: ${claimEvidenceUrl.split('/').pop()}`
                    : 'Seleccionar archivo'}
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
              rows={3}
              required
              value={claimDesc}
              onChange={(e) => setClaimDesc(e.target.value)}
              placeholder="Describe el fallo técnico, defecto de empaque o discrepancia OEM..."
              className="ios-input resize-none text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClaimModalOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={submittingClaim} className="ios-btn-primary py-2 px-5 text-xs">
              {submittingClaim ? 'Registrando...' : 'Abrir Reclamo de Garantía'}
            </button>
          </div>
        </form>
      </IosModal>

      {/* Modal Comprobante Digital Verificable */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="ios-card-lg max-h-[90vh] w-full max-w-xl apple-scroll p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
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
                <span className="text-[#52525B]">Método de Pago:</span>
                <span>
                  {PAYMENT_METHOD_LABELS[receiptModal.payment_method] || 'Pago Confirmado'}
                </span>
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
                Sello digital de autenticidad
              </div>
              <p className="mt-1 break-all font-mono-tech text-[11px] text-[#09090B]">
                {receiptModal.verification_hash}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => handleResendConfirmationEmail(activeOrder)}
                disabled={resendingMailId === activeOrder?.id}
                className="ios-btn-secondary px-4 py-2 text-xs"
              >
                <Mail className="h-3.5 w-3.5 text-[#6D28D9]" />
                Reenviar Correo
              </button>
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
