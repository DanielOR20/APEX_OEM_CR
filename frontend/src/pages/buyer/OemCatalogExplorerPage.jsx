import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Heart,
  Box,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Wrench,
  Filter,
  Sparkles,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const SYSTEM_FILTERS = [
  { id: 'all', label: 'Todos los Sistemas', paramSystem: '', paramQuery: '' },
  { id: 'motor', label: 'Motor', paramSystem: 'Motor', paramQuery: '' },
  { id: 'frenos', label: 'Frenos', paramSystem: 'Frenos', paramQuery: '' },
  { id: 'suspension', label: 'Suspensión', paramSystem: 'Suspensión', paramQuery: '' },
  { id: 'transmision', label: 'Transmisión', paramSystem: 'Transmisión', paramQuery: '' },
  { id: 'inyeccion', label: 'Inyección', paramSystem: '', paramQuery: 'TPI' },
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

export function OemCatalogExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'kits' ? 'kits' : 'parts';
  const initialMotoId = searchParams.get('motorcycle_id') || '';
  const initialQuery = searchParams.get('q') || '';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [queryText, setQueryText] = useState(initialQuery);
  const [selectedMotoId, setSelectedMotoId] = useState(initialMotoId);
  const [selectedSystemId, setSelectedSystemId] = useState('all');

  const [garage, setGarage] = useState([]);
  const [parts, setParts] = useState([]);
  const [kits, setKits] = useState([]);
  const [exchangeRate, setExchangeRate] = useState(null);
  const [wishlistPartIds, setWishlistPartIds] = useState(new Set());
  const [savingWishId, setSavingWishId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [partsPage, setPartsPage] = useState(1);
  const [kitsPage, setKitsPage] = useState(1);

  const fetchGarageAndWishlist = async () => {
    const [garageRes, wishRes] = await Promise.allSettled([
      httpClient.get('/catalog/garage'),
      httpClient.get('/wishlist'),
    ]);
    if (garageRes.status === 'fulfilled') {
      setGarage(Array.isArray(garageRes.value.data?.data) ? garageRes.value.data.data : []);
    }
    if (wishRes.status === 'fulfilled') {
      const items = Array.isArray(wishRes.value.data?.data) ? wishRes.value.data.data : [];
      setWishlistPartIds(new Set(items.map((w) => Number(w.oem_part_id))));
    }
  };

  const fetchCatalog = async ({
    tab = activeTab,
    q = queryText,
    motoId = selectedMotoId,
    sysId = selectedSystemId,
  } = {}) => {
    setLoading(true);
    setErrorMsg('');

    try {
      if (tab === 'kits') {
        const params = {};
        if (motoId) params.motorcycle_id = motoId;
        const { data } = await httpClient.get('/catalog/kits', { params });
        setKits(Array.isArray(data?.data) ? data.data : []);
      } else {
        const sysFilter = SYSTEM_FILTERS.find((s) => s.id === sysId) || SYSTEM_FILTERS[0];
        const params = { limit: 50, page: 1 };

        const effectiveQ = q.trim() || sysFilter.paramQuery;
        if (effectiveQ) params.q = effectiveQ;
        if (motoId) params.motorcycle_id = motoId;
        if (sysFilter.paramSystem) params.system_name = sysFilter.paramSystem;

        const { data } = await httpClient.get('/catalog/parts', { params });
        const payload = data?.data || {};
        setParts(Array.isArray(payload.items) ? payload.items : []);
        setExchangeRate(payload.exchange_rate || null);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar el catálogo OEM.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGarageAndWishlist();
    fetchCatalog({
      tab: initialTab,
      q: initialQuery,
      motoId: initialMotoId,
      sysId: 'all',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPartsPage(1);
    fetchCatalog();
  };

  const handleTabSwitch = (nextTab) => {
    setActiveTab(nextTab);
    setPartsPage(1);
    setKitsPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextTab === 'kits') next.set('tab', 'kits');
      else next.delete('tab');
      return next;
    });
    fetchCatalog({ tab: nextTab });
  };

  const handleSystemSelect = (sysId) => {
    setSelectedSystemId(sysId);
    setPartsPage(1);
    fetchCatalog({ tab: 'parts', sysId });
  };

  const handleMotoSelect = (motoId) => {
    setSelectedMotoId(motoId);
    setPartsPage(1);
    setKitsPage(1);
    fetchCatalog({ motoId });
  };

  const handleAddWishlist = async (part) => {
    setSavingWishId(part.id);
    setToastMsg('');
    try {
      await httpClient.post('/wishlist', {
        oem_part_id: part.id,
        notify_local_stock: true,
      });
      setWishlistPartIds((prev) => new Set(prev).add(Number(part.id)));
      setToastMsg(`"${part.name}" (${part.oem_code}) guardada en tu Lista de Deseos.`);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo guardar en Lista de Deseos.');
    } finally {
      setSavingWishId(null);
    }
  };

  const {
    pageItems: pagedParts,
    currentPage: safePartsPage,
    totalPages: totalPartsPages,
    totalItems: totalPartsItems,
  } = paginateItems(parts, partsPage, 3);

  const {
    pageItems: pagedKits,
    currentPage: safeKitsPage,
    totalPages: totalKitsPages,
    totalItems: totalKitsItems,
  } = paginateItems(kits, kitsPage, 2);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Header + Buscador + Filtros Compactos */}
      <section className="ios-card-lg shrink-0 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3 w-3" />
                Explorador Técnico OEM
              </span>
              <h1 className="text-lg font-bold tracking-tight text-[#09090B] sm:text-xl">
                Catálogo de Repuestos y Kits OEM
              </h1>
            </div>
          </div>

          <IosSegmentedTabs
            value={activeTab}
            onChange={handleTabSwitch}
            tabs={[
              { id: 'parts', label: `Repuestos OEM (${parts.length})` },
              { id: 'kits', label: `Kits Mantenimiento (${kits.length})` },
            ]}
          />
        </div>

        {/* Barra de búsqueda y selector de moto del garaje */}
        <form onSubmit={handleSearchSubmit} className="grid gap-2.5 lg:grid-cols-12">
          <div className="relative lg:col-span-6">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Código OEM (ej. 5TA-11311-00-00), pieza o palabra clave..."
              className="ios-input py-2 pl-10 text-xs"
            />
          </div>

          <div className="lg:col-span-4">
            <select
              value={selectedMotoId}
              onChange={(e) => handleMotoSelect(e.target.value)}
              aria-label="Filtrar por motocicleta de mi garaje"
              className="ios-input py-2 text-xs"
            >
              <option value="">Todas las motocicletas del catálogo</option>
              {garage.map((entry) => (
                <option key={entry.id} value={entry.motorcycle_id}>
                  Mi Garaje: {entry.motorcycle?.brand} {entry.motorcycle?.model} (
                  {entry.motorcycle?.year})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <button type="submit" className="ios-btn-primary w-full py-2 text-xs">
              <Filter className="h-3.5 w-3.5" />
              Buscar
            </button>
          </div>
        </form>

        {/* Chips de Sistemas Mecánicos */}
        {activeTab === 'parts' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {SYSTEM_FILTERS.map((sys) => (
              <button
                key={sys.id}
                type="button"
                onClick={() => handleSystemSelect(sys.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  selectedSystemId === sys.id
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                }`}
              >
                {sys.label}
              </button>
            ))}

            {exchangeRate && (
              <span className="ml-auto font-mono-tech text-[11px] text-[#52525B]">
                BCCR Venta: ₡{Number(exchangeRate.sell_rate).toFixed(2)}
              </span>
            )}
          </div>
        )}

        {toastMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{toastMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Resultados Paginados Sin Scroll Global */}
      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="ios-card animate-pulse p-5" />
            ))}
          </div>
        ) : activeTab === 'kits' ? (
          kits.length === 0 ? (
            <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
              No se encontraron kits de mantenimiento para el filtro seleccionado.
            </div>
          ) : (
            <>
              <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 overflow-hidden">
                {pagedKits.map((kit) => (
                  <article
                    key={kit.id}
                    className="ios-card-lg flex h-full flex-col justify-between p-4 overflow-hidden"
                  >
                    <div className="space-y-2 overflow-hidden">
                      <div className="flex items-center justify-between gap-2">
                        <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
                          <Wrench className="h-3 w-3" />
                          {kit.interval_label}
                        </span>
                        <span className="text-xs font-medium text-[#52525B]">
                          {kit.motorcycle?.brand} {kit.motorcycle?.model} ({kit.motorcycle?.year})
                        </span>
                      </div>

                      <h2 className="text-base font-bold text-[#09090B]">{kit.name}</h2>
                      <p className="line-clamp-2 text-xs leading-snug text-[#52525B]">
                        {kit.description}
                      </p>

                      {Array.isArray(kit.included_parts) && kit.included_parts.length > 0 && (
                        <div className="space-y-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                            Piezas OEM incluidas ({kit.included_parts.length})
                          </p>
                          <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                            {kit.included_parts.map((p) => (
                              <Link
                                key={p.id}
                                to={`/comprador/piezas/${p.id}`}
                                className="flex items-center justify-between text-[11px] hover:text-[#6D28D9]"
                              >
                                <span className="truncate pr-2">{p.name}</span>
                                <span className="shrink-0 font-mono-tech font-semibold text-[#6D28D9]">
                                  {p.oem_code}
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {kit.comparative_pricing && (
                      <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#E5E7EB] pt-2.5 text-xs">
                        <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-2.5">
                          <span className="text-[10px] text-[#52525B]">Ref. Taller CR</span>
                          <div className="font-mono-tech text-sm font-bold text-[#09090B]">
                            {formatCrc(kit.comparative_pricing.modality_a?.total_crc)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/40 p-2.5">
                          <span className="text-[10px] text-[#6D28D9]">Logística Integral</span>
                          <div className="font-mono-tech text-sm font-bold text-[#09090B]">
                            {formatCrc(kit.comparative_pricing.modality_b?.total_crc)}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
              <IosPagination
                currentPage={safeKitsPage}
                totalPages={totalKitsPages}
                totalItems={totalKitsItems}
                itemLabel="kits OEM"
                onPageChange={setKitsPage}
              />
            </>
          )
        ) : parts.length === 0 ? (
          <div className="ios-card flex flex-1 flex-col items-center justify-center p-8 text-center">
            <p className="text-base font-bold text-[#09090B]">
              Sin resultados para tu búsqueda
            </p>
            <p className="mt-1 text-sm text-[#52525B]">
              Ajusta el código OEM, cambia el filtro de motocicleta o vuelve a todos los sistemas.
            </p>
          </div>
        ) : (
          <>
            <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-3 overflow-hidden">
              {pagedParts.map((part) => {
                const inWishlist = wishlistPartIds.has(Number(part.id));
                return (
                  <article
                    key={part.id}
                    className="ios-card flex h-full flex-col justify-between p-4 overflow-hidden"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[11px] text-[#6D28D9]">
                          {part.oem_code}
                        </span>
                        <span className="truncate rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#52525B]">
                          {part.system_name}
                        </span>
                      </div>

                      <h2 className="line-clamp-1 text-sm font-bold text-[#09090B]">{part.name}</h2>

                      {part.motorcycle && (
                        <p className="text-[11px] font-medium text-[#52525B]">
                          {part.motorcycle.brand} {part.motorcycle.model} ·{' '}
                          <span className="font-mono-tech">{part.motorcycle.year}</span>
                        </p>
                      )}

                      {part.superseded_by_code && (
                        <div className="rounded-lg bg-[#F3E8FF]/75 px-2.5 py-1 text-[10px] font-medium text-[#6D28D9]">
                          Supersección:{' '}
                          <span className="font-mono-tech font-bold">{part.superseded_by_code}</span>
                        </div>
                      )}

                      <p className="line-clamp-2 text-[11px] leading-snug text-[#52525B]">
                        {part.description || 'Repuesto original de fábrica.'}
                      </p>
                    </div>

                    <div className="border-t border-[#E5E7EB] pt-2.5 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono-tech text-base font-bold text-[#09090B]">
                              {formatUsd(part.reference_usd)}
                            </span>
                            <span className="font-mono-tech text-[11px] text-[#52525B]">
                              ({formatCrc(part.reference_crc)})
                            </span>
                          </div>
                        </div>

                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            part.approved_offers_count > 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-[#F5F5F7] text-[#52525B]'
                          }`}
                        >
                          {part.approved_offers_count > 0
                            ? `${part.approved_offers_count} oferta CR`
                            : 'Importación'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddWishlist(part)}
                          disabled={savingWishId === part.id || inWishlist}
                          className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            inWishlist
                              ? 'border-[#6D28D9]/30 bg-[#F3E8FF] text-[#6D28D9]'
                              : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#6D28D9]/40'
                          }`}
                        >
                          <Heart className={`h-3 w-3 ${inWishlist ? 'fill-[#6D28D9]' : ''}`} />
                          {inWishlist ? 'Guardada' : 'Deseos'}
                        </button>

                        <Link
                          to={`/comprador/piezas/${part.id}`}
                          className="ios-btn-primary flex-1 py-1.5 text-[11px]"
                        >
                          <Box className="h-3.5 w-3.5" />
                          Ver 3D y Comparar
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <IosPagination
              currentPage={safePartsPage}
              totalPages={totalPartsPages}
              totalItems={totalPartsItems}
              itemLabel="piezas OEM"
              onPageChange={setPartsPage}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default OemCatalogExplorerPage;
