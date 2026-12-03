import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Heart,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  AlertCircle,
  Loader2,
  Star,
  Box,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
} from '../../components/OemAssemblyViewer3D';
import { httpClient, extractApiError } from '../../api/httpClient';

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

export function OemPartDetailComparatorPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [garage, setGarage] = useState([]);
  const [allParts, setAllParts] = useState([]);
  const [selected3DNode, setSelected3DNode] = useState(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedToWishlist, setSavedToWishlist] = useState(false);

  // Parámetros dinámicos para POST /integrations/pricing/calculate
  const [weightKg, setWeightKg] = useState(1.5);
  const [deliveryZone, setDeliveryZone] = useState('gam');
  const [pricingMap, setPricingMap] = useState({});
  const [recalculating, setRecalculating] = useState(false);

  // Agente 04 (Analista Comparador)
  const [agent4Loading, setAgent4Loading] = useState(false);
  const [agent4Error, setAgent4Error] = useState('');
  const [agent4Result, setAgent4Result] = useState(null);

  const recalculateOffersPricing = async (partData, offersList, nextWeight, nextZone) => {
    setRecalculating(true);
    try {
      if (offersList.length > 0) {
        const results = await Promise.all(
          offersList.map(async (offer) => {
            const { data } = await httpClient.post('/integrations/pricing/calculate', {
              part_price_usd: Number(offer.price_usd),
              local_workshop_price_crc: offer.price_crc ? Number(offer.price_crc) : undefined,
              weight_kg: Number(nextWeight) || 1.5,
              delivery_zone: nextZone,
            });
            return [offer.id, data?.data];
          })
        );
        setPricingMap(Object.fromEntries(results));
      } else if (partData?.reference_usd) {
        const { data } = await httpClient.post('/integrations/pricing/calculate', {
          part_price_usd: Number(partData.reference_usd),
          weight_kg: Number(nextWeight) || 1.5,
          delivery_zone: nextZone,
        });
        setPricingMap({ reference: data?.data });
      }
    } catch {
      // Mantiene cálculo base incluido en GET /catalog/parts/:id si falla recálculo
    } finally {
      setRecalculating(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadDetail() {
      setLoading(true);
      setErrorMsg('');
      setAgent4Result(null);
      setAgent4Error('');
      setSelected3DNode(null);

      try {
        const [detailRes, garageRes, partsRes, wishRes] = await Promise.allSettled([
          httpClient.get(`/catalog/parts/${id}`),
          httpClient.get('/catalog/garage'),
          httpClient.get('/catalog/parts', { params: { limit: 40 } }),
          httpClient.get('/wishlist'),
        ]);

        if (!active) return;

        if (detailRes.status !== 'fulfilled') {
          throw detailRes.reason;
        }

        const payload = detailRes.value.data?.data;
        setDetail(payload);

        if (garageRes.status === 'fulfilled') {
          setGarage(Array.isArray(garageRes.value.data?.data) ? garageRes.value.data.data : []);
        }
        if (partsRes.status === 'fulfilled') {
          setAllParts(
            Array.isArray(partsRes.value.data?.data?.items) ? partsRes.value.data.data.items : []
          );
        }
        if (wishRes.status === 'fulfilled') {
          const wishItems = Array.isArray(wishRes.value.data?.data) ? wishRes.value.data.data : [];
          setSavedToWishlist(wishItems.some((w) => Number(w.oem_part_id) === Number(id)));
        }

        const offers = payload?.offers_summary?.all_offers_sorted || [];
        await recalculateOffersPricing(payload?.part, offers, weightKg, deliveryZone);
      } catch (err) {
        if (!active) return;
        const apiErr = extractApiError(err);
        setErrorMsg(apiErr.message || 'No fue posible cargar la ficha técnica de la pieza OEM.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleRecalculateSubmit = async (e) => {
    e.preventDefault();
    if (!detail) return;
    await recalculateOffersPricing(
      detail.part,
      detail.offers_summary?.all_offers_sorted || [],
      weightKg,
      deliveryZone
    );
  };

  const handleRunAgent4 = async () => {
    if (!detail?.part?.id) return;
    setAgent4Loading(true);
    setAgent4Error('');
    try {
      const { data } = await httpClient.post('/ai/agents/4/execute', {
        part_id: detail.part.id,
      });
      setAgent4Result(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgent4Error(apiErr.message || 'No se pudo ejecutar el Analista Comparador (Agente 04).');
    } finally {
      setAgent4Loading(false);
    }
  };

  const handleSaveWishlist = async () => {
    if (!detail?.part?.id) return;
    try {
      await httpClient.post('/wishlist', {
        oem_part_id: detail.part.id,
        notify_local_stock: true,
      });
      setSavedToWishlist(true);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'Error al guardar en Lista de Deseos.');
    }
  };

  const handleSelectOfferToCheckout = ({ offer = null, selectedModality, pricingBreakdown }) => {
    const selectionPayload = {
      part: detail.part,
      offer,
      selectedModality,
      pricingBreakdown,
      deliveryZone,
      weightKg: Number(weightKg),
      selectedAt: new Date().toISOString(),
    };

    try {
      sessionStorage.setItem('apex_checkout_draft', JSON.stringify(selectionPayload));
    } catch {
      // Ignora restricción de storage si existe
    }

    navigate('/comprador/checkout', { state: selectionPayload });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="ios-card-lg h-[480px] animate-pulse p-8" />
        <div className="ios-card-lg h-72 animate-pulse p-8" />
      </div>
    );
  }

  if (errorMsg || !detail?.part) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="ios-card-lg p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-600" />
          <h1 className="mt-4 text-xl font-bold text-[#09090B]">Pieza OEM no disponible</h1>
          <p className="mt-2 text-sm text-[#52525B]">{errorMsg || 'Pieza no encontrada.'}</p>
          <Link to="/comprador/catalogo" className="ios-btn-primary mt-6">
            Volver al Catálogo OEM
          </Link>
        </div>
      </div>
    );
  }

  const { part, substitution, asset_3d, offers_summary } = detail;
  const offers = offers_summary?.all_offers_sorted || [];
  const garageMatch = garage.find(
    (g) => Number(g.motorcycle_id) === Number(part.motorcycle_id)
  );
  const isYamahaPart = String(part.motorcycle?.brand || '').toLowerCase().includes('yamaha');
  const uploadedGlbUrl =
    asset_3d?.model3DAsset?.glb_url &&
    String(asset_3d.model3DAsset.glb_url).startsWith('/uploads/models3d/')
      ? asset_3d.model3DAsset.glb_url
      : null;
  const showInteractiveGlbViewer = isYamahaPart || Boolean(uploadedGlbUrl);

  // Tasa BCCR mostrada en cabecera del comparador
  const firstPricing =
    (offers[0] && (pricingMap[offers[0].id] || offers[0].pricing_comparison)) ||
    pricingMap.reference ||
    null;

  return (
    <div className="space-y-6">
      {/* Navegación superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/comprador/catalogo"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Explorador OEM
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveWishlist}
            disabled={savedToWishlist}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              savedToWishlist
                ? 'border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#6D28D9]/40'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${savedToWishlist ? 'fill-[#6D28D9]' : ''}`} />
            {savedToWishlist ? 'En Lista de Deseos' : 'Guardar en Deseos'}
          </button>
        </div>
      </div>

      {/* VISTA DIVIDIDA: Izquierda Visor 3D (.glb) o Vista Técnica + Derecha Ficha Técnica UI-14 */}
      <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
        {/* Izquierda: Visor 3D .glb si es Yamaha o tiene .glb subido; vista limpia para otras marcas */}
        {showInteractiveGlbViewer ? (
          <div className="xl:col-span-7 space-y-3">
            <OemAssemblyViewer3D
              title={`${part.motorcycle?.brand || 'Yamaha'} ${part.motorcycle?.model || ''} · ${part.system_name}`}
              selectedMeshNodeId={part.mesh_node_id}
              selectedPart={part}
              model3DAsset={uploadedGlbUrl ? { glb_url: uploadedGlbUrl } : null}
              candidateGlbUrls={isYamahaPart ? DEFAULT_STAR_GLB_CANDIDATES : [uploadedGlbUrl]}
              onSelectNode={(nodeMeta) => setSelected3DNode(nodeMeta)}
            />

            {selected3DNode && (
              <div className="ios-card flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                <span>
                  Malla seleccionada:{' '}
                  <strong className="text-[#09090B]">{selected3DNode.name}</strong> (
                  <span className="font-mono-tech text-[#6D28D9]">
                    {selected3DNode.oemCode}
                  </span>
                  )
                </span>
                <span className="font-mono-tech text-[11px] text-[#52525B]">
                  {selected3DNode.material} · {selected3DNode.torqueNm}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="ios-card-lg p-7 sm:p-9 xl:col-span-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ios-pill bg-[#F5F5F7] text-[#52525B]">
                  <Box className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Digitalización 3D en curso
                </span>
                <span className="font-mono-tech text-xs text-[#52525B]">
                  {part.motorcycle?.brand} {part.motorcycle?.model} ({part.motorcycle?.year})
                </span>
              </div>

              <h2 className="text-xl font-bold text-[#09090B]">
                Ficha Técnica OEM · {part.system_name}
              </h2>
              <p className="text-sm leading-relaxed text-[#52525B]">
                El modelo fotorrealista `.glb` específico para{' '}
                <strong>
                  {part.motorcycle?.brand} {part.motorcycle?.model}
                </strong>{' '}
                está en proceso de digitalización CAD. Todas las especificaciones técnicas, compatibilidad con tu garaje, supersecciones y comparador Multi-Oferta en Costa Rica están disponibles y verificados abajo.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs">
                <div>
                  <span className="text-[#52525B]">Nodo 3D Indexado:</span>
                  <div className="mt-0.5 font-mono-tech font-bold text-[#09090B]">
                    {part.mesh_node_id || 'Pendiente de enlace GLB'}
                  </div>
                </div>
                <div>
                  <span className="text-[#52525B]">Versión / Categoría:</span>
                  <div className="mt-0.5 font-semibold text-[#09090B]">
                    {part.motorcycle?.version || 'Standard'} · {part.motorcycle?.category || 'OEM'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
              <span className="text-xs text-[#52525B]">
                Explora nuestro modelo 3D HD completo de demostración:
              </span>
              <Link to="/comprador/visor-3d" className="ios-btn-secondary py-2 px-4 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" />
                Abrir Estudio 3D Yamaha Full HD
              </Link>
            </div>
          </div>
        )}

        {/* Derecha: Ficha Técnica OEM (UI-14) + Agente 04 */}
        <div className="ios-card-lg p-6 sm:p-7 xl:col-span-5 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                {part.oem_code}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {part.verification_level || 'verificado'}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B]">{part.name}</h1>
            <p className="mt-1 text-xs font-medium text-[#52525B]">
              Sistema: <span className="text-[#18181B]">{part.system_name}</span>
            </p>
          </div>

          {/* Historial / Supersección OEM */}
          <div
            className={`rounded-2xl border p-4 text-xs ${
              substitution?.is_superseded
                ? 'border-[#6D28D9]/30 bg-[#F3E8FF]/55'
                : 'border-[#E5E7EB] bg-[#F5F5F7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#09090B]">Trazabilidad de Código OEM</span>
              <span className="font-mono-tech text-[11px] font-semibold text-[#6D28D9]">
                {substitution?.is_superseded ? 'SUSTITUIDO' : 'VIGENTE'}
              </span>
            </div>
            {substitution?.is_superseded ? (
              <p className="mt-1.5 text-[#18181B]">
                El código original <span className="font-mono-tech font-semibold">{part.oem_code}</span>{' '}
                fue actualizado por el fabricante a la referencia vigente{' '}
                <span className="font-mono-tech font-bold text-[#6D28D9]">
                  {substitution.superseded_by_code}
                </span>
                .
              </p>
            ) : (
              <p className="mt-1.5 text-[#52525B]">
                Referencia OEM activa de fábrica sin sustituciones registradas.
              </p>
            )}
          </div>

          <p className="text-sm leading-relaxed text-[#18181B]">
            {part.description || 'Componente OEM certificado con tolerancias originales de fabricante.'}
          </p>

          {/* Compatibilidad con Garaje */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#09090B]">Compatibilidad del Modelo</span>
              {garageMatch ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  En tu Garaje
                </span>
              ) : (
                <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[#52525B]">
                  Catálogo Maestro
                </span>
              )}
            </div>

            {part.motorcycle && (
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-[#52525B]">Motocicleta:</span>
                  <div className="font-semibold text-[#09090B]">
                    {part.motorcycle.brand} {part.motorcycle.model}
                  </div>
                </div>
                <div>
                  <span className="text-[#52525B]">Año / Cilindraje:</span>
                  <div className="font-mono-tech font-semibold text-[#09090B]">
                    {part.motorcycle.year} · {part.motorcycle.engine_cc}cc
                  </div>
                </div>
                <div>
                  <span className="text-[#52525B]">Nodo 3D:</span>
                  <div className="font-mono-tech text-[#18181B]">{part.mesh_node_id || '—'}</div>
                </div>
                <div>
                  <span className="text-[#52525B]">Ref. Fábrica:</span>
                  <div className="font-mono-tech font-bold text-[#09090B]">
                    {formatUsd(part.reference_usd)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Botón Agente 04: Analista Comparador */}
          <div className="border-t border-[#E5E7EB] pt-4 space-y-3">
            <button
              type="button"
              onClick={handleRunAgent4}
              disabled={agent4Loading}
              className="ios-btn-primary w-full py-2.5 text-xs"
            >
              {agent4Loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Cpu className="h-4 w-4" />
              )}
              {agent4Loading
                ? 'Analizando ofertas...'
                : 'Analista Comparador de Ofertas (Agente 04)'}
            </button>

            {agent4Error && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{agent4Error}</span>
              </div>
            )}

            {agent4Result && (
              <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Agente 04 · Dictamen Comparativo
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#52525B]">
                    {agent4Result.latency_ms ?? 0}ms
                  </span>
                </div>
                <p className="leading-relaxed text-[#18181B]">{agent4Result.summary}</p>
                {Array.isArray(agent4Result.sources_cited) && (
                  <p className="text-[10px] text-[#52525B]">
                    Fuentes: {agent4Result.sources_cited.join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* COMPARADOR MULTI-OFERTA ANCHO COMPLETO (UI-15) */}
      <section className="ios-card-lg p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
              Cálculo Determinista · BCCR + Aduanas CR (UI-15)
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B]">
              Comparador Multi-Oferta: Contacto Directo vs. Logística Integral
            </h2>
            <p className="mt-1 text-xs text-[#52525B]">
              Compara retiro directo en talleres aprobados en Costa Rica frente a importación puerta a puerta con impuestos y entrega local.
            </p>
          </div>

          {firstPricing && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] px-4 py-2.5 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                Tipo de Cambio Venta ({firstPricing.exchange_rate_source || 'BCCR'})
              </div>
              <div className="font-mono-tech text-base font-bold text-[#09090B]">
                ₡{Number(firstPricing.exchange_rate_used).toFixed(2)}
              </div>
            </div>
          )}
        </div>

        {/* Controles interactivos para recalcular POST /integrations/pricing/calculate */}
        <form
          onSubmit={handleRecalculateSubmit}
          className="flex flex-wrap items-end gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              Peso estimado de paquete (kg)
            </label>
            <input
              type="number"
              min={0.2}
              max={100}
              step={0.1}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="ios-input w-40 py-2 font-mono-tech text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              Zona de Entrega en Costa Rica
            </label>
            <select
              value={deliveryZone}
              onChange={(e) => setDeliveryZone(e.target.value)}
              className="ios-input w-56 py-2 text-xs"
            >
              <option value="gam">Gran Área Metropolitana — GAM ($8.00)</option>
              <option value="nacional">Fuera de GAM — Nacional ($14.00)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={recalculating}
            className="ios-btn-secondary py-2 px-4 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Calculando...' : 'Recalcular Logística BCCR'}
          </button>
        </form>

        {/* Tarjetas comparativas de ofertas */}
        {offers.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
              Esta pieza no tiene ofertas locales aprobadas en producción en este momento. Se muestra la simulación oficial de importación integral sobre el precio de referencia OEM.
            </div>

            {pricingMap.reference && (
              <ModalitySideBySideCards
                offer={null}
                pricing={pricingMap.reference}
                part={part}
                onSelectModality={handleSelectOfferToCheckout}
              />
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {offers.map((offer) => {
              const pricing = pricingMap[offer.id] || offer.pricing_comparison;
              const ws = offer.workshop || {};
              return (
                <div key={offer.id} className="ios-card overflow-hidden border-[#E5E7EB]">
                  {/* Cabecera del taller aprobado */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F5F5F7]/75 px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#E5E7EB] text-[#6D28D9]">
                        <Store className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-[#09090B]">
                            {ws.business_name || 'Taller Verificado CR'}
                          </h3>
                          {ws.hacienda_verified && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <ShieldCheck className="h-3 w-3" />
                              Hacienda CR
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52525B]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {ws.canton}, {ws.province}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono-tech">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {Number(ws.rating || 4.8).toFixed(1)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono-tech">
                            <Package className="h-3 w-3" />
                            Stock: {offer.stock_qty}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 font-mono-tech text-xs">
                      <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[#18181B]">
                        Entrega: {offer.delivery_days} día(s)
                      </span>
                      <span className="rounded-full bg-[#F3E8FF] px-3 py-1 font-semibold text-[#6D28D9]">
                        Garantía: {offer.warranty_days} días
                      </span>
                    </div>
                  </div>

                  {/* Comparación lado a lado Modalidad A vs Modalidad B */}
                  <div className="p-5">
                    <ModalitySideBySideCards
                      offer={offer}
                      pricing={pricing}
                      part={part}
                      onSelectModality={handleSelectOfferToCheckout}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ModalitySideBySideCards({ offer, pricing, part, onSelectModality }) {
  if (!pricing) return null;
  const modA = pricing.modality_a;
  const modB = pricing.modality_b;
  const breakdown = modB?.customs_breakdown || {};

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Modalidad A: Contacto Directo */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="ios-pill bg-[#F5F5F7] text-[#09090B]">
              <Store className="h-3.5 w-3.5 text-[#6D28D9]" />
              Modalidad A · Contacto Directo
            </span>
            <span className="text-[11px] font-semibold text-emerald-700">
              {offer ? 'Retiro / Taller CR' : 'Precio Base OEM'}
            </span>
          </div>

          <div className="mt-4 space-y-2 border-y border-[#E5E7EB] py-3 font-mono-tech text-xs">
            <div className="flex justify-between">
              <span className="text-[#52525B]">Precio base OEM:</span>
              <span className="font-semibold text-[#09090B]">{formatUsd(modA.part_price_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Flete aéreo internacional:</span>
              <span>{formatUsd(modA.freight_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Tributos y desaduanaje CR:</span>
              <span>{formatUsd(modA.customs_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Envío puerta a puerta:</span>
              <span>{formatUsd(modA.delivery_usd)}</span>
            </div>
          </div>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Total Contacto Directo:</span>
            <div className="text-right font-mono-tech">
              <div className="text-xl font-bold text-[#09090B]">{formatCrc(modA.total_crc)}</div>
              <div className="text-xs text-[#52525B]">{formatUsd(modA.total_usd)} USD</div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onSelectModality({
              offer,
              selectedModality: 'contacto_directo',
              pricingBreakdown: pricing,
            })
          }
          className="ios-btn-secondary mt-5 w-full text-xs"
        >
          Seleccionar Contacto Directo ({part?.oem_code})
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Modalidad B: Logística Integral Puerta a Puerta */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#6D28D9]/30 bg-[#F3E8FF]/25 p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="ios-pill bg-[#6D28D9] text-white">
              <Truck className="h-3.5 w-3.5" />
              Modalidad B · Logística Integral
            </span>
            <span className="text-[11px] font-semibold text-[#6D28D9]">Puerta a Puerta CR</span>
          </div>

          <div className="mt-4 space-y-2 border-y border-[#E5E7EB] py-3 font-mono-tech text-xs">
            <div className="flex justify-between">
              <span className="text-[#52525B]">Precio base OEM:</span>
              <span className="font-semibold text-[#09090B]">{formatUsd(modB.part_price_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">Flete aéreo ({pricing.weight_kg} kg):</span>
              <span className="font-semibold text-[#09090B]">{formatUsd(modB.freight_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">
                Tributos CR (Arancel {Math.round((breakdown.duty_rate || 0.1) * 100)}% + IVA 13% + Desaduanaje):
              </span>
              <span className="font-semibold text-[#09090B]">{formatUsd(modB.customs_usd)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-[#52525B] pl-3">
              <span>
                CIF {formatUsd(breakdown.cif_usd)} · Arancel {formatUsd(breakdown.estimated_duty_usd)} · IVA{' '}
                {formatUsd(breakdown.iva_cr_usd)}
              </span>
              <span>Fee {formatUsd(breakdown.clearance_fee_usd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">
                Entrega local ({modB.delivery_zone === 'nacional' ? 'Nacional' : 'GAM'}):
              </span>
              <span className="font-semibold text-[#09090B]">{formatUsd(modB.delivery_usd)}</span>
            </div>
          </div>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-xs font-semibold text-[#52525B]">Total Llave en Mano:</span>
            <div className="text-right font-mono-tech">
              <div className="text-xl font-bold text-[#6D28D9]">{formatCrc(modB.total_crc)}</div>
              <div className="text-xs text-[#52525B]">{formatUsd(modB.total_usd)} USD</div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onSelectModality({
              offer,
              selectedModality: 'logistica_integral',
              pricingBreakdown: pricing,
            })
          }
          className="ios-btn-primary mt-5 w-full text-xs"
        >
          Seleccionar Oferta y Continuar
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default OemPartDetailComparatorPage;
