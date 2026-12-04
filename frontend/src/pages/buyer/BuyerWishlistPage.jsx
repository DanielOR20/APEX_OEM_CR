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
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadWishlist = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get('/wishlist');
      setItems(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar tu Lista de Deseos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWishlist();
  }, []);

  const handleRemove = async (id) => {
    setDeletingId(id);
    setErrorMsg('');
    try {
      await httpClient.delete(`/wishlist/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo eliminar la alerta de Lista de Deseos.');
    } finally {
      setDeletingId(null);
    }
  };

  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(items, page, 3);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Heart className="h-3.5 w-3.5" />
              Lista de Deseos y Alertas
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
      </section>

      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start content-start">
              {[1, 2, 3].map((s) => (
                <div key={s} className="ios-card h-64 animate-pulse p-5" />
              ))}
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="ios-card-lg flex flex-1 flex-col items-center justify-center p-8 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#6D28D9]" />
            <h2 className="mt-3 text-lg font-bold text-[#09090B]">
              No tienes repuestos en tu Lista de Deseos
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Explora el catálogo técnico OEM y guarda cualquier pieza para vigilar su disponibilidad local y variaciones de precio.
            </p>
            <Link to="/comprador/catalogo" className="ios-btn-primary mt-4 text-xs">
              Ir al Explorador OEM
            </Link>
          </div>
        ) : (
          <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start content-start">
              {pageItems.map((item) => {
                const part = item.oemPart || {};
                return (
                  <article
                    key={item.id}
                    className="ios-card flex h-auto flex-col justify-between overflow-hidden p-3.5"
                  >
                    <div className="space-y-2">
                      <div className="relative h-32 w-full overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]">
                        <PartImage
                          src={part.image_url}
                          brand={part.motorcycle?.brand}
                          systemName={part.system_name}
                          partName={part.name}
                          fit="contain"
                          className="h-full w-full border-b-0 bg-[#F5F5F7]"
                        />
                      </div>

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
          </div>
        )}

        <IosPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemLabel="repuestos guardados"
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

export default BuyerWishlistPage;
