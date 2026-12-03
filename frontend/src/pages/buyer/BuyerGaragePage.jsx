import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Plus,
  Trash2,
  ShieldCheck,
  Cpu,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Search,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosModal,
  IosPagination,
  paginateItems,
} from '../../components/ui/IosUiControls';

export function BuyerGaragePage() {
  const [garage, setGarage] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [catalogParts, setCatalogParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Form para agregar motocicleta
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [nickname, setNickname] = useState('');
  const [vinOptional, setVinOptional] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  // Estado Agente 02 en Modal dedicado para evitar desbordamiento vertical
  const [activeAgentEntry, setActiveAgentEntry] = useState(null);
  const [agentStates, setAgentStates] = useState({});

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [garageRes, vehiclesRes, partsRes] = await Promise.all([
        httpClient.get('/catalog/garage'),
        httpClient.get('/catalog/vehicles', { params: { limit: 100 } }),
        httpClient.get('/catalog/parts', { params: { limit: 50 } }),
      ]);

      const garageList = Array.isArray(garageRes.data?.data) ? garageRes.data.data : [];
      const vehicleList = Array.isArray(vehiclesRes.data?.data?.items)
        ? vehiclesRes.data.data.items
        : [];
      const partsList = Array.isArray(partsRes.data?.data?.items)
        ? partsRes.data.data.items
        : [];

      setGarage(garageList);
      setVehicles(vehicleList);
      setCatalogParts(partsList);

      if (vehicleList.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(String(vehicleList[0].id));
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar tu garaje y el catálogo maestro.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddMotorcycle = async (e) => {
    e.preventDefault();
    if (!selectedVehicleId) return;
    setAdding(true);
    setErrorMsg('');

    try {
      const { data } = await httpClient.post('/catalog/garage', {
        motorcycle_id: Number(selectedVehicleId),
        nickname: nickname.trim() || undefined,
        vin_optional: vinOptional.trim() || undefined,
      });
      if (data?.data) {
        setGarage((prev) => [data.data, ...prev]);
        setNickname('');
        setVinOptional('');
        setPage(1);
        setAddModalOpen(false);
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo agregar la motocicleta al garaje.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (garageId) => {
    setRemovingId(garageId);
    setErrorMsg('');
    try {
      await httpClient.delete(`/catalog/garage/${garageId}`);
      setGarage((prev) => prev.filter((item) => item.id !== garageId));
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo eliminar la motocicleta.');
    } finally {
      setRemovingId(null);
    }
  };

  const runAgent2Validation = async (entry, customPartId = null, customOemCode = '') => {
    const fallbackPart =
      catalogParts.find((p) => Number(p.motorcycle_id) === Number(entry.motorcycle_id)) ||
      catalogParts[0];

    const targetPartId = customPartId || fallbackPart?.id || undefined;
    const targetOemCode = customOemCode || fallbackPart?.oem_code || undefined;

    setActiveAgentEntry(entry);
    setAgentStates((prev) => ({
      ...prev,
      [entry.id]: {
        ...(prev[entry.id] || {}),
        open: true,
        selectedPartId: targetPartId ? String(targetPartId) : '',
        oemCode: targetOemCode || '',
        loading: true,
        error: '',
      },
    }));

    try {
      const { data } = await httpClient.post('/ai/agents/2/execute', {
        motorcycle_id: entry.motorcycle_id,
        oem_part_id: targetPartId ? Number(targetPartId) : undefined,
        oem_code: targetOemCode || undefined,
      });

      setAgentStates((prev) => ({
        ...prev,
        [entry.id]: {
          ...prev[entry.id],
          loading: false,
          result: data?.data || null,
        },
      }));
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgentStates((prev) => ({
        ...prev,
        [entry.id]: {
          ...prev[entry.id],
          loading: false,
          error: apiErr.message || 'No se pudo verificar la compatibilidad OEM.',
        },
      }));
    }
  };

  const {
    pageItems,
    currentPage,
    totalPages,
    totalItems,
  } = paginateItems(garage, page, 2);

  const activeAgentState = activeAgentEntry ? agentStates[activeAgentEntry.id] || {} : {};
  const activeVerdict = activeAgentState.result?.data?.verdict;

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Encabezado Compacto con Acción en Modal */}
      <section className="ios-card-lg shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Bike className="h-3.5 w-3.5" />
              Mi Garaje Personal
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#09090B]">
              Motocicletas Registradas y Validación OEM ({garage.length})
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="ios-btn-primary py-2 px-4 text-xs"
          >
            <Plus className="h-4 w-4" />
            Agregar Motocicleta
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Lista Paginada de Motos en Garaje */}
      <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 overflow-hidden">
        {loading ? (
          <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2">
            {[1, 2].map((s) => (
              <div key={s} className="ios-card animate-pulse p-6" />
            ))}
          </div>
        ) : garage.length === 0 ? (
          <div className="ios-card-lg flex flex-1 flex-col items-center justify-center p-8 text-center">
            <p className="text-base font-bold text-[#09090B]">Tu garaje está vacío</p>
            <p className="mt-1 text-sm text-[#52525B]">
              Presiona &quot;Agregar Motocicleta&quot; para registrar tu primera moto del catálogo oficial.
            </p>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="ios-btn-primary mt-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              Agregar Motocicleta
            </button>
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 gap-4 md:grid-cols-2 overflow-hidden">
            {pageItems.map((entry) => {
              const moto = entry.motorcycle || {};
              const agentState = agentStates[entry.id] || {};
              const verdict = agentState.result?.data?.verdict;

              return (
                <article
                  key={entry.id}
                  className="ios-card-lg flex h-full flex-col justify-between p-5 overflow-hidden"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                            {moto.category || 'OEM'}
                          </span>
                          <span className="font-mono-tech text-xs font-semibold text-[#52525B]">
                            {moto.year} · {moto.engine_cc}cc
                          </span>
                        </div>
                        <h3 className="mt-2.5 text-lg font-bold text-[#09090B]">
                          {moto.brand} {moto.model}
                        </h3>
                        <p className="text-xs text-[#52525B]">
                          Versión: {moto.version || 'Standard'}
                          {entry.nickname ? ` · "${entry.nickname}"` : ''}
                        </p>
                        {entry.vin_optional && (
                          <p className="mt-1 font-mono-tech text-[11px] text-[#52525B]">
                            VIN: {entry.vin_optional}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemove(entry.id)}
                        disabled={removingId === entry.id}
                        title="Eliminar del garaje"
                        className="rounded-xl border border-[#E5E7EB] p-2 text-[#52525B] hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
                      >
                        {removingId === entry.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {verdict && (
                      <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-3 py-2 text-xs flex items-center justify-between">
                        <span className="text-[#52525B]">Última verificación OEM:</span>
                        <button
                          type="button"
                          onClick={() => setActiveAgentEntry(entry)}
                          className="font-mono-tech font-bold text-[#6D28D9] underline"
                        >
                          {verdict} (Ver detalle)
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-3">
                    <button
                      type="button"
                      onClick={() => runAgent2Validation(entry)}
                      disabled={agentState.loading}
                      className="ios-btn-primary flex-1 py-2 text-xs"
                    >
                      {agentState.loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cpu className="h-3.5 w-3.5" />
                      )}
                      Validar compatibilidad con mi moto
                    </button>

                    <Link
                      to={`/comprador/catalogo?motorcycle_id=${entry.motorcycle_id}`}
                      className="ios-btn-secondary py-2 px-3 text-xs"
                    >
                      <Search className="h-3.5 w-3.5" />
                      Piezas OEM
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <IosPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemLabel="motocicletas"
          onPageChange={setPage}
        />
      </div>

      {/* Modal Apple: Agregar Motocicleta */}
      <IosModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Agregar Motocicleta al Garaje"
        subtitle="Selecciona un vehículo del catálogo maestro oficial de Costa Rica"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleAddMotorcycle} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#18181B]">
              Marca, Modelo, Año y Versión
            </label>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              required
              className="ios-input text-xs"
            >
              {vehicles.length === 0 ? (
                <option value="">Cargando catálogo maestro...</option>
              ) : (
                vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.year}) — {v.version} ({v.engine_cc}cc)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Apodo opcional
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ej. Enduro Domingo"
                className="ios-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                VIN / Chasis (opcional)
              </label>
              <input
                type="text"
                value={vinOptional}
                onChange={(e) => setVinOptional(e.target.value)}
                placeholder="VBK..."
                className="ios-input font-mono-tech text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={adding || !selectedVehicleId}
              className="ios-btn-primary py-2 px-5 text-xs"
            >
              <Plus className="h-4 w-4" />
              {adding ? 'Guardando...' : 'Guardar en Garaje'}
            </button>
          </div>
        </form>
      </IosModal>

      {/* Modal Apple: Verificación de Compatibilidad */}
      <IosModal
        open={Boolean(activeAgentEntry)}
        onClose={() => setActiveAgentEntry(null)}
        title={`Verificación de Compatibilidad · ${activeAgentEntry?.motorcycle?.brand || ''} ${
          activeAgentEntry?.motorcycle?.model || ''
        }`}
        subtitle="Validación oficial entre tu motocicleta y código de parte OEM"
        maxWidth="max-w-2xl"
      >
        {activeAgentEntry && (
          <div className="space-y-4 text-xs">
            {catalogParts.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Repuesto OEM a evaluar
                </label>
                <select
                  value={activeAgentState.selectedPartId || ''}
                  onChange={(e) => {
                    const picked = catalogParts.find(
                      (p) => String(p.id) === e.target.value
                    );
                    runAgent2Validation(activeAgentEntry, picked?.id, picked?.oem_code);
                  }}
                  className="ios-input text-xs"
                >
                  {catalogParts.map((part) => (
                    <option key={part.id} value={part.id}>
                      {part.oem_code} · {part.name} ({part.motorcycle?.brand})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeAgentState.loading && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6">
                <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" />
                <span className="font-semibold text-[#09090B]">
                  Ejecutando verificación cruzada OEM...
                </span>
              </div>
            )}

            {activeAgentState.error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{activeAgentState.error}</span>
              </div>
            )}

            {!activeAgentState.loading && activeAgentState.result && (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono-tech text-xs font-bold ${
                      activeVerdict === 'compatible'
                        ? 'bg-emerald-50 text-emerald-700'
                        : activeVerdict === 'no_compatible'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {activeVerdict === 'compatible' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {activeVerdict || 'evaluado'}
                  </span>

                  <span className="font-mono-tech text-[11px] text-[#52525B]">
                    {activeAgentState.result.latency_ms ?? 0}ms
                  </span>
                </div>
                <p className="leading-relaxed text-[#18181B]">
                  {activeAgentState.result.summary}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-[#52525B]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                  <span>
                    Fuentes: {(activeAgentState.result.sources_cited || []).join(' · ')}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </IosModal>
    </div>
  );
}

export default BuyerGaragePage;
