import { useEffect, useState } from 'react';
import {
  Box,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
  Layers,
  FileCheck2,
} from 'lucide-react';
import {
  DEFAULT_STAR_GLB_CANDIDATES,
  OemAssemblyViewer3D,
  resolveBackendAssetUrl,
} from '../../components/OemAssemblyViewer3D';
import { extractApiError, httpClient } from '../../api/httpClient';

const SYSTEM_OPTIONS = [
  'Motor y Cilindro',
  'Transmisión y Embrague',
  'Frenos y Discos',
  'Suspensión WP/KYB',
  'Chasis y Basculante',
];

export function Admin3DModelsPage() {
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Estado del modelo estrella en disco (/uploads/models3d/)
  const [starModelStatus, setStarModelStatus] = useState({
    checking: true,
    availableUrl: null,
    sizeBytes: null,
  });

  // Upload .glb/.gltf (POST /uploads/model-3d)
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [uploadedInfo, setUploadedInfo] = useState(null);

  // Registro Model3DAsset (POST /admin/catalog/master entry_type='model_3d')
  const [motorcycleId, setMotorcycleId] = useState('');
  const [systemName, setSystemName] = useState(SYSTEM_OPTIONS[0]);
  const [glbUrl, setGlbUrl] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [registeringModel, setRegisteringModel] = useState(false);
  const [createdModelAsset, setCreatedModelAsset] = useState(null);

  // Vinculación opcional a nueva OemPart
  const [linkPartOemCode, setLinkPartOemCode] = useState('');
  const [linkPartName, setLinkPartName] = useState('');
  const [linkMeshNodeId, setLinkMeshNodeId] = useState('Part1');
  const [linkRefUsd, setLinkRefUsd] = useState('95.00');
  const [linkingPart, setLinkingPart] = useState(false);

  const checkStarGlbStatus = async () => {
    setStarModelStatus({ checking: true, availableUrl: null, sizeBytes: null });
    for (const relPath of DEFAULT_STAR_GLB_CANDIDATES) {
      const absUrl = resolveBackendAssetUrl(relPath);
      if (!absUrl) continue;
      try {
        const res = await fetch(absUrl, { method: 'HEAD' });
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && !cType.includes('text/html') && !cType.includes('application/json')) {
          const len = res.headers.get('content-length');
          setStarModelStatus({
            checking: false,
            availableUrl: relPath,
            sizeBytes: len ? Number(len) : null,
          });
          setGlbUrl((prev) => prev || relPath);
          return;
        }
      } catch {
        // Continua con siguiente candidato
      }
    }
    setStarModelStatus({ checking: false, availableUrl: null, sizeBytes: null });
  };

  const loadCatalog = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [vehRes, partsRes] = await Promise.all([
        httpClient.get('/catalog/vehicles', { params: { limit: 50 } }),
        httpClient.get('/catalog/parts', { params: { limit: 100 } }),
      ]);
      const vehList = Array.isArray(vehRes.data?.data?.items) ? vehRes.data.data.items : [];
      const partList = Array.isArray(partsRes.data?.data?.items) ? partsRes.data.data.items : [];
      setVehicles(vehList);
      setParts(partList);
      if (vehList.length > 0 && !motorcycleId) {
        const yamaha = vehList.find((v) =>
          String(v.brand || '').toLowerCase().includes('yamaha')
        );
        setMotorcycleId(String((yamaha || vehList[0]).id));
      }
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No fue posible cargar catálogo de vehículos y piezas 3D.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    checkStarGlbStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadGlbFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGlb(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await httpClient.post('/uploads/model-3d', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const info = data?.data;
      setUploadedInfo(info);
      setGlbUrl(info?.url || '');
      setSuccessMsg(
        `Archivo 3D subido/actualizado: ${info?.url} (${Math.round((info?.size || 0) / 1024)} KB)`
      );
      await checkStarGlbStatus();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(
        apiErr.message ||
          'Error al subir archivo .glb/.gltf (verifica extensión .glb y magic bytes glTF).'
      );
    } finally {
      setUploadingGlb(false);
    }
  };

  const handleRegisterModel3D = async (e) => {
    e.preventDefault();
    if (!motorcycleId || !glbUrl.trim()) {
      setErrorMsg('Selecciona una motocicleta y sube un archivo .glb o ingresa su URL.');
      return;
    }

    setRegisteringModel(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const { data } = await httpClient.post('/admin/catalog/master', {
        entry_type: 'model_3d',
        motorcycle_id: Number(motorcycleId),
        system_name: systemName,
        glb_url: glbUrl.trim(),
        version: version.trim() || '1.0.0',
        is_active: true,
      });

      const created = data?.data;
      setCreatedModelAsset(created);
      setSuccessMsg(
        `Model3DAsset #${created?.id} registrado para motocicleta #${motorcycleId} (${systemName}).`
      );
      await loadCatalog();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo registrar el activo Model3DAsset.');
    } finally {
      setRegisteringModel(false);
    }
  };

  const handleLinkNewOemPart = async (e) => {
    e.preventDefault();
    const targetModelId =
      createdModelAsset?.id || parts.find((p) => p.model3DAsset?.id)?.model3DAsset?.id;
    if (!targetModelId) {
      setErrorMsg('Primero registra un activo Model3DAsset en el paso 1.');
      return;
    }

    setLinkingPart(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const { data } = await httpClient.post('/admin/catalog/master', {
        entry_type: 'oem_part',
        motorcycle_id: Number(motorcycleId),
        model_3d_id: Number(targetModelId),
        mesh_node_id: linkMeshNodeId.trim(),
        system_name: systemName,
        oem_code: linkPartOemCode.trim(),
        name: linkPartName.trim(),
        reference_usd: Number(linkRefUsd) || undefined,
      });

      setSuccessMsg(
        `Pieza OEM "${data?.data?.name}" (${data?.data?.oem_code}) vinculada a la sub-malla ${linkMeshNodeId}.`
      );
      setLinkPartOemCode('');
      setLinkPartName('');
      await loadCatalog();
    } catch (err) {
      const apiErr = extractApiError(err);
      setErrorMsg(apiErr.message || 'No se pudo vincular la pieza OEM al modelo 3D.');
    } finally {
      setLinkingPart(false);
    }
  };

  const registeredAssetsMap = new Map();
  if (createdModelAsset?.id) {
    registeredAssetsMap.set(createdModelAsset.id, createdModelAsset);
  }
  for (const p of parts) {
    if (p.model3DAsset?.id && !registeredAssetsMap.has(p.model3DAsset.id)) {
      registeredAssetsMap.set(p.model3DAsset.id, p.model3DAsset);
    }
  }
  const registeredAssets = [...registeredAssetsMap.values()];

  return (
    <div className="space-y-6">
      <section className="ios-card-lg p-7 sm:p-9 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="ios-pill bg-[#F3E8FF] text-[#6D28D9]">
              <Box className="h-3.5 w-3.5" />
              Gestor Admin de Modelos `.GLB` Reales
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
              Subir, Verificar y Vincular Modelos 3D (.glb)
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#52525B]">
              Verifica el estado de <span className="font-mono-tech">/uploads/models3d/yamaha_yz450f.glb</span> o sube nuevos modelos `.glb` reales hacia{' '}
              <span className="font-mono-tech">POST /api/v1/uploads/model-3d</span>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              loadCatalog();
              checkStarGlbStatus();
            }}
            disabled={loading}
            className="ios-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Verificar y Actualizar
          </button>
        </div>

        {/* Tarjeta Verificación Modelo Estrella en Servidor */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
            starModelStatus.availableUrl
              ? 'border-emerald-200 bg-emerald-50/75 text-emerald-900'
              : 'border-amber-200 bg-amber-50/75 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">
                Estado del archivo estrella `/uploads/models3d/yamaha_yz450f.glb`
              </p>
              {starModelStatus.checking ? (
                <p className="mt-0.5">Comprobando disponibilidad HTTP en el servidor...</p>
              ) : starModelStatus.availableUrl ? (
                <p className="mt-0.5 font-mono-tech">
                  ACTIVO en {starModelStatus.availableUrl}
                  {starModelStatus.sizeBytes
                    ? ` · ${(starModelStatus.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                    : ''}
                </p>
              ) : (
                <p className="mt-0.5">
                  No se detectó en el servidor. Puedes subir el archivo `.glb` abajo mediante `POST /uploads/model-3d`.
                </p>
              )}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-5">
          <form onSubmit={handleRegisterModel3D} className="ios-card-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-[#09090B]">
              1. Subir `.glb` y Registrar en Catálogo
            </h2>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#6D28D9]/40 bg-[#F3E8FF]/25 p-5 text-center hover:bg-[#F3E8FF]/45 transition">
              {uploadingGlb ? (
                <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" />
              ) : (
                <Upload className="h-7 w-7 text-[#6D28D9]" />
              )}
              <span className="mt-2 text-xs font-bold text-[#09090B]">
                {uploadingGlb
                  ? 'Validando firma glTF y guardando...'
                  : 'Seleccionar archivo .glb o .gltf (máx. 25 MB)'}
              </span>
              {uploadedInfo && (
                <span className="mt-1 font-mono-tech text-[11px] text-emerald-700">
                  ✓ {uploadedInfo.filename}
                </span>
              )}
              <input
                type="file"
                accept=".glb,.gltf"
                onChange={handleUploadGlbFile}
                className="hidden"
              />
            </label>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Motocicleta del Catálogo
              </label>
              <select
                value={motorcycleId}
                onChange={(e) => setMotorcycleId(e.target.value)}
                required
                className="ios-input text-xs"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.year}) — {v.version}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Sistema Mecánico
                </label>
                <select
                  value={systemName}
                  onChange={(e) => setSystemName(e.target.value)}
                  className="ios-input text-xs"
                >
                  {SYSTEM_OPTIONS.map((sys) => (
                    <option key={sys} value={sys}>
                      {sys}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">Versión</label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="ios-input font-mono-tech text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Ruta `.glb` (`glb_url`)
              </label>
              <input
                type="text"
                required
                value={glbUrl}
                onChange={(e) => setGlbUrl(e.target.value)}
                placeholder="/uploads/models3d/yamaha_yz450f.glb"
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={registeringModel}
              className="ios-btn-primary w-full text-xs"
            >
              <Plus className="h-4 w-4" />
              {registeringModel ? 'Registrando...' : 'Registrar Model3DAsset'}
            </button>
          </form>

          <form onSubmit={handleLinkNewOemPart} className="ios-card-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-[#09090B]">
              2. Vincular Pieza OEM a Sub-malla `.glb`
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Código OEM
                </label>
                <input
                  type="text"
                  required
                  value={linkPartOemCode}
                  onChange={(e) => setLinkPartOemCode(e.target.value)}
                  placeholder="Ej. B2W-2581T-00-00"
                  className="ios-input font-mono-tech text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                  Precio Ref. USD
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={linkRefUsd}
                  onChange={(e) => setLinkRefUsd(e.target.value)}
                  className="ios-input font-mono-tech text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Nombre Pieza OEM
              </label>
              <input
                type="text"
                required
                value={linkPartName}
                onChange={(e) => setLinkPartName(e.target.value)}
                placeholder="Ej. Disco Freno Wave Delantero"
                className="ios-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#18181B]">
                Sub-malla (`mesh_node_id`, clic en visor para capturar)
              </label>
              <input
                type="text"
                required
                value={linkMeshNodeId}
                onChange={(e) => setLinkMeshNodeId(e.target.value)}
                className="ios-input font-mono-tech text-xs"
              />
            </div>

            <button type="submit" disabled={linkingPart} className="ios-btn-secondary w-full text-xs">
              <Layers className="h-4 w-4 text-[#6D28D9]" />
              {linkingPart ? 'Vinculando...' : 'Crear y Vincular Pieza OEM'}
            </button>
          </form>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <OemAssemblyViewer3D
            title="Previsualización en Vivo del Modelo .GLB"
            model3DAsset={glbUrl ? { glb_url: glbUrl } : createdModelAsset}
            candidateGlbUrls={DEFAULT_STAR_GLB_CANDIDATES}
            onSelectNode={(nodeMeta) => {
              if (nodeMeta?.id) {
                setLinkMeshNodeId(nodeMeta.id);
              }
            }}
          />

          <div className="ios-card-lg p-6 space-y-3">
            <h2 className="text-base font-bold text-[#09090B]">
              Activos `Model3DAsset` en Base de Datos ({registeredAssets.length})
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {registeredAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    setCreatedModelAsset(asset);
                    setGlbUrl(asset.glb_url || '');
                  }}
                  className="ios-card p-3.5 text-left text-xs hover:border-[#6D28D9]/50"
                >
                  <div className="flex items-center justify-between font-mono-tech">
                    <span className="font-bold text-[#6D28D9]">Asset #{asset.id}</span>
                    <span className="text-[10px] text-[#52525B]">v{asset.version}</span>
                  </div>
                  <p className="mt-1 font-bold text-[#09090B]">{asset.system_name}</p>
                  <p className="truncate font-mono-tech text-[11px] text-[#52525B]">
                    {asset.glb_url}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Admin3DModelsPage;
