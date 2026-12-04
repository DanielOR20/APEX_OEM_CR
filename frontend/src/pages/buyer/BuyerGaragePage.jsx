import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Plus,
  Trash2,
  ShieldCheck,
  Cpu,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  Loader2,
  ArrowRight,
  WifiOff,
  Gauge,
  RotateCcw,
} from 'lucide-react';
import { httpClient, extractApiError } from '../../api/httpClient';
import {
  IosModal,
  IosPagination,
  paginateItems,
} from '../../components/ui/IosUiControls';
import MotorHoursSyncModal from '../../components/MotorHoursSyncModal';

const POPULAR_BRANDS = [
  'Yamaha',
  'KTM',
  'Honda',
  'Kawasaki',
  'Husqvarna',
  'GasGas',
  'Suzuki',
  'BMW',
  'Triumph',
  'Ducati',
  'Beta',
];

const YEAR_OPTIONS = Array.from({ length: 32 }, (_, idx) => 2026 - idx);

export function BuyerGaragePage() {
  const [garage, setGarage] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [catalogParts, setCatalogParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [modalErrorMsg, setModalErrorMsg] = useState('');

  // Form dinámico para agregar motocicleta (VIN + Marca + Año + Modelo oficial o texto libre)
  const [vinSearchInput, setVinSearchInput] = useState('');
  const [vinSearching, setVinSearching] = useState(false);
  const [vinFeedback, setVinFeedback] = useState(null);

  const [selectedBrand, setSelectedBrand] = useState('Yamaha');
  const [customBrand, setCustomBrand] = useState('');
  const [selectedYear, setSelectedYear] = useState(2023);
  const [modelOptions, setModelOptions] = useState([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [manualModelMode, setManualModelMode] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const [detectedDisplacementCc, setDetectedDisplacementCc] = useState(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsNotice, setModelsNotice] = useState('');

  const [nickname, setNickname] = useState('');
  const [vinOptional, setVinOptional] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  const pendingVinModelRef = useRef('');

  // Estado Validación Cruzada en Modal dedicado para evitar desbordamiento vertical
  const [activeAgentEntry, setActiveAgentEntry] = useState(null);
  const [agentStates, setAgentStates] = useState({});

  // Telemetría de Horómetros y Mantenimiento Predictivo por Motocicleta
  const [telemetryByMoto, setTelemetryByMoto] = useState({});
  const [activeHoursEntry, setActiveHoursEntry] = useState(null);
  const [resettingServiceKey, setResettingServiceKey] = useState('');
  const [serviceNotice, setServiceNotice] = useState({ motoId: null, text: '' });

  const effectiveBrand =
    selectedBrand === '__other__' ? customBrand.trim() : selectedBrand.trim();

  const brandSelectOptions = useMemo(() => {
    const merged = new Set(POPULAR_BRANDS);
    vehicles.forEach((v) => {
      if (v.brand) merged.add(v.brand);
    });
    return Array.from(merged).sort((a, b) => a.localeCompare(b, 'es'));
  }, [vehicles]);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [garageRes, vehiclesRes, partsRes] = await Promise.all([
        httpClient.get('/catalog/garage'),
        httpClient.get('/catalog/vehicles', { params: { limit: 100 } }),
        httpClient.get('/catalog/parts', { params: { limit: 100 } }),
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

      const uniqueMotoIds = [...new Set(garageList.map((g) => g.motorcycle_id).filter(Boolean))];
      if (uniqueMotoIds.length > 0) {
        const telemetryEntries = await Promise.all(
          uniqueMotoIds.map(async (motoId) => {
            try {
              const res = await httpClient.get(`/motor-hours/motorcycle/${motoId}`);
              return [motoId, res.data?.data || null];
            } catch {
              return [motoId, null];
            }
          }),
        );
        const mapped = {};
        telemetryEntries.forEach(([motoId, payload]) => {
          if (payload) mapped[motoId] = payload;
        });
        setTelemetryByMoto(mapped);
      } else {
        setTelemetryByMoto({});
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

  // Consulta automática de modelos oficiales al seleccionar Marca y Año dentro del modal
  useEffect(() => {
    if (!addModalOpen) return undefined;
    if (!effectiveBrand || effectiveBrand.length < 2 || !selectedYear) {
      setModelOptions([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setLoadingModels(true);
      setModelsNotice('');

      try {
        const { data } = await httpClient.get('/integrations/vehicles/models', {
          params: {
            make: effectiveBrand,
            year: Number(selectedYear),
          },
        });

        if (!active) return;

        const payload = data?.data || {};
        const remoteModels = Array.isArray(payload.models) ? payload.models : [];

        // Integra también modelos ya registrados localmente para esa marca y año
        const mergedMap = new Map();
        vehicles
          .filter(
            (v) =>
              String(v.brand || '').toLowerCase() === effectiveBrand.toLowerCase() &&
              Number(v.year) === Number(selectedYear)
          )
          .forEach((v) => {
            mergedMap.set(String(v.model).toLowerCase(), {
              make: v.brand,
              model: v.model,
              year: v.year,
              displacement_cc: v.engine_cc ?? null,
            });
          });

        remoteModels.forEach((item) => {
          if (!item?.model) return;
          const key = String(item.model).toLowerCase();
          if (!mergedMap.has(key)) {
            mergedMap.set(key, item);
          }
        });

        const mergedList = Array.from(mergedMap.values()).sort((a, b) =>
          a.model.localeCompare(b.model, 'es')
        );
        setModelOptions(mergedList);

        const vinTargetModel = pendingVinModelRef.current;
        if (vinTargetModel) {
          pendingVinModelRef.current = '';
          const foundInList = mergedList.find(
            (m) => m.model.toLowerCase() === vinTargetModel.toLowerCase()
          );
          if (foundInList) {
            setManualModelMode(false);
            setSelectedModel(foundInList.model);
            setCustomModelText('');
            if (foundInList.displacement_cc) {
              setDetectedDisplacementCc(foundInList.displacement_cc);
            }
          } else {
            setManualModelMode(true);
            setCustomModelText(vinTargetModel);
            setSelectedModel('');
          }
          return;
        }

        if (payload.offline_fallback) {
          setModelsNotice(
            mergedList.length > 0
              ? 'Catálogo en línea temporalmente no disponible; mostrando referencias guardadas o texto libre.'
              : 'Catálogo en línea no disponible sin conexión. Escribe tu modelo manualmente.'
          );
          if (mergedList.length === 0) {
            setManualModelMode(true);
            setSelectedModel('');
          } else {
            setSelectedModel((prev) =>
              mergedList.some((m) => m.model === prev) ? prev : mergedList[0].model
            );
          }
          return;
        }

        if (mergedList.length === 0) {
          setManualModelMode(true);
          setSelectedModel('');
          setModelsNotice(
            `No se encontraron modelos listados para ${effectiveBrand} (${selectedYear}). Puedes escribirlo manualmente.`
          );
        } else {
          setManualModelMode(false);
          setSelectedModel((prev) =>
            mergedList.some((m) => m.model === prev) ? prev : mergedList[0].model
          );
        }
      } catch {
        if (!active) return;
        setModelOptions([]);
        setManualModelMode(true);
        setModelsNotice(
          'Sin conexión al catálogo oficial en este momento. Escribe el modelo de tu motocicleta manualmente.'
        );
      } finally {
        if (active) setLoadingModels(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [addModalOpen, effectiveBrand, selectedYear, vehicles]);

  const handleSearchVin = async () => {
    const cleanVin = vinSearchInput.trim().toUpperCase();
    if (!cleanVin) return;

    setVinSearching(true);
    setVinFeedback(null);
    setModalErrorMsg('');

    try {
      const { data } = await httpClient.get(
        `/integrations/vehicles/vin/${encodeURIComponent(cleanVin)}`
      );
      const info = data?.data || {};
      setVinOptional(cleanVin);

      if (!info.found || (!info.make && !info.model)) {
        setVinFeedback({
          type: 'error',
          text: 'No encontramos datos vehiculares para ese número de serie. Completa marca, año y modelo manualmente.',
        });
        return;
      }

      if (info.make) {
        const matchedBrand = brandSelectOptions.find(
          (b) => b.toLowerCase() === String(info.make).toLowerCase()
        );
        if (matchedBrand) {
          setSelectedBrand(matchedBrand);
          setCustomBrand('');
        } else {
          setSelectedBrand('__other__');
          setCustomBrand(info.make);
        }
      }

      if (info.year) {
        setSelectedYear(Number(info.year));
      }

      if (info.displacement_cc) {
        setDetectedDisplacementCc(Number(info.displacement_cc));
      }

      if (info.model) {
        pendingVinModelRef.current = info.model;
        setSelectedModel(info.model);
        setCustomModelText(info.model);
      }

      setVinFeedback({
        type: 'success',
        text: `Identificada: ${[info.make, info.model, info.year, info.displacement_cc ? `${info.displacement_cc}cc` : null]
          .filter(Boolean)
          .join(' · ')}`,
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      setVinFeedback({
        type: 'error',
        text:
          apiErr.message ||
          'No fue posible consultar el número de serie en este momento. Puedes ingresar los datos manualmente.',
      });
    } finally {
      setVinSearching(false);
    }
  };

  const finalModelValue = manualModelMode ? customModelText.trim() : selectedModel.trim();

  const handleAddMotorcycle = async (e) => {
    e.preventDefault();
    if (!effectiveBrand || !finalModelValue || !selectedYear) {
      setModalErrorMsg('Completa Marca, Año y Modelo antes de guardar.');
      return;
    }

    setAdding(true);
    setModalErrorMsg('');
    setErrorMsg('');

    try {
      const matchedCatalogVehicle = vehicles.find(
        (v) =>
          String(v.brand || '').toLowerCase() === effectiveBrand.toLowerCase() &&
          String(v.model || '').toLowerCase() === finalModelValue.toLowerCase() &&
          Number(v.year) === Number(selectedYear)
      );

      const selectedModelObj = modelOptions.find(
        (m) => m.model.toLowerCase() === finalModelValue.toLowerCase()
      );

      const payload = matchedCatalogVehicle
        ? {
            motorcycle_id: Number(matchedCatalogVehicle.id),
            nickname: nickname.trim() || undefined,
            vin_optional: vinOptional.trim() || undefined,
          }
        : {
            brand: effectiveBrand,
            model: finalModelValue,
            year: Number(selectedYear),
            engine_cc:
              detectedDisplacementCc || selectedModelObj?.displacement_cc || undefined,
            nickname: nickname.trim() || undefined,
            vin_optional: vinOptional.trim() || undefined,
          };

      const { data } = await httpClient.post('/catalog/garage', payload);
      if (data?.data) {
        setGarage((prev) => [data.data, ...prev]);
        setNickname('');
        setVinOptional('');
        setVinSearchInput('');
        setVinFeedback(null);
        setCustomModelText('');
        setDetectedDisplacementCc(null);
        setPage(1);
        setAddModalOpen(false);
        loadData();
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setModalErrorMsg(apiErr.message || 'No se pudo agregar la motocicleta al garaje.');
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

                    {(() => {
                      const telemetry = telemetryByMoto[entry.motorcycle_id];
                      const currentHours = Number(
                        telemetry?.total_engine_hours ?? entry.total_engine_hours ?? 0,
                      );
                      const plans = Array.isArray(telemetry?.maintenance_plans)
                        ? [...telemetry.maintenance_plans].sort(
                            (a, b) => Number(b.progress_pct || 0) - Number(a.progress_pct || 0),
                          )
                        : [];
                      const alerts = Array.isArray(telemetry?.alerts) ? telemetry.alerts : [];
                      const primaryAlert = alerts[0] || null;
                      const visiblePlans = plans.slice(0, 3);
                      const activeDevice = telemetry?.active_device;

                      return (
                        <div className="mt-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]/85 p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Gauge className="h-3.5 w-3.5 text-[#6D28D9] shrink-0" />
                              <span className="text-[11px] font-semibold text-[#111827] truncate">
                                Horómetro Actual
                              </span>
                              {activeDevice && (
                                <span className="rounded-full border border-[#DDD6FE] bg-[#EDE9FE] px-1.5 py-0.5 text-[9px] font-medium text-[#6D28D9] truncate max-w-[110px]">
                                  {activeDevice.manufacturer || activeDevice.connection_type}
                                </span>
                              )}
                            </div>
                            <span className="font-mono-tech text-xs font-bold text-[#6D28D9] shrink-0">
                              {currentHours.toFixed(1)} h
                            </span>
                          </div>

                          {visiblePlans.length > 0 ? (
                            <div className="mt-2 space-y-1.5">
                              {visiblePlans.map((plan) => {
                                const pct = Math.min(100, Math.max(0, Number(plan.progress_pct || 0)));
                                const level = plan.alert_level || (pct >= 90 ? 'red' : pct >= 75 ? 'amber' : 'green');
                                const barColor =
                                  level === 'red'
                                    ? 'bg-[#DC2626]'
                                    : level === 'amber'
                                      ? 'bg-[#D97706]'
                                      : 'bg-[#16A34A]';
                                const textColor =
                                  level === 'red'
                                    ? 'text-[#DC2626]'
                                    : level === 'amber'
                                      ? 'text-[#B45309]'
                                      : 'text-[#15803D]';
                                const resetKey = `${entry.motorcycle_id}-${plan.id}`;

                                return (
                                  <div key={plan.id} className="space-y-0.5">
                                    <div className="flex items-center justify-between gap-2 text-[10px]">
                                      <span className="truncate font-medium text-[#111827]">
                                        {plan.task_title}
                                      </span>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className={`font-mono-tech font-semibold ${textColor}`}>
                                          {Number(plan.hours_used || 0).toFixed(1)} / {Number(plan.interval_hours || 0).toFixed(0)} h ({pct}%)
                                        </span>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            setResettingServiceKey(resetKey);
                                            setServiceNotice({ motoId: entry.motorcycle_id, text: '' });
                                            try {
                                              await httpClient.post('/motor-hours/services', {
                                                motorcycle_id: entry.motorcycle_id,
                                                plan_id: plan.id,
                                              });
                                              const refreshed = await httpClient.get(
                                                `/motor-hours/motorcycle/${entry.motorcycle_id}`,
                                              );
                                              if (refreshed.data?.data) {
                                                setTelemetryByMoto((prev) => ({
                                                  ...prev,
                                                  [entry.motorcycle_id]: refreshed.data.data,
                                                }));
                                              }
                                              setServiceNotice({
                                                motoId: entry.motorcycle_id,
                                                text: `Servicio "${plan.task_title}" reiniciado en ${currentHours.toFixed(1)} h.`,
                                              });
                                            } catch (err) {
                                              const apiErr = extractApiError(err);
                                              setServiceNotice({
                                                motoId: entry.motorcycle_id,
                                                text: apiErr?.message || 'No fue posible registrar el servicio.',
                                              });
                                            } finally {
                                              setResettingServiceKey('');
                                            }
                                          }}
                                          disabled={resettingServiceKey === resetKey}
                                          title="Marcar servicio realizado y reiniciar contador"
                                          className="inline-flex items-center gap-0.5 rounded-md border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[9px] font-medium text-[#52525B] hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-50"
                                        >
                                          {resettingServiceKey === resetKey ? (
                                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                          ) : (
                                            <RotateCcw className="h-2.5 w-2.5" />
                                          )}
                                          Servicio
                                        </button>
                                      </div>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}

                              {plans.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => setActiveHoursEntry(entry)}
                                  className="text-[10px] font-medium text-[#6D28D9] hover:underline"
                                >
                                  Ver los {plans.length} intervalos de mantenimiento
                                </button>
                              )}
                            </div>
                          ) : (
                            <p className="mt-1.5 text-[10px] text-[#52525B]">
                              Sin alertas activas. Puedes personalizar tus intervalos o registrar horas.
                            </p>
                          )}

                          {primaryAlert && (
                            <div
                              className={`mt-2 flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10px] ${
                                primaryAlert.alert_level === 'red'
                                  ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                                  : 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate font-medium">
                                  {primaryAlert.task_title} al {primaryAlert.progress_pct}%
                                </span>
                              </div>
                              <Link
                                to={`/comprador/catalogo?motorcycle_id=${entry.motorcycle_id}&category=${encodeURIComponent(primaryAlert.system_name || '')}`}
                                className="shrink-0 rounded-md bg-white/90 px-2 py-0.5 font-semibold text-[#6D28D9] border border-[#DDD6FE] hover:bg-white"
                              >
                                Ver Repuestos OEM para este Servicio
                              </Link>
                            </div>
                          )}

                          {serviceNotice?.text && serviceNotice.motoId === entry.motorcycle_id && (
                            <p className="mt-1 text-[10px] font-medium text-[#6D28D9] truncate">
                              {serviceNotice.text}
                            </p>
                          )}
                        </div>
                      );
                    })()}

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

                    <button
                      type="button"
                      onClick={() => setActiveHoursEntry(entry)}
                      className="ios-btn-secondary py-2 px-3 text-xs border-[#DDD6FE] text-[#6D28D9] hover:bg-[#F5F3FF]"
                    >
                      <Gauge className="h-3.5 w-3.5" />
                      Sincronizar / Registrar Horas
                    </button>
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
        onClose={() => {
          setAddModalOpen(false);
          setModalErrorMsg('');
        }}
        title="Agregar Motocicleta al Garaje"
        subtitle="Busca por número de serie (VIN) o selecciona marca, año y modelo oficial"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleAddMotorcycle} className="space-y-4">
          {/* Autocompletar con número de serie (VIN) */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2">
            <label
              htmlFor="garage-vin-search"
              className="block text-xs font-bold text-[#09090B]"
            >
              Autocompletar con número de serie (VIN)
            </label>
            <div className="flex gap-2">
              <input
                id="garage-vin-search"
                type="text"
                value={vinSearchInput}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setVinSearchInput(val);
                  setVinOptional(val);
                }}
                placeholder="Ej. JYACG40C0PA004819 (opcional)"
                className="ios-input py-2 font-mono-tech text-xs"
              />
              <button
                type="button"
                onClick={handleSearchVin}
                disabled={vinSearching || !vinSearchInput.trim()}
                className="ios-btn-primary shrink-0 px-4 py-2 text-xs"
              >
                {vinSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Buscar
              </button>
            </div>

            {vinFeedback && (
              <div
                className={`flex items-start gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium ${
                  vinFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {vinFeedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                )}
                <span>{vinFeedback.text}</span>
              </div>
            )}
          </div>

          {modalErrorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{modalErrorMsg}</span>
            </div>
          )}

          {/* Selector Marca y Año */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Marca
              </label>
              <select
                value={selectedBrand}
                onChange={(e) => {
                  setSelectedBrand(e.target.value);
                  setDetectedDisplacementCc(null);
                }}
                className="ios-input text-xs"
              >
                {brandSelectOptions.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
                <option value="__other__">Otra marca...</option>
              </select>

              {selectedBrand === '__other__' && (
                <input
                  type="text"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="Escribe la marca (ej. Beta)"
                  required
                  className="ios-input mt-2 text-xs"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Año
              </label>
              <select
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(Number(e.target.value));
                  setDetectedDisplacementCc(null);
                }}
                className="ios-input font-mono-tech text-xs"
              >
                {YEAR_OPTIONS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Selector dinámico de Modelo oficial + Opción de texto libre */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#18181B]">
                Modelo
                {loadingModels && (
                  <span className="ml-2 inline-flex items-center gap-1 font-normal text-[#6D28D9]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Cargando modelos...
                  </span>
                )}
              </label>

              <button
                type="button"
                onClick={() => setManualModelMode((prev) => !prev)}
                className="text-[11px] font-semibold text-[#6D28D9] hover:underline"
              >
                {manualModelMode && modelOptions.length > 0
                  ? 'Elegir de lista oficial'
                  : 'Escribir modelo manualmente'}
              </button>
            </div>

            {!manualModelMode && modelOptions.length > 0 ? (
              <select
                value={selectedModel}
                onChange={(e) => {
                  if (e.target.value === '__manual__') {
                    setManualModelMode(true);
                    setSelectedModel('');
                    return;
                  }
                  setSelectedModel(e.target.value);
                  const found = modelOptions.find((m) => m.model === e.target.value);
                  if (found?.displacement_cc) {
                    setDetectedDisplacementCc(found.displacement_cc);
                  }
                }}
                required
                className="ios-input text-xs"
              >
                {modelOptions.map((item) => (
                  <option key={item.model} value={item.model}>
                    {item.model}
                    {item.displacement_cc ? ` (${item.displacement_cc}cc)` : ''}
                  </option>
                ))}
                <option value="__manual__">Otro modelo (escribir manualmente)...</option>
              </select>
            ) : (
              <input
                type="text"
                value={customModelText}
                onChange={(e) => setCustomModelText(e.target.value)}
                placeholder="Ej. YZ250F, CRF450R, 300 EXC TPI..."
                required
                className="ios-input text-xs"
              />
            )}

            {modelsNotice && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#52525B]">
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                <span>{modelsNotice}</span>
              </p>
            )}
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
                onChange={(e) => setVinOptional(e.target.value.toUpperCase())}
                placeholder="VBK..."
                className="ios-input font-mono-tech text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setAddModalOpen(false);
                setModalErrorMsg('');
              }}
              className="ios-btn-secondary py-2 px-4 text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={adding || !effectiveBrand || !finalModelValue}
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

      <MotorHoursSyncModal
        open={Boolean(activeHoursEntry)}
        onClose={() => setActiveHoursEntry(null)}
        garageEntry={activeHoursEntry}
        telemetry={activeHoursEntry ? telemetryByMoto[activeHoursEntry.motorcycle_id] || null : null}
        onTelemetryUpdated={async () => {
          if (!activeHoursEntry?.motorcycle_id) return;
          try {
            const refreshed = await httpClient.get(
              `/motor-hours/motorcycle/${activeHoursEntry.motorcycle_id}`,
            );
            if (refreshed.data?.data) {
              setTelemetryByMoto((prev) => ({
                ...prev,
                [activeHoursEntry.motorcycle_id]: refreshed.data.data,
              }));
            }
          } catch {
            // Ignora error silencioso tras actualización
          }
        }}
      />
    </div>
  );
}

export default BuyerGaragePage;
