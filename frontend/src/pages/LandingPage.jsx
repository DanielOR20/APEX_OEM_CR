import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Search,
  ShieldCheck,
  ArrowRight,
  Truck,
  Store,
  Cpu,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  AlertCircle,
  ChevronDown,
  ArrowLeftRight,
  X,
  Award,
  MapPin,
} from 'lucide-react';
import { catalogController, ITEMS_PER_PAGE } from '../controllers/catalogController.js';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { IosPagination, IosSegmentedTabs, scrollWindowToTop } from '../components/ui/IosUiControls';
import { PartImage } from '../components/PartImage';

const SUPPORTED_BRANDS = [
  { name: 'KTM', segment: '300 EXC · Ready to Race MX/Enduro', sampleQuery: 'KTM' },
  { name: 'Yamaha', segment: 'YZ450F · WR450F Series', sampleQuery: 'Yamaha' },
  { name: 'Husqvarna', segment: 'FE 350 · TE / FC Series', sampleQuery: 'Husqvarna' },
  { name: 'Honda', segment: 'CRF450R · Racing MX', sampleQuery: 'Honda' },
  { name: 'Kawasaki', segment: 'KX250 · KXF / KLX Series', sampleQuery: 'Kawasaki' },
  { name: 'GasGas', segment: 'EC 300 · MC Factory', sampleQuery: 'GasGas' },
  { name: 'Suzuki', segment: 'RM-Z 450 · Motocross', sampleQuery: 'Suzuki' },
  { name: 'Beta', segment: 'RR 300 · Xtrainer Enduro', sampleQuery: 'Beta' },
  { name: 'Sherco', segment: '300 SEF · Racing Enduro', sampleQuery: 'Sherco' },
];

const QUICK_SEARCHES = ['KTM', 'Filtro', 'Freno', 'Yamaha', 'Kit'];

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

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [parts, setParts] = useState([]);
  const [exchangeRate, setExchangeRate] = useState(null);
  const [totalParts, setTotalParts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [wakingBackend, setWakingBackend] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('explorar');
  const [currentPage, setCurrentPage] = useState(1);
  const [bccrOpen, setBccrOpen] = useState(false);
  const [bccrPos, setBccrPos] = useState({ top: 0, left: 16, width: 320 });
  const [usdInput, setUsdInput] = useState('100');
  const [crcInput, setCrcInput] = useState('51280');
  const [partnerAgreements, setPartnerAgreements] = useState([]);
  const [agreementsLoading, setAgreementsLoading] = useState(true);
  const [agreementsError, setAgreementsError] = useState('');
  const bccrButtonRef = useRef(null);
  const bccrPopoverRef = useRef(null);

  const updateBccrPosition = useCallback(() => {
    const btn = bccrButtonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(320, Math.max(260, window.innerWidth - 24));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const estimatedHeight = 268;
    const belowTop = rect.bottom + 8;
    const aboveTop = rect.top - estimatedHeight - 8;
    const top =
      belowTop + estimatedHeight > window.innerHeight - 16 && aboveTop > 12
        ? aboveTop
        : belowTop;
    setBccrPos({ top, left, width });
  }, []);

  useEffect(() => {
    if (!bccrOpen) return undefined;
    updateBccrPosition();

    const handleOutsideClick = (event) => {
      const target = event.target;
      if (
        bccrPopoverRef.current?.contains(target) ||
        bccrButtonRef.current?.contains(target)
      ) {
        return;
      }
      setBccrOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setBccrOpen(false);
      }
    };

    window.addEventListener('resize', updateBccrPosition);
    window.addEventListener('scroll', updateBccrPosition, true);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', updateBccrPosition);
      window.removeEventListener('scroll', updateBccrPosition, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [bccrOpen, updateBccrPosition]);

  const fetchParts = async (query = '', page = 1, { scrollToTop = false } = {}) => {
    setLoading(true);
    setErrorMsg('');
    setWakingBackend(false);
    const slowTimer = setTimeout(() => {
      setWakingBackend(true);
    }, 2500);

    try {
      const cleanQuery = String(query || '').trim();
      const targetPage = Math.max(1, Number(page) || 1);
      const params = { limit: ITEMS_PER_PAGE, page: targetPage };
      if (cleanQuery) {
        params.search = cleanQuery;
        params.q = cleanQuery;
      }
      const payload = await catalogController.searchCatalogParts(params);
      const fetchedItems = Array.isArray(payload.items) ? payload.items : [];
      setParts(fetchedItems);
      setTotalParts(Number(payload.total ?? fetchedItems.length));
      setCurrentPage(targetPage);
      setExchangeRate((prev) => payload.exchange_rate || prev);
      if (payload.exchange_rate?.sell_rate) {
        const rateNum = Number(payload.exchange_rate.sell_rate);
        if (Number.isFinite(rateNum) && rateNum > 0) {
          setCrcInput(String(Math.round(Number(usdInput || 0) * rateNum)));
        }
      }
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar el catálogo OEM en este momento.');
    } finally {
      clearTimeout(slowTimer);
      setWakingBackend(false);
      setLoading(false);
      if (scrollToTop) {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => scrollWindowToTop('smooth'));
        } else {
          scrollWindowToTop('smooth');
        }
      }
    }
  };

  const loadAgreements = async () => {
    setAgreementsLoading(true);
    setAgreementsError('');
    try {
      const agreements = await catalogController.loadPublicAgreements();
      setPartnerAgreements(Array.isArray(agreements) ? agreements : []);
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setAgreementsError(
        apiErr.message || 'No se pudo cargar la red de talleres en convenio en este momento.'
      );
    } finally {
      setAgreementsLoading(false);
    }
  };

  const loadBccrCurrent = async () => {
    try {
      const bccrData = await catalogController.loadCurrentBccrRate();
      if (bccrData) {
        setExchangeRate(bccrData);
        const sell = Number(bccrData.sell_rate);
        if (Number.isFinite(sell) && sell > 0) {
          setCrcInput(String(Math.round(100 * sell)));
        }
      }
    } catch {
      // Mantiene respaldo visual o se reintenta al refrescar
    }
  };

  const handleRetryCatalog = () => {
    fetchParts(activeQuery, safePage);
    if (partnerAgreements.length === 0 || agreementsError) {
      loadAgreements();
    }
    if (!exchangeRate) {
      loadBccrCurrent();
    }
  };

  useEffect(() => {
    fetchParts('', 1);
    loadAgreements();
    loadBccrCurrent();
  }, []);

  const sellRateValue = Number(exchangeRate?.sell_rate || 512.8);
  const buyRateValue = Number(exchangeRate?.buy_rate || (sellRateValue - 6.5));

  const handleUsdChange = (val) => {
    setUsdInput(val);
    const num = Number(val);
    if (val === '' || !Number.isFinite(num)) {
      setCrcInput('');
      return;
    }
    setCrcInput(String(Math.round(num * sellRateValue)));
  };

  const handleCrcChange = (val) => {
    setCrcInput(val);
    const num = Number(val);
    if (val === '' || !Number.isFinite(num)) {
      setUsdInput('');
      return;
    }
    setUsdInput((num / sellRateValue).toFixed(2));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
    setActiveTab('explorar');
    scrollWindowToTop('smooth');
    fetchParts(searchInput, 1, { scrollToTop: true });
  };

  const handleQuickFilter = (term) => {
    setSearchInput(term);
    setActiveQuery(term);
    setActiveTab('explorar');
    scrollWindowToTop('smooth');
    fetchParts(term, 1, { scrollToTop: true });
  };

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    scrollWindowToTop('smooth');
  };

  const handlePageChange = (nextPage) => {
    const safeNext = Math.max(1, Number(nextPage) || 1);
    scrollWindowToTop('smooth');
    fetchParts(activeQuery, safeNext, { scrollToTop: true });
  };

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/login';
  const totalItems = Number(totalParts || parts.length);
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const pageItems = parts;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Compact Hero + Search Header */}
      <section className="ios-card-lg shrink-0 relative z-30 overflow-visible p-4 sm:p-5">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#F3E8FF] opacity-75 blur-3xl" />
        </div>

        <div className="relative z-20 grid gap-4 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3 w-3 text-[#9D00FF]" />
                Catálogo Técnico OEM · Costa Rica · Ley N.° 8968
              </span>
              <div className="relative">
                <button
                  ref={bccrButtonRef}
                  type="button"
                  onClick={() => {
                    if (!bccrOpen) {
                      updateBccrPosition();
                    }
                    setBccrOpen((prev) => !prev);
                  }}
                  aria-expanded={bccrOpen}
                  aria-haspopup="dialog"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 font-mono-tech text-[11px] font-semibold text-[#09090B] shadow-xs transition hover:border-[#6D28D9]/45 hover:bg-[#F5F5F7]"
                >
                  <span>USD ₡{sellRateValue.toFixed(2)}</span>
                  <span className="font-sans font-medium text-[#52525B]">· Tipo de cambio BCCR</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#6D28D9] transition-transform ${
                      bccrOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {bccrOpen &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div
                      ref={bccrPopoverRef}
                      role="dialog"
                      aria-label="Calculadora Tipo de Cambio Oficial BCCR"
                      style={{
                        top: `${bccrPos.top}px`,
                        left: `${bccrPos.left}px`,
                        width: `${bccrPos.width}px`,
                      }}
                      className="fixed z-[9999] rounded-2xl border border-[#E5E7EB] bg-white/95 p-3.5 shadow-2xl backdrop-blur-xl"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                        <div>
                          <p className="text-xs font-bold text-[#09090B]">
                            Tipo de cambio oficial BCCR
                          </p>
                          <p className="text-[10px] text-[#52525B]">
                            Banco Central de Costa Rica ·{' '}
                            {exchangeRate?.rate_date ||
                              exchangeRate?.effective_date ||
                              'Referencia del día'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBccrOpen(false)}
                          aria-label="Cerrar panel de tipo de cambio"
                          className="rounded-full p-1 text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#09090B]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-[#F5F5F7] px-3 py-2">
                          <span className="block text-[10px] font-medium text-[#52525B]">
                            Compra
                          </span>
                          <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                            ₡{buyRateValue.toFixed(2)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/60 px-3 py-2">
                          <span className="block text-[10px] font-medium text-[#6D28D9]">
                            Venta
                          </span>
                          <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                            ₡{sellRateValue.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/60 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#09090B]">
                          <span className="inline-flex items-center gap-1">
                            <ArrowLeftRight className="h-3 w-3 text-[#6D28D9]" />
                            Calculadora rápida USD ⇄ CRC
                          </span>
                          <span className="text-[10px] font-normal text-[#52525B]">
                            Base venta
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#52525B]">
                              Dólares (USD)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={usdInput}
                              onChange={(e) => handleUsdChange(e.target.value)}
                              className="ios-input py-1.5 px-2.5 font-mono-tech text-xs"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-0.5 block text-[10px] text-[#52525B]">
                              Colones (CRC)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={crcInput}
                              onChange={(e) => handleCrcChange(e.target.value)}
                              className="ios-input py-1.5 px-2.5 font-mono-tech text-xs"
                            />
                          </label>
                        </div>
                      </div>
                    </div>,
                    document.body
                  )}
              </div>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Repuestos OEM exactos para tu motocicleta, con respaldo técnico y trazabilidad real.
            </h1>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isAuthenticated ? (
                <Link to={dashboardPath} className="ios-btn-primary py-1.5 px-4 text-xs">
                  Ir a mi Panel ({user?.role})
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <>
                  <Link to="/registro-comprador" className="ios-btn-primary py-1.5 px-4 text-xs">
                    Crear cuenta de comprador
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link to="/registro-taller" className="ios-btn-secondary py-1.5 px-4 text-xs">
                    Afiliar Taller Autorizado
                  </Link>
                </>
              )}
              <Link
                to="/legal"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                Privacidad Ley N.° 8968
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Código OEM, pieza o marca..."
                  aria-label="Buscar repuesto OEM"
                  className="ios-input py-2 pl-10 text-xs"
                />
              </div>
              <button type="submit" className="ios-btn-primary shrink-0 px-4 py-2 text-xs">
                <Search className="h-3.5 w-3.5" />
                Buscar
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#52525B]">Rápido:</span>
              {QUICK_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleQuickFilter(term)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                    activeQuery.toLowerCase() === term.toLowerCase()
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                  }`}
                >
                  {term}
                </button>
              ))}
              {activeQuery && (
                <button
                  type="button"
                  onClick={() => handleQuickFilter('')}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Segmented Control Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <IosSegmentedTabs
          value={activeTab}
          onChange={handleTabChange}
          tabs={[
            { id: 'explorar', label: `Explorar OEM (${totalParts || parts.length})` },
            { id: 'marcas', label: `Marcas (${SUPPORTED_BRANDS.length})` },
            { id: 'modalidades', label: 'Directo vs Integral' },
            { id: 'talleres', label: `Talleres en Convenio (${partnerAgreements.length})` },
          ]}
        />

        {activeTab === 'explorar' && (
          <div className="flex items-center gap-2">
            {activeQuery && (
              <span className="rounded-full bg-[#F3E8FF] px-3 py-1 text-xs font-semibold text-[#6D28D9]">
                Filtro: &quot;{activeQuery}&quot;
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchParts(activeQuery, safePage)}
              disabled={loading}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        )}
      </div>

      {/* Tab Content Area */}
      <div className="relative z-10 flex flex-1 flex-col">
        {activeTab === 'explorar' && (
          <div className="flex flex-1 flex-col justify-between gap-4">
            {errorMsg && (
              <div className="ios-card flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <span className="font-semibold">Backend sin respuesta: </span>
                    <span>{errorMsg}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRetryCatalog}
                  disabled={loading}
                  className="ios-btn-secondary py-1.5 px-3 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Reintentar
                </button>
              </div>
            )}

            {loading ? (
              <div className="space-y-3">
                {wakingBackend && (
                  <div className="ios-card flex items-center gap-2.5 border-[#DDD6FE] bg-[#FAF5FF] px-4 py-2.5 text-xs font-medium text-[#6D28D9]">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                    <span>Conectando con el catálogo... (el servidor está iniciando, espera unos segundos)</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((item) => (
                    <div key={item} className="ios-card flex flex-col overflow-hidden p-0 animate-pulse">
                      <div className="h-52 w-full bg-[#F5F5F7]" />
                      <div className="p-4 space-y-2.5">
                        <div className="h-4 w-24 rounded bg-[#F5F5F7]" />
                        <div className="h-5 w-3/4 rounded bg-[#F5F5F7]" />
                        <div className="h-4 w-1/2 rounded bg-[#F5F5F7]" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : parts.length === 0 && errorMsg ? (
              <div className="ios-card flex flex-1 flex-col items-center justify-center p-10 text-center">
                <AlertCircle className="h-9 w-9 text-[#6D28D9]" />
                <p className="mt-3 text-base font-semibold text-[#09090B]">
                  No pudimos cargar los repuestos OEM en este momento.
                </p>
                <p className="mt-1 max-w-md text-xs text-[#52525B]">
                  {errorMsg}
                </p>
                <button
                  type="button"
                  onClick={handleRetryCatalog}
                  className="ios-btn-primary mt-4 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reintentar conexión
                </button>
              </div>
            ) : parts.length === 0 ? (
              <div className="ios-card flex flex-1 flex-col items-center justify-center p-8 text-center">
                <p className="text-base font-semibold text-[#09090B]">
                  {activeQuery
                    ? `No se encontraron piezas para "${activeQuery}".`
                    : 'No hay piezas OEM disponibles para mostrar aún.'}
                </p>
                <p className="mt-1 text-sm text-[#52525B]">
                  {activeQuery
                    ? 'Prueba con otro código OEM o limpia el filtro actual.'
                    : 'Puedes intentar actualizar nuevamente el catálogo público.'}
                </p>
                <button
                  type="button"
                  onClick={() => (activeQuery ? handleQuickFilter('') : handleRetryCatalog())}
                  className="ios-btn-secondary mt-4 text-xs"
                >
                  {activeQuery ? 'Ver catálogo general' : 'Reintentar'}
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                    {pageItems.map((part) => (
                      <article
                        key={part.id}
                        className="ios-card flex h-full flex-col justify-between p-0 overflow-hidden"
                      >
                        <PartImage
                          src={part.image_url}
                          brand={part.motorcycle?.brand}
                          systemName={part.system_name}
                          partName={part.name}
                          alt={part.name}
                          fit="cover"
                          className="h-52 w-full shrink-0 overflow-hidden rounded-t-2xl"
                        />

                        <div className="flex flex-1 flex-col justify-between p-4 space-y-2.5">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                                {part.oem_code}
                              </span>
                              <span className="truncate rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#52525B]">
                                {part.system_name || 'Sistema OEM'}
                              </span>
                            </div>

                            <h3 className="line-clamp-1 text-sm font-bold text-[#09090B]">{part.name}</h3>

                            {part.motorcycle && (
                              <p className="text-[11px] font-medium text-[#52525B]">
                                {part.motorcycle.brand} {part.motorcycle.model} ·{' '}
                                <span className="font-mono-tech">{part.motorcycle.year}</span>
                              </p>
                            )}

                            <p className="line-clamp-1 text-[11px] text-[#52525B]">
                              {part.description || 'Componente original con especificación de fábrica.'}
                            </p>
                          </div>

                          <div className="border-t border-[#E5E7EB] pt-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono-tech text-sm font-bold text-[#09090B]">
                                  {formatUsd(part.reference_usd)}
                                </span>
                                <span className="font-mono-tech text-[10px] text-[#52525B]">
                                  ({formatCrc(part.reference_crc)})
                                </span>
                              </div>

                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  part.approved_offers_count > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-[#F5F5F7] text-[#52525B]'
                                }`}
                              >
                                {part.approved_offers_count > 0
                                  ? `${part.approved_offers_count} taller CR`
                                  : 'Importación'}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-[11px]">
                              <span className="inline-flex items-center gap-1 text-[#52525B]">
                                <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                                {part.verification_level || 'verificado'}
                              </span>
                              <Link
                                to={isAuthenticated ? dashboardPath : '/login'}
                                className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                              >
                                Ver en catálogo
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>

                <IosPagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  itemLabel="piezas OEM"
                  onPageChange={handlePageChange}
                />
              </>
            )}
          </div>
        )}

        {activeTab === 'marcas' && (
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
              {SUPPORTED_BRANDS.map((brand) => {
                const isSelected = activeQuery.toLowerCase() === brand.sampleQuery.toLowerCase();
                return (
                  <button
                    key={brand.name}
                    type="button"
                    onClick={() => handleQuickFilter(brand.sampleQuery)}
                    className={`ios-card flex h-auto flex-col justify-between p-0 overflow-hidden text-left transition ${
                      isSelected
                        ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                        : 'hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <PartImage
                      isMotorcycle
                      brand={brand.name}
                      model={brand.segment}
                      fit="cover"
                      showBrandBadge={false}
                      className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-t-2xl"
                    />
                    <div className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-bold text-[#09090B]">{brand.name}</span>
                        <span className="h-2 w-2 rounded-full bg-[#9D00FF]" />
                      </div>
                      <p className="truncate text-[11px] text-[#52525B]">{brand.segment}</p>
                      <span className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-[#6D28D9]">
                        Filtrar piezas OEM
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'modalidades' && (
          <div>
            <div className="grid items-stretch gap-4 lg:grid-cols-2">
            <div className="ios-card-lg flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
                    <Store className="h-5 w-5" />
                  </div>
                  <span className="ios-pill bg-[#F5F5F7] text-[#18181B]">Stock Local en CR</span>
                </div>
                <h3 className="mt-3 text-lg font-bold text-[#09090B]">
                  Contacto Directo con Taller Autorizado
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  Conecta sin fricción con talleres mecánicos y distribuidores previamente auditados en las 7 provincias.
                </p>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-[#18181B]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                  Inventario local revisado y aprobado antes de publicarse en producción.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                  Retiro rápido en sucursal o coordinación directa de instalación técnica.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                  Precios publicados en colones y dólares con referencia OEM oficial.
                </li>
              </ul>
            </div>

            <div className="ios-card-lg flex flex-col justify-between border-[#6D28D9]/25 p-5">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#6D28D9] text-white">
                    <Truck className="h-5 w-5" />
                  </div>
                  <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">Trazabilidad Completa</span>
                </div>
                <h3 className="mt-3 text-lg font-bold text-[#09090B]">
                  Logística Integral APEX + Cálculo Aduanero
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  Cuando una pieza requiere pedido especial de fábrica, gestionamos cotización determinista y seguimiento integral.
                </p>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-[#18181B]">
                <li className="flex items-start gap-2">
                  <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9D00FF]" />
                  Desglose determinista de valor CIF, arancel de Hacienda, IVA 13% y BCCR.
                </li>
                <li className="flex items-start gap-2">
                  <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9D00FF]" />
                  Asistencia técnica verificada con documentación OEM y normativa vigente en Costa Rica.
                </li>
                <li className="flex items-start gap-2">
                  <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9D00FF]" />
                  Respaldo de garantías, reclamos formales y bitácora auditable por transacción.
                </li>
              </ul>
            </div>
            </div>
          </div>
        )}

        {activeTab === 'talleres' && (
          <div className="flex flex-1 flex-col gap-3">
            <div className="ios-card flex shrink-0 flex-wrap items-center justify-between gap-2 border-[#DDD6FE] bg-gradient-to-r from-[#FAF5FF] to-white px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#6D28D9]" />
                <span className="font-bold text-[#09090B]">
                  Red Oficial con Convenio APEX Pass (4 mantenimientos = 1 gratis)
                </span>
              </div>
              <Link
                to={isAuthenticated ? dashboardPath : '/register'}
                className="font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
              >
                Activar mi tarjeta de lealtad →
              </Link>
            </div>

            {agreementsLoading ? (
              <div className="space-y-3">
                <div className="ios-card flex items-center gap-2.5 border-[#DDD6FE] bg-[#FAF5FF] px-4 py-2.5 text-xs font-medium text-[#6D28D9]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>Conectando con la red de talleres en convenio...</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="ios-card-lg h-44 animate-pulse p-4" />
                  ))}
                </div>
              </div>
            ) : agreementsError ? (
              <div className="ios-card flex flex-1 flex-col items-center justify-center p-8 text-center">
                <AlertCircle className="h-7 w-7 text-[#6D28D9]" />
                <p className="mt-2 text-sm font-semibold text-[#09090B]">
                  No se pudo consultar la red de talleres en este momento.
                </p>
                <p className="mt-1 text-xs text-[#52525B]">{agreementsError}</p>
                <button
                  type="button"
                  onClick={loadAgreements}
                  className="ios-btn-primary mt-4 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reintentar talleres
                </button>
              </div>
            ) : partnerAgreements.length === 0 ? (
              <div className="ios-card flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-xs text-[#52525B]">
                <p>No se encontraron talleres en convenio disponibles en este momento.</p>
                <button
                  type="button"
                  onClick={loadAgreements}
                  className="ios-btn-secondary text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Actualizar talleres
                </button>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 items-stretch gap-4">
                  {partnerAgreements.map((ws) => (
                  <article
                    key={ws.id}
                    className="ios-card-lg flex flex-col justify-between p-4 space-y-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="ios-pill bg-emerald-50 font-mono-tech text-[10px] font-bold text-emerald-700">
                          {ws.agreement_code || 'Convenio Activo'}
                        </span>
                        <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                          ★ {Number(ws.rating || 4.8).toFixed(1)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#09090B]">{ws.business_name}</h3>
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#52525B]">
                        <MapPin className="h-3.5 w-3.5 text-[#6D28D9]" />
                        {ws.canton}, {ws.province}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(Array.isArray(ws.authorized_brands) ? ws.authorized_brands : []).map(
                          (brand) => (
                            <span
                              key={brand}
                              className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#18181B]"
                            >
                              {brand}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2 text-[11px]">
                      <span className="font-semibold text-emerald-700">
                        Acepta cupón 4=1
                      </span>
                      <Link
                        to={isAuthenticated ? dashboardPath : '/login'}
                        className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                      >
                        Ver ofertas
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
