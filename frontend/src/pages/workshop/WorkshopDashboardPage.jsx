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

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function WorkshopDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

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

  return (
    <div className="space-y-6">
      {/* Cabecera Operativa del Taller */}
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                <Wrench className="h-3.5 w-3.5" />
                Portal Taller Colaborador · UI-25
              </span>
              {workshop.approval_status && (
                <span
                  className={`rounded-full px-3 py-1 font-mono-tech text-xs font-bold ${
                    workshop.approval_status === 'aprobado'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  Estado: {workshop.approval_status}
                </span>
              )}
              {workshop.hacienda_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Hacienda CR Verificado
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              {loading ? 'Cargando Taller...' : workshop.business_name || 'Mi Taller OEM CR'}
            </h1>

            {workshop.legal_id && (
              <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#52525B]">
                <span className="font-mono-tech">Cédula Jurídica: {workshop.legal_id}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {workshop.canton}, {workshop.province}
                </span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!loading && workshop.approval_status && workshop.approval_status !== 'aprobado' && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Taller pendiente de aprobación administrativa</p>
              <p className="mt-0.5">
                {workshop.admin_notes ||
                  'Hasta que el Administrador apruebe tu cédula jurídica y marcas autorizadas, las publicaciones y cotizaciones permanecerán bloqueadas.'}
              </p>
            </div>
          </div>
        )}

        {/* Métricas Operativas */}
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/taller/inventario" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Aprobado en Producción</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : approvedCount}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Ofertas visibles a compradores</p>
          </Link>

          <Link to="/taller/inventario" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Moderación / Observados</span>
              <Clock className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : `${pendingCount} / ${observedCount}`}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Pendientes vs. con observaciones</p>
          </Link>

          <Link to="/taller/cotizaciones" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Solicitudes Abiertas</span>
              <FileQuestion className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : openRequests.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Oportunidades por cotizar</p>
          </Link>

          <Link to="/taller/pedidos" className="ios-card p-5 hover:-translate-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#52525B]">Pedidos Asignados</span>
              <Truck className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className="mt-3 font-mono-tech text-3xl font-bold text-[#09090B]">
              {loading ? '—' : assignedOrders.length}
            </div>
            <p className="mt-1 text-xs text-[#52525B]">Despachos y trazabilidad</p>
          </Link>
        </div>
      </section>

      {/* Accesos Rápidos del Taller */}
      <section className="grid gap-4 md:grid-cols-3">
        <Link
          to="/taller/inventario"
          className="ios-card flex flex-col justify-between p-6 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#6D28D9] text-white">
              <Package className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Inventario OEM y Evidencias</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Publica repuestos OEM con factura verificable y validación del Agente 07 antes de moderación.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Gestionar Inventario <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/taller/cotizaciones"
          className="ios-card flex flex-col justify-between p-6 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <FileQuestion className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Solicitudes y Cotizaciones</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Responde solicitudes abiertas de compradores en Costa Rica con declaración OEM original.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Cotizar Solicitudes <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/taller/pedidos"
          className="ios-card flex flex-col justify-between p-6 hover:-translate-y-0.5 hover:border-[#6D28D9]/40"
        >
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#6D28D9]">
              <Truck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#09090B]">Pedidos y Hitos Logísticos</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Actualiza hitos de despacho en origen, aduana CR, ruta local y entrega al cliente.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9]">
            Gestionar Pedidos <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </section>

      {/* Vista previa Solicitudes + Pedidos recientes */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="ios-card-lg p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#09090B]">Solicitudes Abiertas Recientes</h2>
            <Link to="/taller/cotizaciones" className="text-xs font-semibold text-[#6D28D9]">
              Ver todas →
            </Link>
          </div>
          {openRequests.length === 0 ? (
            <p className="text-xs text-[#52525B]">No hay solicitudes abiertas actualmente.</p>
          ) : (
            openRequests.slice(0, 4).map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#09090B]">{req.part_name}</span>
                  <span className="font-mono-tech text-[11px] text-[#6D28D9]">{req.status}</span>
                </div>
                <p className="mt-0.5 text-[#52525B]">
                  {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) · Urgencia:{' '}
                  {req.urgency}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="ios-card-lg p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#09090B]">Pedidos Asignados Recientes</h2>
            <Link to="/taller/pedidos" className="text-xs font-semibold text-[#6D28D9]">
              Gestionar todos →
            </Link>
          </div>
          {assignedOrders.length === 0 ? (
            <p className="text-xs text-[#52525B]">Sin órdenes asignadas todavía.</p>
          ) : (
            assignedOrders.slice(0, 4).map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 text-xs"
              >
                <div>
                  <span className="font-mono-tech font-bold text-[#09090B]">
                    {order.order_code}
                  </span>
                  <p className="text-[#52525B]">
                    {order.oemPart?.name || 'Cotización aceptada'} · {order.status}
                  </p>
                </div>
                <span className="font-mono-tech font-bold text-[#6D28D9]">
                  {formatCrc(order.total_crc)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default WorkshopDashboardPage;
