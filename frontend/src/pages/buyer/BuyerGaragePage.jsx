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

  // Estado Agente 02 por tarjeta de moto { [garageId]: { open, selectedPartId, oemCode, loading, error, result } }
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
          error: apiErr.message || 'Error al ejecutar Agente 02.',
        },
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="ios-card-lg p-7 sm:p-9">
        <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
          <Bike className="h-3.5 w-3.5" />
          Mi Garaje Personal · UI-10 y UI-11
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
          Motocicletas Registradas y Validación OEM
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
          Administra tus motocicletas del catálogo maestro oficial y valida instantáneamente compatibilidad técnica por número de parte mediante el Agente 02.
        </p>

        {errorMsg && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Formulario Agregar Motocicleta */}
        <form
          onSubmit={handleAddMotorcycle}
          className="mt-6 rounded-3xl border border-[#E5E7EB] bg-[#F5F5F7] p-5"
        >
          <h2 className="text-sm font-bold text-[#09090B]">
            Agregar motocicleta desde Catálogo Maestro
          </h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Marca, Modelo, Año y Versión
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                required
                className="ios-input"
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

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Apodo opcional
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ej. Enduro Domingo"
                className="ios-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                VIN / Chasis (opcional)
              </label>
              <input
                type="text"
                value={vinOptional}
                onChange={(e) => setVinOptional(e.target.value)}
                placeholder="VBK..."
                className="ios-input font-mono-tech"
              />
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                disabled={adding || !selectedVehicleId}
                className="ios-btn-primary w-full py-3 text-xs"
              >
                <Plus className="h-4 w-4" />
                {adding ? 'Guardando...' : 'Agregar'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Lista de Motos en Garaje */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((s) => (
            <div key={s} className="ios-card h-56 animate-pulse p-6">
              <div className="h-4 w-32 rounded bg-[#F5F5F7]" />
              <div className="mt-3 h-6 w-2/3 rounded bg-[#F5F5F7]" />
              <div className="mt-6 h-12 rounded bg-[#F5F5F7]" />
            </div>
          ))}
        </div>
      ) : garage.length === 0 ? (
        <div className="ios-card-lg p-10 text-center">
          <p className="text-base font-bold text-[#09090B]">Tu garaje está vacío</p>
          <p className="mt-1 text-sm text-[#52525B]">
            Selecciona una motocicleta arriba para comenzar a filtrar repuestos 100% compatibles.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {garage.map((entry) => {
            const moto = entry.motorcycle || {};
            const agentState = agentStates[entry.id] || {};
            const verdict = agentState.result?.data?.verdict;

            return (
              <article key={entry.id} className="ios-card-lg flex flex-col justify-between p-6">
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

                  {/* Botones de acción por moto */}
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => runAgent2Validation(entry)}
                      disabled={agentState.loading}
                      className="ios-btn-primary px-4 py-2.5 text-xs"
                    >
                      {agentState.loading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Cpu className="h-4 w-4" />
                      )}
                      Validar Compatibilidad con Agente 02
                    </button>

                    <Link
                      to={`/comprador/catalogo?motorcycle_id=${entry.motorcycle_id}`}
                      className="ios-btn-secondary px-4 py-2.5 text-xs"
                    >
                      <Search className="h-3.5 w-3.5" />
                      Ver Piezas OEM
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {/* Panel interactivo de resultado Agente 02 */}
                  {agentState.open && (
                    <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 text-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#09090B]">
                          Prueba Cruzada · Agente 02
                        </span>
                        {catalogParts.length > 0 && (
                          <select
                            value={agentState.selectedPartId || ''}
                            onChange={(e) => {
                              const picked = catalogParts.find(
                                (p) => String(p.id) === e.target.value
                              );
                              runAgent2Validation(entry, picked?.id, picked?.oem_code);
                            }}
                            aria-label="Cambiar pieza OEM a validar"
                            className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] text-[#18181B]"
                          >
                            {catalogParts.map((part) => (
                              <option key={part.id} value={part.id}>
                                {part.oem_code} · {part.name} ({part.motorcycle?.brand})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {agentState.error && (
                        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-800">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{agentState.error}</span>
                        </div>
                      )}

                      {agentState.result && (
                        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tech text-[11px] font-bold ${
                                verdict === 'compatible'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : verdict === 'no_compatible'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {verdict === 'compatible' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              {verdict || 'evaluado'}
                            </span>

                            <span className="font-mono-tech text-[10px] text-[#52525B]">
                              {agentState.result.latency_ms ?? 0}ms
                            </span>
                          </div>
                          <p className="leading-relaxed text-[#18181B]">
                            {agentState.result.summary}
                          </p>
                          <div className="flex items-center gap-1 text-[10px] text-[#52525B]">
                            <ShieldCheck className="h-3 w-3 text-[#6D28D9]" />
                            <span>
                              Fuentes: {(agentState.result.sources_cited || []).join(' · ')}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default BuyerGaragePage;
