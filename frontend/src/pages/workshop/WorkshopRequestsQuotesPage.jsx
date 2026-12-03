import { useEffect, useState } from 'react';
import {
  FileQuestion,
  Send,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosPagination,
  IosSegmentedTabs,
  paginateItems,
} from '../../components/ui/IosUiControls';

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

export function WorkshopRequestsQuotesPage() {
  const [openRequests, setOpenRequests] = useState([]);
  const [myQuotes, setMyQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Estado formulario por solicitud { [requestId]: { price_usd, delivery_days, warranty_days, originality_declared, loading } }
  const [quoteForms, setQuoteForms] = useState({});
  const [activeTab, setActiveTab] = useState('abiertas');
  const [openPage, setOpenPage] = useState(1);
  const [quotesPage, setQuotesPage] = useState(1);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dashRes, quotesRes] = await Promise.all([
        httpClient.get('/workshops/me/dashboard'),
        httpClient.get('/workshops/me/quotes'),
      ]);

      setOpenRequests(
        Array.isArray(dashRes.data?.data?.open_part_requests)
          ? dashRes.data.data.open_part_requests
          : []
      );
      setMyQuotes(Array.isArray(quotesRes.data?.data) ? quotesRes.data.data : []);
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar solicitudes y cotizaciones del taller.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getFormState = (reqId) =>
    quoteForms[reqId] || {
      price_usd: '',
      delivery_days: '2',
      warranty_days: '60',
      originality_declared: false,
      loading: false,
    };

  const updateFormField = (reqId, field, value) => {
    setQuoteForms((prev) => ({
      ...prev,
      [reqId]: {
        ...getFormState(reqId),
        [field]: value,
      },
    }));
  };

  const handleSubmitQuote = async (e, requestId) => {
    e.preventDefault();
    const form = getFormState(requestId);
    setErrorMsg('');
    setSuccessMsg('');

    if (!form.originality_declared) {
      setErrorMsg('Es obligatorio declarar la originalidad OEM antes de enviar una cotización.');
      return;
    }

    updateFormField(requestId, 'loading', true);
    try {
      await httpClient.post(`/workshops/requests/${requestId}/quotes`, {
        price_usd: Number(form.price_usd),
        delivery_days: Number(form.delivery_days),
        warranty_days: Number(form.warranty_days),
        originality_declared: true,
      });

      setSuccessMsg(`Cotización enviada correctamente para la solicitud #${requestId}.`);
      setQuoteForms((prev) => ({
        ...prev,
        [requestId]: {
          price_usd: '',
          delivery_days: '2',
          warranty_days: '60',
          originality_declared: false,
          loading: false,
        },
      }));
      await loadData();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible enviar la cotización.');
      updateFormField(requestId, 'loading', false);
    }
  };

  const {
    pageItems: pagedOpenRequests,
    currentPage: safeOpenPage,
    totalPages: totalOpenPages,
    totalItems: totalOpenItems,
  } = paginateItems(openRequests, openPage, 2);

  const {
    pageItems: pagedQuotes,
    currentPage: safeQuotesPage,
    totalPages: totalQuotesPages,
    totalItems: totalQuotesItems,
  } = paginateItems(myQuotes, quotesPage, 4);

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      <section className="ios-card-lg shrink-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <FileQuestion className="h-3.5 w-3.5" />
              Bandeja B2B de Solicitudes
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Solicitudes Abiertas de Compradores y Cotizaciones
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IosSegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'abiertas', label: `Solicitudes Abiertas (${openRequests.length})` },
                { id: 'enviadas', label: `Mis Cotizaciones (${myQuotes.length})` },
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
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      {/* Contenido Paginado Sin Scroll */}
      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="ios-card flex-1 animate-pulse p-6" />
        ) : activeTab === 'abiertas' ? (
          <>
            {openRequests.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
                No hay solicitudes abiertas de compradores en este momento.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-2 overflow-hidden">
                {pagedOpenRequests.map((req) => {
                  const form = getFormState(req.id);
                  return (
                    <article
                      key={req.id}
                      className="ios-card-lg flex h-full flex-col justify-between gap-3 overflow-hidden p-5"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                            SOLICITUD #{req.id}
                          </span>
                          <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#52525B]">
                            {req.urgency}
                          </span>
                        </div>
                        <h3 className="truncate text-base font-bold text-[#09090B]">
                          {req.part_name}
                        </h3>
                        <p className="text-xs text-[#52525B]">
                          {req.motorcycle?.brand} {req.motorcycle?.model} ({req.motorcycle?.year})
                          {req.requested_oem_code ? ` · OEM ref: ${req.requested_oem_code}` : ''}
                        </p>
                        {req.description && (
                          <p className="line-clamp-2 text-xs text-[#18181B]">{req.description}</p>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => handleSubmitQuote(e, req.id)}
                        className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2.5"
                      >
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Precio USD
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              required
                              value={form.price_usd}
                              onChange={(e) => updateFormField(req.id, 'price_usd', e.target.value)}
                              placeholder="125.00"
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Entrega (días)
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={form.delivery_days}
                              onChange={(e) =>
                                updateFormField(req.id, 'delivery_days', e.target.value)
                              }
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#18181B]">
                              Garantía (días)
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={form.warranty_days}
                              onChange={(e) =>
                                updateFormField(req.id, 'warranty_days', e.target.value)
                              }
                              className="ios-input py-1.5 font-mono-tech text-xs"
                            />
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#18181B]">
                          <input
                            type="checkbox"
                            checked={form.originality_declared}
                            onChange={(e) =>
                              updateFormField(req.id, 'originality_declared', e.target.checked)
                            }
                            className="mt-0.5 h-3.5 w-3.5 rounded border-[#E5E7EB] text-[#6D28D9]"
                          />
                          <span>Declaro que la pieza cotizada es 100% OEM original de fábrica.</span>
                        </label>

                        <button
                          type="submit"
                          disabled={form.loading}
                          className="ios-btn-primary w-full py-2 text-xs"
                        >
                          {form.loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          {form.loading ? 'Enviando cotización...' : 'Enviar Cotización Formal'}
                        </button>
                      </form>
                    </article>
                  );
                })}
              </div>
            )}

            <IosPagination
              currentPage={safeOpenPage}
              totalPages={totalOpenPages}
              totalItems={totalOpenItems}
              itemLabel="solicitudes abiertas"
              onPageChange={setOpenPage}
            />
          </>
        ) : (
          <>
            {myQuotes.length === 0 ? (
              <div className="ios-card flex flex-1 items-center justify-center p-8 text-center text-sm text-[#52525B]">
                Aún no has enviado cotizaciones.
              </div>
            ) : (
              <div className="grid flex-1 min-h-0 gap-3 md:grid-cols-2 overflow-hidden">
                {pagedQuotes.map((quote) => (
                  <div
                    key={quote.id}
                    className="ios-card flex items-center justify-between bg-[#FFFFFF] p-4 text-xs"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech font-bold text-[#09090B]">
                          Cotización #{quote.id}
                        </span>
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
                      <p className="mt-1 truncate font-semibold text-[#18181B]">
                        {quote.partRequest?.part_name || `Solicitud #${quote.request_id}`}
                      </p>
                      <p className="text-[#52525B]">
                        Entrega {quote.delivery_days}d · Garantía {quote.warranty_days}d
                      </p>
                    </div>

                    <div className="shrink-0 text-right font-mono-tech">
                      <div className="text-sm font-bold text-[#6D28D9]">
                        {formatUsd(quote.price_usd)}
                      </div>
                      <div className="text-[11px] text-[#52525B]">{formatCrc(quote.price_crc)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <IosPagination
              currentPage={safeQuotesPage}
              totalPages={totalQuotesPages}
              totalItems={totalQuotesItems}
              itemLabel="cotizaciones enviadas"
              onPageChange={setQuotesPage}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default WorkshopRequestsQuotesPage;
