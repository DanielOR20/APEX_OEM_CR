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

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Heart className="h-3.5 w-3.5" />
              Lista de Deseos y Alertas · UI-16
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Monitoreo de Repuestos OEM Guardados
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Compara tu precio objetivo frente a las mejores ofertas aprobadas en Costa Rica e identifica cuándo ingresa stock inmediato.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadWishlist}
              disabled={loading}
              className="ios-btn-secondary px-4 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <Link to="/comprador/catalogo" className="ios-btn-primary px-4 py-2 text-xs">
              Explorar OEM
            </Link>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((s) => (
            <div key={s} className="ios-card h-56 animate-pulse p-5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="ios-card-lg p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#6D28D9]" />
          <h2 className="mt-3 text-lg font-bold text-[#09090B]">
            No tienes repuestos en tu Lista de Deseos
          </h2>
          <p className="mt-1 text-sm text-[#52525B]">
            Explora el catálogo técnico OEM y guarda cualquier pieza para vigilar su disponibilidad local y variaciones de precio.
          </p>
          <Link to="/comprador/catalogo" className="ios-btn-primary mt-5">
            Ir al Explorador OEM
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const part = item.oemPart || {};
            return (
              <article key={item.id} className="ios-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                      {part.oem_code || `OEM #${item.oem_part_id}`}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      disabled={deletingId === item.id}
                      title="Eliminar de Lista de Deseos"
                      className="rounded-xl border border-[#E5E7EB] p-1.5 text-[#52525B] hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-[#09090B]">
                    {part.name || 'Repuesto OEM'}
                  </h2>
                  {part.motorcycle && (
                    <p className="mt-0.5 text-xs text-[#52525B]">
                      {part.motorcycle.brand} {part.motorcycle.model} ({part.motorcycle.year})
                    </p>
                  )}

                  <div className="mt-4 space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#52525B]">Mejor precio mercado:</span>
                      <div className="text-right font-mono-tech font-bold text-[#09090B]">
                        <div>{formatUsd(item.current_best_usd)}</div>
                        <div className="text-[11px] font-medium text-[#52525B]">
                          {formatCrc(item.current_best_crc)}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between border-t border-[#E5E7EB] pt-2">
                      <span className="text-[#52525B]">Precio objetivo:</span>
                      <span className="font-mono-tech font-semibold text-[#6D28D9]">
                        {item.target_price_usd ? formatUsd(item.target_price_usd) : 'Sin límite fijado'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.has_local_stock ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <Store className="h-3 w-3" />
                        Stock inmediato en CR ({item.approved_offers_count})
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
                        Disponible bajo pedido ({item.approved_offers_count} oferta/s)
                      </span>
                    )}

                    {item.price_alert_met && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9]">
                        <CheckCircle2 className="h-3 w-3" />
                        Meta de precio alcanzada
                      </span>
                    )}
                  </div>
                </div>

                <Link
                  to={`/comprador/piezas/${item.oem_part_id}`}
                  className="ios-btn-primary mt-5 w-full py-2.5 text-xs"
                >
                  Ir al Comparador y 3D
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default BuyerWishlistPage;
