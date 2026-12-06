import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Printer,
  ShieldCheck,
  Store,
  Truck,
  AlertCircle,
  Loader2,
  MapPin,
  CreditCard,
  Wallet,
  Banknote,
  Lock,
  Sparkles,
  Pencil,
  Mail,
} from 'lucide-react';
import { checkoutAndLoyaltyController } from '../../controllers/checkoutAndLoyaltyController.js';
import { useAuth } from '../../context/AuthContext';
import { IosModal } from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';
import {
  DeliveryProfileForm,
  isDeliveryProfileComplete,
} from '../../components/DeliveryProfileForm';

function readCheckoutDraft(state) {
  if (state?.part) return state;
  try {
    const raw = sessionStorage.getItem('apex_checkout_draft');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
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

function validateLuhnClient(raw) {
  const digits = String(raw || '').replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number.parseInt(digits.charAt(i), 10);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function detectBrandClient(raw) {
  const digits = String(raw || '').replace(/[\s-]/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return digits.length > 0 ? 'Tarjeta' : '';
}

function formatCardInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function validateExpiryClient(mmYy) {
  const m = String(mmYy || '').trim().match(/^(\d{1,2})\s*\/\s*(\d{2,4})$/);
  if (!m) return false;
  const month = Number.parseInt(m[1], 10);
  let year = Number.parseInt(m[2], 10);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const cy = now.getFullYear();
  const cm = now.getMonth() + 1;
  return year > cy || (year === cy && month >= cm);
}

const PAYMENT_LABELS = {
  card: 'Tarjeta Crédito / Débito',
  paypal: 'PayPal Express',
  cash_on_delivery: 'Efectivo al Recibir',
};

export function BuyerCheckoutPage() {
  const { user, refreshProfile } = useAuth();
  const location = useLocation();
  const initialDraft = readCheckoutDraft(location.state);
  const deliveryComplete = isDeliveryProfileComplete(user);

  const [partsWithOffers, setPartsWithOffers] = useState([]);
  const [selectedPart, setSelectedPart] = useState(initialDraft?.part || null);
  const [selectedOffer, setSelectedOffer] = useState(initialDraft?.offer || null);

  const [acquisitionMode, setAcquisitionMode] = useState(
    initialDraft?.selectedModality || 'contacto_directo'
  );
  const [quantity, setQuantity] = useState(1);
  const [weightKg, setWeightKg] = useState(initialDraft?.weightKg || 1.5);
  const [deliveryZone, setDeliveryZone] = useState(initialDraft?.deliveryZone || 'gam');
  const [deliveryAddress, setDeliveryAddress] = useState(() =>
    user?.exact_address
      ? `${user.province || ''}, ${user.canton || ''}, ${user.district || ''}. ${user.exact_address}`
      : ''
  );
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);

  // Pasarela Multi-Método y Lealtad
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [methodsInfo, setMethodsInfo] = useState(null);
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState(() => user?.full_name || '');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  // Modal PayPal (Orden creada esperando captura)
  const [paypalModalOpen, setPaypalModalOpen] = useState(false);
  const [paypalPending, setPaypalPending] = useState(null);
  const [capturingPaypal, setCapturingPaypal] = useState(false);

  const [pricing, setPricing] = useState(initialDraft?.pricingBreakdown || null);
  const [calculating, setCalculating] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [officialReceipt, setOfficialReceipt] = useState(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailToast, setEmailToast] = useState('');

  const idempotencyKeyRef = useRef(`chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const refreshIdempotencyKey = () => {
    idempotencyKeyRef.current = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  };

  const loadPaymentEligibility = async () => {
    try {
      const methodsData = await checkoutAndLoyaltyController.refreshPaymentMethods();
      setMethodsInfo(methodsData || null);
    } catch {
      // Mantiene fallback local
    }
  };

  useEffect(() => {
    let active = true;
    async function loadInitialCheckoutData() {
      const bootstrap = await checkoutAndLoyaltyController.loadCheckoutBootstrap();
      if (!active) return;

      const items = Array.isArray(bootstrap?.parts) ? bootstrap.parts : [];
      const withOffers = items.filter(
        (p) => Array.isArray(p.workshopOffers) && p.workshopOffers.length > 0
      );
      setPartsWithOffers(withOffers);

      if ((!selectedPart || !selectedOffer) && withOffers.length > 0) {
        const fallbackPart =
          withOffers.find((p) => Number(p.id) === Number(selectedPart?.id)) || withOffers[0];
        setSelectedPart(fallbackPart);
        setSelectedOffer(fallbackPart.workshopOffers[0]);
      }

      if (bootstrap?.methodsInfo) {
        setMethodsInfo(bootstrap.methodsInfo);
      }
    }
    loadInitialCheckoutData();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    async function recalc() {
      if (!selectedOffer?.price_usd) return;
      setCalculating(true);
      try {
        const qty = Math.max(1, Number(quantity) || 1);
        const pricingData = await checkoutAndLoyaltyController.calculatePricingSummary({
          part_price_usd: Number(selectedOffer.price_usd) * qty,
          local_workshop_price_crc: selectedOffer.price_crc
            ? Number(selectedOffer.price_crc) * qty
            : undefined,
          weight_kg: (Number(weightKg) || 1.5) * qty,
          delivery_zone: deliveryZone,
        });
        if (active) setPricing(pricingData || null);
      } catch {
        // Mantiene último pricing calculado
      } finally {
        if (active) setCalculating(false);
      }
    }
    recalc();
    return () => {
      active = false;
    };
  }, [selectedOffer, quantity, weightKg, deliveryZone]);

  useEffect(() => {
    if (isDeliveryProfileComplete(user)) {
      setDeliveryAddress(
        `${user.province}, ${user.canton}, ${user.district}. ${user.exact_address}`
      );
    }
    if (user?.full_name && !cardHolder) {
      setCardHolder(user.full_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const activeModalityObj =
    acquisitionMode === 'logistica_integral' ? pricing?.modality_b : pricing?.modality_a;

  const trustProgress = methodsInfo?.trust_progress || {
    completed_orders_count: Number(user?.completed_orders_count || 0),
    min_orders_required: 3,
    is_trusted_customer: Boolean(user?.is_trusted_customer),
    cod_max_limit_usd: 500,
    orders_remaining: Math.max(0, 3 - Number(user?.completed_orders_count || 0)),
  };

  const codMethodInfo = methodsInfo?.methods?.find((m) => m.id === 'cash_on_delivery');
  const codMaxLimitUsd = Number(codMethodInfo?.max_limit_usd || trustProgress.cod_max_limit_usd || 500);
  const currentTotalUsd = Number(activeModalityObj?.total_usd || 0);
  const serverTrustActive = Boolean(
    trustProgress.is_trusted_customer && (codMethodInfo ? codMethodInfo.enabled : true)
  );
  const codUnlocked = Boolean(serverTrustActive && deliveryComplete);
  const codWithinLimit = currentTotalUsd <= codMaxLimitUsd;
  const trustOrdersDone = Math.min(Number(trustProgress.completed_orders_count || 0), 3);
  const trustOrdersMissing = Math.max(0, 3 - Number(trustProgress.completed_orders_count || 0));

  const cardDigits = cardNumber.replace(/\D/g, '');
  const cardBrand = detectBrandClient(cardDigits);
  const cardLuhnOk = validateLuhnClient(cardDigits);
  const cardExpiryOk = validateExpiryClient(cardExpiry);
  const cardCvvOk = cardBrand === 'Amex' ? /^\d{4}$/.test(cardCvv) : /^\d{3,4}$/.test(cardCvv);

  const finalizeReceipt = async (orderId, paymentSummary) => {
    const receiptData = await checkoutAndLoyaltyController.getOrderOfficialReceipt(orderId);
    setOfficialReceipt({
      ...(receiptData || {}),
      delivery_address_note: deliveryAddress,
      payment_summary: paymentSummary,
    });
    try {
      sessionStorage.removeItem('apex_checkout_draft');
    } catch {
      // Ignorar
    }
    refreshIdempotencyKey();
    await refreshProfile?.();
  };

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (!selectedOffer?.workshop_id) {
      setErrorMsg('Selecciona una oferta aprobada de un taller autorizado en Costa Rica.');
      return;
    }

    if (!isDeliveryProfileComplete(user)) {
      setErrorMsg(
        'Completa primero tu teléfono (+506), provincia, cantón, distrito y señas exactas antes de habilitar el pago.'
      );
      return;
    }

    if (paymentMethod === 'card') {
      if (!cardLuhnOk) {
        setErrorMsg('Verifica el número de tarjeta (validación Luhn no superada).');
        return;
      }
      if (!cardHolder || cardHolder.trim().length < 3) {
        setErrorMsg('Ingresa el nombre del titular exactamente como aparece en la tarjeta.');
        return;
      }
      if (!cardExpiryOk) {
        setErrorMsg('La fecha de vencimiento (MM/AA) es inválida o está vencida.');
        return;
      }
      if (!cardCvvOk) {
        setErrorMsg('El código de seguridad CVV es inválido.');
        return;
      }
    }

    setErrorMsg('');
    setSubmittingOrder(true);

    const baseCheckout = {
      workshop_id: Number(selectedOffer.workshop_id),
      oem_part_id: selectedPart?.id ? Number(selectedPart.id) : undefined,
      inventory_item_id: selectedOffer.id ? Number(selectedOffer.id) : undefined,
      acquisition_mode: acquisitionMode,
      quantity: Math.max(1, Number(quantity) || 1),
      weight_kg: Number(weightKg) || 1.5,
      delivery_zone: deliveryZone,
      idempotency_key: idempotencyKeyRef.current,
    };

    try {
      const baseCheckoutPayload = {
        ...baseCheckout,
        part_name: selectedPart?.name || undefined,
        oem_code: selectedPart?.oem_code || undefined,
      };

      if (paymentMethod === 'paypal') {
        const paypalOrder = await checkoutAndLoyaltyController.createPaypalCheckoutOrder(
          baseCheckoutPayload
        );
        setPaypalPending(paypalOrder || null);
        setPaypalModalOpen(true);
        setSubmittingOrder(false);
        return;
      }

      let result = null;
      if (paymentMethod === 'card') {
        result = await checkoutAndLoyaltyController.chargeCardOrder({
          ...baseCheckoutPayload,
          payment_method: 'card',
          card: {
            card_number: cardDigits,
            card_holder: cardHolder.trim(),
            expiry: cardExpiry.trim(),
            cvv: cardCvv.trim(),
          },
        });
      } else {
        result = await checkoutAndLoyaltyController.processPaymentOrder({
          ...baseCheckoutPayload,
          payment_method: paymentMethod,
        });
      }

      const orderId = result?.order?.id;
      if (!orderId) {
        throw new Error('No se recibió confirmación de orden tras procesar el pago.');
      }

      await finalizeReceipt(orderId, result.transaction);
    } catch (err) {
      const apiErr = checkoutAndLoyaltyController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo procesar el pago en la pasarela.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCapturePaypal = async () => {
    if (!paypalPending?.paypal_order_id) return;
    setCapturingPaypal(true);
    setErrorMsg('');
    try {
      const result = await checkoutAndLoyaltyController.capturePaypalCheckoutOrder(
        paypalPending.paypal_order_id
      );
      if (!result?.order?.id) {
        throw new Error('La captura de PayPal no retornó una orden confirmada.');
      }
      setPaypalModalOpen(false);
      await finalizeReceipt(result.order.id, result.transaction);
    } catch (err) {
      const apiErr = checkoutAndLoyaltyController.extractError(err);
      setErrorMsg(apiErr.message || 'Error al capturar orden PayPal.');
      setPaypalModalOpen(false);
    } finally {
      setCapturingPaypal(false);
    }
  };

  // Pantalla de Comprobante Digital Oficial Verificable
  if (officialReceipt) {
    const fb = officialReceipt.financial_breakdown || {};
    const ws = officialReceipt.workshop_fiscal || {};
    const tx = officialReceipt.payment_summary || {};
    const methodText =
      PAYMENT_LABELS[officialReceipt.payment_method || tx.method] || 'Pago Confirmado';

    return (
      <div className="mx-auto flex h-full flex-1 min-h-0 w-full max-w-4xl flex-col gap-3 overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="ios-pill bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Orden Confirmada · Comprobante Oficial
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={resendingEmail}
              onClick={async () => {
                setResendingEmail(true);
                setEmailToast('');
                try {
                  await checkoutAndLoyaltyController.resendOrderConfirmationEmail({
                    id: officialReceipt.order_id,
                    order_code: officialReceipt.order_code,
                    oem_part: officialReceipt.oem_part,
                    workshop_fiscal: officialReceipt.workshop_fiscal,
                    financial_breakdown: officialReceipt.financial_breakdown,
                  });
                  setEmailToast(
                    `Comprobante enviado correctamente a ${officialReceipt.buyer?.email || user?.email}.`
                  );
                } catch {
                  setEmailToast('No se pudo reenviar el correo en este momento.');
                } finally {
                  setResendingEmail(false);
                }
              }}
              className="ios-btn-secondary px-3.5 py-1.5 text-xs"
            >
              {resendingEmail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <Mail className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Reenviar por Correo
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="ios-btn-secondary px-3.5 py-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Comprobante
            </button>
            <Link
              to={`/comprador/ordenes?orderId=${officialReceipt.order_id}`}
              className="ios-btn-primary px-3.5 py-1.5 text-xs"
            >
              Ver Tracking Logístico
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {emailToast && (
          <div className="shrink-0 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 print:hidden">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{emailToast}</span>
          </div>
        )}

        <article className="ios-card-lg flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1 p-5 sm:p-6">
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                Documento Verificable v{officialReceipt.receipt_version || '1.0'}
              </span>
              <h1 className="mt-0.5 text-lg font-bold text-[#09090B]">
                {officialReceipt.document_title || 'Comprobante Digital Oficial APEX OEM CR'}
              </h1>
              <p className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                Orden: {officialReceipt.order_code} · Pago: {methodText}
                {tx.provider_reference ? ` (${tx.provider_reference})` : ''}
              </p>
            </div>

            <div className="text-left sm:text-right font-mono-tech text-xs">
              <div className="rounded-full bg-[#F3E8FF] px-3 py-1 font-bold text-[#6D28D9]">
                {officialReceipt.payment_status || officialReceipt.status}
              </div>
              <div className="mt-1 text-[11px] text-[#52525B]">
                Modalidad: {officialReceipt.acquisition_mode}
              </div>
            </div>
          </div>

          <div className="grid shrink-0 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-0.5">
              <p className="font-bold text-[#09090B]">Titular Comprador</p>
              <p className="text-[#18181B]">{officialReceipt.buyer?.full_name || 'Comprador'}</p>
              <p className="font-mono-tech text-[11px] text-[#52525B]">
                {officialReceipt.buyer?.email}
              </p>
              {officialReceipt.delivery_address_note && (
                <p className="truncate pt-0.5 text-[11px] text-[#52525B]">
                  Entrega: {officialReceipt.delivery_address_note}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-3 space-y-0.5">
              <p className="font-bold text-[#09090B]">Taller Emisor Autorizado CR</p>
              <p className="text-[#18181B]">{ws.business_name}</p>
              <p className="font-mono-tech text-[11px] text-[#52525B]">Cédula: {ws.legal_id}</p>
              <p className="text-[11px] text-[#52525B]">
                {ws.canton}, {ws.province}
              </p>
            </div>
          </div>

          {officialReceipt.oem_part && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs">
              <div>
                <span className="text-[#52525B]">Repuesto OEM:</span>{' '}
                <strong className="text-[#09090B]">{officialReceipt.oem_part.name}</strong>
              </div>
              <span className="font-mono-tech font-bold text-[#6D28D9]">
                {officialReceipt.oem_part.oem_code}
              </span>
            </div>
          )}

          <div className="shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 font-mono-tech text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#52525B]">Subtotal Base OEM:</span>
              <span className="font-semibold text-[#09090B]">{formatUsd(fb.part_price_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Flete Internacional:</span>
              <span>{formatUsd(fb.freight_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Tributos y Desaduanaje CR:</span>
              <span>{formatUsd(fb.customs_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Entrega Local CR:</span>
              <span>{formatUsd(fb.delivery_usd)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold">
              <span className="text-[#09090B]">
                TOTAL OFICIAL (BCCR ₡{Number(fb.exchange_rate_used).toFixed(2)}):
              </span>
              <span className="text-[#6D28D9]">
                {formatCrc(fb.total_crc)} ({formatUsd(fb.total_usd)})
              </span>
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/55 p-3 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
              <ShieldCheck className="h-4 w-4" />
              Comprobante Digital Verificable
            </div>
            <p className="break-all font-mono-tech text-[10px] font-semibold text-[#09090B]">
              Código de verificación: {officialReceipt.verification_hash}
            </p>
          </div>
        </article>
      </div>
    );
  }

  const availableOffersForSelectedPart =
    partsWithOffers.find((p) => Number(p.id) === Number(selectedPart?.id))?.workshopOffers ||
    (selectedOffer ? [selectedOffer] : []);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-2.5 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between">
        <Link
          to={selectedPart?.id ? `/comprador/piezas/${selectedPart.id}` : '/comprador/catalogo'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Comparador / Catálogo
        </Link>
        <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Checkout Seguro · Multi-Método
        </span>
      </div>

      {errorMsg && (
        <div className="flex shrink-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleConfirmOrder}
        className="grid flex-1 min-h-0 gap-3.5 lg:grid-cols-12 overflow-hidden"
      >
        {/* Columna Izquierda: Repuesto, Modalidad, Entrega y Selector de Pago Apple Pay */}
        <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col gap-3 apple-scroll pb-6 pr-2 p-4">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#09090B]">
                Confirmar Pedido y Pago OEM
              </h1>
              <p className="text-[11px] text-[#52525B]">
                Stock reservado en tiempo real · Desglose BCCR en colones y dólares.
              </p>
            </div>
          </div>

          {/* Tarjeta visual del artículo seleccionado */}
          {selectedPart && (
            <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                <PartImage
                  part={selectedPart}
                  alt={selectedPart.name}
                  fit="cover"
                  compact
                  showBrandBadge={false}
                  className="h-full w-full border-0"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                    {selectedPart.oem_code}
                  </span>
                  {selectedPart.motorcycle && (
                    <span className="text-[10px] font-medium text-[#52525B]">
                      · {selectedPart.motorcycle.brand} {selectedPart.motorcycle.model} (
                      {selectedPart.motorcycle.year})
                    </span>
                  )}
                </div>
                <p className="truncate text-xs font-bold text-[#09090B]">{selectedPart.name}</p>
                <p className="truncate text-[11px] text-[#52525B]">
                  Proveedor: <strong className="text-[#18181B]">{selectedOffer?.workshop?.business_name || `Taller #${selectedOffer?.workshop_id || 'CR'}`}</strong>{' '}
                  · Stock: {selectedOffer?.stock_qty ?? 0} uds.
                </p>
              </div>
              <div className="shrink-0 text-right font-mono-tech">
                <div className="text-xs font-bold text-[#09090B]">
                  {formatUsd(Number(selectedOffer?.price_usd || 0) * Math.max(1, Number(quantity) || 1))}
                </div>
                <div className="text-[10px] font-semibold text-[#6D28D9]">
                  {formatCrc(activeModalityObj?.total_crc || 0)}
                </div>
              </div>
            </div>
          )}

          {partsWithOffers.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                  Repuesto OEM aprobado
                </label>
                <select
                  value={selectedPart?.id || ''}
                  onChange={(e) => {
                    const nextPart = partsWithOffers.find(
                      (p) => String(p.id) === e.target.value
                    );
                    if (nextPart) {
                      setSelectedPart(nextPart);
                      setSelectedOffer(nextPart.workshopOffers?.[0] || null);
                      refreshIdempotencyKey();
                    }
                  }}
                  className="ios-input py-1.5 text-xs"
                >
                  {partsWithOffers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.oem_code} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                  Oferta de Taller CR
                </label>
                <select
                  value={selectedOffer?.id || ''}
                  onChange={(e) => {
                    const nextOffer = availableOffersForSelectedPart.find(
                      (o) => String(o.id) === e.target.value
                    );
                    if (nextOffer) {
                      setSelectedOffer(nextOffer);
                      refreshIdempotencyKey();
                    }
                  }}
                  className="ios-input py-1.5 text-xs"
                >
                  {availableOffersForSelectedPart.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.workshop?.business_name || `Taller #${o.workshop_id}`} — $
                      {Number(o.price_usd).toFixed(2)} (Stock: {o.stock_qty})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Modalidad + Cantidad + Zona compactos */}
          <div className="grid gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-7 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAcquisitionMode('contacto_directo');
                  refreshIdempotencyKey();
                }}
                className={`rounded-xl border p-2 text-left transition ${
                  acquisitionMode === 'contacto_directo'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/55 ring-1 ring-[#6D28D9]'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#09090B]">
                  <Store className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Contacto Directo
                </div>
                <p className="mt-0.5 text-[10px] text-[#52525B] truncate">
                  Retiro o envío directo CR
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAcquisitionMode('logistica_integral');
                  refreshIdempotencyKey();
                }}
                className={`rounded-xl border p-2 text-left transition ${
                  acquisitionMode === 'logistica_integral'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/55 ring-1 ring-[#6D28D9]'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#09090B]">
                  <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Logística Integral
                </div>
                <p className="mt-0.5 text-[10px] text-[#52525B] truncate">
                  Aduana CR e IVA incluidos
                </p>
              </button>
            </div>

            <div className="sm:col-span-5 grid grid-cols-2 gap-2">
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                  Cant. (máx. {selectedOffer?.stock_qty ?? 10})
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedOffer?.stock_qty || 20}
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    refreshIdempotencyKey();
                  }}
                  className="ios-input py-1.5 font-mono-tech text-xs"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                  Zona CR
                </label>
                <select
                  value={deliveryZone}
                  onChange={(e) => {
                    setDeliveryZone(e.target.value);
                    refreshIdempotencyKey();
                  }}
                  className="ios-input py-1.5 text-xs"
                >
                  <option value="gam">GAM ($8)</option>
                  <option value="nacional">País ($14)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Bloque de Entrega Obligatoria */}
          <div
            className={`rounded-2xl border p-3 ${
              deliveryComplete
                ? 'border-[#E5E7EB] bg-[#F5F5F7]'
                : 'border-amber-300 bg-amber-50/75'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#18181B]">
                <MapPin className={`h-3.5 w-3.5 ${deliveryComplete ? 'text-[#6D28D9]' : 'text-amber-700'}`} />
                Entrega Obligatoria en Costa Rica
                {deliveryComplete ? (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Verificada
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                    Completa estos datos para pagar
                  </span>
                )}
              </div>

              {deliveryComplete && (
                <button
                  type="button"
                  onClick={() => setDeliveryModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9] hover:border-[#6D28D9]"
                >
                  <Pencil className="h-2.5 w-2.5" />
                  Editar datos
                </button>
              )}
            </div>

            {deliveryComplete ? (
              <div className="mt-1.5 grid gap-1 text-[11px] text-[#52525B] sm:grid-cols-2">
                <p className="truncate">
                  <strong className="text-[#18181B]">Teléfono:</strong>{' '}
                  <span className="font-mono-tech">{user?.phone}</span>
                </p>
                <p className="truncate">
                  <strong className="text-[#18181B]">Ubicación:</strong> {user?.province}, {user?.canton}, {user?.district}
                </p>
                <p className="truncate sm:col-span-2">
                  <strong className="text-[#18181B]">Señas exactas:</strong> {user?.exact_address}
                </p>
              </div>
            ) : (
              <div className="mt-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3">
                <DeliveryProfileForm
                  compact
                  initialUser={user}
                  submitLabel="Guardar Datos y Continuar al Pago"
                  onSaved={async (updatedUser) => {
                    if (updatedUser?.exact_address) {
                      setDeliveryAddress(
                        `${updatedUser.province}, ${updatedUser.canton}, ${updatedUser.district}. ${updatedUser.exact_address}`
                      );
                    }
                    await refreshProfile?.();
                    await loadPaymentEligibility();
                    setErrorMsg('');
                  }}
                />
              </div>
            )}
          </div>

          {/* Selector Visual estilo Apple Pay: Tarjeta / PayPal / Efectivo al Recibir */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#18181B]">
                Método de Pago
              </span>
              <span className="font-mono-tech text-[10px] text-[#52525B]">
                Transacción protegida · Cargo único verificado
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('card');
                  setErrorMsg('');
                  refreshIdempotencyKey();
                }}
                className={`flex flex-col justify-between rounded-2xl border p-2.5 text-left transition ${
                  paymentMethod === 'card'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/60 ring-2 ring-[#9D00FF]/20'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <CreditCard className="h-4 w-4 text-[#6D28D9]" />
                  <span className="rounded-full bg-[#111827] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-white">
                    VISA / MC
                  </span>
                </div>
                <div className="mt-1.5">
                  <div className="text-xs font-bold text-[#09090B]">Tarjeta</div>
                  <div className="text-[10px] text-[#52525B]">Débito o Crédito</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('paypal');
                  setErrorMsg('');
                  refreshIdempotencyKey();
                }}
                className={`flex flex-col justify-between rounded-2xl border p-2.5 text-left transition ${
                  paymentMethod === 'paypal'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/60 ring-2 ring-[#9D00FF]/20'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Wallet className="h-4 w-4 text-[#0070BA]" />
                  <span className="rounded-full bg-[#E0F2FE] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#0369A1]">
                    USD
                  </span>
                </div>
                <div className="mt-1.5">
                  <div className="text-xs font-bold text-[#09090B]">PayPal</div>
                  <div className="text-[10px] text-[#52525B]">Pago rápido en línea</div>
                </div>
              </button>

              <button
                type="button"
                disabled={!codUnlocked || !codWithinLimit}
                onClick={() => {
                  setPaymentMethod('cash_on_delivery');
                  setErrorMsg('');
                  refreshIdempotencyKey();
                }}
                className={`flex flex-col justify-between rounded-2xl border p-2.5 text-left transition ${
                  paymentMethod === 'cash_on_delivery'
                    ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                    : codUnlocked && codWithinLimit
                      ? 'border-[#E5E7EB] bg-white hover:border-emerald-400'
                      : 'cursor-not-allowed border-[#E5E7EB] bg-[#F5F5F7] opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  {codUnlocked && codWithinLimit ? (
                    <Banknote className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#52525B]" />
                  )}
                  {codUnlocked ? (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                      Cliente de Confianza
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#E5E7EB] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#52525B]">
                      {trustOrdersDone}/3
                    </span>
                  )}
                </div>
                <div className="mt-1.5">
                  <div className="text-xs font-bold text-[#09090B]">Efectivo al Recibir</div>
                  {codUnlocked ? (
                    <div className="text-[10px] text-emerald-700">
                      {codWithinLimit
                        ? `Hasta $${codMaxLimitUsd} USD`
                        : `Límite máx $${codMaxLimitUsd} USD`}
                    </div>
                  ) : (
                    <div className="mt-0.5 space-y-1">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                        <div
                          className="h-full rounded-full bg-[#6D28D9]"
                          style={{ width: `${Math.min(100, Math.round((trustOrdersDone / 3) * 100))}%` }}
                        />
                      </div>
                      <div className="text-[9px] leading-tight text-[#52525B]">
                        {trustOrdersMissing > 0
                          ? `${trustOrdersDone} / 3 compras completadas`
                          : 'Completa tu dirección CR'}
                      </div>
                    </div>
                  )}
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Columna Derecha: Desglose USD/CRC + Detalles del Método + Botón Pagar */}
        <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2.5 apple-scroll pb-6 pr-2 p-4">
          <div className="space-y-2.5 min-h-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                  Total Oficial BCCR (₡{Number(pricing?.exchange_rate_used || 512.8).toFixed(2)})
                </span>
                <h2 className="truncate text-sm font-bold text-[#09090B]">
                  {selectedPart?.name || 'Selecciona un repuesto'}
                </h2>
              </div>
              {activeModalityObj && (
                <div className="text-right shrink-0">
                  <div className="font-mono-tech text-base font-bold text-[#6D28D9]">
                    {formatCrc(activeModalityObj.total_crc)}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[#52525B]">
                    {formatUsd(activeModalityObj.total_usd)} USD
                  </div>
                </div>
              )}
            </div>

            {calculating ? (
              <div className="flex items-center gap-2 rounded-xl bg-[#F5F5F7] p-3 text-xs text-[#52525B]">
                <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                Actualizando conversión BCCR...
              </div>
            ) : activeModalityObj ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 font-mono-tech text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Repuesto OEM ({quantity}x):</span>
                  <span className="font-semibold text-[#09090B]">
                    {formatUsd(activeModalityObj.part_price_usd)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Flete + Aduana CR:</span>
                  <span>
                    {formatUsd(Number(activeModalityObj.freight_usd || 0) + Number(activeModalityObj.customs_usd || 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Entrega local CR:</span>
                  <span>{formatUsd(activeModalityObj.delivery_usd)}</span>
                </div>
              </div>
            ) : null}

            {/* Formulario según método seleccionado */}
            {paymentMethod === 'card' && (
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#09090B]">
                    Datos de Tarjeta
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                      cardDigits.length >= 13 && cardLuhnOk
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#F5F5F7] text-[#52525B]'
                    }`}
                  >
                    {cardBrand || 'Visa / MC / Amex'}
                    {cardDigits.length >= 13 ? (cardLuhnOk ? ' · Válida' : ' · Revisar número') : ''}
                  </span>
                </div>

                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                    Número de tarjeta
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                    placeholder="4532 •••• •••• 4532"
                    className="ios-input py-1.5 font-mono-tech text-xs"
                  />
                </div>

                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                    Titular de la tarjeta
                  </label>
                  <input
                    type="text"
                    autoComplete="cc-name"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Nombre como figura en el plástico"
                    className="ios-input py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                      Vencimiento (MM/AA)
                    </label>
                    <input
                      type="text"
                      autoComplete="cc-exp"
                      required
                      maxLength={7}
                      value={cardExpiry}
                      onChange={(e) =>
                        setCardExpiry(checkoutAndLoyaltyController.formatCardExpirySlash(e.target.value))
                      }
                      placeholder="12/28"
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-[#18181B]">
                      CVV / CVC
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      required
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="123"
                      className="ios-input py-1.5 font-mono-tech text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'paypal' && (
              <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0369A1]">PayPal Checkout</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#0369A1]">
                    Protección al Comprador
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#0C4A6E]">
                  Se generará una orden segura en USD ({formatUsd(currentTotalUsd)}) vinculada al inventario del taller y se confirmará al instante tras aprobar en PayPal.
                </p>
              </div>
            )}

            {paymentMethod === 'cash_on_delivery' && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  Beneficio Cliente de Confianza Activo
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-900">
                  Pagarás {formatCrc(activeModalityObj?.total_crc)} directamente al recibir tu repuesto en tu dirección verificada.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[#E5E7EB] pt-2.5">
            <button
              type="submit"
              disabled={
                !deliveryComplete ||
                submittingOrder ||
                !selectedOffer?.workshop_id ||
                (paymentMethod === 'cash_on_delivery' && (!codUnlocked || !codWithinLimit))
              }
              className={`w-full py-2.5 text-xs ${
                paymentMethod === 'paypal'
                  ? 'inline-flex items-center justify-center gap-2 rounded-full bg-[#0070BA] font-semibold text-white hover:bg-[#005EA6] transition disabled:opacity-50'
                  : 'ios-btn-primary'
              }`}
            >
              {submittingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : paymentMethod === 'paypal' ? (
                <Wallet className="h-4 w-4" />
              ) : paymentMethod === 'cash_on_delivery' ? (
                <Banknote className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {!deliveryComplete
                ? 'Completa los datos de entrega para pagar'
                : submittingOrder
                  ? 'Procesando transacción...'
                  : paymentMethod === 'paypal'
                    ? `Continuar con PayPal (${formatUsd(currentTotalUsd)})`
                    : paymentMethod === 'cash_on_delivery'
                      ? 'Confirmar Pedido Contra Entrega'
                      : `Pagar ${formatCrc(activeModalityObj?.total_crc)} con Tarjeta`}
            </button>

            <p className="flex items-center gap-1.5 text-[10px] text-[#52525B]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
              Stock reservado de inmediato y comprobante oficial enviado a tu correo al confirmar.
            </p>
          </div>
        </div>
      </form>

      <IosModal
        open={deliveryModalOpen}
        onClose={() => setDeliveryModalOpen(false)}
        title="Datos Personales y Dirección de Entrega"
        subtitle="Requeridos para envío, facturación y desbloqueo de Cliente de Confianza"
        maxWidth="max-w-2xl"
      >
        <DeliveryProfileForm
          compact
          initialUser={user}
          submitLabel="Guardar Datos de Entrega"
          onSaved={async (updatedUser) => {
            if (updatedUser?.exact_address) {
              setDeliveryAddress(
                `${updatedUser.province}, ${updatedUser.canton}, ${updatedUser.district}. ${updatedUser.exact_address}`
              );
            }
            await refreshProfile?.();
            await loadPaymentEligibility();
            setErrorMsg('');
            setDeliveryModalOpen(false);
          }}
        />
      </IosModal>

      <IosModal
        open={paypalModalOpen}
        onClose={() => {
          if (!capturingPaypal) {
            setPaypalModalOpen(false);
            refreshIdempotencyKey();
          }
        }}
        title="Autorización PayPal Express"
        subtitle="Confirma la captura segura en dólares para emitir tu orden oficial APEX OEM CR"
        maxWidth="max-w-md"
      >
        {paypalPending && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#0369A1]">Referencia PayPal:</span>
                <span className="font-mono-tech font-bold text-[#09090B]">
                  {paypalPending.paypal_order_id}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#0369A1]">Cargo a autorizar:</span>
                <span className="font-mono-tech text-base font-bold text-[#09090B]">
                  {formatUsd(paypalPending.amount_usd)} USD
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#0C4A6E]">
                <span>Equivalente BCCR:</span>
                <span className="font-mono-tech font-semibold">
                  {formatCrc(paypalPending.amount_crc)}
                </span>
              </div>
            </div>

            {paypalPending.approve_url && !paypalPending.sandbox_mode && (
              <a
                href={paypalPending.approve_url}
                target="_blank"
                rel="noreferrer"
                className="block text-center text-xs font-semibold text-[#0070BA] underline"
              >
                Abrir ventana de aprobación en PayPal →
              </a>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={capturingPaypal}
                onClick={() => {
                  setPaypalModalOpen(false);
                  refreshIdempotencyKey();
                }}
                className="ios-btn-secondary flex-1 py-2 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={capturingPaypal}
                onClick={handleCapturePaypal}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0070BA] py-2 text-xs font-semibold text-white hover:bg-[#005EA6] disabled:opacity-50"
              >
                {capturingPaypal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {capturingPaypal ? 'Capturando...' : 'Autorizar y Capturar'}
              </button>
            </div>
          </div>
        )}
      </IosModal>
    </div>
  );
}

export default BuyerCheckoutPage;
