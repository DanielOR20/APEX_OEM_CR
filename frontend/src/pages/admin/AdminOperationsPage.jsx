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

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Truck className="h-3.5 w-3.5" />
              Supervisión Logística y Garantías · UI-39 y UI-40
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Órdenes Globales y Reclamos Postventa
            </h1>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="inline-flex rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'orders'
                ? 'bg-white text-[#09090B] shadow-sm'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
            Órdenes Globales ({orders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('claims')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'claims'
                ? 'bg-white text-[#09090B] shadow-sm'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#6D28D9]" />
            Reclamos y Garantías ({claims.length})
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {activeTab === 'orders' && (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-3 lg:col-span-5">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => setSelectedOrderId(order.id)}
                className={`ios-card w-full p-4 text-left transition ${
                  Number(order.id) === Number(selectedOrderId)
                    ? 'border-[#6D28D9] ring-2 ring-[#9D00FF]/20'
                    : 'hover:border-[#6D28D9]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                    {order.order_code}
                  </span>
                  <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                    {order.status}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-[#09090B]">
                  {order.oemPart?.name || `Orden #${order.id}`}
                </p>
                <p className="mt-1 text-xs text-[#52525B]">
                  Comprador: {order.buyer?.full_name || '—'} · Taller:{' '}
                  {order.workshop?.business_name || '—'}
                </p>
                <div className="mt-1.5 font-mono-tech text-xs font-bold text-[#09090B]">
                  {formatCrc(order.total_crc)} (${Number(order.total_usd || 0).toFixed(2)})
                </div>
              </button>
            ))}
          </div>

          {activeOrder && (
            <div className="ios-card-lg p-6 space-y-5 lg:col-span-7">
              <div>
                <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                  {activeOrder.order_code}
                </span>
                <h2 className="mt-1 text-lg font-bold text-[#09090B]">
                  Actualizar Hito Logístico Global
                </h2>
              </div>

              <form
                onSubmit={handleAddMilestone}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                      Hito Logístico
                    </label>
                    <select
                      value={milestone}
                      onChange={(e) => setMilestone(e.target.value)}
                      className="ios-input py-2 text-xs"
                    >
                      {MILESTONE_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                      Ubicación
                    </label>
                    <input
                      type="text"
                      required
                      value={locationText}
                      onChange={(e) => setLocationText(e.target.value)}
                      className="ios-input py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                    Descripción administrativa
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={descriptionText}
                    onChange={(e) => setDescriptionText(e.target.value)}
                    placeholder="Ej. Liberación aduanal completada, en ruta hacia domicilio."
                    className="ios-input py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingMilestone}
                  className="ios-btn-primary py-2 px-4 text-xs"
                >
                  {submittingMilestone ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Registrar Hito
                </button>
              </form>

              <div className="space-y-2">
                {(activeOrder.trackingEvents || []).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-white p-3 text-xs"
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
                    <p className="mt-1 text-[#18181B]">{ev.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'claims' && (
        <section className="space-y-4">
          {claims.length === 0 ? (
            <div className="ios-card-lg p-10 text-center text-sm text-[#52525B]">
              No hay reclamos ni casos de garantía registrados.
            </div>
          ) : (
            claims.map((claim) => {
              const form = claimForms[claim.id] || {
                status: claim.status === 'abierto' ? 'en_revision' : claim.status,
                notes: claim.resolution_notes || '',
                saving: false,
              };
              return (
                <article key={claim.id} className="ios-card-lg p-6 space-y-3">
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

                  <p className="text-xs text-[#18181B]">{claim.description}</p>

                  <div className="grid gap-3 border-t border-[#E5E7EB] pt-3 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-3">
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setClaimForms((prev) => ({
                            ...prev,
                            [claim.id]: { ...form, status: e.target.value },
                          }))
                        }
                        className="ios-input py-2 text-xs"
                      >
                        {CLAIM_RESOLUTION_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        value={form.notes}
                        onChange={(e) =>
                          setClaimForms((prev) => ({
                            ...prev,
                            [claim.id]: { ...form, notes: e.target.value },
                          }))
                        }
                        placeholder="Notas de resolución formal del Administrador..."
                        className="ios-input py-2 text-xs"
                      />
                    </div>

                    <div className="sm:col-span-3 sm:text-right">
                      <button
                        type="button"
                        disabled={form.saving}
                        onClick={() => handleResolveClaim(claim)}
                        className="ios-btn-primary w-full py-2 text-xs"
                      >
                        {form.saving ? 'Guardando...' : 'Actualizar Caso'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}

export default AdminOperationsPage;
