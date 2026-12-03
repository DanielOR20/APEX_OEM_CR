import { useEffect, useState } from 'react';
import {
  Truck,
  ShieldAlert,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Loader2,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

const MILESTONE_OPTIONS = [
  { value: 'despacho_origen', label: 'Despacho en Origen' },
  { value: 'transito_aereo', label: 'Tránsito Aéreo' },
  { value: 'aduana_cr', label: 'Aduana CR' },
  { value: 'ruta_local', label: 'Ruta Local CR' },
  { value: 'entregada', label: 'Entregada' },
];

const CLAIM_RESOLUTION_STATUSES = [
  { value: 'en_revision', label: 'En Revisión' },
  { value: 'aprobado_reposicion', label: 'Aprobado Reposición' },
  { value: 'reembolsado', label: 'Reembolsado' },
  { value: 'cerrado', label: 'Cerrado' },
];

function formatCrc(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₡0';
  return `₡${Math.round(num).toLocaleString('es-CR')}`;
}

export function AdminOperationsPage() {
  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [claims, setClaims] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form hito logístico admin
  const [milestone, setMilestone] = useState('aduana_cr');
  const [locationText, setLocationText] = useState('Aduana Santamaría, Alajuela');
  const [descriptionText, setDescriptionText] = useState('');
  const [submittingMilestone, setSubmittingMilestone] = useState(false);

  // Estado resolución reclamos { [claimId]: { status, notes, saving } }
  const [claimForms, setClaimForms] = useState({});
  const [ordersPage, setOrdersPage] = useState(1);
  const [claimsPage, setClaimsPage] = useState(1);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ordersRes, claimsRes] = await Promise.all([
        httpClient.get('/admin/orders'),
        httpClient.get('/admin/claims'),
      ]);
      const orderList = Array.isArray(ordersRes.data?.data) ? ordersRes.data.data : [];
      const claimList = Array.isArray(claimsRes.data?.data) ? claimsRes.data.data : [];
      setOrders(orderList);
      setClaims(claimList);
      if (!selectedOrderId && orderList.length > 0) {
        setSelectedOrderId(orderList[0].id);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar órdenes y reclamos globales.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSubmittingMilestone(true);
    try {
      await httpClient.post(`/orders/${selectedOrderId}/tracking`, {
        milestone,
        location: locationText.trim(),
        description: descriptionText.trim(),
      });
      setSuccessMsg(`Hito "${milestone}" agregado a la orden #${selectedOrderId}.`);
      setDescriptionText('');
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar el hito logístico.');
    } finally {
      setSubmittingMilestone(false);
    }
  };

  const handleResolveClaim = async (claim) => {
    const form = claimForms[claim.id] || {
      status: 'en_revision',
      notes: claim.resolution_notes || '',
    };
    if ((form.notes || '').trim().length < 5) {
      setErrorMsg('Ingresa notas de resolución de al menos 5 caracteres.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setClaimForms((prev) => ({
      ...prev,
      [claim.id]: { ...form, saving: true },
    }));

    try {
      await httpClient.patch(`/admin/claims/${claim.id}/resolve`, {
        status: form.status,
        resolution_notes: form.notes.trim(),
      });
      setSuccessMsg(`Reclamo #${claim.id} actualizado a estado "${form.status}".`);
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo actualizar el reclamo.');
    } finally {
      setClaimForms((prev) => ({
        ...prev,
        [claim.id]: { ...(prev[claim.id] || form), saving: false },
      }));
    }
  };

  const activeOrder = orders.find((o) => Number(o.id) === Number(selectedOrderId)) || null;

  const {
    pageItems: pagedOrders,
    currentPage: safeOrdersPage,
    totalPages: totalOrdersPages,
    totalItems: totalOrdersItems,
  } = paginateItems(orders, ordersPage, 4);

  const {
    pageItems: pagedClaims,
    currentPage: safeClaimsPage,
    totalPages: totalClaimsPages,
    totalItems: totalClaimsItems,
  } = paginateItems(claims, claimsPage, 2);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Truck className="h-3.5 w-3.5" />
              Supervisión Logística y Garantías
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Órdenes Globales y Reclamos Postventa
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'orders', label: `Órdenes (${orders.length})`, icon: Truck },
                { id: 'claims', label: `Reclamos (${claims.length})`, icon: ShieldAlert },
              ]}
            />
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {activeTab === 'orders' && (
        <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-12 overflow-hidden">
          <div className="ios-card-lg lg:col-span-5 flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden p-3.5">
            <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
              {pagedOrders.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`ios-card w-full p-3 text-left transition ${
                    Number(order.id) === Number(selectedOrderId)
                      ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                      : 'hover:border-[#6D28D9]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                      {order.order_code}
                    </span>
                    <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                      {order.status}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-[#09090B]">
                    {order.oemPart?.name || `Orden #${order.id}`}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#52525B]">
                    {order.buyer?.full_name || '—'} · {order.workshop?.business_name || '—'}
                  </p>
                  <div className="mt-1 font-mono-tech text-xs font-bold text-[#09090B]">
                    {formatCrc(order.total_crc)} (${Number(order.total_usd || 0).toFixed(2)})
                  </div>
                </button>
              ))}
            </div>

            <IosPagination
              currentPage={safeOrdersPage}
              totalPages={totalOrdersPages}
              totalItems={totalOrdersItems}
              itemLabel="órdenes"
              onPageChange={setOrdersPage}
            />
          </div>

          {activeOrder && (
            <div className="ios-card-lg lg:col-span-7 flex h-full min-h-0 flex-col justify-between gap-3 overflow-hidden p-4">
              <div className="shrink-0">
                <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                  {activeOrder.order_code}
                </span>
                <h2 className="text-base font-bold text-[#09090B]">
                  Actualizar Hito Logístico Global
                </h2>
              </div>

              <form
                onSubmit={handleAddMilestone}
                className="shrink-0 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2.5"
              >
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Hito Logístico
                    </label>
                    <select
                      value={milestone}
                      onChange={(e) => setMilestone(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    >
                      {MILESTONE_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                      Ubicación
                    </label>
                    <input
                      type="text"
                      required
                      value={locationText}
                      onChange={(e) => setLocationText(e.target.value)}
                      className="ios-input py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={descriptionText}
                    onChange={(e) => setDescriptionText(e.target.value)}
                    placeholder="Descripción administrativa (ej. Liberación aduanal)..."
                    className="ios-input py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submittingMilestone}
                    className="ios-btn-primary shrink-0 py-1.5 px-4 text-xs"
                  >
                    {submittingMilestone ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Registrar Hito
                  </button>
                </div>
              </form>

              <div className="flex-1 min-h-0 space-y-2 overflow-y-auto pr-1">
                {(activeOrder.trackingEvents || []).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech font-bold text-[#6D28D9]">
                        {ev.milestone}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#52525B]">
                        <MapPin className="h-3 w-3" />
                        {ev.location}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[#18181B]">{ev.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'claims' && (
        <section className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
          {claims.length === 0 ? (
            <div className="ios-card-lg flex flex-1 items-center justify-center p-10 text-center text-sm text-[#52525B]">
              No hay reclamos ni casos de garantía registrados.
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 overflow-hidden">
              {pagedClaims.map((claim) => {
                const form = claimForms[claim.id] || {
                  status: claim.status === 'abierto' ? 'en_revision' : claim.status,
                  notes: claim.resolution_notes || '',
                  saving: false,
                };
                return (
                  <article
                    key={claim.id}
                    className="ios-card-lg flex h-full flex-col justify-between p-5 overflow-hidden"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                            Reclamo #{claim.id} · Orden {claim.order?.order_code || `#${claim.order_id}`}
                          </span>
                          <h3 className="mt-1 text-base font-bold text-[#09090B]">{claim.reason}</h3>
                          <p className="text-xs text-[#52525B]">
                            Comprador: {claim.buyer?.full_name || '—'} · Taller:{' '}
                            {claim.workshop?.business_name || '—'}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#F3E8FF] px-3 py-1 font-mono-tech text-xs font-bold text-[#6D28D9]">
                          {claim.status}
                        </span>
                      </div>

                      <p className="line-clamp-3 text-xs text-[#18181B]">{claim.description}</p>
                    </div>

                    <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setClaimForms((prev) => ({
                            ...prev,
                            [claim.id]: { ...form, status: e.target.value },
                          }))
                        }
                        className="ios-input py-1.5 text-xs"
                      >
                        {CLAIM_RESOLUTION_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={form.notes}
                          onChange={(e) =>
                            setClaimForms((prev) => ({
                              ...prev,
                              [claim.id]: { ...form, notes: e.target.value },
                            }))
                          }
                          placeholder="Notas de resolución formal..."
                          className="ios-input py-1.5 text-xs"
                        />

                        <button
                          type="button"
                          disabled={form.saving}
                          onClick={() => handleResolveClaim(claim)}
                          className="ios-btn-primary shrink-0 py-1.5 px-4 text-xs"
                        >
                          {form.saving ? 'Guardando...' : 'Actualizar'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <IosPagination
            currentPage={safeClaimsPage}
            totalPages={totalClaimsPages}
            totalItems={totalClaimsItems}
            itemLabel="reclamos"
            onPageChange={setClaimsPage}
          />
        </section>
      )}
    </div>
  );
}

export default AdminOperationsPage;
