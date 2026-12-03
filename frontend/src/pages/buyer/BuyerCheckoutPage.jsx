import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';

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

export function BuyerCheckoutPage() {
  const location = useLocation();
  const initialDraft = readCheckoutDraft(location.state);

  const [partsWithOffers, setPartsWithOffers] = useState([]);
  const [selectedPart, setSelectedPart] = useState(initialDraft?.part || null);
  const [selectedOffer, setSelectedOffer] = useState(initialDraft?.offer || null);

  const [acquisitionMode, setAcquisitionMode] = useState(
    initialDraft?.selectedModality || 'contacto_directo'
  );
  const [quantity, setQuantity] = useState(1);
  const [weightKg, setWeightKg] = useState(initialDraft?.weightKg || 1.5);
  const [deliveryZone, setDeliveryZone] = useState(initialDraft?.deliveryZone || 'gam');
  const [deliveryAddress, setDeliveryAddress] = useState(
    'San José, Curridabat, 100m norte de Plaza del Sol'
  );

  const [pricing, setPricing] = useState(initialDraft?.pricingBreakdown || null);
  const [calculating, setCalculating] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [officialReceipt, setOfficialReceipt] = useState(null);

  // Carga ofertas aprobadas disponibles por si el comprador entra directo a /comprador/checkout
  useEffect(() => {
    let active = true;
    async function loadCatalogOffers() {
      try {
        const { data } = await httpClient.get('/catalog/parts', { params: { limit: 40 } });
        const items = Array.isArray(data?.data?.items) ? data.data.items : [];
        const withOffers = items.filter(
          (p) => Array.isArray(p.workshopOffers) && p.workshopOffers.length > 0
        );
        if (!active) return;
        setPartsWithOffers(withOffers);

        if ((!selectedPart || !selectedOffer) && withOffers.length > 0) {
          const fallbackPart =
            withOffers.find((p) => Number(p.id) === Number(selectedPart?.id)) || withOffers[0];
          setSelectedPart(fallbackPart);
          setSelectedOffer(fallbackPart.workshopOffers[0]);
        }
      } catch {
        // Silencioso si ya venía con draft
      }
    }
    loadCatalogOffers();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalcula el desglose determinista en vivo cuando cambian cantidad, peso o zona
  useEffect(() => {
    let active = true;
    async function recalc() {
      if (!selectedOffer?.price_usd) return;
      setCalculating(true);
      try {
        const qty = Math.max(1, Number(quantity) || 1);
        const { data } = await httpClient.post('/integrations/pricing/calculate', {
          part_price_usd: Number(selectedOffer.price_usd) * qty,
          local_workshop_price_crc: selectedOffer.price_crc
            ? Number(selectedOffer.price_crc) * qty
            : undefined,
          weight_kg: (Number(weightKg) || 1.5) * qty,
          delivery_zone: deliveryZone,
        });
        if (active) setPricing(data?.data || null);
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

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (!selectedOffer?.workshop_id) {
      setErrorMsg('Selecciona una oferta aprobada de un taller autorizado en Costa Rica.');
      return;
    }

    setErrorMsg('');
    setSubmittingOrder(true);

    try {
      const payload = {
        workshop_id: Number(selectedOffer.workshop_id),
        oem_part_id: selectedPart?.id ? Number(selectedPart.id) : undefined,
        inventory_item_id: selectedOffer.id ? Number(selectedOffer.id) : undefined,
        acquisition_mode: acquisitionMode,
        quantity: Math.max(1, Number(quantity) || 1),
        weight_kg: Number(weightKg) || 1.5,
        delivery_zone: deliveryZone,
      };

      const { data } = await httpClient.post('/orders', payload);
      const createdOrder = data?.data;
      if (!createdOrder?.id) {
        throw new Error('La respuesta de creación de orden no incluyó ID.');
      }

      const receiptRes = await httpClient.get(`/orders/${createdOrder.id}/receipt`);
      setOfficialReceipt({
        ...receiptRes.data?.data,
        delivery_address_note: deliveryAddress,
      });

      try {
        sessionStorage.removeItem('apex_checkout_draft');
      } catch {
        // Ignorar
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo confirmar la orden en el servidor.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Pantalla de Comprobante Digital Oficial Verificable
  if (officialReceipt) {
    const fb = officialReceipt.financial_breakdown || {};
    const ws = officialReceipt.workshop_fiscal || {};

    return (
      <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-3 overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="ios-pill bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Orden Confirmada · Comprobante Oficial
          </div>

          <div className="flex items-center gap-2">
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

        <article className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5 sm:p-6">
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                Documento Verificable v{officialReceipt.receipt_version || '1.0'}
              </span>
              <h1 className="mt-0.5 text-lg font-bold text-[#09090B]">
                {officialReceipt.document_title || 'Comprobante Digital Oficial APEX OEM CR'}
              </h1>
              <p className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                Orden: {officialReceipt.order_code}
              </p>
            </div>

            <div className="text-left sm:text-right font-mono-tech text-xs">
              <div className="rounded-full bg-[#F3E8FF] px-3 py-1 font-bold text-[#6D28D9]">
                {officialReceipt.status}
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

          {/* Código de verificación digital */}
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

  const activeModalityObj =
    acquisitionMode === 'logistica_integral' ? pricing?.modality_b : pricing?.modality_a;

  const availableOffersForSelectedPart =
    partsWithOffers.find((p) => Number(p.id) === Number(selectedPart?.id))?.workshopOffers ||
    (selectedOffer ? [selectedOffer] : []);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between">
        <Link
          to={selectedPart?.id ? `/comprador/piezas/${selectedPart.id}` : '/comprador/catalogo'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Comparador / Catálogo
        </Link>
        <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
          Resumen y Confirmación de Compra
        </span>
      </div>

      {errorMsg && (
        <div className="flex shrink-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleConfirmOrder}
        className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden"
      >
        {/* Columna Izquierda: Configuración del Pedido */}
        <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between overflow-hidden p-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
              Confirmar Pedido OEM
            </h1>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Selecciona la pieza aprobada, cantidad, modalidad y dirección de entrega en CR.
            </p>
          </div>

          {partsWithOffers.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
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
                    }
                  }}
                  className="ios-input py-2 text-xs"
                >
                  {partsWithOffers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.oem_code} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Oferta de Taller CR
                </label>
                <select
                  value={selectedOffer?.id || ''}
                  onChange={(e) => {
                    const nextOffer = availableOffersForSelectedPart.find(
                      (o) => String(o.id) === e.target.value
                    );
                    if (nextOffer) setSelectedOffer(nextOffer);
                  }}
                  className="ios-input py-2 text-xs"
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

          {/* Modalidad */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
              Modalidad de Compra
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAcquisitionMode('contacto_directo')}
                className={`rounded-xl border p-3 text-left transition ${
                  acquisitionMode === 'contacto_directo'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/55 ring-2 ring-[#9D00FF]/20'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#09090B]">
                  <Store className="h-4 w-4 text-[#6D28D9]" />
                  Contacto Directo
                </div>
                <p className="mt-1 text-[11px] text-[#52525B]">
                  Coordinación directa con el taller CR, 0 cargos aduanales APEX.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setAcquisitionMode('logistica_integral')}
                className={`rounded-xl border p-3 text-left transition ${
                  acquisitionMode === 'logistica_integral'
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/55 ring-2 ring-[#9D00FF]/20'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#09090B]">
                  <Truck className="h-4 w-4 text-[#6D28D9]" />
                  Logística Integral
                </div>
                <p className="mt-1 text-[11px] text-[#52525B]">
                  Incluye flete aéreo, tributos Hacienda CR (IVA 13%) y entrega.
                </p>
              </button>
            </div>
          </div>

          {/* Cantidad, peso y zona */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Cantidad (máx. {selectedOffer?.stock_qty ?? 10})
              </label>
              <input
                type="number"
                min={1}
                max={selectedOffer?.stock_qty || 20}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="ios-input py-2 font-mono-tech text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Peso unitario (kg)
              </label>
              <input
                type="number"
                min={0.2}
                max={100}
                step={0.1}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="ios-input py-2 font-mono-tech text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Zona Entrega CR
              </label>
              <select
                value={deliveryZone}
                onChange={(e) => setDeliveryZone(e.target.value)}
                className="ios-input py-2 text-xs"
              >
                <option value="gam">GAM Costa Rica ($8)</option>
                <option value="nacional">Resto del País ($14)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#6D28D9]" />
              Dirección exacta de entrega o retiro en Costa Rica
            </label>
            <textarea
              rows={2}
              required
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              className="ios-input resize-none py-2 text-xs"
            />
          </div>
        </div>

        {/* Columna Derecha: Resumen Determinista BCCR + Botón Confirmar */}
        <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between overflow-hidden p-5">
          <div className="space-y-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                Resumen Financiero Determinista
              </span>
              <h2 className="mt-1 text-lg font-bold text-[#09090B]">
                {selectedPart?.name || 'Selecciona un repuesto'}
              </h2>
              {selectedPart?.oem_code && (
                <p className="font-mono-tech text-xs font-semibold text-[#6D28D9]">
                  {selectedPart.oem_code} · Cantidad: {quantity}
                </p>
              )}
            </div>

            {calculating ? (
              <div className="flex items-center gap-2 rounded-2xl bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                Recalculando montos exactos con tipo de cambio BCCR...
              </div>
            ) : activeModalityObj ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 font-mono-tech text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Repuesto OEM ({quantity}x):</span>
                  <span className="font-semibold text-[#09090B]">
                    {formatUsd(activeModalityObj.part_price_usd)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Flete aéreo internacional:</span>
                  <span>{formatUsd(activeModalityObj.freight_usd)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Tributos y desaduanaje CR:</span>
                  <span>{formatUsd(activeModalityObj.customs_usd)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52525B]">Entrega local CR:</span>
                  <span>{formatUsd(activeModalityObj.delivery_usd)}</span>
                </div>

                <div className="border-t border-[#E5E7EB] pt-3 flex items-baseline justify-between">
                  <span className="text-[11px] font-sans font-semibold text-[#52525B]">
                    Total BCCR (₡{Number(pricing?.exchange_rate_used || 0).toFixed(2)}):
                  </span>
                  <div className="text-right">
                    <div className="text-xl font-bold text-[#6D28D9]">
                      {formatCrc(activeModalityObj.total_crc)}
                    </div>
                    <div className="text-[11px] text-[#52525B]">
                      {formatUsd(activeModalityObj.total_usd)} USD
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                Selecciona una oferta válida para calcular el total.
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
            <button
              type="submit"
              disabled={submittingOrder || !selectedOffer?.workshop_id}
              className="ios-btn-primary w-full py-2.5 text-xs"
            >
              {submittingOrder ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {submittingOrder ? 'Generando orden y comprobante...' : 'Confirmar Orden y Emitir Recibo'}
            </button>

            <p className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#6D28D9]" />
              Al confirmar se reserva tu repuesto y se emite un comprobante digital verificable.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

export default BuyerCheckoutPage;
