import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart,
  Trash2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Loader2,
  Store,
  Tag,
  ShoppingBag,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import { IosPagination, paginateItems } from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';

function formatUsd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function BuyerWishlistPage() {
  const [items, setItems] = useState([]);
  const [recData, setRecData] = useState({
    totalOrders: 0,
    discountEligible: false,
    discountPercent: 0,
    ordersRemainingForDiscount: 3,
    progressMessage: '',
    recommendations: [],
    sources_cited: [],
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [savingRecId, setSavingRecId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const loadWishlist = async () => {
    setLoading(true);
    setLoadingRecs(true);
    setErrorMsg('');
    try {
      const [wishlistRes, recsRes] = await Promise.allSettled([
        httpClient.get('/wishlist'),
        httpClient.get('/wishlist/recommendations', { params: { limit: 6 } }),
      ]);

      if (wishlistRes.status === 'fulfilled') {
        const list = wishlistRes.value?.data?.data ?? wishlistRes.value?.data;
        setItems(Array.isArray(list) ? list : []);
      } else {
        const apiErr = extractApiError(wishlistRes.reason);
        setErrorMsg(apiErr.message || 'No fue posible cargar tu Lista de Deseos.');
      }

      if (recsRes.status === 'fulfilled') {
        const payload = recsRes.value?.data?.data ?? recsRes.value?.data ?? {};
        setRecData({
          totalOrders: Number(payload?.totalOrders ?? 0),
          discountEligible: Boolean(payload?.discountEligible),
          discountPercent: Number(payload?.discountPercent ?? 0),
          ordersRemainingForDiscount: Number(payload?.ordersRemainingForDiscount ?? 3),
          progressMessage: String(payload?.progressMessage || ''),
          recommendations: Array.isArray(payload?.recommendations) ? payload.recommendations : [],
          sources_cited: Array.isArray(payload?.sources_cited) ? payload.sources_cited : [],
        });
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar tu Lista de Deseos.');
    } finally {
      setLoading(false);
      setLoadingRecs(false);
    }
  };

  useEffect(() => {
    loadWishlist();
  }, []);

  const handleRemove = async (id) => {
    setDeletingId(id);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await httpClient.delete(`/wishlist/${id}`);
      await loadWishlist();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo eliminar la alerta de Lista de Deseos.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveRecommended = async (rec) => {
    const partId = Number(rec.oem_part_id || rec.id);
    if (!partId) return;
    setSavingRecId(partId);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await httpClient.post('/wishlist', {
        oem_part_id: partId,
        notify_local_stock: true,
      });
      setFeedbackMsg(`"${rec.name}" guardado en tu Lista de Deseos y monitoreo.`);
      await loadWishlist();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo guardar el repuesto recomendado en Deseos.');
    } finally {
      setSavingRecId(null);
    }
  };

  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(items, page, 3);
  const progressPct = Math.min(100, Math.round(((recData.totalOrders || 0) / 3) * 100));

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Heart className="h-3.5 w-3.5" />
              Lista de Deseos y Seguimiento OEM
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Monitoreo de Repuestos OEM Guardados ({items.length})
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadWishlist}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <Link to="/comprador/catalogo" className="ios-btn-primary px-3.5 py-1.5 text-xs">
              Explorar OEM
            </Link>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {feedbackMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedbackMsg}</span>
          </div>
        )}
      </section>

      <div className="flex-1 min-h-0 apple-scroll pb-12 pr-1 space-y-4">
        {/* Lista de Deseos Guardados */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start content-start">
            {[1, 2, 3].map((s) => (
              <div key={s} className="ios-card h-64 animate-pulse p-5" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="ios-card-lg flex flex-col items-center justify-center p-8 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#6D28D9]" />
            <h2 className="mt-3 text-lg font-bold text-[#09090B]">
              No tienes repuestos en tu Lista de Deseos
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Explora el catálogo técnico OEM o guarda alguna recomendación complementaria de abajo.
            </p>
            <Link to="/comprador/catalogo" className="ios-btn-primary mt-4 text-xs">
              Ir al Explorador OEM
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start content-start">
              {pageItems.map((item) => {
                const part = item.oemPart || {};
                return (
                  <article
                    key={item.id}
                    className="ios-card flex h-auto flex-col justify-between overflow-hidden p-0"
                  >
                    <PartImage
                      src={part.image_url}
                      brand={part.motorcycle?.brand}
                      systemName={part.system_name}
                      partName={part.name}
                      fit="cover"
                      className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-t-2xl"
                    />

                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            {part.oem_code || `OEM #${item.oem_part_id}`}
                          </span>
                          <h2 className="mt-1 line-clamp-1 text-sm font-bold text-[#09090B]">
                            {part.name || 'Repuesto OEM'}
                          </h2>
                          {part.motorcycle && (
                            <p className="truncate text-[11px] text-[#52525B]">
                              {part.motorcycle.brand} {part.motorcycle.model} ({part.motorcycle.year})
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          disabled={deletingId === item.id}
                          title="Eliminar de Lista de Deseos"
                          className="shrink-0 rounded-xl border border-[#E5E7EB] p-1.5 text-[#52525B] hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="space-y-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#52525B]">Mejor mercado:</span>
                          <div className="text-right font-mono-tech font-bold text-[#09090B]">
                            <div>{formatUsd(item.current_best_usd)}</div>
                            <div className="text-[10px] font-medium text-[#52525B]">
                              {formatCrc(item.current_best_crc)}
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-between border-t border-[#E5E7EB] pt-1">
                          <span className="text-[#52525B]">Objetivo:</span>
                          <span className="font-mono-tech font-semibold text-[#6D28D9]">
                            {item.target_price_usd ? formatUsd(item.target_price_usd) : 'Sin límite'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {item.has_local_stock ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <Store className="h-3 w-3" />
                            Stock CR ({item.approved_offers_count})
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-medium text-[#52525B]">
                            Bajo pedido ({item.approved_offers_count})
                          </span>
                        )}

                        {item.price_alert_met && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                            <CheckCircle2 className="h-3 w-3" />
                            Meta alcanzada
                          </span>
                        )}
                      </div>
                    </div>

                    <Link
                      to={`/comprador/piezas/${item.oem_part_id}`}
                      className="ios-btn-primary mt-2.5 w-full py-2 text-xs"
                    >
                      Ir al Comparador y 3D
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </article>
                );
              })}
            </div>

            <IosPagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              itemLabel="repuestos guardados"
              onPageChange={setPage}
            />
          </div>
        )}

        {/* Recomendaciones Complementarias y Descuento por Cliente Frecuente >= 3 Pedidos */}
        <section className="ios-card-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F3E8FF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Frecuentemente comprados juntos
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[#09090B]">
                Repuestos recomendados para complementar tus pedidos
              </h2>
            </div>

            {recData.discountEligible ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                <Tag className="h-3.5 w-3.5" />
                12% DESCUENTO DESBLOQUEADO (3+ pedidos)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F3E8FF]/70 px-3 py-1 text-xs font-semibold text-[#6D28D9]">
                <ShoppingBag className="h-3.5 w-3.5" />
                {recData.totalOrders} / 3 pedidos para 12% OFF
              </span>
            )}
          </div>

          <div
            className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
              recData.discountEligible
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                : 'border-[#DDD6FE] bg-[#F5F5F7] text-[#18181B]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                {recData.discountEligible
                  ? `Beneficio activo sobre ${recData.totalOrders} pedido(s) válido(s): 12% de descuento automático por cliente frecuente aplicado en estas recomendaciones complementarias.`
                  : recData.progressMessage ||
                    `Completa ${recData.ordersRemainingForDiscount} pedido(s) más para desbloquear 12% de descuento automático por cliente frecuente.`}
              </span>
              <span className="font-mono-tech font-bold text-[#6D28D9]">
                {recData.totalOrders} / 3 pedidos
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/90 border border-[#E5E7EB]">
              <div
                className={`h-full transition-all duration-500 ${
                  recData.discountEligible ? 'bg-emerald-600' : 'bg-[#6D28D9]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {loadingRecs ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3].map((s) => (
                <div key={s} className="ios-card h-56 animate-pulse p-4" />
              ))}
            </div>
          ) : recData.recommendations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
              Sin recomendaciones complementarias pendientes en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start content-start">
              {recData.recommendations.map((rec) => {
                const isSaving = savingRecId === Number(rec.oem_part_id);
                return (
                  <article
                    key={rec.oem_part_id}
                    className="ios-card flex flex-col justify-between overflow-hidden bg-white p-0"
                  >
                    <PartImage
                      src={rec.image_url}
                      brand={rec.motorcycle?.brand}
                      systemName={rec.system_name}
                      partName={rec.name}
                      fit="cover"
                      className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-t-2xl"
                    />

                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            {rec.oem_code}
                          </span>
                          {rec.discount_eligible && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              -12% OFF
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 line-clamp-1 text-sm font-bold text-[#09090B]">
                          {rec.name}
                        </h3>
                        {rec.motorcycle && (
                          <p className="truncate text-[11px] text-[#52525B]">
                            {rec.motorcycle.brand} {rec.motorcycle.model} ({rec.motorcycle.year})
                          </p>
                        )}
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-[#52525B]">
                          {rec.reason}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5 text-xs">
                        {rec.discount_eligible ? (
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="block font-mono-tech text-[10px] text-[#71717A] line-through">
                                {formatUsd(rec.reference_usd)} · {formatCrc(rec.reference_crc)}
                              </span>
                              <span className="font-mono-tech text-sm font-bold text-emerald-700">
                                {formatUsd(rec.discounted_usd)}
                              </span>
                              <span className="ml-1.5 font-mono-tech text-[11px] text-[#52525B]">
                                ({formatCrc(rec.discounted_crc)})
                              </span>
                            </div>
                            <span className="rounded-lg bg-emerald-100 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-800">
                              Ahorra {formatUsd(rec.savings_usd)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-[#52525B]">Referencia OEM:</span>
                            <div className="text-right font-mono-tech font-bold text-[#09090B]">
                              <div>{formatUsd(rec.reference_usd)}</div>
                              <div className="text-[10px] font-medium text-[#52525B]">
                                {formatCrc(rec.reference_crc)}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveRecommended(rec)}
                          disabled={isSaving}
                          className="ios-btn-secondary py-1.5 px-2 text-[11px]"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Heart className="h-3 w-3 text-[#6D28D9]" />
                          )}
                          Guardar en Deseos
                        </button>
                        <Link
                          to={`/comprador/piezas/${rec.oem_part_id}`}
                          className="ios-btn-primary py-1.5 px-2 text-[11px]"
                        >
                          Ver Ofertas
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default BuyerWishlistPage;
