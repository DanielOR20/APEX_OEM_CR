import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { httpClient, extractApiError } from '../api/httpClient';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';

const SUPPORTED_BRANDS = [
  { name: 'KTM', segment: 'Ready to Race · Enduro / MX', sampleQuery: 'KTM' },
  { name: 'Yamaha', segment: 'YZ / WR / MT Series', sampleQuery: 'Yamaha' },
  { name: 'Husqvarna', segment: 'FE / TE / Svartpilen', sampleQuery: 'Husqvarna' },
  { name: 'Honda', segment: 'CRF / CBR / Africa Twin', sampleQuery: 'Honda' },
  { name: 'Kawasaki', segment: 'KX / KLX / Ninja', sampleQuery: 'Kawasaki' },
  { name: 'GasGas', segment: 'EC / MC / Trial', sampleQuery: 'GasGas' },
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
  const [errorMsg, setErrorMsg] = useState('');

  const fetchParts = async (query = '') => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { limit: 6, page: 1 };
      if (query.trim()) {
        params.q = query.trim();
      }
      const { data } = await httpClient.get('/catalog/parts', { params });
      const payload = data?.data || {};
      setParts(Array.isArray(payload.items) ? payload.items : []);
      setTotalParts(Number(payload.total ?? payload.items?.length ?? 0));
      setExchangeRate(payload.exchange_rate || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible consultar el catálogo OEM en este momento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParts('');
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
    fetchParts(searchInput);
  };

  const handleQuickFilter = (term) => {
    setSearchInput(term);
    setActiveQuery(term);
    fetchParts(term);
  };

  const dashboardPath = user ? getDashboardPathForRole(user.role) : '/login';

  return (
    <div className="pb-10">
      {/* Hero Section */}
      <section className="pb-10">
        <div className="ios-card-lg relative overflow-hidden p-7 sm:p-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#F3E8FF] opacity-80 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-24 h-64 w-64 rounded-full bg-[#F3E8FF]/60 blur-3xl" />

          <div className="relative z-10 max-w-3xl">
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
              Catálogo Técnico OEM · Costa Rica · Ley N.° 8968
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#09090B] sm:text-5xl sm:leading-[1.08]">
              Repuestos OEM exactos para tu motocicleta, con respaldo técnico y trazabilidad real.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#52525B] sm:text-lg">
              Verifica compatibilidad por número de parte oficial, identifica supersecciones de fábrica y compara inventario local en talleres autorizados de Costa Rica o importación integral indexada al BCCR y Hacienda.
            </p>

            {/* Live OEM Search Bar */}
            <form onSubmit={handleSearchSubmit} className="mt-8">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar por código OEM, pieza o marca (ej. filtro, KTM, 90136005000)..."
                    aria-label="Buscar repuesto OEM"
                    className="ios-input pl-11"
                  />
                </div>
                <button type="submit" className="ios-btn-primary shrink-0 px-7">
                  <Search className="h-4 w-4" />
                  Buscar OEM
                </button>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#52525B]">Búsquedas rápidas:</span>
                {QUICK_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleQuickFilter(term)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      activeQuery.toLowerCase() === term.toLowerCase()
                        ? 'bg-[#6D28D9] text-white'
                        : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF] hover:text-[#6D28D9]'
                    }`}
                  >
                    {term}
                  </button>
                ))}
                {activeQuery && (
                  <button
                    type="button"
                    onClick={() => handleQuickFilter('')}
                    className="rounded-full px-3 py-1 text-xs font-medium text-[#6D28D9] hover:bg-[#F3E8FF]"
                  >
                    Limpiar filtro
                  </button>
                )}
              </div>
            </form>

            {/* Primary CTA Buttons */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <Link to={dashboardPath} className="ios-btn-primary">
                  Ir a mi Panel ({user?.role})
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link to="/registro-comprador" className="ios-btn-primary">
                    Crear cuenta de comprador
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/registro-taller" className="ios-btn-secondary">
                    Afiliar Taller Autorizado
                  </Link>
                </>
              )}
              <Link
                to="/legal"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#52525B] hover:text-[#6D28D9]"
              >
                <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
                Privacidad Ley N.° 8968
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Brands Grid */}
      <section className="py-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
              Compatibilidad Oficial
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B]">
              Marcas soportadas en catálogo
            </h2>
          </div>
          <p className="text-xs text-[#52525B]">
            Haz clic en una marca para filtrar piezas verificadas en vivo.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {SUPPORTED_BRANDS.map((brand) => {
            const isSelected = activeQuery.toLowerCase() === brand.sampleQuery.toLowerCase();
            return (
              <button
                key={brand.name}
                type="button"
                onClick={() => handleQuickFilter(brand.sampleQuery)}
                className={`ios-card p-4 text-left hover:-translate-y-0.5 ${
                  isSelected
                    ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                    : 'hover:border-[#6D28D9]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#09090B]">{brand.name}</span>
                  <span className="h-2 w-2 rounded-full bg-[#9D00FF]" />
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-[#52525B]">{brand.segment}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Verified OEM Parts Preview */}
      <section className="py-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
              Consulta en Vivo · MySQL + BCCR
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B]">
              {activeQuery
                ? `Resultados OEM para "${activeQuery}"`
                : 'Piezas OEM verificadas disponibles'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            {exchangeRate && (
              <div className="ios-card flex items-center gap-2 px-3.5 py-2">
                <span className="text-xs text-[#52525B]">Tipo de cambio venta:</span>
                <span className="font-mono-tech text-xs font-semibold text-[#09090B]">
                  ₡{Number(exchangeRate.sell_rate).toFixed(2)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => fetchParts(activeQuery)}
              disabled={loading}
              className="ios-btn-secondary px-3.5 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="ios-card flex items-start gap-3 border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Backend sin respuesta en {httpClient.defaults.baseURL}</p>
              <p className="mt-0.5 text-xs text-amber-800">{errorMsg}</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="ios-card h-56 animate-pulse p-5">
                <div className="h-4 w-24 rounded bg-[#F5F5F7]" />
                <div className="mt-4 h-5 w-3/4 rounded bg-[#F5F5F7]" />
                <div className="mt-2 h-4 w-1/2 rounded bg-[#F5F5F7]" />
                <div className="mt-8 h-10 w-full rounded-xl bg-[#F5F5F7]" />
              </div>
            ))}
          </div>
        ) : parts.length === 0 && !errorMsg ? (
          <div className="ios-card p-10 text-center">
            <p className="text-base font-semibold text-[#09090B]">
              No se encontraron piezas para "{activeQuery}".
            </p>
            <p className="mt-1 text-sm text-[#52525B]">
              Prueba con otro código OEM, nombre de sistema o limpia el filtro actual.
            </p>
            <button
              type="button"
              onClick={() => handleQuickFilter('')}
              className="ios-btn-secondary mt-5"
            >
              Ver catálogo general
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {parts.map((part) => (
                <article key={part.id} className="ios-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                        {part.oem_code}
                      </span>
                      <span className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52525B]">
                        {part.system_name || 'Sistema OEM'}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-[#09090B]">{part.name}</h3>

                    {part.motorcycle && (
                      <p className="mt-1 text-xs font-medium text-[#52525B]">
                        {part.motorcycle.brand} {part.motorcycle.model} ·{' '}
                        <span className="font-mono-tech">{part.motorcycle.year}</span>
                      </p>
                    )}

                    {part.superseded_by_code && (
                      <div className="mt-2.5 rounded-xl bg-[#F3E8FF]/70 px-3 py-1.5 text-[11px] text-[#6D28D9]">
                        Supersección oficial:{' '}
                        <span className="font-mono-tech font-semibold">
                          {part.superseded_by_code}
                        </span>
                      </div>
                    )}

                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                      {part.description || 'Componente original con especificación de fábrica.'}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-[#E5E7EB] pt-4">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-[#52525B]">
                          Referencia OEM
                        </span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono-tech text-lg font-bold text-[#09090B]">
                            {formatUsd(part.reference_usd)}
                          </span>
                          <span className="font-mono-tech text-xs font-medium text-[#52525B]">
                            ({formatCrc(part.reference_crc)})
                          </span>
                        </div>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          part.approved_offers_count > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F5F5F7] text-[#52525B]'
                        }`}
                      >
                        {part.approved_offers_count > 0
                          ? `${part.approved_offers_count} taller(es) CR`
                          : 'Importación OEM'}
                      </span>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 text-[#52525B]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                        {part.verification_level || 'verificado'}
                      </span>
                      <Link
                        to={isAuthenticated ? dashboardPath : '/login'}
                        className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                      >
                        Ver en catálogo
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {totalParts > parts.length && (
              <div className="mt-5 text-center">
                <p className="text-xs text-[#52525B]">
                  Mostrando <span className="font-mono-tech font-semibold">{parts.length}</span> de{' '}
                  <span className="font-mono-tech font-semibold">{totalParts}</span> piezas OEM
                  indexadas. Inicia sesión para acceder al visor 3D interactivo y cotizador completo.
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* Comparison Section: Contacto Directo vs Logistica Integral */}
      <section className="py-8">
        <div className="mb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
            Modalidades de Abastecimiento
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B]">
            Contacto Directo vs. Logística Integral
          </h2>
          <p className="mt-1 text-sm text-[#52525B]">
            Elige disponibilidad inmediata en talleres costarricenses verificados o importación controlada paso a paso.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Direct Contact Card */}
          <div className="ios-card-lg p-7">
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
                <Store className="h-5 w-5" />
              </div>
              <span className="ios-pill bg-[#F5F5F7] text-[#18181B]">Stock Local en CR</span>
            </div>

            <h3 className="mt-5 text-xl font-bold text-[#09090B]">
              Contacto Directo con Taller Autorizado
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
              Conecta sin fricción con talleres mecánicos y distribuidores previamente auditados en las 7 provincias.
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#18181B]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
                Inventario local revisado y aprobado antes de publicarse en producción.
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
                Retiro rápido en sucursal o coordinación directa de instalación técnica.
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
                Precios publicados en colones y dólares con referencia OEM oficial.
              </li>
            </ul>
          </div>

          {/* Integral Logistics Card */}
          <div className="ios-card-lg border-[#6D28D9]/25 p-7">
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#6D28D9] text-white">
                <Truck className="h-5 w-5" />
              </div>
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">Trazabilidad Completa</span>
            </div>

            <h3 className="mt-5 text-xl font-bold text-[#09090B]">
              Logística Integral APEX + Cálculo Aduanero
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
              Cuando una pieza requiere pedido especial de fábrica, gestionamos cotización determinista y seguimiento integral.
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#18181B]">
              <li className="flex items-start gap-2.5">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#9D00FF]" />
                Desglose determinista de valor CIF, arancel de Hacienda, IVA 13% y tipo de cambio BCCR.
              </li>
              <li className="flex items-start gap-2.5">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#9D00FF]" />
                Soporte de citas técnicas verificadas mediante RAG normativo y documentación OEM.
              </li>
              <li className="flex items-start gap-2.5">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#9D00FF]" />
                Respaldo de garantías, reclamos formales y bitácora auditable por transacción.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
