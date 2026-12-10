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
  Award,
  ShieldCheck,
  Ticket,
  Store,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { checkoutAndLoyaltyController } from '../../controllers/checkoutAndLoyaltyController.js';
import {
  IosModal,
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';
import {
  ApexBarChartCard,
  ApexDonutChartCard,
} from '../../components/ui/ApexCharts';

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function BuyerDashboardPage({ embedded = false } = {}) {
  const { user } = useAuth();

  const [garage, setGarage] = useState([]);
  const [orders, setOrders] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [loyaltyStatus, setLoyaltyStatus] = useState(null);
  const [buyerCharts, setBuyerCharts] = useState({
    ordersByStatus: [],
    spendingBySystem: [],
    garageMaintenanceProgress: [],
  });
  const [buyerMetrics, setBuyerMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modal APEX Pass (Lealtad y Canje de Cupón)
  const [apexPassOpen, setApexPassOpen] = useState(false);
  const [selectedVoucherWorkshopId, setSelectedVoucherWorkshopId] = useState('');
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);
  const [voucherResult, setVoucherResult] = useState(null);
  const [voucherError, setVoucherError] = useState('');

  // Asistente IA rápido & pestaña activa sin scroll
  const [activeTab, setActiveTab] = useState('seguimiento');
  const [ordersPage, setOrdersPage] = useState(1);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiAnswer, setAiAnswer] = useState(null);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const overview = await checkoutAndLoyaltyController.loadBuyerDashboardOverview();
      setGarage(Array.isArray(overview.garage) ? overview.garage : []);
      setOrders(Array.isArray(overview.orders) ? overview.orders : []);
      setWishlist(Array.isArray(overview.wishlist) ? overview.wishlist : []);
      setBuyerCharts(
        overview.charts || {
          ordersByStatus: [],
          spendingBySystem: [],
          garageMaintenanceProgress: [],
        }
      );
      setBuyerMetrics(overview.buyerMetrics || null);
      const payload = overview.loyaltyStatus || null;
      setLoyaltyStatus(payload);
      const firstWsId = payload?.partner_workshops?.[0]?.id;
      if (firstWsId) setSelectedVoucherWorkshopId(String(firstWsId));
    } finally {
      setLoading(false);
    }
  };

  const handleRedeemFreeVoucher = async (e) => {
    e.preventDefault();
    if (!selectedVoucherWorkshopId) return;
    setRedeemingVoucher(true);
    setVoucherError('');
    try {
      const voucherData = await checkoutAndLoyaltyController.redeemFreeMaintenanceVoucher(
        Number(selectedVoucherWorkshopId)
      );
      setVoucherResult(voucherData || null);
      await loadSummary();
    } catch (err) {
      const apiErr = checkoutAndLoyaltyController.extractError(err);
      setVoucherError(apiErr.message || 'No se pudo generar el cupón de mantenimiento gratis.');
    } finally {
      setRedeemingVoucher(false);
    }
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
      const answerData = await checkoutAndLoyaltyController.askNormativeComplianceAssistant(
        aiQuestion.trim(),
        {
          motorcycle_id: garage[0]?.motorcycle_id || undefined,
          garage_vehicles: garage.map((g) => ({
            motorcycle_id: g.motorcycle_id,
            brand: g.motorcycle?.brand || '',
            model: g.motorcycle?.model || '',
            year: g.motorcycle?.year || null,
          })),
          active_orders: activeOrders.map((o) => ({
            id: o.id,
            order_code: o.order_code,
            status: o.status,
          })),
        }
      );
      setAiAnswer(answerData || null);
    } catch (err) {
      const apiErr = checkoutAndLoyaltyController.extractError(err);
      setAiError(apiErr.message || 'No se pudo consultar al asistente técnico.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunSpecializedAgent = async (agentKey) => {
    setAiLoading(true);
    setAiError('');
    try {
      const result = await checkoutAndLoyaltyController.executeSpecializedAgent({
        agent_key: agentKey,
        motorcycle_id: garage[0]?.motorcycle_id || undefined,
        query: aiQuestion.trim() || undefined,
      });
      setAiAnswer(result || null);
    } catch (err) {
      const apiErr = checkoutAndLoyaltyController.extractError(err);
      setAiError(apiErr.message || 'No se pudo ejecutar el agente especializado.');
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
    <div
      className={
        embedded
          ? 'flex flex-col gap-3'
          : 'flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden'
      }
    >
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

        <div className="relative z-10 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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

          {/* Tarjeta APEX Pass · Lealtad y Confianza (4 sellos = 1 gratis) */}
          <button
            type="button"
            onClick={() => {
              setVoucherError('');
              setApexPassOpen(true);
            }}
            className="ios-card flex flex-col justify-between border-[#6D28D9]/30 bg-gradient-to-br from-[#FFFFFF] via-[#FAF5FF] to-[#F3E8FF]/70 p-3 text-left transition hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6D28D9]">
                <Award className="h-3.5 w-3.5 text-[#9D00FF]" />
                APEX Pass · Lealtad
              </span>
              {loyaltyStatus?.trust_progress?.is_trusted_customer ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800">
                  Cliente de Confianza
                </span>
              ) : (
                <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono-tech text-[9px] font-semibold text-[#52525B]">
                  {loyaltyStatus?.trust_progress?.completed_orders_count ?? 0}/3 compras
                </span>
              )}
            </div>

            {/* 4 sellos visuales */}
            <div className="my-1.5 flex items-center gap-1.5">
              {(loyaltyStatus?.maintenance_progress?.stamps || [1, 2, 3, 4].map((n) => ({ stamp_number: n, filled: false }))).map((stamp) => (
                <div
                  key={stamp.stamp_number}
                  className={`flex h-6 flex-1 items-center justify-center rounded-lg font-mono-tech text-[10px] font-bold transition ${
                    stamp.filled
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'border border-dashed border-[#D4D4D8] bg-white text-[#71717A]'
                  }`}
                >
                  {stamp.filled ? '✓' : stamp.stamp_number}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between w-full text-[10px]">
              <span className="truncate font-medium text-[#18181B]">
                {(loyaltyStatus?.maintenance_progress?.free_vouchers_available || 0) > 0
                  ? `${loyaltyStatus.maintenance_progress.free_vouchers_available} cupón gratis disponible`
                  : `${loyaltyStatus?.maintenance_progress?.stamps_completed_in_cycle ?? 0}/4 servicios (4 = 1 gratis)`}
              </span>
              <span className="shrink-0 font-semibold text-[#6D28D9]">Canjear →</span>
            </div>
          </button>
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
      <div
        className={
          embedded
            ? 'flex flex-col gap-3'
            : 'flex flex-1 min-h-0 flex-col overflow-hidden'
        }
      >
        {activeTab === 'seguimiento' ? (
          <div
            className={
              embedded
                ? 'flex flex-col gap-3'
                : 'flex flex-1 min-h-0 flex-col gap-3 apple-scroll pb-6 pr-1'
            }
          >
            <section className="grid shrink-0 gap-3 lg:grid-cols-3">
              <ApexBarChartCard
                title="Inversión por Sistema OEM"
                subtitle="Total invertido en USD/CRC según categoría mecánica"
                badge={
                  buyerMetrics?.total_spent_usd
                    ? `$${Number(buyerMetrics.total_spent_usd).toFixed(2)}`
                    : undefined
                }
                data={buyerCharts.spendingBySystem}
                labelKey="label"
                valueKey="total_usd"
                valueLabel="Invertido"
                valueFormat="usd"
                secondaryKey="total_crc"
                secondaryLabel="Colones"
                secondaryFormat="crc"
                orientation="horizontal"
                loading={loading}
                emptyMessage="Realiza pedidos OEM para visualizar tu inversión por sistema."
              />

              <ApexDonutChartCard
                title="Estado de Mis Pedidos"
                subtitle="Seguimiento real de órdenes confirmadas y entregadas"
                badge={`${orders.length} pedidos`}
                data={buyerCharts.ordersByStatus}
                labelKey="label"
                valueKey="count"
                centerLabel="Pedidos"
                loading={loading}
                emptyMessage="Aún no registras pedidos en la plataforma."
              />

              <ApexBarChartCard
                title="Mantenimiento por Horómetro"
                subtitle="Avance % de desgaste respecto al intervalo OEM en garaje"
                badge={`${garage.length} motos`}
                data={buyerCharts.garageMaintenanceProgress}
                labelKey="label"
                valueKey="progress_pct"
                valueLabel="Desgaste"
                valueFormat="pct"
                maxValue={100}
                secondaryKey="hours_used"
                secondaryLabel="Uso (h)"
                secondaryFormat="number"
                orientation="horizontal"
                colorByItem={(item) =>
                  item?.alert_level === 'red'
                    ? '#DC2626'
                    : item?.alert_level === 'amber'
                      ? '#D97706'
                      : '#059669'
                }
                loading={loading}
                emptyMessage="Registra tu moto y sincroniza horas de motor para ver alertas."
              />
            </section>

            <div className="grid shrink-0 gap-3 lg:grid-cols-12">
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
                      <div className="shrink-0 text-right space-y-1">
                        <div className="font-mono-tech font-bold text-[#09090B]">
                          {formatCrc(order.total_crc)}
                        </div>
                        <Link
                          to="/comprador/ordenes"
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                        >
                          Tracking
                          <ArrowRight className="h-3 w-3" />
                        </Link>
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
                  { key: 'compatibility', label: '1. Compatibilidad Garaje OEM' },
                  { key: 'customs_quote', label: '2. Cotizador BCCR e IVA 13%' },
                  { key: 'motor_hours_diagnosis', label: '3. Diagnóstico Horómetro' },
                ].map((agentBtn) => (
                  <button
                    key={agentBtn.key}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleRunSpecializedAgent(agentBtn.key)}
                    className="rounded-full border border-[#6D28D9]/30 bg-[#F3E8FF]/70 px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] hover:bg-[#F3E8FF] disabled:opacity-50"
                  >
                    {agentBtn.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAskAssistant} className="flex shrink-0 gap-2">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Consulta código OEM, cálculo IVA 13% BCCR o diagnóstico por horas de tu moto..."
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

            <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs">
              {aiAnswer ? (
                <div className="space-y-2.5">
                  {aiAnswer.agent_name && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9] border border-[#E5E7EB]">
                      <Cpu className="h-3 w-3" />
                      {aiAnswer.agent_name}
                    </div>
                  )}
                  <p className="leading-relaxed text-[#18181B]">{aiAnswer.reply || aiAnswer.summary}</p>
                  {Array.isArray(aiAnswer.sources_cited) && aiAnswer.sources_cited.length > 0 && (
                    <div className="flex items-start gap-1.5 text-[11px] text-[#6D28D9]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>Fuentes reales: {aiAnswer.sources_cited.join(' · ')}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[#52525B]">
                  Ejecuta uno de los 3 agentes conectados a Sequelize ORM o escribe tu pregunta para obtener compatibilidad real, desglose aduanal BCCR o diagnóstico de horómetro.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Detalle APEX Pass · 4 Sellos = 1 Mantenimiento Gratis + Nivel de Confianza */}
      <IosModal
        open={apexPassOpen}
        onClose={() => setApexPassOpen(false)}
        title="APEX Pass · Lealtad y Confianza"
        subtitle="Acumula 4 mantenimientos o cambios de aceite y obtén 1 servicio gratis en talleres en convenio"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] to-white p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#6D28D9]">Tarjeta de Mantenimientos</span>
                <span className="font-mono-tech text-xs font-bold text-[#09090B]">
                  {loyaltyStatus?.maintenance_progress?.stamps_completed_in_cycle ?? 0}/4
                </span>
              </div>
              <div className="flex gap-2">
                {(loyaltyStatus?.maintenance_progress?.stamps || []).map((s) => (
                  <div
                    key={s.stamp_number}
                    className={`flex h-9 flex-1 items-center justify-center rounded-xl font-mono-tech text-xs font-bold ${
                      s.filled
                        ? 'bg-[#6D28D9] text-white'
                        : 'border border-dashed border-[#C4B5FD] bg-white text-[#71717A]'
                    }`}
                  >
                    {s.filled ? '✓' : `#${s.stamp_number}`}
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#52525B]">
                {loyaltyStatus?.maintenance_progress?.label || 'Registra tus servicios en un taller en convenio APEX.'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#09090B]">Nivel Cliente de Confianza</span>
                {loyaltyStatus?.trust_progress?.is_trusted_customer ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                ) : null}
              </div>
              <p className="font-mono-tech text-sm font-bold text-[#6D28D9]">
                {loyaltyStatus?.trust_progress?.label || '0/3 compras verificadas'}
              </p>
              <p className="text-[11px] text-[#52525B]">
                {loyaltyStatus?.trust_progress?.is_trusted_customer
                  ? `Pago en Efectivo al Recibir habilitado hasta $${loyaltyStatus.trust_progress.cod_max_limit_usd} USD.`
                  : loyaltyStatus?.trust_progress?.lock_reason ||
                    'Completa 3 órdenes entregadas o $250 USD en compras verificadas.'}
              </p>
            </div>
          </div>

          {voucherError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{voucherError}</span>
            </div>
          )}

          {voucherResult && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-800">Cupón Gratis Emitido (Uso Único)</span>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-mono-tech font-bold text-emerald-700">
                  {voucherResult.voucher_code}
                </span>
              </div>
              <p className="text-[11px] text-emerald-900">
                Presenta este código en <strong>{voucherResult.workshop?.business_name}</strong> ({voucherResult.workshop?.agreement_code}) para liquidar tu mantenimiento gratuito.
              </p>
            </div>
          )}

          {(loyaltyStatus?.active_vouchers || []).length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-[#09090B]">Tus Cupones Activos</h3>
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                {loyaltyStatus.active_vouchers.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono-tech font-bold text-[#6D28D9]">{v.voucher_code}</span>
                      <p className="text-[10px] text-[#52525B]">
                        {v.workshop_name} · Estado: {v.voucher_status}
                      </p>
                    </div>
                    <Ticket className="h-4 w-4 text-[#6D28D9]" />
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleRedeemFreeVoucher} className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                <Store className="h-3.5 w-3.5 text-[#6D28D9]" />
                Canjear Mantenimiento Gratis en Taller en Convenio
              </span>
              <span className="font-mono-tech text-[11px] font-bold text-[#6D28D9]">
                Disponibles: {loyaltyStatus?.maintenance_progress?.free_vouchers_available ?? 0}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedVoucherWorkshopId}
                onChange={(e) => setSelectedVoucherWorkshopId(e.target.value)}
                className="ios-input py-2 text-xs"
              >
                {(loyaltyStatus?.partner_workshops || []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.business_name} ({w.canton}, {w.province} · {w.agreement_code})
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={
                  redeemingVoucher ||
                  !(loyaltyStatus?.maintenance_progress?.free_vouchers_available > 0) ||
                  !selectedVoucherWorkshopId
                }
                className="ios-btn-primary shrink-0 px-4 py-2 text-xs disabled:opacity-50"
              >
                {redeemingVoucher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ticket className="h-3.5 w-3.5" />}
                Generar Cupón QR
              </button>
            </div>
          </form>
        </div>
      </IosModal>
    </div>
  );
}

export default BuyerDashboardPage;
