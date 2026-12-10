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
  ZoomIn,
  Youtube,
  Smartphone,
  ExternalLink,
  Wrench,
  ShoppingCart,
  FileQuestion,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
} from '../../components/OemAssemblyViewer3D';
import { catalogController } from '../../controllers/catalogController.js';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';
import { YouTubeTutorialsModal } from '../../components/YouTubeTutorialsModal';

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

function formatMotoTitle(moto, fallbackId) {
  const brand = String(moto?.brand || '').trim();
  const model = String(moto?.model || '').trim();
  const year = moto?.year ? String(moto.year).trim() : '';
  const cc = moto?.engine_cc ? `${moto.engine_cc}cc` : '';
  const namePart = [brand, model, year].filter(Boolean).join(' ');
  if (!namePart && !cc) {
    return fallbackId ? `Motocicleta #${fallbackId}` : 'Motocicleta MX/Enduro';
  }
  return [namePart, cc].filter(Boolean).join(' · ');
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
  const [activeTab, setActiveTab] = useState('visor');
  const [offersPage, setOffersPage] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [tutorialsOpen, setTutorialsOpen] = useState(false);

  // Parámetros dinámicos para POST /integrations/pricing/calculate
  const [weightKg, setWeightKg] = useState(1.5);
  const [deliveryZone, setDeliveryZone] = useState('gam');
  const [pricingMap, setPricingMap] = useState({});
  const [recalculating, setRecalculating] = useState(false);

  // Análisis Mejor Opción CR + Compatibilidad y Montaje
  const [agent4Loading, setAgent4Loading] = useState(false);
  const [agent4Error, setAgent4Error] = useState('');
  const [agent4Result, setAgent4Result] = useState(null);
  const [bestOptionModalOpen, setBestOptionModalOpen] = useState(false);
  const [compatLoading, setCompatLoading] = useState(false);
  const [compatModalOpen, setCompatModalOpen] = useState(false);
  const [compatReport, setCompatReport] = useState(null);
  const [eqWishlistSaved, setEqWishlistSaved] = useState({});
  const [eqWishlistSavingId, setEqWishlistSavingId] = useState(null);

  const recalculateOffersPricing = async (partData, offersList, nextWeight, nextZone) => {
    setRecalculating(true);
    try {
      if (offersList.length > 0) {
        const results = await Promise.all(
          offersList.map(async (offer) => {
            const breakdown = await catalogController.calculatePricingEstimate({
              part_price_usd: Number(offer.price_usd),
              local_workshop_price_crc: offer.price_crc ? Number(offer.price_crc) : undefined,
              weight_kg: Number(nextWeight) || 1.5,
              delivery_zone: nextZone,
            });
            return [offer.id, breakdown];
          })
        );
        setPricingMap(Object.fromEntries(results));
      } else if (partData?.reference_usd) {
        const breakdown = await catalogController.calculatePricingEstimate({
          part_price_usd: Number(partData.reference_usd),
          weight_kg: Number(nextWeight) || 1.5,
          delivery_zone: nextZone,
        });
        setPricingMap({ reference: breakdown });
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
        const workspace = await catalogController.loadPartDetailWorkspace(id, {
          relatedLimit: 40,
        });

        if (!active) return;

        const payload = workspace.detail;
        setDetail(payload);
        setGarage(Array.isArray(workspace.garage) ? workspace.garage : []);
        setAllParts(Array.isArray(workspace.relatedParts) ? workspace.relatedParts : []);
        const wishItems = Array.isArray(workspace.wishlist) ? workspace.wishlist : [];
        setSavedToWishlist(wishItems.some((w) => Number(w.oem_part_id) === Number(id)));

        const offers = payload?.offers_summary?.all_offers_sorted || [];
        await recalculateOffersPricing(payload?.part, offers, weightKg, deliveryZone);
      } catch (err) {
        if (!active) return;
        const apiErr = catalogController.extractError(err);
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

  const handleAnalyzeBestOption = async () => {
    if (!detail?.part) return;
    setAgent4Loading(true);
    setAgent4Error('');

    try {
      const allOffers = Array.isArray(detail.offers_summary?.all_offers_sorted)
        ? detail.offers_summary.all_offers_sorted
        : [];

      const ranked = [...allOffers].sort((a, b) => {
        const aStock = Number(a.stock_qty || 0) > 0 ? 1 : 0;
        const bStock = Number(b.stock_qty || 0) > 0 ? 1 : 0;
        if (aStock !== bStock) return bStock - aStock;

        const aTotalUsd = Number(pricingMap[a.id]?.modality_a?.total_usd ?? a.price_usd ?? 999999);
        const bTotalUsd = Number(pricingMap[b.id]?.modality_a?.total_usd ?? b.price_usd ?? 999999);
        if (Math.abs(aTotalUsd - bTotalUsd) > 1) return aTotalUsd - bTotalUsd;

        const aDays = Number(a.delivery_days ?? 99);
        const bDays = Number(b.delivery_days ?? 99);
        if (aDays !== bDays) return aDays - bDays;

        return Number(b.warranty_days ?? 0) - Number(a.warranty_days ?? 0);
      });

      const bestOffer = ranked[0] || null;
      const bestPricing = bestOffer
        ? pricingMap[bestOffer.id] || bestOffer.pricing_comparison || null
        : pricingMap.reference || null;

      let externalNote = null;
      try {
        const adv = await catalogController.consultPartPriceAndSpecAdvisor({
          part_id: detail.part.id,
        });
        externalNote = adv?.summary || null;
      } catch {
        // El análisis real local de ofertas continúa garantizado aunque el endpoint adicional no responda
      }

      const summary = bestOffer
        ? `Mejor opción CR: ${bestOffer.workshop?.business_name || 'Taller verificado'} por ${formatUsd(
            bestOffer.price_usd
          )} (${formatCrc(bestOffer.price_crc)}) · entrega en ${bestOffer.delivery_days}d · garantía de ${
            bestOffer.warranty_days
          }d · ${bestOffer.stock_qty} u. disponibles.`
        : `No hay inventario local publicado aún para ${detail.part.oem_code}. Importación integral estimada desde ${formatUsd(
            detail.part.reference_usd
          )} o puedes solicitar cotización directa a talleres en CR.`;

      setAgent4Result({
        bestOffer,
        bestPricing,
        rankedOffers: ranked,
        summary,
        externalNote,
      });
      setBestOptionModalOpen(true);
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setAgent4Error(apiErr.message || 'No se pudo analizar la mejor opción disponible.');
    } finally {
      setAgent4Loading(false);
    }
  };

  const resolveMountingSpecs = (targetPart, nodeMeta) => {
    const sys = `${targetPart?.system_name || ''} ${targetPart?.name || ''}`.toLowerCase();
    if (nodeMeta?.torqueNm) {
      return {
        torque: nodeMeta.torqueNm,
        material: nodeMeta.material || 'Aleación OEM de fábrica',
        steps: 'Limpiar roscas, aplicar torque cruzado en 2 pasos con torquímetro calibrado y revisar holgura final.',
      };
    }
    if (/freno|disco|pastilla|c[áa]liper/.test(sys)) {
      return {
        torque: 'Pernos disco 12-14 Nm (fijador medio) · Cáliper 28 Nm',
        material: 'Acero inoxidable templado / Aluminio forjado',
        steps: 'Desengrasar pista de frenado con limpia-frenos, usar fijador de roscas azul en disco y purgar circuito DOT4.',
      };
    }
    if (/horquilla|suspensi[oó]n|amortiguador|monoshock/.test(sys)) {
      return {
        torque: 'Tija superior 22 Nm · Tija inferior 17 Nm · Bieleta 59 Nm',
        material: 'Aluminio anodizado / Acero cromo-silicio',
        steps: 'Respetar estrictamente el par de tija inferior para evitar deformar las barras y purgar aire en horquilla.',
      };
    }
    if (/culata|v[áa]lvula|pist[oó]n|cilindro|cigue|cigüe/.test(sys)) {
      return {
        torque: 'Tuercas de culata 38-45 Nm + secuencia en X · Bujía 13 Nm',
        material: 'Aluminio tratado Nikasil / Titanio / Acero forjado',
        steps: 'Lubricar falda y pernos con aceite limpio de motor, respetar marcas TDC de distribución y medir luz de válvulas.',
      };
    }
    if (/o-?ring|ret[eé]n|empaque|sello|junta/.test(sys)) {
      return {
        torque: 'Tapas de cárter M6: 10 Nm · Asiento uniforme sin pellizcar labio',
        material: 'Elastómero Viton / NBR alta temperatura',
        steps: 'Limpiar ranura de asiento, lubricar ligeramente el O-ring o retén con aceite limpio/grasa de montaje antes de cerrar.',
      };
    }
    return {
      torque: 'Especificación estándar OEM M6: 10 Nm · M8: 22-28 Nm',
      material: 'Componente OEM con tolerancias de fabricante',
      steps: 'Comparar pieza retirada contra la referencia OEM y verificar empaques y pasadores antes del ajuste definitivo.',
    };
  };

  const handleCheckCompatibility = async () => {
    if (!detail?.part) return;
    setCompatLoading(true);
    try {
      let currentGarage = garage;
      try {
        const freshGarage = await catalogController.listGarageVehicles();
        if (Array.isArray(freshGarage)) {
          currentGarage = freshGarage;
          setGarage(freshGarage);
        }
      } catch {
        // Utiliza el garaje ya cargado en memoria si falla actualización
      }

      const targetPart = detail.part;
      let targetMoto = targetPart.motorcycle || {};

      if ((!targetMoto.brand || !targetMoto.model || !targetMoto.year) && targetPart.motorcycle_id) {
        try {
          const vehiclesPayload = await catalogController.listCatalogVehicles({ limit: 500 });
          const vehiclesList = Array.isArray(vehiclesPayload?.items)
            ? vehiclesPayload.items
            : Array.isArray(vehiclesPayload)
              ? vehiclesPayload
              : [];
          const foundMoto = vehiclesList.find(
            (v) => Number(v.id) === Number(targetPart.motorcycle_id)
          );
          if (foundMoto) {
            targetMoto = { ...foundMoto, ...targetMoto };
          }
        } catch {
          // Mantiene targetMoto base si falla consulta auxiliar de catálogo vehicular
        }
      }

      const evaluatedGarage = currentGarage.map((entry) => {
        const m = entry.motorcycle || {};
        const sameId = Number(entry.motorcycle_id) === Number(targetPart.motorcycle_id);
        const sameBrandModel =
          Boolean(m.brand && targetMoto.brand) &&
          String(m.brand || '').toLowerCase() === String(targetMoto.brand || '').toLowerCase() &&
          String(m.model || '').toLowerCase() === String(targetMoto.model || '').toLowerCase();
        const sameYear =
          Boolean(m.year && targetMoto.year) && Number(m.year) === Number(targetMoto.year);
        const sameCc =
          !m.engine_cc || !targetMoto.engine_cc
            ? true
            : Number(m.engine_cc) === Number(targetMoto.engine_cc);
        const exactMatch = sameId || (sameBrandModel && sameYear && sameCc);
        return {
          ...entry,
          motoLabel: formatMotoTitle(m, entry.motorcycle_id),
          exactMatch,
          partialFamilyMatch: !exactMatch && sameBrandModel,
        };
      });

      const hasExactMatch = evaluatedGarage.some((e) => e.exactMatch);
      const hasPartialMatch = evaluatedGarage.some((e) => e.partialFamilyMatch);

      const userMotoIds = [
        ...new Set(
          currentGarage
            .map((g) => Number(g.motorcycle_id))
            .filter((mId) => Number.isFinite(mId) && mId > 0)
        ),
      ];
      const targetSystemLower = String(targetPart.system_name || '').toLowerCase();
      const keywords = String(targetPart.name || '')
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3);

      let remotePool = [];
      try {
        if (userMotoIds.length > 0) {
          const queries = await Promise.allSettled(
            userMotoIds.slice(0, 4).map((motoId) =>
              catalogController.searchCatalogParts({ motorcycle_id: motoId, limit: 25 })
            )
          );
          for (const res of queries) {
            if (res.status === 'fulfilled' && Array.isArray(res.value?.items)) {
              remotePool.push(...res.value.items);
            }
          }
        } else if (targetPart.system_name) {
          const sysRes = await catalogController.searchCatalogParts({
            system_name: targetPart.system_name,
            limit: 16,
          });
          if (Array.isArray(sysRes?.items)) {
            remotePool.push(...sysRes.items);
          }
        }
      } catch {
        // Respaldo sobre listado local en memoria
      }

      const combinedMap = new Map();
      for (const candidate of [...remotePool, ...(allParts || [])]) {
        if (!candidate?.id || Number(candidate.id) === Number(targetPart.id)) continue;
        if (!combinedMap.has(candidate.id)) {
          combinedMap.set(candidate.id, candidate);
        }
      }

      const userMotoSet = new Set(userMotoIds);
      const scoredCandidates = [...combinedMap.values()]
        .map((candidate) => {
          const candSystem = String(candidate.system_name || '').toLowerCase();
          const candName = String(candidate.name || '').toLowerCase();
          let score = 0;
          if (userMotoSet.size === 0 || userMotoSet.has(Number(candidate.motorcycle_id))) {
            score += 4;
          }
          if (targetSystemLower && candSystem === targetSystemLower) {
            score += 4;
          } else if (
            targetSystemLower &&
            candSystem &&
            (candSystem.includes(targetSystemLower.split(' ')[0]) ||
              targetSystemLower.includes(candSystem.split(' ')[0]))
          ) {
            score += 2;
          }
          if (keywords.some((kw) => candName.includes(kw))) {
            score += 3;
          }
          if (
            targetPart.superseded_by_code &&
            String(candidate.oem_code || '').toUpperCase() ===
              String(targetPart.superseded_by_code).toUpperCase()
          ) {
            score += 10;
          }
          if (Number(candidate.approved_offers_count || 0) > 0) {
            score += 1;
          }
          return { candidate, score };
        })
        .filter(({ candidate, score }) =>
          userMotoSet.size > 0
            ? userMotoSet.has(Number(candidate.motorcycle_id)) && score >= 4
            : score >= 2
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map(({ candidate }) => candidate);

      const mounting = resolveMountingSpecs(targetPart, selected3DNode);

      setCompatReport({
        part: targetPart,
        targetMoto,
        targetMotoLabel: formatMotoTitle(targetMoto, targetPart.motorcycle_id),
        evaluatedGarage,
        hasExactMatch,
        hasPartialMatch,
        equivalentParts: scoredCandidates,
        mounting,
      });
      setCompatModalOpen(true);
    } finally {
      setCompatLoading(false);
    }
  };

  const handleSaveEquivalentToWishlist = async (eqPartId) => {
    setEqWishlistSavingId(eqPartId);
    try {
      await catalogController.savePartToWishlist(eqPartId, { notifyLocalStock: true });
      setEqWishlistSaved((prev) => ({ ...prev, [eqPartId]: true }));
    } catch {
      // Silencioso si requiere autenticación previa o ya existe
    } finally {
      setEqWishlistSavingId(null);
    }
  };

  const handleSaveWishlist = async () => {
    if (!detail?.part?.id) return;
    try {
      await catalogController.savePartToWishlist(detail.part.id, {
        notifyLocalStock: true,
      });
      setSavedToWishlist(true);
    } catch (err) {
      const apiErr = catalogController.extractError(err);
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
      <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex-1 min-h-0 apple-scroll space-y-6 pr-1">
          <div className="ios-card-lg h-[480px] animate-pulse p-8" />
          <div className="ios-card-lg h-72 animate-pulse p-8" />
        </div>
      </div>
    );
  }

  if (errorMsg || !detail?.part) {
    return (
      <div className="flex h-full flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex-1 min-h-0 apple-scroll pr-1">
          <div className="mx-auto flex min-h-full max-w-xl items-center justify-center py-6">
            <div className="ios-card-lg w-full p-8 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-red-600" />
              <h1 className="mt-4 text-xl font-bold text-[#09090B]">Pieza OEM no disponible</h1>
              <p className="mt-2 text-sm text-[#52525B]">{errorMsg || 'Pieza no encontrada.'}</p>
              <Link to="/comprador/catalogo" className="ios-btn-primary mt-6">
                Volver al Catálogo OEM
              </Link>
            </div>
          </div>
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

  const {
    pageItems: pagedOffers,
    currentPage: safeOfferPage,
    totalPages: totalOfferPages,
    totalItems: totalOfferItems,
  } = paginateItems(offers, offersPage, 1);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Navegación + Pestañas Segmentadas Compactas */}
      <div className="ios-card flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/comprador/catalogo"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-xs font-semibold text-[#18181B] hover:border-[#6D28D9]/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Catálogo
          </Link>
          <span className="ios-pill shrink-0 bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
            {part.oem_code}
          </span>
          <h1 className="truncate text-sm font-bold text-[#09090B]">{part.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <IosSegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'visor', label: 'Visor 3D y Ficha OEM' },
              { id: 'comparador', label: `Comparador CR (${offers.length || 1})` },
            ]}
          />

          <button
            type="button"
            onClick={handleSaveWishlist}
            disabled={savedToWishlist}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              savedToWishlist
                ? 'border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#6D28D9]/40'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${savedToWishlist ? 'fill-[#6D28D9]' : ''}`} />
            {savedToWishlist ? 'Guardada' : 'Deseos'}
          </button>
        </div>
      </div>

      {/* Área Principal Sin Scroll */}
      {activeTab === 'visor' ? (
        <div className="grid flex-1 min-h-0 gap-3 xl:grid-cols-12 overflow-hidden">
          {/* Visor 3D interactivo .glb para Yamaha o Vista Técnica Limpia para otras marcas */}
          {showInteractiveGlbViewer ? (
            <div className="xl:col-span-7 flex h-full min-h-0 flex-col">
              <OemAssemblyViewer3D
                title={`${part.motorcycle?.brand || 'Yamaha'} ${part.motorcycle?.model || ''} · ${part.system_name}`}
                selectedMeshNodeId={part.mesh_node_id}
                selectedPart={part}
                model3DAsset={uploadedGlbUrl ? { glb_url: uploadedGlbUrl } : null}
                candidateGlbUrls={isYamahaPart ? DEFAULT_STAR_GLB_CANDIDATES : [uploadedGlbUrl]}
                hideSideInspector={true}
                onSelectNode={(nodeMeta) => setSelected3DNode(nodeMeta)}
                viewportHeightClass="flex-1 min-h-0"
                className="flex-1 min-h-0 h-full"
              />
              {selected3DNode && (
                <div className="mt-1.5 flex shrink-0 items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px]">
                  <span className="truncate font-semibold text-[#09090B]">
                    Malla: {selected3DNode.name} ({selected3DNode.oemCode})
                  </span>
                  <span className="shrink-0 font-mono-tech text-[#6D28D9]">
                    {selected3DNode.material} · {selected3DNode.torqueNm}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="ios-card-lg xl:col-span-7 flex h-full min-h-0 flex-col justify-between p-6">
              <div className="space-y-3">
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
                <PartImage
                  isMotorcycle
                  src={part.motorcycle?.image_url}
                  brand={part.motorcycle?.brand}
                  model={part.motorcycle?.model}
                  fit="cover"
                  className="aspect-[4/3] w-full max-h-72 overflow-hidden rounded-2xl border border-[#E5E7EB]"
                />
                <p className="text-xs leading-relaxed text-[#52525B]">
                  El modelo 3D interactivo para{' '}
                  <strong>
                    {part.motorcycle?.brand} {part.motorcycle?.model}
                  </strong>{' '}
                  está en proceso de preparación. Todas las especificaciones OEM, compatibilidad y comparador de ofertas en Costa Rica están disponibles.
                </p>

                <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs">
                  <div>
                    <span className="text-[#52525B]">Referencia 3D:</span>
                    <div className="mt-0.5 font-mono-tech font-bold text-[#09090B]">
                      {part.mesh_node_id || 'Próximamente en estudio 3D'}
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                <span className="text-xs text-[#52525B]">
                  Explora nuestro modelo 3D HD completo de demostración:
                </span>
                <Link to="/comprador/visor-3d" className="ios-btn-secondary py-1.5 px-3 text-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Abrir Estudio 3D Yamaha Full HD
                </Link>
              </div>
            </div>
          )}

          {/* Derecha: Galería de Estudio + Ficha Técnica OEM */}
          <div className="ios-card-lg xl:col-span-5 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
            <div className="space-y-3 apple-scroll pb-6 pr-1 flex-1 min-h-0">
              <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB]">
                <PartImage
                  src={part.image_url}
                  brand={part.motorcycle?.brand}
                  systemName={part.system_name}
                  partName={part.name}
                  alt={part.name}
                  fit="cover"
                  className="aspect-[4/3] w-full max-h-72 overflow-hidden rounded-2xl border-b-0"
                />
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#09090B] shadow-sm backdrop-blur-md transition hover:border-[#6D28D9]/45 hover:text-[#6D28D9]"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Vista ampliada
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tech text-xs font-semibold text-[#52525B]">
                  Sistema: <span className="text-[#09090B]">{part.system_name}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  {part.verification_level || 'verificado'}
                </span>
              </div>

              <div
                className={`rounded-xl border p-3 text-xs ${
                  substitution?.is_superseded
                    ? 'border-[#6D28D9]/30 bg-[#F3E8FF]/55'
                    : 'border-[#E5E7EB] bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#09090B]">Trazabilidad de Código OEM</span>
                  <span className="font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                    {substitution?.is_superseded ? 'SUSTITUIDO' : 'VIGENTE'}
                  </span>
                </div>
                {substitution?.is_superseded ? (
                  <p className="mt-1 text-[#18181B]">
                    El código <span className="font-mono-tech font-semibold">{part.oem_code}</span>{' '}
                    fue actualizado a{' '}
                    <span className="font-mono-tech font-bold text-[#6D28D9]">
                      {substitution.superseded_by_code}
                    </span>
                    .
                  </p>
                ) : (
                  <p className="mt-1 text-[#52525B]">
                    Referencia OEM activa de fábrica sin sustituciones registradas.
                  </p>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[#18181B]">
                {part.description || 'Componente OEM certificado con tolerancias originales de fabricante.'}
              </p>

              <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#09090B]">Compatibilidad del Modelo</span>
                  {garageMatch ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      En tu Garaje
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] text-[#52525B]">
                      Catálogo Maestro
                    </span>
                  )}
                </div>

                {part.motorcycle && (
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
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
                      <span className="text-[#52525B]">Componente 3D:</span>
                      <div className="font-mono-tech text-[#18181B]">
                        {selected3DNode?.name || part.system_name || 'Visualización OEM'}
                      </div>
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

              {agent4Error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>{agent4Error}</span>
                </div>
              )}

              {agent4Result && (
                <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Recomendación Comercial APEX
                    </span>
                    <span className="font-mono-tech text-[10px] text-[#52525B]">
                      {agent4Result.latency_ms ?? 0}ms
                    </span>
                  </div>
                  <p className="leading-relaxed text-[#18181B]">{agent4Result.summary}</p>
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
              <div className="grid shrink-0 grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleAnalyzeBestOption}
                  disabled={agent4Loading}
                  className="ios-btn-secondary py-2 text-xs"
                >
                  {agent4Loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
                  )}
                  Analizar mejor opción en CR
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('comparador')}
                  className="ios-btn-primary py-2 text-xs"
                >
                  Comparar Ofertas ({offers.length || 1})
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleCheckCompatibility}
                disabled={compatLoading}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 py-2 text-xs font-semibold text-[#6D28D9] transition hover:bg-[#F3E8FF]"
              >
                {compatLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wrench className="h-3.5 w-3.5" />
                )}
                Consultar compatibilidad y montaje
              </button>

              <div className="grid shrink-0 grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTutorialsOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#09090B] transition hover:border-[#6D28D9]/45"
                >
                  <Youtube className="h-3.5 w-3.5 text-red-600 shrink-0" />
                  <span className="truncate">Ver Tutoriales de Montaje</span>
                </button>
                <a
                  href={`https://wa.me/50680002739?text=${encodeURIComponent(
                    `Hola APEX OEM CR, consulta por ${part.name} (${part.oem_code}) para ${part.motorcycle?.brand || ''} ${part.motorcycle?.model || ''}`.trim()
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Hablar por WhatsApp</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TAB COMPARADOR MULTI-OFERTA ANCHO COMPLETO */
        <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#09090B]">
                Comparador Multi-Oferta: Contacto Directo vs. Logística Integral
              </h2>
              <p className="text-[11px] text-[#52525B]">
                Tipo de cambio oficial BCCR e impuestos de importación vigentes en Costa Rica
              </p>
            </div>

            <form onSubmit={handleRecalculateSubmit} className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={0.2}
                max={100}
                step={0.1}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                aria-label="Peso estimado kg"
                className="ios-input w-20 py-1.5 font-mono-tech text-xs"
              />
              <span className="text-xs text-[#52525B]">kg</span>
              <select
                value={deliveryZone}
                onChange={(e) => setDeliveryZone(e.target.value)}
                aria-label="Zona de entrega"
                className="ios-input w-44 py-1.5 text-xs"
              >
                <option value="gam">GAM ($8.00)</option>
                <option value="nacional">Nacional ($14.00)</option>
              </select>
              <button
                type="submit"
                disabled={recalculating}
                className="ios-btn-secondary py-1.5 px-3 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${recalculating ? 'animate-spin' : ''}`} />
                Recalcular
              </button>
              {firstPricing && (
                <span className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 font-mono-tech text-xs font-bold text-[#09090B]">
                  TC: ₡{Number(firstPricing.exchange_rate_used).toFixed(2)}
                </span>
              )}
            </form>
          </div>

          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2 overflow-hidden">
            {offers.length === 0 ? (
              <div className="flex flex-1 min-h-0 flex-col justify-between gap-2 overflow-hidden">
                <div className="shrink-0 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                  Sin ofertas locales en este momento. Se muestra la estimación oficial de importación integral sobre el precio base OEM.
                </div>
                {pricingMap.reference && (
                  <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                    <ModalitySideBySideCards
                      offer={null}
                      pricing={pricingMap.reference}
                      part={part}
                      onSelectModality={handleSelectOfferToCheckout}
                    />
                  </div>
                )}
              </div>
            ) : (
              <>
                {pagedOffers.map((offer) => {
                  const pricing = pricingMap[offer.id] || offer.pricing_comparison;
                  const ws = offer.workshop || {};
                  return (
                    <div
                      key={offer.id}
                      className="ios-card flex flex-1 min-h-0 flex-col overflow-hidden border-[#E5E7EB]"
                    >
                      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F5F5F7]/75 px-4 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6D28D9]">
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
                            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#52525B]">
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

                        <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                          <span className="rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[#18181B]">
                            Entrega: {offer.delivery_days}d
                          </span>
                          <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-semibold text-[#6D28D9]">
                            Garantía: {offer.warranty_days}d
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto p-3">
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

                <IosPagination
                  currentPage={safeOfferPage}
                  totalPages={totalOfferPages}
                  totalItems={totalOfferItems}
                  itemLabel="ofertas aprobadas"
                  onPageChange={setOffersPage}
                />
              </>
            )}
          </div>
        </section>
      )}
      <IosModal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={part.name}
        subtitle={`${part.motorcycle?.brand || ''} ${part.motorcycle?.model || ''} · Código OEM ${part.oem_code}`}
        maxWidth="max-w-2xl"
      >
        <PartImage
          src={part.image_url}
          brand={part.motorcycle?.brand}
          systemName={part.system_name}
          partName={part.name}
          alt={part.name}
          fit="cover"
          className="h-80 w-full overflow-hidden rounded-2xl border border-[#E5E7EB]"
        />
      </IosModal>

      <YouTubeTutorialsModal
        open={tutorialsOpen}
        onClose={() => setTutorialsOpen(false)}
        query={`${part.oem_code || ''} ${part.name || ''} ${part.motorcycle?.brand || ''} ${part.motorcycle?.model || ''}`.trim()}
        subtitle={`${part.motorcycle?.brand || ''} ${part.motorcycle?.model || ''} · ${part.name} (${part.oem_code})`}
      />

      {/* Modal: Mejor Opción Recomendada en Costa Rica */}
      <IosModal
        open={bestOptionModalOpen}
        onClose={() => setBestOptionModalOpen(false)}
        title="Análisis de Mejor Opción en Costa Rica"
        subtitle={`${part.oem_code} · ${part.name}`}
        maxWidth="max-w-xl"
      >
        {agent4Result && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-4 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-[#6D28D9]">
                <Sparkles className="h-4 w-4" />
                Resumen Comparativo en Tiempo Real
              </div>
              <p className="leading-relaxed text-[#09090B]">{agent4Result.summary}</p>
              {agent4Result.externalNote && (
                <p className="border-t border-[#DDD6FE] pt-2 text-[11px] text-[#52525B]">
                  {agent4Result.externalNote}
                </p>
              )}
            </div>

            {agent4Result.bestOffer ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#09090B]">
                      {agent4Result.bestOffer.workshop?.business_name || 'Taller Verificado CR'}
                    </div>
                    <div className="text-[11px] text-[#52525B]">
                      {agent4Result.bestOffer.workshop?.canton}, {agent4Result.bestOffer.workshop?.province}
                    </div>
                  </div>
                  <div className="text-right font-mono-tech">
                    <div className="text-base font-bold text-[#6D28D9]">
                      {formatCrc(agent4Result.bestOffer.price_crc)}
                    </div>
                    <div className="text-[11px] text-[#52525B]">
                      {formatUsd(agent4Result.bestOffer.price_usd)} USD
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 font-mono-tech text-[11px]">
                  <div>
                    <span className="text-[10px] text-[#52525B]">Stock</span>
                    <div className="font-bold text-[#09090B]">{agent4Result.bestOffer.stock_qty} u.</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#52525B]">Entrega</span>
                    <div className="font-bold text-[#09090B]">{agent4Result.bestOffer.delivery_days}d</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#52525B]">Garantía</span>
                    <div className="font-bold text-[#09090B]">{agent4Result.bestOffer.warranty_days}d</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBestOptionModalOpen(false);
                      handleSelectOfferToCheckout({
                        offer: agent4Result.bestOffer,
                        selectedModality: 'contacto_directo',
                        pricingBreakdown: agent4Result.bestPricing,
                      });
                    }}
                    className="ios-btn-primary flex-1 py-2 text-xs"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Agregar al Carrito y Comprar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBestOptionModalOpen(false);
                      navigate(
                        `/comprador/solicitudes?new_request=1&motorcycle_id=${part.motorcycle_id}&part_name=${encodeURIComponent(
                          part.name
                        )}&oem_code=${encodeURIComponent(part.oem_code)}`
                      );
                    }}
                    className="ios-btn-secondary py-2 px-3 text-xs"
                  >
                    <FileQuestion className="h-3.5 w-3.5" />
                    Solicitar Cotización
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBestOptionModalOpen(false);
                    navigate(
                      `/comprador/solicitudes?new_request=1&motorcycle_id=${part.motorcycle_id}&part_name=${encodeURIComponent(
                        part.name
                      )}&oem_code=${encodeURIComponent(part.oem_code)}`
                    );
                  }}
                  className="ios-btn-primary flex-1 py-2 text-xs"
                >
                  <FileQuestion className="h-3.5 w-3.5" />
                  Solicitar Cotización a Talleres en CR
                </button>
                {agent4Result.bestPricing && (
                  <button
                    type="button"
                    onClick={() => {
                      setBestOptionModalOpen(false);
                      handleSelectOfferToCheckout({
                        offer: null,
                        selectedModality: 'logistica_integral',
                        pricingBreakdown: agent4Result.bestPricing,
                      });
                    }}
                    className="ios-btn-secondary py-2 px-3 text-xs"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Agregar al Carrito (Importación)
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </IosModal>

      {/* Modal: Compatibilidad con Garaje y Montaje / Torque */}
      <IosModal
        open={compatModalOpen}
        onClose={() => setCompatModalOpen(false)}
        title="Compatibilidad en tu Garaje y Montaje OEM"
        subtitle={`${part.oem_code} · ${part.name}`}
        maxWidth="max-w-2xl"
      >
        {compatReport && (
          <div className="space-y-4 text-xs">
            <div
              className={`rounded-2xl border p-3.5 ${
                compatReport.hasExactMatch
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : compatReport.hasPartialMatch
                    ? 'border-amber-200 bg-amber-50 text-amber-950'
                    : compatReport.evaluatedGarage.length === 0
                      ? 'border-zinc-200 bg-[#F5F5F7] text-[#09090B]'
                      : 'border-rose-200 bg-rose-50 text-rose-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {compatReport.hasExactMatch ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      compatReport.hasPartialMatch
                        ? 'text-amber-600'
                        : compatReport.evaluatedGarage.length === 0
                          ? 'text-[#6D28D9]'
                          : 'text-rose-600'
                    }`}
                  />
                )}
                <div className="space-y-1">
                  <div className="font-bold">
                    {compatReport.hasExactMatch
                      ? 'Compatible Exacto con tu Garaje'
                      : compatReport.hasPartialMatch
                        ? 'Verificar Año o Submodelo'
                        : compatReport.evaluatedGarage.length === 0
                          ? 'Sin Motocicletas Registradas en Garaje'
                          : 'No Compatible con las Motos de tu Garaje'}
                  </div>
                  <p className="leading-relaxed">
                    {compatReport.hasExactMatch
                      ? `Pieza original verificada exactamente para ${compatReport.targetMotoLabel}.`
                      : compatReport.evaluatedGarage.length === 0
                        ? `Referencia OEM diseñada para ${compatReport.targetMotoLabel}. Registra tu motocicleta en Mi Garaje para validación automática.`
                        : `Esta referencia OEM corresponde a ${compatReport.targetMotoLabel}. Revisa el desglose por motocicleta y los repuestos compatibles sugeridos abajo.`}
                  </p>
                </div>
              </div>
            </div>

            {compatReport.evaluatedGarage.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#52525B]">
                  Motocicletas en tu Garaje ({compatReport.evaluatedGarage.length})
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {compatReport.evaluatedGarage.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-3 ${
                        entry.exactMatch
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : entry.partialFamilyMatch
                            ? 'border-amber-200 bg-amber-50/40'
                            : 'border-[#E5E7EB] bg-[#F5F5F7]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#09090B] truncate">
                          {entry.motorcycle?.brand || 'Moto'}{' '}
                          {entry.motorcycle?.model || `#${entry.motorcycle_id}`}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            entry.exactMatch
                              ? 'bg-emerald-100 text-emerald-800'
                              : entry.partialFamilyMatch
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {entry.exactMatch
                            ? 'Compatible Exacto'
                            : entry.partialFamilyMatch
                              ? 'Verificar Año'
                              : 'No Compatible'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-tech text-[11px] text-[#52525B]">
                        {entry.motoLabel}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-[#09090B]">
                <Wrench className="h-4 w-4 text-[#6D28D9]" />
                Especificaciones de Montaje y Torque
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                  <span className="text-[10px] text-[#52525B]">Par de Apriete Recomendado</span>
                  <div className="font-mono-tech font-bold text-[#6D28D9]">
                    {compatReport.mounting.torque}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                  <span className="text-[10px] text-[#52525B]">Material / Especificación</span>
                  <div className="font-semibold text-[#09090B]">
                    {compatReport.mounting.material}
                  </div>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-[#18181B]">
                <strong>Procedimiento:</strong> {compatReport.mounting.steps}
              </p>
            </div>

            {compatReport.equivalentParts.length > 0 && !compatReport.hasExactMatch && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#6D28D9]">
                  Repuestos Compatibles 100% en MySQL para tu Motocicleta
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {compatReport.equivalentParts.map((eq) => {
                    const isEqSaved = Boolean(eqWishlistSaved[eq.id]);
                    const isEqSaving = eqWishlistSavingId === eq.id;
                    return (
                      <div
                        key={eq.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3 hover:border-[#6D28D9]/50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#09090B]">{eq.name}</div>
                          <div className="truncate font-mono-tech text-[10px] text-[#6D28D9]">
                            {eq.oem_code}
                          </div>
                          <div className="truncate text-[10px] text-[#52525B]">
                            {formatMotoTitle(eq.motorcycle, eq.motorcycle_id)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1 border-t border-zinc-100">
                          <Link
                            to={`/comprador/piezas/${eq.id}`}
                            onClick={() => setCompatModalOpen(false)}
                            className="ios-btn-primary flex-1 py-1.5 px-2 text-[11px]"
                          >
                            Abrir Pieza
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                          <button
                            type="button"
                            disabled={isEqSaved || isEqSaving}
                            onClick={() => handleSaveEquivalentToWishlist(eq.id)}
                            className="ios-btn-secondary py-1.5 px-2.5 text-[11px]"
                            title="Guardar en Lista de Deseos"
                          >
                            {isEqSaving ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Heart
                                className={`h-3 w-3 ${isEqSaved ? 'fill-[#6D28D9] text-[#6D28D9]' : 'text-[#6D28D9]'}`}
                              />
                            )}
                            {isEqSaved ? 'Guardado' : 'Deseos'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </IosModal>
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
