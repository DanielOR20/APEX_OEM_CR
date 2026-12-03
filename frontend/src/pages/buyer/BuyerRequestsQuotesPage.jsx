import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileQuestion,
  Cpu,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Store,
  Truck,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';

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

export function BuyerRequestsQuotesPage() {
  const [vehicles, setVehicles] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Form solicitud
  const [motorcycleId, setMotorcycleId] = useState('');
  const [partName, setPartName] = useState('');
  const [requestedOemCode, setRequestedOemCode] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState('inmediata');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Agente 05
  const [agent5Loading, setAgent5Loading] = useState(false);
  const [agent5Note, setAgent5Note] = useState('');

  // Aceptar cotización { [quoteId]: { mode, loading, createdOrder } }
  const [acceptState, setAcceptState] = useState({});
  const [createdOrderSuccess, setCreatedOrderSuccess] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [vehiclesRes, garageRes, requestsRes] = await Promise.all([
        httpClient.get('/catalog/vehicles', { params: { limit: 100 } }),
        httpClient.get('/catalog/garage'),
        httpClient.get('/orders/my-requests'),
      ]);

      const vehicleList = Array.isArray(vehiclesRes.data?.data?.items)
        ? vehiclesRes.data.data.items
        : [];
      const garageList = Array.isArray(garageRes.data?.data) ? garageRes.data.data : [];
      const reqList = Array.isArray(requestsRes.data?.data) ? requestsRes.data.data : [];

      setVehicles(vehicleList);
      setRequests(reqList);

      if (!motorcycleId) {
        if (garageList.length > 0) {
          setMotorcycleId(String(garageList[0].motorcycle_id));
        } else if (vehicleList.length > 0) {
          setMotorcycleId(String(vehicleList[0].id));
        }
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar solicitudes y cotizaciones.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRunAgent5 = async () => {
    if (!partName.trim()) {
      setErrorMsg('Escribe al menos el nombre de la pieza antes de usar el Agente 05.');
      return;
    }
    setAgent5Loading(true);
    setErrorMsg('');
    setAgent5Note('');

    try {
      const { data } = await httpClient.post('/ai/agents/5/execute', {
        motorcycle_id: motorcycleId ? Number(motorcycleId) : undefined,
        part_name: partName.trim(),
        symptom: description.trim(),
        urgency,
      });

      const structured = data?.data?.data?.structured_request;
      if (structured) {
        if (structured.suggested_oem_code && !requestedOemCode.trim()) {
          setRequestedOemCode(structured.suggested_oem_code);
        }
        if (structured.structured_description) {
          setDescription(structured.structured_description);
        }
        if (structured.recommended_urgency) {
          setUrgency(structured.recommended_urgency);
        }
      }
      setAgent5Note(data?.data?.summary || 'Solicitud estructurada por Agente 05.');
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'Error al ejecutar Agente 05.');
    } finally {
      setAgent5Loading(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittingRequest(true);

    try {
      await httpClient.post('/orders/requests', {
        motorcycle_id: Number(motorcycleId),
        part_name: partName.trim(),
        requested_oem_code: requestedOemCode.trim() || undefined,
        description: description.trim() || undefined,
        urgency,
      });

      setPartName('');
      setRequestedOemCode('');
      setDescription('');
      setAgent5Note('');
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo publicar la solicitud OEM.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleAcceptQuote = async (quoteId) => {
    const chosenMode = acceptState[quoteId]?.mode || 'contacto_directo';
    setErrorMsg('');
    setAcceptState((prev) => ({
      ...prev,
      [quoteId]: { ...(prev[quoteId] || {}), mode: chosenMode, loading: true },
    }));

    try {
      const { data } = await httpClient.patch(`/orders/quotes/${quoteId}/accept`, {
        acquisition_mode: chosenMode,
        weight_kg: 1.5,
        delivery_zone: 'gam',
      });
      setCreatedOrderSuccess(data?.data || null);
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible aceptar la cotización.');
    } finally {
      setAcceptState((prev) => ({
        ...prev,
        [quoteId]: { ...(prev[quoteId] || {}), loading: false },
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado + Formulario de Nueva Solicitud */}
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileQuestion className="h-3.5 w-3.5" />
              Solicitudes y Cotizaciones · UI-17 y UI-18
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Solicitar Repuesto No Publicado y Aceptar Cotizaciones
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Si no encuentras una pieza en inventario inmediato, publica una solicitud técnica hacia los talleres aprobados en Costa Rica y elige la mejor oferta.
            </p>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sincronizar bandeja
          </button>
        </div>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {createdOrderSuccess && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">
                  ¡Cotización aceptada! Orden generada:{' '}
                  <span className="font-mono-tech">{createdOrderSuccess.order_code}</span>
                </p>
                <p className="mt-0.5">
                  Total:{' '}
                  <span className="font-mono-tech font-bold">
                    {formatCrc(createdOrderSuccess.total_crc)} ({formatUsd(createdOrderSuccess.total_usd)})
                  </span>
                </p>
              </div>
            </div>
            <Link
              to={`/comprador/ordenes?orderId=${createdOrderSuccess.id}`}
              className="ios-btn-primary px-4 py-2 text-xs"
            >
              Ver Tracking y Comprobante
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        <form
          onSubmit={handleCreateRequest}
          className="mt-6 rounded-3xl border border-[#E5E7EB] bg-[#F5F5F7] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#09090B]">
              Publicar Nueva Solicitud de Pieza OEM
            </h2>
            <button
              type="button"
              onClick={handleRunAgent5}
              disabled={agent5Loading}
              className="ios-btn-secondary py-2 px-3.5 text-xs"
            >
              {agent5Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Estructurar con Agente 05
            </button>
          </div>

          {agent5Note && (
            <div className="rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/60 p-3 text-xs text-[#18181B]">
              <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Agente 05:
              </span>{' '}
              {agent5Note}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Motocicleta destino
              </label>
              <select
                value={motorcycleId}
                onChange={(e) => setMotorcycleId(e.target.value)}
                required
                className="ios-input"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.year})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Nombre de la pieza solicitada
              </label>
              <input
                type="text"
                required
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="Ej. Empaque tapa embrague"
                className="ios-input"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Urgencia
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
                className="ios-input"
              >
                <option value="inmediata">Inmediata (Stock local CR)</option>
                <option value="importacion">Importación (Pedido especial)</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Código OEM candidato (opcional)
              </label>
              <input
                type="text"
                value={requestedOemCode}
                onChange={(e) => setRequestedOemCode(e.target.value)}
                placeholder="Ej. 55430038000"
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Descripción técnica o síntoma
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Indica detalles de lado izquierdo/derecho, medida o referencia de manual..."
                className="ios-input"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingRequest || !motorcycleId}
            className="ios-btn-primary px-6 py-2.5 text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            {submittingRequest ? 'Publicando solicitud...' : 'Enviar Solicitud a Talleres CR'}
          </button>
        </form>
      </section>

      {/* Bandeja de Solicitudes y Cotizaciones Recibidas */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#09090B]">
          Mis Solicitudes y Cotizaciones Recibidas ({requests.length})
        </h2>

        {loading ? (
          <div className="ios-card h-48 animate-pulse p-6" />
        ) : requests.length === 0 ? (
          <div className="ios-card p-8 text-center text-sm text-[#52525B]">
            Aún no has enviado solicitudes de repuestos no publicados.
          </div>
        ) : (
          requests.map((req) => {
            const quotes = Array.isArray(req.quotes) ? req.quotes : [];
            return (
              <article key={req.id} className="ios-card-lg p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[#6D28D9]">
                        SOLICITUD #{req.id}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[11px] font-semibold ${
                          req.status === 'cotizada'
                            ? 'bg-emerald-50 text-emerald-700'
                            : req.status === 'cerrada'
                            ? 'bg-[#F5F5F7] text-[#52525B]'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                      {req.requested_oem_code && (
                        <span className="font-mono-tech text-xs font-semibold text-[#18181B]">
                          OEM: {req.requested_oem_code}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 text-lg font-bold text-[#09090B]">{req.part_name}</h3>
                    <p className="text-xs text-[#52525B]">
                      {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) ·
                      Urgencia: {req.urgency}
                    </p>
                    {req.description && (
                      <p className="mt-1.5 text-xs text-[#18181B]">{req.description}</p>
                    )}
                  </div>
                </div>

                {/* Cotizaciones recibidas */}
                <div className="border-t border-[#E5E7EB] pt-4 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    Cotizaciones de Talleres ({quotes.length})
                  </p>

                  {quotes.length === 0 ? (
                    <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 text-xs text-[#52525B]">
                      Esperando respuesta de talleres autorizados en Costa Rica.
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {quotes.map((quote) => {
                        const mode = acceptState[quote.id]?.mode || 'contacto_directo';
                        const isPendingAccept = quote.status === 'enviada' && req.status !== 'cerrada';

                        return (
                          <div
                            key={quote.id}
                            className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 text-xs space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-[#09090B]">
                                  {quote.workshop?.business_name || `Taller #${quote.workshop_id}`}
                                </div>
                                <div className="text-[11px] text-[#52525B]">
                                  {quote.workshop?.canton}, {quote.workshop?.province}
                                </div>
                              </div>

                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                                  quote.status === 'aceptada'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : quote.status === 'rechazada'
                                    ? 'bg-red-50 text-red-700'
                                    : 'bg-[#F3E8FF] text-[#6D28D9]'
                                }`}
                              >
                                {quote.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5 font-mono-tech">
                              <div>
                                <span className="text-[10px] text-[#52525B]">Precio</span>
                                <div className="font-bold text-[#09090B]">
                                  {formatUsd(quote.price_usd)}
                                </div>
                                <div className="text-[10px] text-[#52525B]">
                                  {formatCrc(quote.price_crc)}
                                </div>
                              </div>
                              <div>
                                <span className="text-[10px] text-[#52525B]">Entrega</span>
                                <div className="font-bold text-[#09090B]">
                                  {quote.delivery_days} días
                                </div>
                              </div>
                              <div>
                                <span className="text-[10px] text-[#52525B]">Garantía</span>
                                <div className="font-bold text-[#09090B]">
                                  {quote.warranty_days} días
                                </div>
                              </div>
                            </div>

                            {isPendingAccept && (
                              <div className="space-y-2 pt-1">
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAcceptState((prev) => ({
                                        ...prev,
                                        [quote.id]: { ...(prev[quote.id] || {}), mode: 'contacto_directo' },
                                      }))
                                    }
                                    className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                                      mode === 'contacto_directo'
                                        ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                                        : 'border-[#E5E7EB] bg-white text-[#52525B]'
                                    }`}
                                  >
                                    <Store className="h-3 w-3" />
                                    Contacto Directo
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAcceptState((prev) => ({
                                        ...prev,
                                        [quote.id]: { ...(prev[quote.id] || {}), mode: 'logistica_integral' },
                                      }))
                                    }
                                    className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                                      mode === 'logistica_integral'
                                        ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                                        : 'border-[#E5E7EB] bg-white text-[#52525B]'
                                    }`}
                                  >
                                    <Truck className="h-3 w-3" />
                                    Logística Integral
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleAcceptQuote(quote.id)}
                                  disabled={acceptState[quote.id]?.loading}
                                  className="ios-btn-primary w-full py-2 text-xs"
                                >
                                  {acceptState[quote.id]?.loading ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Aceptar Cotización y Crear Orden
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}

export default BuyerRequestsQuotesPage;
