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

  // Asistente IA rápido (Agente 08 RAG / Agente 01 Búsqueda)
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

  return (
    <div className="space-y-6">
      {/* Saludo Ejecutivo Apple Style */}
      <section className="ios-card-lg relative overflow-hidden p-7 sm:p-9">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#F3E8FF] opacity-80 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Sparkles className="h-3.5 w-3.5 text-[#9D00FF]" />
              Portal del Comprador · APEX OEM CR
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Hola, {user?.full_name?.split(' ')[0] || 'Piloto'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Supervisa tus motocicletas registradas, explora ensamblajes 3D OEM, compara ofertas locales en Costa Rica frente a importación y monitorea tus pedidos.
            </p>
          </div>

          <button
            type="button"
            onClick={loadSummary}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar resumen
          </button>
        </div>

        {/* 3 KPIs Principales */}
        <div className="relative z-10 mt-7 grid gap-4 sm:grid-cols-3">
          <Link to="/comprador/garaje" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Mi Garaje</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                <Bike className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : garage.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">
              {garage.length > 0
                ? `${garage[0]?.motorcycle?.brand || ''} ${garage[0]?.motorcycle?.model || ''}`
                : 'Agrega tu motocicleta para filtrar piezas exactas'}
            </p>
          </Link>

          <Link to="/comprador/ordenes" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Órdenes Activas</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                <PackageCheck className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : activeOrders.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">
              Total histórico:{' '}
              <span className="font-mono-tech font-semibold text-[#18181B]">{orders.length}</span>{' '}
              orden(es) · Ver tracking →
            </p>
          </Link>

          <Link to="/comprador/wishlist" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Lista de Deseos</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
                <Heart className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : wishlist.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">
              {triggeredAlerts.length > 0 ? (
                <span className="font-semibold text-emerald-700">
                  {triggeredAlerts.length} con stock local o meta alcanzada
                </span>
              ) : (
                'Monitoreo automático de precio y stock CR'
              )}
            </p>
          </Link>
        </div>
      </section>

      {/* Accesos Directos */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/comprador/visor-3d"
          className="ios-card flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#6D28D9] text-white">
              <Box className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Visor 3D OEM</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Inspección interactiva con vista explosionada, rayos X y Agente 03.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Abrir Estudio 3D <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/comprador/catalogo"
          className="ios-card flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <Search className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Explorador OEM</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Busca por código OEM, sistema mecánico o motocicleta de tu garaje.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Explorar Catálogo <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/comprador/catalogo?tab=kits"
          className="ios-card flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <Wrench className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Kits de Mantenimiento</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Paquetes por intervalo de horas/kilómetros con precio comparado.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Ver Kits OEM <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/comprador/garaje"
          className="ios-card flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <Bike className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Mi Garaje y Agente 02</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Registra tu motocicleta y valida compatibilidad OEM en 1 clic.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Gestionar Garaje <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>

      {/* Fila inferior: Garaje/Deseos + Asistente IA Rápido */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Resumen Lista de Deseos y Órdenes Recientes */}
        <div className="ios-card-lg p-6 lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#09090B]">
                Seguimiento de Deseos y Órdenes
              </h2>
              <p className="text-xs text-[#52525B]">
                Datos sincronizados en tiempo real con MySQL y alertas de inventario CR.
              </p>
            </div>
            <Link
              to="/comprador/catalogo"
              className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
            >
              Ver catálogo →
            </Link>
          </div>

          {wishlist.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                Lista de Deseos ({wishlist.length})
              </p>
              {wishlist.slice(0, 3).map((item) => (
                <Link
                  key={item.id}
                  to={`/comprador/piezas/${item.oem_part_id}`}
                  className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 hover:border-[#6D28D9]/40 transition"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                        {item.oemPart?.oem_code || `OEM #${item.oem_part_id}`}
                      </span>
                      {item.has_local_stock && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Stock en CR
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#09090B]">
                      {item.oemPart?.name || 'Repuesto OEM'}
                    </p>
                  </div>

                  <div className="text-right font-mono-tech">
                    <div className="text-xs font-bold text-[#09090B]">
                      {item.current_best_crc ? formatCrc(item.current_best_crc) : 'Sin oferta'}
                    </div>
                    <div className="text-[11px] text-[#52525B]">
                      {item.current_best_usd ? `$${Number(item.current_best_usd).toFixed(2)}` : '—'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              Órdenes Recientes ({orders.length})
            </p>
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs text-[#52525B]">
                Aún no registras órdenes. Explora el catálogo OEM para comparar talleres en Costa Rica vs. importación directa.
              </div>
            ) : (
              orders.slice(0, 3).map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        Orden #{order.id}
                      </span>
                      <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#52525B]">
                      Modalidad: {order.acquisition_mode} ·{' '}
                      {order.latest_milestone?.description || 'Registrada en plataforma'}
                    </p>
                  </div>
                  <div className="font-mono-tech text-right font-bold text-[#09090B]">
                    {formatCrc(order.total_crc)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Asistente IA Normativo y Técnico (Agente 08 RAG) */}
        <div className="ios-card-lg p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#09090B]">Asistente IA APEX (RAG)</h2>
                <p className="text-xs text-[#52525B]">
                  Agente 08 · Consultas verificables con citas documentales.
                </p>
              </div>
            </div>

            <form onSubmit={handleAskAssistant} className="mt-4 space-y-3">
              <textarea
                rows={3}
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ej. ¿Cómo se calculan el IVA e impuestos aduanales en logística integral o mis derechos Ley 8968?"
                className="ios-input resize-none text-xs"
              />
              <button type="submit" disabled={aiLoading} className="ios-btn-primary w-full py-2.5 text-xs">
                {aiLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {aiLoading ? 'Consultando base RAG...' : 'Consultar Asistente IA'}
              </button>
            </form>

            {aiError && (
              <div className="mt-3 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{aiError}</span>
              </div>
            )}

            {aiAnswer && (
              <div className="mt-4 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-4 text-xs space-y-2">
                <p className="leading-relaxed text-[#18181B]">{aiAnswer.summary}</p>
                {Array.isArray(aiAnswer.sources_cited) && aiAnswer.sources_cited.length > 0 && (
                  <div className="flex items-start gap-1.5 text-[11px] text-[#6D28D9]">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>Fuentes: {aiAnswer.sources_cited.join(' · ')}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#E5E7EB] pt-3">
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
      </section>
    </div>
  );
}

export default BuyerDashboardPage;
