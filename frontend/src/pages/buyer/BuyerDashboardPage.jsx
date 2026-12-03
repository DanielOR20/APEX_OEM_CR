import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Box,
  Cpu,
  Heart,
  PackageCheck,
  Search,
  Sparkles,
  Wrench,
  ArrowRight,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function BuyerDashboardPage() {
  const { user } = useAuth();

  const [garage, setGarage] = useState([]);
  const [orders, setOrders] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);

  // Asistente IA rápido & pestaña activa sin scroll
  const [activeTab, setActiveTab] = useState('seguimiento');
  const [ordersPage, setOrdersPage] = useState(1);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiAnswer, setAiAnswer] = useState(null);

  const loadSummary = async () => {
    setLoading(true);
    const [garageRes, ordersRes, wishRes] = await Promise.allSettled([
      httpClient.get('/catalog/garage'),
      httpClient.get('/orders/my-orders'),
      httpClient.get('/wishlist'),
    ]);

    if (garageRes.status === 'fulfilled') {
      const items = garageRes.value.data?.data;
      setGarage(Array.isArray(items) ? items : []);
    }
    if (ordersRes.status === 'fulfilled') {
      const items = ordersRes.value.data?.data;
      setOrders(Array.isArray(items) ? items : []);
    }
    if (wishRes.status === 'fulfilled') {
      const items = wishRes.value.data?.data;
      setWishlist(Array.isArray(items) ? items : []);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleAskAssistant = async (e) => {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    setAiError('');

    try {
      const { data } = await httpClient.post('/ai/agents/8/execute', {
        question: aiQuestion.trim(),
      });
      setAiAnswer(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setAiError(apiErr.message || 'No se pudo consultar al asistente normativo.');
    } finally {
      setAiLoading(false);
    }
  };

  const activeOrders = orders.filter(
    (o) => !['entregada', 'cancelada'].includes(String(o.status || '').toLowerCase())
  );
  const triggeredAlerts = wishlist.filter((w) => w.price_alert_met || w.has_local_stock);
  const {
    pageItems: pagedOrders,
    currentPage: safeOrderPage,
    totalPages: totalOrderPages,
    totalItems: totalOrders,
  } = paginateItems(orders, ordersPage, 3);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Saludo Ejecutivo + KPIs + Accesos Directos Compactos */}
      <section className="ios-card-lg shrink-0 relative overflow-hidden p-4 space-y-3">
        <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-[#F3E8FF] opacity-75 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Sparkles className="h-3 w-3 text-[#9D00FF]" />
                Portal del Comprador · APEX OEM CR
              </span>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                Hola, {user?.full_name?.split(' ')[0] || 'Piloto'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={loadSummary}
            disabled={loading}
            className="ios-btn-secondary py-1.5 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="relative z-10 grid gap-2.5 sm:grid-cols-3">
          <Link to="/comprador/garaje" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Mi Garaje</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : garage.length}
              </div>
              <p className="truncate text-[11px] text-[#52525B]">
                {garage.length > 0
                  ? `${garage[0]?.motorcycle?.brand || ''} ${garage[0]?.motorcycle?.model || ''}`
                  : 'Agrega tu moto'}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
              <Bike className="h-4 w-4" />
            </div>
          </Link>

          <Link to="/comprador/ordenes" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Órdenes Activas</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : activeOrders.length}
              </div>
              <p className="text-[11px] text-[#52525B]">
                Histórico: <span className="font-mono-tech font-semibold">{orders.length}</span> · Tracking →
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
              <PackageCheck className="h-4 w-4" />
            </div>
          </Link>

          <Link to="/comprador/wishlist" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Lista de Deseos</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : wishlist.length}
              </div>
              <p className="truncate text-[11px] text-[#52525B]">
                {triggeredAlerts.length > 0 ? (
                  <span className="font-semibold text-emerald-700">
                    {triggeredAlerts.length} con stock o meta
                  </span>
                ) : (
                  'Alertas automáticas CR'
                )}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
              <Heart className="h-4 w-4" />
            </div>
          </Link>
        </div>

        {/* Barra de Accesos Rápidos */}
        <div className="relative z-10 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Link
            to="/comprador/visor-3d"
            className="flex items-center justify-between rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/45 px-3 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5" />
              Visor 3D OEM
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/comprador/catalogo"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 text-[#6D28D9]" />
              Explorador OEM
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
          <Link
            to="/comprador/catalogo?tab=kits"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-[#6D28D9]" />
              Kits Mantenimiento
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
          <Link
            to="/comprador/garaje"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Bike className="h-3.5 w-3.5 text-[#6D28D9]" />
              Mi Garaje y Compatibilidad
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
        </div>
      </section>

      {/* Segmented Tabs Inferiores */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <IosSegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'seguimiento', label: 'Seguimiento de Deseos y Órdenes' },
            { id: 'ia', label: 'Asistente Técnico APEX' },
          ]}
        />
        <Link to="/comprador/solicitudes" className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]">
          Ir a Solicitudes y Ofertas →
        </Link>
      </div>

      {/* Área Principal Sin Scroll */}
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {activeTab === 'seguimiento' ? (
          <div className="grid flex-1 min-h-0 gap-3 lg:grid-cols-12 overflow-hidden">
            {/* Órdenes Recientes Paginadas */}
            <div className="ios-card-lg flex flex-col justify-between gap-2 overflow-hidden p-4 lg:col-span-7">
              <div className="flex shrink-0 items-center justify-between">
                <h2 className="text-sm font-bold text-[#09090B]">
                  Órdenes Recientes ({orders.length})
                </h2>
                <Link
                  to="/comprador/ordenes"
                  className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                >
                  Ver todas →
                </Link>
              </div>

              {orders.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-center text-xs text-[#52525B]">
                  Aún no registras órdenes. Explora el catálogo OEM para comparar talleres en CR vs. importación.
                </div>
              ) : (
                <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
                  {pagedOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-3 text-xs"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech font-bold text-[#09090B]">
                            Orden #{order.id}
                          </span>
                          <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                            {order.status}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                          Modalidad: {order.acquisition_mode} ·{' '}
                          {order.latest_milestone?.description || 'Registrada en plataforma'}
                        </p>
                      </div>
                      <div className="shrink-0 font-mono-tech text-right font-bold text-[#09090B]">
                        {formatCrc(order.total_crc)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <IosPagination
                currentPage={safeOrderPage}
                totalPages={totalOrderPages}
                totalItems={totalOrders}
                itemLabel="órdenes"
                onPageChange={setOrdersPage}
              />
            </div>

            {/* Wishlist Top */}
            <div className="ios-card-lg flex flex-col justify-between gap-2 overflow-hidden p-4 lg:col-span-5">
              <div className="flex shrink-0 items-center justify-between">
                <h2 className="text-sm font-bold text-[#09090B]">
                  Lista de Deseos ({wishlist.length})
                </h2>
                <Link
                  to="/comprador/wishlist"
                  className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                >
                  Gestionar →
                </Link>
              </div>

              {wishlist.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-center text-xs text-[#52525B]">
                  Guarda piezas OEM para monitorear caídas de precio y stock en Costa Rica.
                </div>
              ) : (
                <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
                  {wishlist.slice(0, 3).map((item) => (
                    <Link
                      key={item.id}
                      to={`/comprador/piezas/${item.oem_part_id}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-2.5 hover:border-[#6D28D9]/40 transition"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PartImage
                          compact
                          src={item.oemPart?.image_url}
                          brand={item.oemPart?.motorcycle?.brand}
                          systemName={item.oemPart?.system_name}
                          partName={item.oemPart?.name}
                          className="h-14 w-14 shrink-0 rounded-xl"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                              {item.oemPart?.oem_code || `OEM #${item.oem_part_id}`}
                            </span>
                            {item.has_local_stock && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Stock CR
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs font-semibold text-[#09090B]">
                            {item.oemPart?.name || 'Repuesto OEM'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono-tech">
                        <div className="text-xs font-bold text-[#09090B]">
                          {item.current_best_crc ? formatCrc(item.current_best_crc) : 'Sin oferta'}
                        </div>
                        <div className="text-[10px] text-[#52525B]">
                          {item.current_best_usd ? `$${Number(item.current_best_usd).toFixed(2)}` : '—'}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <Link to="/comprador/catalogo" className="ios-btn-secondary w-full py-2 text-xs">
                Explorar Catálogo OEM
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          /* Tab Asistente Técnico APEX */
          <div className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-5">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#09090B]">Asistente Técnico APEX</h2>
                  <p className="text-xs text-[#52525B]">
                    Consultas sobre piezas OEM, cálculo aduanal y privacidad conforme a la Ley N.° 8968.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  '¿Qué cubre el 13% IVA en importación?',
                  '¿Qué garantiza un taller aprobado?',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setAiQuestion(prompt)}
                    className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-[11px] text-[#52525B] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAskAssistant} className="flex shrink-0 gap-2">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ej. ¿Cómo se calculan el IVA e impuestos aduanales en logística integral o mis derechos Ley 8968?"
                className="ios-input py-2 text-xs"
              />
              <button type="submit" disabled={aiLoading} className="ios-btn-primary shrink-0 px-5 py-2 text-xs">
                {aiLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {aiLoading ? 'Consultando...' : 'Consultar Asistente'}
              </button>
            </form>

            {aiError && (
              <div className="flex shrink-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{aiError}</span>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs">
              {aiAnswer ? (
                <div className="space-y-2">
                  <p className="leading-relaxed text-[#18181B]">{aiAnswer.summary}</p>
                  {Array.isArray(aiAnswer.sources_cited) && aiAnswer.sources_cited.length > 0 && (
                    <div className="flex items-start gap-1.5 text-[11px] text-[#6D28D9]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>Fuentes: {aiAnswer.sources_cited.join(' · ')}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[#52525B]">
                  Escribe tu pregunta arriba o selecciona una consulta rápida para obtener una respuesta verificada con citas normativas de Costa Rica.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default BuyerDashboardPage;
