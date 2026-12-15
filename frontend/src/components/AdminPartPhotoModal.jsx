import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Loader2,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { IosModal } from './ui/IosUiControls.jsx';
import { PartImage } from './PartImage.jsx';
import { resolveBackendAssetUrl } from '../services/apiClient.js';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { workshopAndAdminService } from '../services/workshopAndAdminService.js';

export function AdminPartPhotoModal({ open, part, onClose, onSaved }) {
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState('');
  const [previewLoadError, setPreviewLoadError] = useState(false);

  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');

  const [gallery, setGallery] = useState({ categories: {}, allImages: [] });
  const [galleryLoaded, setGalleryLoaded] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState('all');

  useEffect(() => {
    if (!open || !part) return;
    const currentPath = String(part?.image_url || '').trim();
    setImageUrlInput(currentPath);
    setSelectedFile(null);
    setFilePreviewUrl('');
    setPreviewLoadError(false);
    setLocalError('');

    const match = currentPath.match(/^\/images\/parts\/([a-z0-9-]+)\//i);
    setSelectedFolder(match ? match[1] : 'all');

    if (!galleryLoaded) {
      workshopAndAdminService
        .getCuratedCatalogImages()
        .then((res) => {
          setGallery(res || { categories: {}, allImages: [] });
          setGalleryLoaded(true);
        })
        .catch(() => {});
    }
  }, [open, part, galleryLoaded]);

  useEffect(() => {
    if (!selectedFile) {
      setFilePreviewUrl('');
      return undefined;
    }
    const objUrl = URL.createObjectURL(selectedFile);
    setFilePreviewUrl(objUrl);
    setPreviewLoadError(false);
    return () => URL.revokeObjectURL(objUrl);
  }, [selectedFile]);

  const folderKeys = useMemo(
    () => Object.keys(gallery?.categories || {}),
    [gallery]
  );

  const visibleGalleryImages = useMemo(() => {
    if (selectedFolder === 'all') {
      return Array.isArray(gallery?.allImages) ? gallery.allImages : [];
    }
    const cat = gallery?.categories?.[selectedFolder];
    return Array.isArray(cat?.photos) ? cat.photos : [];
  }, [gallery, selectedFolder]);

  const livePreviewSrc = useMemo(() => {
    if (filePreviewUrl) return filePreviewUrl;
    const trimmed = String(imageUrlInput || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return resolveBackendAssetUrl(trimmed);
  }, [filePreviewUrl, imageUrlInput]);

  const handleSaveCustom = async (e) => {
    e.preventDefault();
    if (!part?.id || saving) return;

    const cleanUrl = String(imageUrlInput || '').trim();
    if (!selectedFile && !cleanUrl) {
      setLocalError('Ingresa una URL HTTPS segura, ruta local o selecciona un archivo desde tu equipo.');
      return;
    }

    setSaving(true);
    setLocalError('');
    try {
      const updated = await workshopAndAdminService.updatePartCustomImage(part.id, {
        imageUrl: cleanUrl,
        file: selectedFile,
      });
      onSaved?.(updated, updated?.image_url || cleanUrl);
      onClose?.();
    } catch (err) {
      const apiErr = extractApiError(err);
      setLocalError(apiErr.message || 'No fue posible guardar la nueva fotografía.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCuratedPick = async (photoPath) => {
    if (!part?.id || saving) return;
    setSaving(true);
    setLocalError('');
    try {
      const updated = await workshopAndAdminService.updatePartCustomImage(part.id, {
        imageUrl: photoPath,
      });
      onSaved?.(updated, updated?.image_url || photoPath);
      onClose?.();
    } catch (err) {
      const apiErr = extractApiError(err);
      setLocalError(apiErr.message || 'No fue posible asignar la fotografía curada.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <IosModal
      open={Boolean(open && part)}
      onClose={() => !saving && onClose?.()}
      title={part ? `Cambiar Foto · ${part.oem_code}` : 'Editor de Fotografía OEM'}
      subtitle={part ? part.name : 'Gestión de Catálogo Admin'}
      maxWidth="max-w-4xl"
    >
      {part && (
        <div className="space-y-4">
          {localError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{localError}</span>
            </div>
          )}

          {/* Comparación Foto Actual vs Nueva Vista Previa + Formulario URL / Archivo */}
          <form
            onSubmit={handleSaveCustom}
            className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7]/70 p-4 space-y-4"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#52525B]">
                  Foto Actual en Base de Datos
                </span>
                <PartImage
                  src={part.image_url}
                  brand={part.motorcycle?.brand}
                  systemName={part.system_name}
                  partName={part.name}
                  className="h-36 w-full rounded-xl"
                />
                <p
                  className="truncate font-mono-tech text-[10px] text-[#71717A]"
                  title={part.image_url || ''}
                >
                  {part.image_url || 'Sin ruta registrada'}
                </p>
              </div>

              <div className="rounded-xl border border-[#DDD6FE] bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#6D28D9]">
                    Vista Previa Nueva Foto
                  </span>
                  {selectedFile && (
                    <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                      Archivo local
                    </span>
                  )}
                </div>

                <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  {livePreviewSrc && !previewLoadError ? (
                    <img
                      src={livePreviewSrc}
                      alt="Vista previa nueva fotografía"
                      onError={() => setPreviewLoadError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="px-4 text-center text-[11px] text-[#71717A]">
                      {previewLoadError
                        ? 'No se pudo cargar la vista previa de esa URL.'
                        : 'Pega una URL HTTPS o selecciona una imagen para previsualizar.'}
                    </div>
                  )}
                </div>

                <p className="truncate font-mono-tech text-[10px] text-[#52525B]">
                  {selectedFile ? selectedFile.name : imageUrlInput || 'Pendiente de selección'}
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-6 space-y-1">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#09090B]">
                  <Link2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                  URL directa (HTTPS o ruta interna)
                </label>
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => {
                    setImageUrlInput(e.target.value);
                    setSelectedFile(null);
                    setPreviewLoadError(false);
                  }}
                  placeholder="https://... o /images/parts/expo/pieza-01.jpg"
                  className="ios-input py-2 text-xs"
                />
              </div>

              <div className="md:col-span-4 space-y-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#09090B]">
                  <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Subir desde computadora (.jpg, .png, .webp)
                </span>
                <div className="flex items-center gap-2">
                  <label className="ios-btn-secondary flex-1 cursor-pointer justify-center py-2 text-xs">
                    <Upload className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span className="truncate">
                      {selectedFile ? selectedFile.name : 'Elegir imagen'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setSelectedFile(file);
                          setLocalError('');
                        }
                      }}
                    />
                  </label>
                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => setSelectedFile(null)}
                      title="Quitar archivo seleccionado"
                      className="rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#52525B] hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="ios-btn-primary w-full py-2 text-xs"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Guardar
                </button>
              </div>
            </div>
          </form>

          {/* Selector Rápido de Galería Curada APEX (1 clic) */}
          <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs font-bold text-[#09090B]">
                O selecciona en 1 clic de la Galería Curada Oficial
              </p>

              <select
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
                aria-label="Filtrar carpeta de fotografías curadas"
                className="ios-input w-full sm:w-64 py-1.5 text-xs"
              >
                <option value="all">
                  Todas las carpetas ({gallery?.allImages?.length || 0} fotos)
                </option>
                {folderKeys.map((key) => (
                  <option key={key} value={key}>
                    {gallery.categories[key]?.label || key} (
                    {gallery.categories[key]?.photos?.length || 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'all',
                'expo',
                'cylinders',
                'pistons',
                'cooling',
                'fork',
                'drivetrain',
                'clutch',
                'efi',
                'filters',
                'brakes-disc',
              ].map(
                (quickKey) =>
                  (quickKey === 'all' || gallery?.categories?.[quickKey]) && (
                    <button
                      key={quickKey}
                      type="button"
                      onClick={() => setSelectedFolder(quickKey)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        selectedFolder === quickKey
                          ? 'bg-[#6D28D9] text-white'
                          : 'bg-[#F5F5F7] text-[#52525B] hover:text-[#09090B]'
                      }`}
                    >
                      {quickKey === 'all' ? 'Todas' : quickKey}
                    </button>
                  )
              )}
            </div>

            {visibleGalleryImages.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] p-6 text-center text-xs text-[#52525B]">
                {galleryLoaded
                  ? 'No hay imágenes curadas en esta categoría.'
                  : 'Cargando galería curada oficial...'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {visibleGalleryImages.map((photo) => {
                  const isCurrent = part?.image_url === photo.path;
                  return (
                    <button
                      key={photo.path}
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickCuratedPick(photo.path)}
                      className={`group flex flex-col overflow-hidden rounded-2xl border p-2 text-left transition hover:-translate-y-0.5 ${
                        isCurrent
                          ? 'border-[#6D28D9] bg-[#F5F3FF] ring-2 ring-[#6D28D9]/25'
                          : 'border-[#E5E7EB] bg-white hover:border-[#6D28D9]/50'
                      }`}
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F5F5F7]">
                        <img
                          src={photo.path}
                          alt={photo.title || photo.path}
                          loading="lazy"
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </div>
                      <div className="mt-1.5 space-y-0.5 px-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="rounded bg-[#F3E8FF] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#6D28D9]">
                            {photo.category}
                          </span>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Actual
                            </span>
                          )}
                        </div>
                        <p
                          className="truncate font-mono-tech text-[10px] text-[#52525B]"
                          title={photo.path}
                        >
                          {photo.path.replace('/images/parts/', '')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </IosModal>
  );
}

export default AdminPartPhotoModal;
