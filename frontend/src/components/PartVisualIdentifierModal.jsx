import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  FileQuestion,
  ShieldCheck,
  Ruler,
  Wrench,
  Store,
  X,
} from 'lucide-react';
import { IosModal } from './ui/IosUiControls';
import { PartImage } from './PartImage';
import { catalogController } from '../controllers/catalogController.js';
import { formatUsd, formatCrc } from '../models/oemPartModel.js';

const QUICK_PROMPT_SUGGESTIONS = [
  'O-ring negro tapa filtro de aceite 24x2.5mm',
  'Retén de eje de cambios con fuga de aceite',
  'Retén de horquilla delantera 48mm',
  'Empaque de tapa de embrague lado derecho',
];

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

function buildQuoteRequestLink({ part, fallbackMotorcycleId, fallbackDescription }) {
  const params = new URLSearchParams();
  params.set('new_request', '1');
  const motoId = part?.motorcycle_id || fallbackMotorcycleId;
  if (motoId) params.set('motorcycle_id', String(motoId));
  if (part?.oem_code) params.set('oem_code', String(part.oem_code));
  if (part?.name) params.set('part_name', String(part.name));
  const desc = String(fallbackDescription || part?.description || '').trim();
  if (desc) params.set('description', desc.slice(0, 350));
  return `/comprador/solicitudes?${params.toString()}`;
}

export function PartVisualIdentifierModal({
  open,
  onClose,
  garage = [],
  vehicles = [],
  defaultMotorcycleId = '',
}) {
  const fileInputRef = useRef(null);

  const [selectedMotoId, setSelectedMotoId] = useState(defaultMotorcycleId || '');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);
  const [focusedPartId, setFocusedPartId] = useState(null);

  const { garageOptions, catalogOptions, allMotosById } = useMemo(() => {
    const gMap = new Map();
    const cMap = new Map();
    const byId = new Map();

    for (const entry of Array.isArray(garage) ? garage : []) {
      const moto = entry?.motorcycle;
      const motoId = Number(entry?.motorcycle_id || moto?.id || 0);
      if (!motoId || !moto) continue;
      if (!gMap.has(motoId)) {
        const option = {
          id: String(motoId),
          brand: moto.brand || '',
          model: moto.model || '',
          year: moto.year || '',
          label: `${moto.brand} ${moto.model} (${moto.year})${
            entry.nickname ? ` · ${entry.nickname}` : ''
          }`,
        };
        gMap.set(motoId, option);
        byId.set(String(motoId), option);
      }
    }

    for (const v of Array.isArray(vehicles) ? vehicles : []) {
      const motoId = Number(v?.id || 0);
      if (!motoId || gMap.has(motoId) || cMap.has(motoId)) continue;
      const option = {
        id: String(motoId),
        brand: v.brand || '',
        model: v.model || '',
        year: v.year || '',
        label: `${v.brand} ${v.model} (${v.year})`,
      };
      cMap.set(motoId, option);
      byId.set(String(motoId), option);
    }

    return {
      garageOptions: [...gMap.values()],
      catalogOptions: [...cMap.values()],
      allMotosById: byId,
    };
  }, [garage, vehicles]);

  useEffect(() => {
    if (!open) return;
    if (defaultMotorcycleId && allMotosById.has(String(defaultMotorcycleId))) {
      setSelectedMotoId(String(defaultMotorcycleId));
      return;
    }
    if (!selectedMotoId) {
      if (garageOptions.length > 0) {
        setSelectedMotoId(garageOptions[0].id);
      } else if (catalogOptions.length > 0) {
        setSelectedMotoId(catalogOptions[0].id);
      }
    }
  }, [open, defaultMotorcycleId, garageOptions, catalogOptions, allMotosById, selectedMotoId]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleSelectImageFile = (file) => {
    setErrorMsg('');
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(String(file.type || '').toLowerCase())) {
      setErrorMsg('Formato no compatible. Sube una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setErrorMsg('La fotografía supera el límite de 6 MB. Elige una imagen más ligera.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setImageFile(file);
    setPreviewUrl(nextUrl);
  };

  const handleClearImage = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setImageFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleResetAll = () => {
    handleClearImage();
    setDescription('');
    setErrorMsg('');
    setResult(null);
    setFocusedPartId(null);
  };

  const handleIdentifySubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedDesc = description.trim();
    if (!imageFile && !trimmedDesc) {
      setErrorMsg(
        'Adjunta una fotografía del repuesto o escribe su ubicación y función para identificarlo.'
      );
      return;
    }

    const motoMeta = selectedMotoId ? allMotosById.get(String(selectedMotoId)) : null;

    setAnalyzing(true);
    try {
      const responseData = await catalogController.identifyPartByPhoto({
        imageFile,
        motorcycleId: selectedMotoId || undefined,
        brand: motoMeta?.brand || '',
        model: motoMeta?.model || '',
        description: trimmedDesc,
      });

      setResult(responseData);
      setFocusedPartId(responseData?.identified_part?.id || null);
    } catch (err) {
      const apiErr = catalogController.extractError(err);
      setErrorMsg(
        apiErr?.message ||
          'No fue posible completar la identificación en este momento. Intenta ampliar la descripción.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const allCandidates = useMemo(() => {
    if (!result?.identified_part) return [];
    return [result.identified_part, ...(Array.isArray(result.alternatives) ? result.alternatives : [])];
  }, [result]);

  const activePart = useMemo(() => {
    if (allCandidates.length === 0) return null;
    return allCandidates.find((p) => Number(p.id) === Number(focusedPartId)) || allCandidates[0];
  }, [allCandidates, focusedPartId]);

  return (
    <IosModal
      open={open}
      onClose={onClose}
      title="Identificar Pieza OEM por Foto"
      subtitle="Reconocimiento Visual y Ficha Técnica"
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5">
        <form onSubmit={handleIdentifySubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-12">
            {/* Subida de fotografía */}
            <div className="md:col-span-5">
              <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                Fotografía del repuesto, sello u O-ring
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleSelectImageFile(e.target.files?.[0] || null)}
                className="hidden"
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer?.files?.[0];
                  if (dropped) handleSelectImageFile(dropped);
                }}
                className={`relative flex aspect-[4/3] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed p-3 text-center transition ${
                  dragActive
                    ? 'border-[#6D28D9] bg-[#F3E8FF]/60'
                    : 'border-[#D4D4D8] bg-[#F5F5F7] hover:border-[#6D28D9]/60'
                }`}
              >
                {previewUrl ? (
                  <>
                    <img
                      src={previewUrl}
                      alt="Vista previa de pieza a identificar"
                      className="h-full w-full rounded-xl object-contain"
                    />
                    <div className="absolute right-2 top-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#18181B] shadow-sm hover:text-[#6D28D9]"
                      >
                        <Camera className="h-3 w-3" />
                        Cambiar
                      </button>
                      <button
                        type="button"
                        onClick={handleClearImage}
                        aria-label="Quitar fotografía"
                        className="inline-flex items-center justify-center rounded-full bg-white/95 p-1 text-[#52525B] shadow-sm hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#52525B] hover:text-[#09090B]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#6D28D9] shadow-sm">
                      <Upload className="h-5 w-5" />
                    </span>
                    <div className="space-y-0.5 px-2">
                      <p className="text-xs font-semibold text-[#09090B]">
                        Sube o arrastra la foto aquí
                      </p>
                      <p className="text-[11px] text-[#52525B]">
                        JPG, PNG o WebP hasta 6 MB (recomendado buena iluminación)
                      </p>
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* Datos de motocicleta + descripción técnica */}
            <div className="flex flex-col justify-between gap-3 md:col-span-7">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  Motocicleta destino (garaje o catálogo oficial)
                </label>
                <select
                  value={selectedMotoId}
                  onChange={(e) => setSelectedMotoId(e.target.value)}
                  className="ios-input text-xs"
                >
                  <option value="">Buscar en todas las motocicletas del catálogo</option>
                  {garageOptions.length > 0 && (
                    <optgroup label="Mi Garaje Personal">
                      {garageOptions.map((opt) => (
                        <option key={`g-${opt.id}`} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {catalogOptions.length > 0 && (
                    <optgroup label="Catálogo Oficial APEX">
                      {catalogOptions.map((opt) => (
                        <option key={`c-${opt.id}`} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#18181B]">
                  ¿Dónde va montada o qué función cumple? (medida aprox. si la tienes)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder='Ej. "O-ring negro tapa filtro de aceite 24x2.5mm" o "Retén del eje de cambios que está fugando"'
                  className="ios-input resize-none text-xs"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_PROMPT_SUGGESTIONS.map((hint) => (
                    <button
                      key={hint}
                      type="button"
                      onClick={() => setDescription(hint)}
                      className="rounded-full border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF]/60 hover:text-[#6D28D9] transition"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {(result || imageFile || description) && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="ios-btn-secondary py-2 px-3.5 text-xs"
                  >
                    Limpiar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={analyzing}
                  className="ios-btn-primary py-2.5 px-5 text-xs"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analizando repuesto...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Identificar Pieza OEM
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>

        {/* Resultados de Identificación */}
        {activePart && (
          <div className="space-y-4 border-t border-[#E5E7EB] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="ios-pill bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {Number(activePart.id) === Number(result?.identified_part?.id)
                    ? 'Coincidencia Principal OEM'
                    : 'Alternativa OEM Seleccionada'}
                </span>
                <span className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
                  {activePart.similarity_pct || 85}% de similitud técnica
                </span>
              </div>

              <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                OEM {activePart.oem_code}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4">
              <div className="grid gap-4 md:grid-cols-12">
                <div className="md:col-span-4">
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
                    <PartImage
                      part={activePart}
                      alt={activePart.name}
                      aspectClass="aspect-[4/3]"
                      fit="contain"
                      className="h-full w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 md:col-span-8">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6D28D9]">
                        {activePart.system_name}
                      </span>
                      {activePart.motorcycle && (
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#18181B]">
                          {activePart.motorcycle.brand} {activePart.motorcycle.model}{' '}
                          {activePart.motorcycle.year}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1 text-base font-bold text-[#09090B]">
                      {activePart.name}
                    </h3>

                    {activePart.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                        {activePart.description}
                      </p>
                    )}

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {activePart.mounting_location && (
                        <div className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5 text-xs">
                          <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                          <div>
                            <p className="text-[10px] font-semibold uppercase text-[#52525B]">
                              Ubicación de montaje
                            </p>
                            <p className="font-medium text-[#09090B]">
                              {activePart.mounting_location}
                            </p>
                          </div>
                        </div>
                      )}

                      {activePart.material_specs && (
                        <div className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5 text-xs">
                          <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                          <div>
                            <p className="text-[10px] font-semibold uppercase text-[#52525B]">
                              Medidas y especificación
                            </p>
                            <p className="font-medium text-[#09090B]">
                              {activePart.material_specs}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3">
                    <div>
                      <p className="text-[11px] font-medium text-[#52525B]">
                        {activePart.best_offer ? 'Mejor oferta en Costa Rica' : 'Referencia OEM'}
                      </p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold text-[#09090B]">
                          {formatUsd(
                            activePart.best_offer?.price_usd ?? activePart.reference_usd
                          )}
                        </span>
                        <span className="font-mono-tech text-xs font-semibold text-[#6D28D9]">
                          {formatCrc(
                            activePart.best_offer?.price_crc ?? activePart.reference_crc
                          )}
                        </span>
                      </div>
                      {activePart.best_offer ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-700">
                          <Store className="h-3 w-3" />
                          {activePart.best_offer.workshop_name} ·{' '}
                          {activePart.best_offer.stock_qty} disp.
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-amber-700">
                          Sin inventario local publicado actualmente
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/comprador/piezas/${activePart.id}`}
                        onClick={onClose}
                        className="ios-btn-primary py-2 px-4 text-xs"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Cotizar y Comparar Precios
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>

                      <Link
                        to={buildQuoteRequestLink({
                          part: activePart,
                          fallbackMotorcycleId: selectedMotoId,
                          fallbackDescription: description,
                        })}
                        onClick={onClose}
                        className="ios-btn-secondary py-2 px-3.5 text-xs"
                      >
                        <FileQuestion className="h-3.5 w-3.5 text-[#6D28D9]" />
                        Solicitar si no hay stock
                      </Link>
                    </div>
                  </div>
                </div>
              </div>

              {result?.identified_part?.analysis_notes && (
                <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-[#52525B]">
                  {result.identified_part.analysis_notes}
                </p>
              )}
            </div>

            {/* Alternativas compatibles */}
            {Array.isArray(result?.alternatives) && result.alternatives.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#09090B]">
                  Otras alternativas OEM compatibles ({result.alternatives.length})
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {result.alternatives.map((alt) => {
                    const isFocused = Number(activePart?.id) === Number(alt.id);
                    return (
                      <div
                        key={alt.id}
                        className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 transition ${
                          isFocused
                            ? 'border-[#6D28D9] bg-[#F3E8FF]/40'
                            : 'border-[#E5E7EB] bg-white hover:border-[#6D28D9]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F5F5F7]">
                            <PartImage
                              part={alt}
                              alt={alt.name}
                              aspectClass="aspect-[4/3]"
                              fit="contain"
                              className="h-full w-full"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="inline-block rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                              {alt.similarity_pct}% similitud
                            </span>
                            <p className="mt-1 line-clamp-2 text-xs font-bold text-[#09090B]">
                              {alt.name}
                            </p>
                            <p className="font-mono-tech text-[10px] text-[#52525B]">
                              {alt.oem_code}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2">
                          <span className="text-xs font-bold text-[#09090B]">
                            {formatUsd(alt.best_offer?.price_usd ?? alt.reference_usd)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setFocusedPartId(alt.id)}
                              className="rounded-lg border border-[#E5E7EB] px-2 py-1 text-[10px] font-semibold text-[#18181B] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]"
                            >
                              Inspeccionar
                            </button>
                            <Link
                              to={`/comprador/piezas/${alt.id}`}
                              onClick={onClose}
                              className="rounded-lg bg-[#6D28D9] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#5B21B6]"
                            >
                              Ver
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </IosModal>
  );
}

export default PartVisualIdentifierModal;
