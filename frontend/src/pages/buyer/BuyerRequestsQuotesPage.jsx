import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileQuestion,
  Cpu,
  Plus,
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
import {
  IosModal,
  IosPagination,
  paginateItems,
} from '../../components/ui/IosUiControls';
import { PartImage } from '../../components/PartImage';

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
  const [searchParams] = useSearchParams();
  const initialMotoParam = searchParams.get('motorcycle_id') || '';
  const initialPartNameParam = searchParams.get('part_name') || '';
  const initialOemCodeParam = searchParams.get('oem_code') || '';
  const initialDescParam = searchParams.get('description') || '';
  const initialOpenModalParam = searchParams.get('new_request') === '1';

  const [vehicles, setVehicles] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Form solicitud
  const [motorcycleId, setMotorcycleId] = useState(initialMotoParam);
  const [partName, setPartName] = useState(initialPartNameParam);
  const [requestedOemCode, setRequestedOemCode] = useState(initialOemCodeParam);
  const [description, setDescription] = useState(initialDescParam);
  const [urgency, setUrgency] = useState('inmediata');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Agente 05
  const [agent5Loading, setAgent5Loading] = useState(false);
  const [agent5Note, setAgent5Note] = useState('');

  // Aceptar cotización { [quoteId]: { mode, loading, createdOrder } }
  const [acceptState, setAcceptState] = useState({});
  const [createdOrderSuccess, setCreatedOrderSuccess] = useState(null);
  const [newRequestOpen, setNewRequestOpen] = useState(initialOpenModalParam);
  const [page, setPage] = useState(1);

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
      setErrorMsg('Escribe al menos el nombre de la pieza para recibir una sugerencia técnica.');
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
      setAgent5Note(data?.data?.summary || 'Descripción y código OEM sugeridos correctamente.');
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible generar la sugerencia técnica.');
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
      setPage(1);
      setNewRequestOpen(false);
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

  const { pageItems, currentPage, totalPages, totalItems } = paginateItems(requests, page, 2);

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
      {/* Encabezado Compacto */}
      <section className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileQuestion className="h-3.5 w-3.5" />
              Solicitudes y Cotizaciones
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Solicitar Repuesto No Publicado ({requests.length})
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="ios-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
            <button
              type="button"
              onClick={() => setNewRequestOpen(true)}
              className="ios-btn-primary px-4 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Solicitud OEM
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {createdOrderSuccess && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">
                  ¡Cotización aceptada! Orden generada:{' '}
                  <span className="font-mono-tech">{createdOrderSuccess.order_code}</span> ·{' '}
                  <span className="font-mono-tech">
                    {formatCrc(createdOrderSuccess.total_crc)} ({formatUsd(createdOrderSuccess.total_usd)})
                  </span>
                </p>
              </div>
            </div>
            <Link
              to={`/comprador/ordenes?orderId=${createdOrderSuccess.id}`}
              className="ios-btn-primary px-3 py-1.5 text-xs"
            >
              Ver Tracking
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </section>

      {/* Bandeja Paginada de Solicitudes y Cotizaciones */}
      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2">
            {[1, 2].map((s) => (
              <div key={s} className="ios-card animate-pulse p-6" />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <div className="ios-card-lg flex flex-1 flex-col items-center justify-center p-8 text-center">
            <p className="text-base font-bold text-[#09090B]">
              Aún no has enviado solicitudes de repuestos no publicados
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Publica una solicitud técnica hacia los talleres aprobados en Costa Rica y recibe cotizaciones.
            </p>
            <button
              type="button"
              onClick={() => setNewRequestOpen(true)}
              className="ios-btn-primary mt-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              Crear Primera Solicitud
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
            <div
              className={
                requests.length === 1
                  ? 'grid grid-cols-1 w-full gap-5 items-start content-start'
                  : 'grid grid-cols-1 xl:grid-cols-2 gap-5 items-start content-start'
              }
            >
              {pageItems.map((req) => {
                const quotes = Array.isArray(req.quotes) ? req.quotes : [];
                return (
                  <article
                    key={req.id}
                    className="ios-card-lg flex h-auto flex-col gap-4 p-5"
                  >
                    <div className="flex items-start gap-3.5">
                      <PartImage
                        src={req.evidence_url}
                        brand={req.motorcycle?.brand}
                        model={req.motorcycle?.model}
                        partName={req.part_name}
                        alt={req.part_name}
                        fit="cover"
                        compact
                        showBrandBadge={false}
                        className="w-14 h-14 rounded-xl shrink-0"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            SOLICITUD #{req.id}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold ${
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
                            <span className="font-mono-tech text-[11px] font-semibold text-[#18181B]">
                              OEM: {req.requested_oem_code}
                            </span>
                          )}
                        </div>

                        <h3 className="truncate text-base font-bold text-[#09090B]">{req.part_name}</h3>
                        <p className="text-[11px] text-[#52525B]">
                          {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year}) · Urgencia:{' '}
                          {req.urgency}
                        </p>
                        {req.description && (
                          <p className="line-clamp-2 text-[11px] text-[#18181B]">{req.description}</p>
                        )}
                      </div>
                    </div>

                    {/* Cotizaciones recibidas sin altura máxima ni scroll interno recortado */}
                    <div className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                        Cotizaciones de Talleres ({quotes.length})
                      </p>

                      {quotes.length === 0 ? (
                        <div className="flex items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-center text-xs text-[#52525B]">
                          Esperando respuesta de talleres autorizados en Costa Rica.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                          {quotes.map((quote) => {
                            const mode = acceptState[quote.id]?.mode || 'contacto_directo';
                            const isPendingAccept = quote.status === 'enviada' && req.status !== 'cerrada';

                            return (
                              <div
                                key={quote.id}
                                className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-3.5 text-xs space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-bold text-[#09090B]">
                                      {quote.workshop?.business_name || `Taller #${quote.workshop_id}`}
                                    </div>
                                    <div className="text-[10px] text-[#52525B]">
                                      {quote.workshop?.canton}, {quote.workshop?.province}
                                    </div>
                                  </div>

                                  <span
                                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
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

                                <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#E5E7EB] bg-white p-2 font-mono-tech text-[11px]">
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
                                      {quote.delivery_days}d
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-[#52525B]">Garantía</span>
                                    <div className="font-bold text-[#09090B]">
                                      {quote.warranty_days}d
                                    </div>
                                  </div>
                                </div>

                                {isPendingAccept && (
                                  <div className="space-y-1.5">
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAcceptState((prev) => ({
                                            ...prev,
                                            [quote.id]: {
                                              ...(prev[quote.id] || {}),
                                              mode: 'contacto_directo',
                                            },
                                          }))
                                        }
                                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                                          mode === 'contacto_directo'
                                            ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                                            : 'border-[#E5E7EB] bg-white text-[#52525B]'
                                        }`}
                                      >
                                        <Store className="h-3 w-3" />
                                        Directo
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAcceptState((prev) => ({
                                            ...prev,
                                            [quote.id]: {
                                              ...(prev[quote.id] || {}),
                                              mode: 'logistica_integral',
                                            },
                                          }))
                                        }
                                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                                          mode === 'logistica_integral'
                                            ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                                            : 'border-[#E5E7EB] bg-white text-[#52525B]'
                                        }`}
                                      >
                                        <Truck className="h-3 w-3" />
                                        Integral
                                      </button>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleAcceptQuote(quote.id)}
                                      disabled={acceptState[quote.id]?.loading}
                                      className="ios-btn-primary w-full py-1.5 text-[11px]"
                                    >
                                      {acceptState[quote.id]?.loading ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      )}
                                      Aceptar y Crear Orden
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
              })}
            </div>
          </div>
        )}

        <IosPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemLabel="solicitudes"
          onPageChange={setPage}
        />
      </div>

      {/* Modal Apple: Publicar Nueva Solicitud de Pieza OEM */}
      <IosModal
        open={newRequestOpen}
        onClose={() => setNewRequestOpen(false)}
        title="Publicar Nueva Solicitud de Pieza OEM"
        subtitle="Si no encuentras una pieza publicada, envía una solicitud técnica a los talleres autorizados en CR"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#52525B]">
              Opcional: estructura la ficha técnica automáticamente
            </span>
            <button
              type="button"
              onClick={handleRunAgent5}
              disabled={agent5Loading}
              className="ios-btn-secondary py-1.5 px-3 text-xs"
            >
              {agent5Loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              Sugerir código OEM y descripción
            </button>
          </div>

          {agent5Note && (
            <div className="rounded-xl border border-[#6D28D9]/25 bg-[#F3E8FF]/60 p-3 text-xs text-[#18181B]">
              <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                <Sparkles className="h-3.5 w-3.5" />
                Asistente Técnico APEX:
              </span>{' '}
              {agent5Note}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Motocicleta destino
              </label>
              <select
                value={motorcycleId}
                onChange={(e) => setMotorcycleId(e.target.value)}
                required
                className="ios-input text-xs"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.year})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Urgencia
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
                className="ios-input text-xs"
              >
                <option value="inmediata">Inmediata (Stock local CR)</option>
                <option value="importacion">Importación (Pedido especial)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Nombre de la pieza solicitada
              </label>
              <input
                type="text"
                required
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="Ej. Empaque tapa embrague"
                className="ios-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Código OEM candidato (opcional)
              </label>
              <input
                type="text"
                value={requestedOemCode}
                onChange={(e) => setRequestedOemCode(e.target.value)}
                placeholder="Ej. 55430038000"
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Descripción técnica o síntoma
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Indica detalles de lado izquierdo/derecho, medida o referencia de manual..."
                className="ios-input resize-none text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewRequestOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submittingRequest || !motorcycleId}
              className="ios-btn-primary py-2 px-5 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              {submittingRequest ? 'Publicando...' : 'Enviar Solicitud'}
            </button>
          </div>
        </form>
      </IosModal>
    </div>
  );
}

export default BuyerRequestsQuotesPage;
