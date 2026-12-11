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
  Camera,
  Upload,
  Info,
  PenTool,
  Bluetooth,
  Clock,
  X,
} from 'lucide-react';
import { resolveBackendAssetUrl } from '../../services/apiClient.js';
import { catalogService } from '../../services/catalogService.js';
import { garageAndHoursController } from '../../controllers/garageAndHoursController.js';
import {
  IosModal,
  IosPagination,
  SmartMotorcycleSelect,
  paginateItems,
} from '../../components/ui/IosUiControls';
import {
  MOTO_YEAR_OPTIONS,
  MX_ENDURO_BRAND_ORDER,
} from '../../models/motorcycleModel.js';
import MotorHoursSyncModal from '../../components/MotorHoursSyncModal';
import { PartVisualIdentifierModal } from '../../components/PartVisualIdentifierModal';
import { AiDecisionCard } from '../../components/ui/AiDecisionCard';

function resolveGaragePhotoUrl(entry) {
  const moto = entry?.motorcycle || {};
  const raw = entry?.photo_url || moto.image_url || '';
  if (raw) {
    return resolveBackendAssetUrl(raw);
  }
  const b = String(moto.brand || '').toLowerCase();
  if (b.includes('yamaha')) return '/images/motos/yamaha-yz450f.jpg';
  if (b.includes('honda')) return '/images/motos/honda-crf450r.jpg';
  if (b.includes('ktm')) return '/images/motos/ktm-300-exc.jpg';
  if (b.includes('kawasaki')) return '/images/motos/kawasaki-kx250.jpg';
  if (b.includes('husqvarna')) return '/images/motos/husqvarna-fe350.jpg';
  if (b.includes('gasgas')) return '/images/motos/gasgas-ec300.jpg';
  if (b.includes('suzuki')) return '/images/motos/suzuki-rmz450.jpg';
  if (b.includes('beta')) return '/images/motos/beta-rr300.jpg';
  if (b.includes('sherco')) return '/images/motos/sherco-300se.jpg';
  return '/images/motos/yamaha-yz450f.jpg';
}

const POPULAR_BRANDS = [
  ...MX_ENDURO_BRAND_ORDER,
  'BMW',
  'Triumph',
  'Ducati',
];

const YEAR_OPTIONS = MOTO_YEAR_OPTIONS;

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

  const [selectedCatalogMotoId, setSelectedCatalogMotoId] = useState('');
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
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [page, setPage] = useState(1);

  const pendingVinModelRef = useRef('');

  // Estado Validación Cruzada e Información Completa en Modales dedicados
  const [activeAgentEntry, setActiveAgentEntry] = useState(null);
  const [agentStates, setAgentStates] = useState({});
  const [compatSearchQuery, setCompatSearchQuery] = useState('');
  const [compatSearchResults, setCompatSearchResults] = useState([]);
  const [searchingCompatParts, setSearchingCompatParts] = useState(false);
  const [activeInfoEntry, setActiveInfoEntry] = useState(null);
  const [uploadingPhotoForId, setUploadingPhotoForId] = useState(null);
  const [infoModalNotice, setInfoModalNotice] = useState({ type: '', text: '' });

  // Telemetría de Horómetros y Mantenimiento Predictivo por Motocicleta
  const [telemetryByMoto, setTelemetryByMoto] = useState({});
  const [activeHoursEntry, setActiveHoursEntry] = useState(null);
  const [hoursModalInitialTab, setHoursModalInitialTab] = useState('ble');
  const [resettingServiceKey, setResettingServiceKey] = useState('');
  const [serviceNotice, setServiceNotice] = useState({ motoId: null, text: '' });
  const [visualIdentifierOpen, setVisualIdentifierOpen] = useState(false);

  const handleSelectNewMotoPhoto = (e) => {
    const file = e.target.files?.[0] || null;
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    if (!file) {
      setSelectedPhotoFile(null);
      setPhotoPreviewUrl('');
      return;
    }
    setSelectedPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const clearNewMotoPhoto = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setSelectedPhotoFile(null);
    setPhotoPreviewUrl('');
  };

  const handleUpdateExistingPhoto = async (entry, file) => {
    if (!entry?.id || !file) return;
    setUploadingPhotoForId(entry.id);
    setInfoModalNotice({ type: '', text: '' });
    try {
      const updated = await garageAndHoursController.updateMotorcyclePhoto(entry.id, file);
      if (updated) {
        setGarage((prev) =>
          prev.map((item) => (Number(item.id) === Number(entry.id) ? updated : item))
        );
        setActiveInfoEntry(updated);
        setInfoModalNotice({
          type: 'success',
          text: 'Fotografía real de tu motocicleta actualizada correctamente.',
        });
      }
    } catch (err) {
      const apiErr = garageAndHoursController.extractError(err);
      setInfoModalNotice({
        type: 'error',
        text: apiErr.message || 'No se pudo subir la imagen seleccionada.',
      });
    } finally {
      setUploadingPhotoForId(null);
    }
  };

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
      const workspace = await garageAndHoursController.loadGarageWorkspace();
      setGarage(workspace.garage);
      setVehicles(workspace.vehicles);
      setCatalogParts(workspace.catalogParts);
      setTelemetryByMoto(workspace.telemetryByMoto || {});
    } catch (err) {
      const apiErr = garageAndHoursController.extractError(err);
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
        const payload = await garageAndHoursController.fetchNhtsaModelsByMakeAndYear(
          effectiveBrand,
          Number(selectedYear)
        );

        if (!active) return;

        const remoteModels = Array.isArray(payload?.models) ? payload.models : [];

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
      const info = await garageAndHoursController.decodeNhtsaVinCode(cleanVin);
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
      const apiErr = garageAndHoursController.extractError(err);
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
            ...(selectedPhotoFile ? { photoFile: selectedPhotoFile } : {}),
          }
        : {
            brand: effectiveBrand,
            model: finalModelValue,
            year: Number(selectedYear),
            engine_cc:
              detectedDisplacementCc || selectedModelObj?.displacement_cc || undefined,
            nickname: nickname.trim() || undefined,
            vin_optional: vinOptional.trim() || undefined,
            ...(selectedPhotoFile ? { photoFile: selectedPhotoFile } : {}),
          };

      const createdEntry = await garageAndHoursController.addMotorcycleToGarage(payload);
      if (createdEntry) {
        setGarage((prev) => [createdEntry, ...prev]);
        setNickname('');
        setVinOptional('');
        setVinSearchInput('');
        setVinFeedback(null);
        setCustomModelText('');
        setSelectedCatalogMotoId('');
        setDetectedDisplacementCc(null);
        clearNewMotoPhoto();
        setPage(1);
        setAddModalOpen(false);
        loadData();
      }
    } catch (err) {
      const apiErr = garageAndHoursController.extractError(err);
      setModalErrorMsg(apiErr.message || 'No se pudo agregar la motocicleta al garaje.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (garageId) => {
    setRemovingId(garageId);
    setErrorMsg('');
    try {
      await garageAndHoursController.removeMotorcycleFromGarage(garageId);
      setGarage((prev) => prev.filter((item) => item.id !== garageId));
    } catch (err) {
      const apiErr = garageAndHoursController.extractError(err);
      setErrorMsg(apiErr.message || 'No se pudo eliminar la motocicleta.');
    } finally {
      setRemovingId(null);
    }
  };

  const runAgent2Validation = async (entry, customPartId = null, customOemCode = '') => {
    const isFreshOpen =
      !activeAgentEntry || Number(activeAgentEntry.id) !== Number(entry.id);
    if (isFreshOpen) {
      setCompatSearchQuery('');
      setCompatSearchResults([]);
    }

    const pool = compatSearchResults.length > 0 ? compatSearchResults : catalogParts;
    const fallbackPart =
      pool.find((p) => Number(p.motorcycle_id) === Number(entry.motorcycle_id)) ||
      pool[0];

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
      const agentData = await garageAndHoursController.validateGaragePartCompatibility({
        motorcycle_id: entry.motorcycle_id,
        oem_part_id: targetPartId ? Number(targetPartId) : undefined,
        oem_code: targetOemCode || undefined,
      });

      setAgentStates((prev) => ({
        ...prev,
        [entry.id]: {
          ...prev[entry.id],
          loading: false,
          result: agentData || null,
        },
      }));
    } catch (err) {
      const apiErr = garageAndHoursController.extractError(err);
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

  useEffect(() => {
    if (!activeAgentEntry) return undefined;
    const trimmed = compatSearchQuery.trim();
    const timer = setTimeout(async () => {
      setSearchingCompatParts(true);
      try {
        const params = trimmed
          ? { q: trimmed, limit: 30 }
          : { motorcycle_id: activeAgentEntry.motorcycle_id, limit: 25 };
        const res = await catalogService.listParts(params);
        const remoteItems = Array.isArray(res?.items) ? res.items : [];
        if (remoteItems.length > 0) {
          setCompatSearchResults(remoteItems);
        } else if (trimmed) {
          setCompatSearchResults([]);
        }
      } catch {
        // Mantiene lista base catalogParts en memoria si falla búsqueda auxiliar
      } finally {
        setSearchingCompatParts(false);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [activeAgentEntry, compatSearchQuery]);

  const compatSelectableParts = useMemo(() => {
    const trimmed = compatSearchQuery.trim().toLowerCase();
    const basePool = compatSearchResults.length > 0 ? compatSearchResults : catalogParts;
    const mergedMap = new Map();
    for (const part of [...basePool, ...catalogParts]) {
      if (part?.id && !mergedMap.has(part.id)) {
        mergedMap.set(part.id, part);
      }
    }
    const allUnique = [...mergedMap.values()];
    if (!trimmed) {
      return allUnique.slice(0, 60);
    }
    return allUnique
      .filter(
        (p) =>
          String(p.oem_code || '').toLowerCase().includes(trimmed) ||
          String(p.name || '').toLowerCase().includes(trimmed) ||
          String(p.system_name || '').toLowerCase().includes(trimmed)
      )
      .slice(0, 40);
  }, [compatSearchQuery, compatSearchResults, catalogParts]);

  const {
    pageItems,
    currentPage,
    totalPages,
    totalItems,
  } = paginateItems(garage, page, 2);

  const activeAgentState = activeAgentEntry ? agentStates[activeAgentEntry.id] || {} : {};
  const activeVerdict = activeAgentState.result?.data?.verdict;
  const evaluatedPartObj =
    compatSelectableParts.find(
      (p) => String(p.id) === String(activeAgentState.selectedPartId)
    ) || null;

  return (
    <div className="flex h-full flex-1 min-h-0 flex-col gap-3 overflow-hidden">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVisualIdentifierOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#6D28D9]/30 bg-[#F3E8FF] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] shadow-sm transition hover:bg-[#EDE9FE]"
            >
              <Camera className="h-4 w-4" />
              Identificar Pieza por Foto
            </button>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="ios-btn-primary py-2 px-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              Agregar Motocicleta
            </button>
          </div>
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
          <div className="flex-1 min-h-0 apple-scroll pb-6 pr-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start content-start">
              {pageItems.map((entry) => {
                const moto = entry.motorcycle || {};
                const telemetry = telemetryByMoto[entry.motorcycle_id];
                const currentHours = Number(
                  telemetry?.total_engine_hours ?? entry.total_engine_hours ?? 0
                );
                const photoSrc = resolveGaragePhotoUrl(entry);

                return (
                  <article
                    key={entry.id}
                    className="ios-card-lg flex h-auto flex-col justify-between overflow-hidden p-0"
                  >
                    {/* Fotografía Full-Bleed de la Motocicleta pegada al borde superior */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-t-2xl border-b border-[#E5E7EB] bg-[#F5F5F7]">
                      <img
                        src={photoSrc}
                        alt={`${moto.brand || ''} ${moto.model || ''}`}
                        className="w-full h-full object-cover object-center block transition-transform duration-300 hover:scale-105"
                      />
                      <span className="ios-pill absolute left-2.5 top-2.5 z-10 bg-white/90 text-[#6D28D9] shadow-sm backdrop-blur-md">
                        {moto.category || 'OEM'}
                      </span>
                      <span className="absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-[#09090B]/85 px-2.5 py-1 font-mono-tech text-[11px] font-bold text-white shadow-sm backdrop-blur-md">
                        <Gauge className="h-3 w-3 text-[#C4B5FD]" />
                        {currentHours.toFixed(1)} h
                      </span>
                    </div>

                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-base sm:text-lg font-bold text-[#09090B]">
                              {moto.brand} {moto.model}
                            </h3>
                            <span className="font-mono-tech text-xs font-semibold text-[#6D28D9]">
                              {moto.year} · {moto.engine_cc}cc
                            </span>
                          </div>
                          <p className="truncate text-xs text-[#52525B]">
                            Versión: {moto.version || 'Standard'}
                            {entry.nickname ? ` · "${entry.nickname}"` : ''}
                          </p>
                          {entry.vin_optional ? (
                            <p className="mt-0.5 truncate font-mono-tech text-[11px] text-[#52525B]">
                              VIN: {entry.vin_optional}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[11px] text-[#52525B]/80">
                              Sin VIN registrado · Catálogo oficial APEX
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemove(entry.id)}
                          disabled={removingId === entry.id}
                          title="Eliminar del garaje"
                          className="shrink-0 rounded-xl border border-[#E5E7EB] p-2 text-[#52525B] hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
                        >
                          {removingId === entry.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInfoModalNotice({ type: '', text: '' });
                          setActiveInfoEntry(entry);
                        }}
                        className="ios-btn-primary flex-1 py-2 text-xs"
                      >
                        <Info className="h-3.5 w-3.5" />
                        Información Completa y Horómetro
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

          {/* Selección rápida desde Catálogo Oficial agrupado por Marca (1988–2027) */}
          {vehicles.length > 0 && (
            <div className="rounded-2xl border border-[#6D28D9]/20 bg-[#F5F3FF]/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#09090B]">
                  Catálogo Oficial MX / Enduro (1988–2027)
                </span>
                <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                  {vehicles.length} modelos
                </span>
              </div>
              <SmartMotorcycleSelect
                vehicles={vehicles}
                value={selectedCatalogMotoId}
                onChange={(nextId, pickedVehicle) => {
                  setSelectedCatalogMotoId(nextId);
                  if (!pickedVehicle) return;
                  pendingVinModelRef.current = pickedVehicle.model;
                  const knownBrand = brandSelectOptions.find(
                    (b) => b.toLowerCase() === String(pickedVehicle.brand || '').toLowerCase()
                  );
                  if (knownBrand) {
                    setSelectedBrand(knownBrand);
                    setCustomBrand('');
                  } else {
                    setSelectedBrand('__other__');
                    setCustomBrand(pickedVehicle.brand || '');
                  }
                  if (pickedVehicle.year) {
                    setSelectedYear(Number(pickedVehicle.year));
                  }
                  if (pickedVehicle.model) {
                    setManualModelMode(false);
                    setSelectedModel(pickedVehicle.model);
                    setCustomModelText('');
                  }
                  setDetectedDisplacementCc(pickedVehicle.engine_cc ?? null);
                }}
                placeholderLabel="Elegir rápidamente por Marca y Año..."
                ariaLabel="Selección rápida desde catálogo oficial"
                compact
              />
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

          {/* Subir foto de tu motocicleta */}
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F5F5F7] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {photoPreviewUrl ? (
                  <img
                    src={photoPreviewUrl}
                    alt="Vista previa de motocicleta"
                    className="h-16 w-24 rounded-xl border border-[#E5E7EB] object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#6D28D9]">
                    <Camera className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#09090B]">
                    Subir foto de tu motocicleta
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#52525B]">
                    Opcional (JPG, PNG o WEBP · máx. 5 MB). Si la dejas vacía, usaremos la foto oficial del modelo.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="ios-btn-secondary cursor-pointer py-1.5 px-3 text-xs">
                  <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                  {selectedPhotoFile ? 'Cambiar foto' : 'Elegir imagen'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectNewMotoPhoto}
                    className="sr-only"
                  />
                </label>
                {selectedPhotoFile && (
                  <button
                    type="button"
                    onClick={clearNewMotoPhoto}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-1.5 text-[#52525B] hover:text-red-600"
                    title="Quitar imagen seleccionada"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                clearNewMotoPhoto();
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
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Buscar pieza por código OEM o nombre en MySQL
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
                  <input
                    type="text"
                    value={compatSearchQuery}
                    onChange={(e) => setCompatSearchQuery(e.target.value)}
                    placeholder="Ej. B2W-11311, pistón, filtro de aceite, disco freno..."
                    className="ios-input py-2 pl-8 pr-8 text-xs"
                  />
                  {searchingCompatParts && (
                    <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6D28D9]" />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Repuesto OEM a evaluar ({compatSelectableParts.length})
                </label>
                <select
                  value={activeAgentState.selectedPartId || ''}
                  onChange={(e) => {
                    const picked = compatSelectableParts.find(
                      (p) => String(p.id) === e.target.value
                    );
                    if (picked) {
                      runAgent2Validation(activeAgentEntry, picked.id, picked.oem_code);
                    }
                  }}
                  className="ios-input text-xs"
                >
                  {compatSelectableParts.length === 0 ? (
                    <option value="">Sin coincidencias para "{compatSearchQuery}"</option>
                  ) : (
                    compatSelectableParts.map((part) => (
                      <option key={part.id} value={part.id}>
                        {part.oem_code} · {part.name}
                        {part.motorcycle?.brand
                          ? ` (${part.motorcycle.brand} ${part.motorcycle.model || ''})`
                          : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {activeAgentState.loading && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-6">
                <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" />
                <span className="font-semibold text-[#09090B]">
                  Ejecutando verificación cruzada OEM en MySQL...
                </span>
              </div>
            )}

            {activeAgentState.error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{activeAgentState.error}</span>
              </div>
            )}

            {!activeAgentState.loading && activeAgentState.result && (() => {
              const isCompatible =
                activeVerdict === 'compatible' || activeVerdict === 'compatible_exacto';
              const isCompatibleRevision = activeVerdict === 'compatible_por_reemplazo_oem';
              const isNotCompatible = activeVerdict === 'no_compatible';

              const verdictLabel = isCompatible
                ? 'Compatible'
                : isCompatibleRevision
                  ? 'Compatible con revisión (Reemplazo OEM)'
                  : isNotCompatible
                    ? 'No compatible'
                    : 'Revisión requerida';

              const verdictBadgeClass = isCompatible
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : isCompatibleRevision
                  ? 'bg-[#F3E8FF] text-[#6D28D9] border border-[#DDD6FE]'
                  : isNotCompatible
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200';

              const resultData = activeAgentState.result.data || {};
              const replacementPart = resultData.replacement_part || null;

              return (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono-tech text-xs font-bold ${verdictBadgeClass}`}
                    >
                      {isCompatible || isCompatibleRevision ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : isNotCompatible ? (
                        <XCircle className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                      {verdictLabel}
                    </span>

                    <span className="font-mono-tech rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#52525B]">
                      {activeAgentState.result.latency_ms ?? 0} ms
                    </span>
                  </div>

                  <p className="leading-relaxed text-[#18181B]">
                    {activeAgentState.result.summary}
                  </p>

                  <AiDecisionCard
                    decision={activeAgentState.result.decision}
                    actionApplied={activeAgentState.result.action_applied}
                    executionMode={activeAgentState.result.execution_mode}
                    title="Dictamen IA de Compatibilidad OEM"
                  />

                  <div className="grid gap-2 sm:grid-cols-2 rounded-xl border border-[#E5E7EB] bg-white p-3">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-[#71717A]">
                        Pieza OEM Evaluada
                      </span>
                      <div className="font-bold text-[#09090B]">
                        {evaluatedPartObj?.name ||
                          resultData.oem_code ||
                          activeAgentState.oemCode ||
                          'Repuesto OEM'}
                      </div>
                      <div className="font-mono-tech text-[11px] text-[#6D28D9]">
                        {resultData.oem_code || evaluatedPartObj?.oem_code || 'N/D'}
                        {evaluatedPartObj?.system_name ? ` · ${evaluatedPartObj.system_name}` : ''}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-[#71717A]">
                        Motocicleta del Garaje
                      </span>
                      <div className="font-bold text-[#09090B]">
                        {activeAgentEntry.motorcycle?.brand} {activeAgentEntry.motorcycle?.model} (
                        {activeAgentEntry.motorcycle?.year})
                      </div>
                      <div className="font-mono-tech text-[11px] text-[#52525B]">
                        {activeAgentEntry.motorcycle?.engine_cc
                          ? `${activeAgentEntry.motorcycle.engine_cc}cc · `
                          : ''}
                        {Number(activeAgentEntry.total_engine_hours || 0)}h acumuladas
                      </div>
                    </div>
                    {replacementPart && (
                      <div className="sm:col-span-2 rounded-lg border border-[#DDD6FE] bg-[#F3E8FF]/60 p-2 text-[11px] text-[#18181B]">
                        <strong className="text-[#6D28D9]">Reemplazo OEM Oficial:</strong>{' '}
                        {replacementPart.oem_code} · {replacementPart.name}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#52525B]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                      {(activeAgentState.result.sources_cited || []).map((src, idx) => (
                        <span
                          key={idx}
                          className="rounded-full border border-[#DDD6FE] bg-white px-2 py-0.5 font-semibold text-[#6D28D9]"
                        >
                          {src}
                        </span>
                      ))}
                    </div>

                    {resultData.oem_part_id && (
                      <Link
                        to={`/comprador/piezas/${resultData.oem_part_id}`}
                        onClick={() => setActiveAgentEntry(null)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6D28D9] hover:text-[#5B21B6]"
                      >
                        Abrir ficha y ofertas
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </IosModal>

      {/* Modal Apple: Información Completa y Horómetro */}
      <IosModal
        open={Boolean(activeInfoEntry)}
        onClose={() => setActiveInfoEntry(null)}
        title={
          activeInfoEntry
            ? `${activeInfoEntry.motorcycle?.brand || ''} ${activeInfoEntry.motorcycle?.model || ''} (${activeInfoEntry.motorcycle?.year || ''})`
            : 'Información Completa'
        }
        subtitle="Ficha técnica, fotografía de tu motocicleta, horómetro y mantenimiento preventivo"
        maxWidth="max-w-4xl"
      >
        {activeInfoEntry && (() => {
          const infoEntry =
            garage.find((g) => Number(g.id) === Number(activeInfoEntry.id)) || activeInfoEntry;
          const moto = infoEntry.motorcycle || {};
          const telemetry = telemetryByMoto[infoEntry.motorcycle_id];
          const currentHours = Number(
            telemetry?.total_engine_hours ?? infoEntry.total_engine_hours ?? 0
          );
          const plans = Array.isArray(telemetry?.maintenance_plans)
            ? [...telemetry.maintenance_plans].sort(
                (a, b) => Number(b.progress_pct || 0) - Number(a.progress_pct || 0)
              )
            : [];
          const alerts = Array.isArray(telemetry?.alerts) ? telemetry.alerts : [];
          const readings = Array.isArray(telemetry?.readings_history)
            ? telemetry.readings_history
            : [];
          const activeDevice = telemetry?.active_device;
          const photoSrc = resolveGaragePhotoUrl(infoEntry);

          return (
            <div className="space-y-4 text-xs">
              {infoModalNotice.text && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-medium ${
                    infoModalNotice.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {infoModalNotice.type === 'error' ? (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>{infoModalNotice.text}</span>
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-12">
                {/* Columna Izquierda: Fotografía, Ficha Técnica y Cambio de Foto */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]">
                    <img
                      src={photoSrc}
                      alt={`${moto.brand || ''} ${moto.model || ''}`}
                      className="h-48 w-full object-cover"
                    />
                    <span className="ios-pill absolute left-3 top-3 bg-white/95 text-[#6D28D9] shadow-sm">
                      {moto.category || 'Motocicleta OEM'}
                    </span>
                  </div>

                  <label className="ios-btn-secondary w-full cursor-pointer py-2 text-xs">
                    {uploadingPhotoForId === infoEntry.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6D28D9]" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-[#6D28D9]" />
                    )}
                    {uploadingPhotoForId === infoEntry.id
                      ? 'Subiendo fotografía...'
                      : 'Actualizar Fotografía Real'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingPhotoForId === infoEntry.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUpdateExistingPhoto(infoEntry, file);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>

                  <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2">
                    <h3 className="font-bold text-[#09090B]">Ficha Técnica</h3>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px]">
                      <span className="text-[#52525B]">Marca / Modelo:</span>
                      <span className="font-semibold text-[#09090B] text-right">
                        {moto.brand} {moto.model}
                      </span>
                      <span className="text-[#52525B]">Año / Cilindraje:</span>
                      <span className="font-mono-tech font-semibold text-[#09090B] text-right">
                        {moto.year} · {moto.engine_cc}cc
                      </span>
                      <span className="text-[#52525B]">Versión:</span>
                      <span className="font-medium text-[#18181B] text-right">
                        {moto.version || 'Standard'}
                      </span>
                      <span className="text-[#52525B]">Apodo:</span>
                      <span className="font-medium text-[#18181B] text-right">
                        {infoEntry.nickname || 'Sin apodo'}
                      </span>
                      <span className="text-[#52525B]">VIN / Chasis:</span>
                      <span className="font-mono-tech font-medium text-[#18181B] text-right break-all">
                        {infoEntry.vin_optional || 'No especificado'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-2.5">
                      <button
                        type="button"
                        onClick={() => runAgent2Validation(infoEntry)}
                        className="ios-btn-secondary flex-1 py-1.5 text-[11px]"
                      >
                        <Cpu className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Validar Compatibilidad
                      </button>
                      <Link
                        to={`/comprador/catalogo?motorcycle_id=${infoEntry.motorcycle_id}`}
                        className="ios-btn-secondary py-1.5 px-3 text-[11px]"
                      >
                        Catálogo OEM
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Columna Derecha: Panel Completo de Horómetro y Mantenimiento */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/80 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6D28D9]">
                          Horómetro y Mantenimiento
                        </p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="font-mono-tech text-2xl font-bold text-[#09090B]">
                            {currentHours.toFixed(1)} h
                          </span>
                          {activeDevice && (
                            <span className="rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                              {activeDevice.manufacturer || activeDevice.connection_type}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setHoursModalInitialTab('manual');
                            setActiveHoursEntry(infoEntry);
                          }}
                          className="ios-btn-secondary bg-white py-1.5 px-3 text-[11px]"
                        >
                          <PenTool className="h-3.5 w-3.5 text-[#6D28D9]" />
                          Registrar Horas Manualmente
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHoursModalInitialTab('ble');
                            setActiveHoursEntry(infoEntry);
                          }}
                          className="ios-btn-primary py-1.5 px-3 text-[11px]"
                        >
                          <Bluetooth className="h-3.5 w-3.5" />
                          Conectar Horómetro
                        </button>
                      </div>
                    </div>
                  </div>

                  {alerts.length > 0 && (
                    <div className="space-y-1.5">
                      {alerts.map((al) => (
                        <div
                          key={`${al.plan_id}-${al.task_title}`}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                            al.alert_level === 'red'
                              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                              : 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-medium">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {al.task_title} al {al.progress_pct}% ({al.message})
                            </span>
                          </div>
                          <Link
                            to={`/comprador/catalogo?motorcycle_id=${infoEntry.motorcycle_id}&category=${encodeURIComponent(al.system_name || '')}`}
                            className="rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 font-semibold text-[#6D28D9]"
                          >
                            Ver Repuestos OEM
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Barras completas de desgaste por subsistema */}
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-[#09090B]">
                        Desgaste por Subsistema ({plans.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setHoursModalInitialTab('plan');
                          setActiveHoursEntry(infoEntry);
                        }}
                        className="text-[11px] font-semibold text-[#6D28D9] hover:underline"
                      >
                        Configurar intervalos →
                      </button>
                    </div>

                    {plans.length > 0 ? (
                      <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                        {plans.map((plan) => {
                          const pct = Math.min(100, Math.max(0, Number(plan.progress_pct || 0)));
                          const level =
                            plan.alert_level || (pct >= 90 ? 'red' : pct >= 75 ? 'amber' : 'green');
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
                          const resetKey = `${infoEntry.motorcycle_id}-${plan.id}`;

                          return (
                            <div key={plan.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-[#18181B] truncate">
                                  {plan.task_title}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`font-mono-tech font-semibold ${textColor}`}>
                                    {Number(plan.hours_used || 0).toFixed(1)} /{' '}
                                    {Number(plan.interval_hours || 0).toFixed(0)} h ({pct}%)
                                  </span>
                                  <button
                                    type="button"
                                    disabled={resettingServiceKey === resetKey}
                                    onClick={async () => {
                                      setResettingServiceKey(resetKey);
                                      setServiceNotice({ motoId: infoEntry.motorcycle_id, text: '' });
                                      try {
                                        const refreshed =
                                          await garageAndHoursController.recordMaintenanceServiceAndRefresh({
                                            motorcycle_id: infoEntry.motorcycle_id,
                                            plan_id: plan.id,
                                          });
                                        if (refreshed) {
                                          setTelemetryByMoto((prev) => ({
                                            ...prev,
                                            [infoEntry.motorcycle_id]: refreshed,
                                          }));
                                        }
                                        setServiceNotice({
                                          motoId: infoEntry.motorcycle_id,
                                          text: `Servicio "${plan.task_title}" registrado en ${currentHours.toFixed(1)} h.`,
                                        });
                                      } catch (err) {
                                        const apiErr = garageAndHoursController.extractError(err);
                                        setServiceNotice({
                                          motoId: infoEntry.motorcycle_id,
                                          text:
                                            apiErr?.message ||
                                            'No fue posible registrar el servicio.',
                                        });
                                      } finally {
                                        setResettingServiceKey('');
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#18181B] hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-50"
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
                              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#52525B]">
                        Aún no hay intervalos configurados para esta motocicleta.
                      </p>
                    )}

                    {serviceNotice?.text && serviceNotice.motoId === infoEntry.motorcycle_id && (
                      <p className="text-[11px] font-semibold text-[#6D28D9]">
                        {serviceNotice.text}
                      </p>
                    )}
                  </div>

                  {/* Historial reciente de lecturas */}
                  <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="flex items-center gap-1.5 font-bold text-[#09090B]">
                        <Clock className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Historial Reciente de Lecturas ({readings.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setHoursModalInitialTab('history');
                          setActiveHoursEntry(infoEntry);
                        }}
                        className="text-[11px] font-semibold text-[#6D28D9] hover:underline"
                      >
                        Ver todo →
                      </button>
                    </div>

                    {readings.length > 0 ? (
                      <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
                        {readings.slice(0, 4).map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between px-3 py-1.5 text-[11px]"
                          >
                            <div>
                              <span className="font-semibold text-[#09090B]">
                                {r.origin_label || r.capture_method}
                              </span>
                              {r.notes && (
                                <span className="ml-2 text-[#52525B]">· {r.notes}</span>
                              )}
                            </div>
                            <span className="font-mono-tech font-bold text-[#6D28D9]">
                              {Number(r.hours_recorded || 0).toFixed(1)} h
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#52525B]">
                        Sin lecturas sincronizadas todavía. Registra tus primeras horas arriba.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </IosModal>

      <MotorHoursSyncModal
        open={Boolean(activeHoursEntry)}
        initialTab={hoursModalInitialTab}
        onClose={() => setActiveHoursEntry(null)}
        garageEntry={activeHoursEntry}
        telemetry={activeHoursEntry ? telemetryByMoto[activeHoursEntry.motorcycle_id] || null : null}
        onTelemetryUpdated={async () => {
          if (!activeHoursEntry?.motorcycle_id) return;
          try {
            const refreshed = await garageAndHoursController.getMotorcycleTelemetry(
              activeHoursEntry.motorcycle_id
            );
            if (refreshed) {
              setTelemetryByMoto((prev) => ({
                ...prev,
                [activeHoursEntry.motorcycle_id]: refreshed,
              }));
            }
          } catch {
            // Ignora error silencioso tras actualización
          }
        }}
      />

      <PartVisualIdentifierModal
        open={visualIdentifierOpen}
        onClose={() => setVisualIdentifierOpen(false)}
        garage={garage}
        vehicles={vehicles}
        defaultMotorcycleId={garage[0]?.motorcycle_id ? String(garage[0].motorcycle_id) : ''}
      />
    </div>
  );
}

export default BuyerGaragePage;
