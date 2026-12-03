import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Package,
  Clock,
  AlertTriangle,
  FileQuestion,
  Truck,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  MapPin,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function WorkshopDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('solicitudes');
  const [reqPage, setReqPage] = useState(1);
  const [ordPage, setOrdPage] = useState(1);

  const loadDashboard = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await httpClient.get('/workshops/me/dashboard');
      setDashboard(data?.data || null);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar el panel del taller.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const workshop = dashboard?.workshop || {};
  const byStatus = dashboard?.inventory_by_status || {};
  const openRequests = Array.isArray(dashboard?.open_part_requests)
    ? dashboard.open_part_requests
    : [];
  const assignedOrders = Array.isArray(dashboard?.assigned_orders)
    ? dashboard.assigned_orders
    : [];

  const approvedCount = (byStatus.aprobado_produccion || []).length;
  const pendingCount = (byStatus.pendiente_aprobacion || []).length;
  const observedCount = (byStatus.observado || []).length;

  const {
    pageItems: pagedRequests,
    currentPage: safeReqPage,
    totalPages: totalReqPages,
    totalItems: totalReqItems,
  } = paginateItems(openRequests, reqPage, 4);

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdPage,
    totalPages: totalOrdPages,
    totalItems: totalOrdItems,
  } = paginateItems(assignedOrders, ordPage, 4);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Cabecera Operativa + KPIs + Accesos Compactos */}
      <section className="ios-card-lg shrink-0 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Wrench className="h-3 w-3" />
                Portal Taller Colaborador
              </span>
              {workshop.approval_status && (
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                    workshop.approval_status === 'aprobado'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  Estado: {workshop.approval_status}
                </span>
              )}
              {workshop.hacienda_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Hacienda CR
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                {loading ? 'Cargando Taller...' : workshop.business_name || 'Mi Taller OEM CR'}
              </h1>
              {workshop.legal_id && (
                <span className="flex items-center gap-2 text-xs text-[#52525B]">
                  <span className="font-mono-tech">{workshop.legal_id}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {workshop.canton}, {workshop.province}
                  </span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="ios-btn-secondary px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!loading && workshop.approval_status && workshop.approval_status !== 'aprobado' && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Taller pendiente de aprobación:</strong>{' '}
              {workshop.admin_notes || 'Publicaciones bloqueadas hasta aprobación administrativa.'}
            </span>
          </div>
        )}

        {/* 4 Métricas + 3 Accesos Rápidos */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/taller/inventario" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Aprobado Producción</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : approvedCount}
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </Link>

          <Link to="/taller/inventario" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Pendientes / Observados</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : `${pendingCount} / ${observedCount}`}
              </div>
            </div>
            <Clock className="h-5 w-5 text-[#6D28D9]" />
          </Link>

          <Link to="/taller/cotizaciones" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Solicitudes Abiertas</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : openRequests.length}
              </div>
            </div>
            <FileQuestion className="h-5 w-5 text-[#6D28D9]" />
          </Link>

          <Link to="/taller/pedidos" className="ios-card flex items-center justify-between p-3 hover:-translate-y-0.5">
            <div>
              <span className="text-[11px] font-semibold text-[#52525B]">Pedidos Asignados</span>
              <div className="font-mono-tech text-2xl font-bold text-[#09090B]">
                {loading ? '—' : assignedOrders.length}
              </div>
            </div>
            <Truck className="h-5 w-5 text-[#6D28D9]" />
          </Link>
        </div>

        <div className="grid gap-2 md:grid-cols-3">
          <Link
            to="/taller/inventario"
            className="flex items-center justify-between rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/45 px-3 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Inventario y Validación OEM
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/taller/cotizaciones"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <FileQuestion className="h-3.5 w-3.5 text-[#6D28D9]" />
              Cotizar Solicitudes
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
          <Link
            to="/taller/pedidos"
            className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#6D28D9]/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
              Pedidos y Hitos Logísticos
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#52525B]" />
          </Link>
        </div>
      </section>

      {/* Tabs y Listado Paginado Sin Scroll */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <IosSegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'solicitudes', label: `Solicitudes Abiertas (${openRequests.length})` },
            { id: 'pedidos', label: `Pedidos Asignados (${assignedOrders.length})` },
          ]}
        />
        <Link
          to={activeTab === 'solicitudes' ? '/taller/cotizaciones' : '/taller/pedidos'}
          className="text-xs font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
        >
          Abrir módulo completo →
        </Link>
      </div>

      <section className="ios-card-lg flex flex-1 min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
        {activeTab === 'solicitudes' ? (
          <>
            {openRequests.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                No hay solicitudes abiertas actualmente.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
                {pagedRequests.map((req) => (
                  <div
                    key={req.id}
                    className="ios-card flex flex-col justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#09090B]">{req.part_name}</span>
                        <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[#52525B]">
                        {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) · Urgencia:{' '}
                        {req.urgency}
                      </p>
                    </div>
                    <Link
                      to="/taller/cotizaciones"
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:text-[#9D00FF]"
                    >
                      Cotizar esta solicitud →
                    </Link>
                  </div>
                ))}
              </div>
            )}
            <IosPagination
              currentPage={safeReqPage}
              totalPages={totalReqPages}
              totalItems={totalReqItems}
              itemLabel="solicitudes"
              onPageChange={setReqPage}
            />
          </>
        ) : (
          <>
            {assignedOrders.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-xs text-[#52525B]">
                Sin órdenes asignadas todavía.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
                {pagedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="ios-card flex items-center justify-between bg-[#F5F5F7]/70 p-4 text-xs"
                  >
                    <div>
                      <span className="font-mono-tech font-bold text-[#09090B]">
                        {order.order_code}
                      </span>
                      <p className="mt-0.5 text-[#52525B]">
                        {order.oemPart?.name || 'Cotización aceptada'} · {order.status}
                      </p>
                    </div>
                    <span className="font-mono-tech text-sm font-bold text-[#6D28D9]">
                      {formatCrc(order.total_crc)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <IosPagination
              currentPage={safeOrdPage}
              totalPages={totalOrdPages}
              totalItems={totalOrdItems}
              itemLabel="pedidos"
              onPageChange={setOrdPage}
            />
          </>
        )}
      </section>
    </div>
  );
}

export default WorkshopDashboardPage;
