import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import {
  Box,
  Check,
  Copy,
  Cpu,
  Download,
  Eye,
  Focus,
  Grid,
  Layers,
  Loader2,
  RotateCcw,
  Scan,
  Sliders,
  Sparkles,
  Wrench,
  AlertCircle,
  CheckCircle2,
  Youtube,
} from 'lucide-react';
import { API_BASE_URL, extractApiError, httpClient } from '../api/httpClient';
import {
  DEFAULT_YZ450F_MESH_CATEGORY_MAP,
  OEM_ANATOMICAL_CATALOG,
  build3DCalibrationExportJson,
  classifyCompositeHitZone,
  classifyMeshAnatomicalPart,
  clear3DCalibrationMap,
  getOemAnatomicalSpec,
  inferBikeAxisOrientation,
  load3DCalibrationMap,
  save3DCalibrationEntry,
} from '../controllers/studio3dController.js';
import { YouTubeTutorialsModal } from './YouTubeTutorialsModal';

export const RENDER_MODES = [
  { id: 'studio', label: 'Studio PBR', icon: Layers },
  { id: 'hologram', label: 'Holograma', icon: Scan },
  { id: 'xray', label: 'Rayos X', icon: Eye },
  { id: 'blueprint', label: 'Blueprint', icon: Grid },
];

export const DEFAULT_STAR_GLB_CANDIDATES = [
  '/models/Yamaha_YZ_450F.glb',
  '/uploads/models3d/yamaha_yz450f.glb',
  '/uploads/models3d/Yamaha%20YZ%20450F.glb',
];

const HELMET_NODE_REGEX = /(fox_helmet|helmet|\bpart1[4-8](?:_\d+)?\b)/i;

function isHelmetOrExcludedNode(name = '', ancestorPath = '') {
  return HELMET_NODE_REGEX.test(`${ancestorPath} ${name}`);
}

export function resolveBackendAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Assets estáticos incluidos en frontend/public/ (Vercel / Vite)
  if (trimmed.startsWith('/models/') || trimmed.startsWith('/images/')) {
    return trimmed;
  }
  const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  if (trimmed.startsWith('/uploads/')) {
    return `${backendOrigin}${trimmed}`;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function computeRobustMeshWorldCenter(mesh, fallbackBox, sampleCap = 480) {
  const posAttr = mesh?.geometry?.attributes?.position;
  if (!posAttr || posAttr.count === 0) {
    return fallbackBox.getCenter(new THREE.Vector3());
  }

  mesh.updateMatrixWorld(true);
  const step = Math.max(1, Math.floor(posAttr.count / sampleCap));
  const xs = [];
  const ys = [];
  const zs = [];
  const v = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i += step) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
    xs.push(v.x);
    ys.push(v.y);
    zs.push(v.z);
  }

  if (xs.length === 0) {
    return fallbackBox.getCenter(new THREE.Vector3());
  }

  const pickMedian = (arr) => {
    arr.sort((a, b) => a - b);
    return arr[Math.floor(arr.length / 2)];
  };

  return new THREE.Vector3(pickMedian(xs), pickMedian(ys), pickMedian(zs));
}

function computeNormalizedBikePoint(worldPoint, refMin, refSize) {
  return {
    nx: THREE.MathUtils.clamp((worldPoint.x - refMin.x) / Math.max(refSize.x, 0.001), 0, 1),
    ny: THREE.MathUtils.clamp((worldPoint.y - refMin.y) / Math.max(refSize.y, 0.001), 0, 1),
    nz: THREE.MathUtils.clamp((worldPoint.z - refMin.z) / Math.max(refSize.z, 0.001), 0, 1),
  };
}

/**
 * Clasifica todas las mallas reales del .glb combinando calibración localStorage,
 * nombre de malla y coordenadas anatómicas relativas (nf, ny, nLat) sin mezclar zonas.
 */
function buildGlbMeshAssignments(meshRecords, refSize, orientation, calibrationMap) {
  const result = new Map();
  if (!Array.isArray(meshRecords) || meshRecords.length === 0) return result;

  for (const rec of meshRecords) {
    const techMeta = classifyMeshAnatomicalPart({
      nodeName: rec.id,
      ancestorPath: rec.ancestorPath,
      normCentroid: rec.normCentroid,
      meshSize: rec.worldSize,
      refSize,
      orientation,
      calibrationMap,
    });
    result.set(rec.uuid, techMeta);
  }

  return result;
}

class Model3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch() {
    if (typeof this.props.onError === 'function') {
      this.props.onError();
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LocalStudioEnvironment() {
  return (
    <Environment resolution={128} environmentIntensity={0.65}>
      <group rotation={[-Math.PI / 3, 0, 1]}>
        <Lightformer
          form="rect"
          intensity={2.2}
          position={[0, 6, -5]}
          scale={[12, 4, 1]}
          color="#FFFFFF"
        />
        <Lightformer
          form="circle"
          intensity={1.2}
          position={[-6, 3, 5]}
          scale={4}
          color="#F3E8FF"
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          position={[6, 2, 4]}
          scale={[7, 3, 1]}
          color="#FFFFFF"
        />
      </group>
    </Environment>
  );
}

function HologramEffects({ active }) {
  const ringRef = useRef();

  useFrame(({ clock }) => {
    if (!ringRef.current || !active) return;
    ringRef.current.position.y = Math.sin(clock.getElapsedTime() * 1.3) * 1.0 + 0.15;
  });

  if (!active) return null;

  return (
    <group>
      <polarGridHelper args={[3.6, 18, 8, 64, '#9D00FF', '#DDD6FE']} position={[0, -0.98, 0]} />
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
        <ringGeometry args={[0.25, 2.7, 48]} />
        <meshBasicMaterial color="#9D00FF" transparent opacity={0.14} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function ExternalGlbAssembly({
  url,
  selectedMeshId,
  hoveredMeshId,
  renderMode,
  isolateMode,
  calibrationMode,
  calibrationOverrides,
  cadTelemetryRef,
  onHoverMesh,
  onSelectMesh,
  onMeshesExtracted,
  onSceneReady,
}) {
  const gltf = useGLTF(url);
  const meshRegistry = useRef(new Map());
  const lastExplodeProgressRef = useRef(-1);
  const lastHoverSigRef = useRef('');

  const {
    clonedScene,
    baseMeshes,
    bikeOrientation,
    refMin,
    refSize,
    normScale,
    centerOffset,
  } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.updateMatrixWorld(true);

    // Oculta nodos padre de casco si existen
    clone.traverse((obj) => {
      if (isHelmetOrExcludedNode(obj.name, '')) {
        obj.visible = false;
      }
    });

    const bikeNode = clone.getObjectByName('Yamaha_YZ_450F');
    const refBox = new THREE.Box3().setFromObject(bikeNode || clone);
    const localRefMin = refBox.min.clone();
    const refCenter = refBox.getCenter(new THREE.Vector3());
    const localRefSize = refBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(localRefSize.x, localRefSize.y, localRefSize.z, 0.001);
    const scale = 3.85 / maxDim;

    const pendingMeshes = [];
    let idx = 0;

    clone.traverse((child) => {
      if (!child.isMesh) return;

      const nodeId = child.name || `glb_mesh_${idx + 1}`;
      const ancestors = [];
      let p = child.parent;
      while (p && p !== clone) {
        if (p.name) ancestors.push(p.name);
        p = p.parent;
      }
      const ancestorPath = ancestors.reverse().join(' / ');

      // Oculta por completo el casco y Part14-Part18, excluyéndolos del raycast y lista
      if (isHelmetOrExcludedNode(nodeId, ancestorPath)) {
        child.visible = false;
        return;
      }

      idx += 1;

      const meshBox = new THREE.Box3().setFromObject(child);
      const meshWorldCenter = computeRobustMeshWorldCenter(child, meshBox);
      const worldSize = meshBox.getSize(new THREE.Vector3());

      const relVec = meshWorldCenter.clone().sub(refCenter);
      const normCentroid = computeNormalizedBikePoint(meshWorldCenter, localRefMin, localRefSize);

      const radialDir = relVec.clone();
      if (radialDir.lengthSq() < 0.0001) {
        radialDir.set((idx % 3) - 1, 0.6, ((idx + 1) % 3) - 1);
      }
      radialDir.normalize();

      let localRadialStep = radialDir.clone();
      if (child.parent) {
        child.parent.updateMatrixWorld(true);
        const worldDelta = radialDir.clone().divideScalar(scale);
        const pOrigin = child.parent.worldToLocal(refCenter.clone());
        const pMoved = child.parent.worldToLocal(refCenter.clone().add(worldDelta));
        localRadialStep = pMoved.sub(pOrigin);
      }

      const rawMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const clonedOrigMat = rawMat
        ? rawMat.clone()
        : new THREE.MeshStandardMaterial({ color: '#D4D4D8' });

      const enhanceTextureQuality = (tex, isColorTex = false) => {
        if (!tex) return;
        tex.anisotropy = 16;
        if (isColorTex) {
          tex.colorSpace = THREE.SRGBColorSpace;
        }
        tex.needsUpdate = true;
      };

      enhanceTextureQuality(clonedOrigMat.map, true);
      enhanceTextureQuality(clonedOrigMat.emissiveMap, true);
      enhanceTextureQuality(clonedOrigMat.normalMap, false);
      enhanceTextureQuality(clonedOrigMat.roughnessMap, false);
      enhanceTextureQuality(clonedOrigMat.metalnessMap, false);
      enhanceTextureQuality(clonedOrigMat.aoMap, false);

      child.material = clonedOrigMat;
      child.castShadow = true;
      child.receiveShadow = true;

      const sceneFocusPos = meshWorldCenter
        .clone()
        .sub(refCenter)
        .multiplyScalar(scale)
        .add(new THREE.Vector3(0, 0.1, 0));

      pendingMeshes.push({
        child,
        id: nodeId,
        uuid: child.uuid,
        ancestorPath,
        origLocalPos: child.position.clone(),
        normCentroid,
        worldSize,
        localRadialStep,
        radialDir,
        sceneFocusPos,
        origMaterial: clonedOrigMat,
        origTransparent: Boolean(clonedOrigMat.transparent),
        origOpacity: clonedOrigMat.opacity ?? 1,
        origDepthWrite: clonedOrigMat.depthWrite ?? true,
        origEmissiveHex: clonedOrigMat.emissive
          ? `#${clonedOrigMat.emissive.getHexString()}`
          : '#000000',
        origEmissiveIntensity: clonedOrigMat.emissiveIntensity ?? 0,
      });
    });

    const orientation = inferBikeAxisOrientation(pendingMeshes, localRefSize);
    const offset = refCenter.clone().multiplyScalar(-scale).add(new THREE.Vector3(0, 0.1, 0));

    return {
      clonedScene: clone,
      baseMeshes: pendingMeshes,
      bikeOrientation: orientation,
      refMin: localRefMin,
      refSize: localRefSize,
      normScale: scale,
      centerOffset: offset,
    };
  }, [gltf]);

  const { detectedNodesList, registrySnapshot } = useMemo(() => {
    const resolvedMetaByUuid = buildGlbMeshAssignments(
      baseMeshes,
      refSize,
      bikeOrientation,
      calibrationOverrides
    );
    const extractedList = [];
    const nextRegistry = new Map();

    for (const item of baseMeshes) {
      const techMeta = resolvedMetaByUuid.get(item.uuid);
      const entry = {
        id: item.id,
        uuid: item.uuid,
        ancestorPath: item.ancestorPath,
        origLocalPos: item.origLocalPos,
        localRadialStep: item.localRadialStep,
        radialDir: item.radialDir,
        sceneFocusPos: item.sceneFocusPos,
        clonedOrigMat: item.origMaterial,
        origTransparent: item.origTransparent,
        origOpacity: item.origOpacity,
        origDepthWrite: item.origDepthWrite,
        origEmissiveHex: item.origEmissiveHex,
        origEmissiveIntensity: item.origEmissiveIntensity,
        techMeta,
        explodeMagnitude: 0.95,
      };

      nextRegistry.set(item.uuid, entry);
      extractedList.push({
        id: item.id,
        mesh_node_id: item.id,
        name: techMeta.meshLabel,
        categoryKey: techMeta.categoryKey,
        systemName: techMeta.systemName,
        category: techMeta.category,
        oemCode: techMeta.oemCode,
        material: techMeta.material,
        torqueNm: techMeta.torqueNm,
        functionDesc: techMeta.functionDesc,
        ancestorPath: item.ancestorPath,
        sceneFocusPos: item.sceneFocusPos,
        normAxes: techMeta.normAxes,
        isComposite: techMeta.isComposite,
        isFixedDefault: Boolean(techMeta.isFixedDefault),
        isCalibrated: techMeta.isCalibrated,
      });
    }

    return {
      detectedNodesList: extractedList,
      registrySnapshot: nextRegistry,
    };
  }, [baseMeshes, refSize, bikeOrientation, calibrationOverrides]);

  useEffect(() => {
    meshRegistry.current = registrySnapshot;
    lastExplodeProgressRef.current = -1;
    if (typeof onMeshesExtracted === 'function') {
      onMeshesExtracted(detectedNodesList);
    }
    if (typeof onSceneReady === 'function') {
      onSceneReady(true);
    }
  }, [detectedNodesList, registrySnapshot, onMeshesExtracted, onSceneReady]);

  const resolveInteractionMeta = (entry, worldHitPoint) => {
    if (!entry?.techMeta) return entry?.techMeta;
    const hasManualOverride = Boolean(calibrationOverrides?.[entry.id]);
    if (
      calibrationMode ||
      hasManualOverride ||
      entry.techMeta.isFixedDefault ||
      !entry.techMeta.isComposite ||
      !worldHitPoint
    ) {
      return entry.techMeta;
    }

    const rawWorldPoint = worldHitPoint.clone().sub(centerOffset).divideScalar(normScale);
    const hitNorm = computeNormalizedBikePoint(rawWorldPoint, refMin, refSize);
    return classifyCompositeHitZone({
      nodeName: entry.id,
      hitNormPoint: hitNorm,
      orientation: bikeOrientation,
      calibrationMap: calibrationOverrides,
    });
  };

  // Aplica los 4 modos visuales de estudio + Modo "Aislar Pieza" (vista fantasma del resto)
  useEffect(() => {
    const modeMaterialsToDispose = [];

    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;

      const isSelected =
        selectedMeshId && entry.id.toLowerCase() === selectedMeshId.toLowerCase();
      const isHovered =
        hoveredMeshId && entry.id.toLowerCase() === hoveredMeshId.toLowerCase();
      const isGhostFaded = Boolean(isolateMode && selectedMeshId && !isSelected);

      if (isGhostFaded) {
        const ghostMat = new THREE.MeshStandardMaterial({
          color: entry.clonedOrigMat.color ? entry.clonedOrigMat.color.clone() : '#CBD5E1',
          emissive: isHovered ? '#6D28D9' : '#000000',
          emissiveIntensity: isHovered ? 0.25 : 0,
          metalness: 0.25,
          roughness: 0.6,
          transparent: true,
          opacity: isHovered ? 0.32 : 0.14,
          depthWrite: false,
        });
        modeMaterialsToDispose.push(ghostMat);
        child.material = ghostMat;
      } else if (renderMode === 'studio') {
        const mat = entry.clonedOrigMat;
        if (mat.emissive) {
          mat.emissive.set(
            isSelected
              ? '#6D28D9'
              : isHovered
                ? '#FFFFFF'
                : entry.origEmissiveHex || '#000000'
          );
          mat.emissiveIntensity = isSelected
            ? 0.2
            : isHovered
              ? 0.12
              : entry.origEmissiveIntensity || 0;
        }
        mat.transparent = entry.origTransparent;
        mat.opacity = entry.origOpacity;
        mat.depthWrite = entry.origDepthWrite;
        mat.wireframe = false;
        child.material = mat;
      } else if (renderMode === 'hologram') {
        const holoMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#FFFFFF' : isHovered ? '#E9D5FF' : '#9D00FF',
          emissive: '#6D28D9',
          emissiveIntensity: isSelected ? 0.45 : isHovered ? 0.35 : 0.28,
          metalness: 0.2,
          roughness: 0.25,
          transparent: true,
          opacity: isSelected ? 0.92 : 0.42,
          depthWrite: isSelected,
        });
        modeMaterialsToDispose.push(holoMat);
        child.material = holoMat;
      } else if (renderMode === 'xray') {
        const xrayMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#6D28D9' : entry.clonedOrigMat.color || '#94A3B8',
          emissive: isSelected ? '#6D28D9' : '#000000',
          emissiveIntensity: isSelected ? 0.22 : 0,
          metalness: 0.5,
          roughness: 0.3,
          transparent: !isSelected,
          opacity: isSelected ? 0.96 : 0.18,
          depthWrite: isSelected,
        });
        modeMaterialsToDispose.push(xrayMat);
        child.material = xrayMat;
      } else if (renderMode === 'blueprint') {
        const bpMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#9D00FF' : isHovered ? '#7C3AED' : '#6D28D9',
          emissive: isSelected ? '#6D28D9' : '#000000',
          emissiveIntensity: isSelected ? 0.22 : 0,
          wireframe: true,
        });
        modeMaterialsToDispose.push(bpMat);
        child.material = bpMat;
      }
    });

    return () => {
      for (const m of modeMaterialsToDispose) {
        m.dispose();
      }
    };
  }, [clonedScene, renderMode, isolateMode, selectedMeshId, hoveredMeshId]);

  // Optimización en useFrame: solo recalcula posiciones si delta de despiece > 0.001
  useFrame(() => {
    const p = cadTelemetryRef.current.progress;
    if (Math.abs(p - lastExplodeProgressRef.current) <= 0.001) return;
    lastExplodeProgressRef.current = p;

    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
      const entry = meshRegistry.current.get(child.uuid);
      if (!entry) return;
      child.position
        .copy(entry.origLocalPos)
        .addScaledVector(entry.localRadialStep, p * entry.explodeMagnitude);
    });
  });

  return (
    <group position={centerOffset} scale={[normScale, normScale, normScale]}>
      <primitive
        object={clonedScene}
        onClick={(e) => {
          e.stopPropagation();
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (entry) {
            const resolvedMeta = resolveInteractionMeta(entry, e.point);
            const focusTarget =
              !calibrationMode &&
              !calibrationOverrides?.[entry.id] &&
              entry.techMeta?.isComposite &&
              e.point
                ? e.point.clone()
                : entry.sceneFocusPos
                    .clone()
                    .addScaledVector(
                      entry.radialDir,
                      cadTelemetryRef.current.progress * entry.explodeMagnitude
                    );
            onSelectMesh(entry, focusTarget, resolvedMeta);
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (entry) {
            const resolvedMeta = resolveInteractionMeta(entry, e.point);
            lastHoverSigRef.current = `${entry.id}:${resolvedMeta?.categoryKey || ''}`;
            const anchorPos = e.point
              ? [e.point.x, e.point.y, e.point.z]
              : [entry.sceneFocusPos.x, entry.sceneFocusPos.y, entry.sceneFocusPos.z];
            onHoverMesh(entry.id, resolvedMeta, anchorPos);
          }
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          const entry = meshRegistry.current.get(e.object?.uuid);
          if (!entry) return;
          const resolvedMeta = resolveInteractionMeta(entry, e.point);
          const nextSig = `${entry.id}:${resolvedMeta?.categoryKey || ''}`;
          if (nextSig !== lastHoverSigRef.current) {
            lastHoverSigRef.current = nextSig;
            const anchorPos = e.point
              ? [e.point.x, e.point.y, e.point.z]
              : [entry.sceneFocusPos.x, entry.sceneFocusPos.y, entry.sceneFocusPos.z];
            onHoverMesh(entry.id, resolvedMeta, anchorPos);
          }
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
          lastHoverSigRef.current = '';
          onHoverMesh(null, null, null);
        }}
      />
    </group>
  );
}

function CadCameraController({
  controlsRef,
  autoExplode,
  manualExplodePercent,
  cadTelemetryRef,
  cameraGoalRef,
  onHudSync,
}) {
  const { camera } = useThree();
  const lastSyncRef = useRef(0);

  useFrame((state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    // Enfoque suave solo mientras no sea cancelado por movimiento manual del usuario
    if (cameraGoalRef.current) {
      controls.target.lerp(cameraGoalRef.current, Math.min(1, delta * 5.5));
      if (controls.target.distanceTo(cameraGoalRef.current) < 0.03) {
        cameraGoalRef.current = null;
      }
      controls.update();
    }

    const dist = camera.position.distanceTo(controls.target);
    let targetProgress = manualExplodePercent / 100;

    if (autoExplode) {
      if (dist > 6.5) {
        targetProgress = 0;
      } else if (dist >= 4.2) {
        const t = (6.5 - dist) / (6.5 - 4.2);
        targetProgress = 0.14 + t * 0.42;
      } else {
        const t = Math.min(1, Math.max(0, (4.2 - dist) / (4.2 - 2.1)));
        targetProgress = 0.56 + t * 0.44;
      }
    }

    const nextProgress = THREE.MathUtils.lerp(
      cadTelemetryRef.current.progress,
      targetProgress,
      Math.min(1, delta * 6.5)
    );

    const level = nextProgress < 0.12 ? 1 : nextProgress < 0.56 ? 2 : 3;
    cadTelemetryRef.current.progress = nextProgress;
    cadTelemetryRef.current.distance = dist;
    cadTelemetryRef.current.level = level;

    const elapsed = state.clock.elapsedTime;
    if (elapsed - lastSyncRef.current > 0.12) {
      lastSyncRef.current = elapsed;
      onHudSync({
        distance: Number(dist.toFixed(2)),
        explodePct: Math.round(nextProgress * 100),
        level,
      });
    }
  });

  return null;
}

export function OemAssemblyViewer3D({
  title = 'Estudio 3D · Despiece OEM',
  selectedMeshNodeId = null,
  selectedPart = null,
  model3DAsset = null,
  candidateGlbUrls = DEFAULT_STAR_GLB_CANDIDATES,
  onSelectNode,
  onMeshesLoaded,
  hideSideInspector = false,
  hideHeaderBar = false,
  renderModeProp = undefined,
  onRenderModeChange = undefined,
  isolateModeProp = undefined,
  onIsolateModeChange = undefined,
  resetSignal = 0,
  viewportHeightClass = 'h-[420px] sm:h-[500px]',
  className = '',
}) {
  const controlsRef = useRef();
  const cadTelemetryRef = useRef({ progress: 0, distance: 6.8, level: 1 });
  const cameraGoalRef = useRef(null);
  const prevPropSelectionRef = useRef({
    meshNodeId: selectedMeshNodeId,
    systemName: selectedPart?.system_name,
  });

  const [resolvedGlbUrl, setResolvedGlbUrl] = useState(null);
  const [glbChecking, setGlbChecking] = useState(true);
  const [glbStreaming, setGlbStreaming] = useState(false);
  const [glbLoadFailed, setGlbLoadFailed] = useState(false);
  const [glbRetryTick, setGlbRetryTick] = useState(0);
  const [detectedMeshes, setDetectedMeshes] = useState([]);

  const [selectedMeshId, setSelectedMeshId] = useState(selectedMeshNodeId || null);
  const [selectedMeshMeta, setSelectedMeshMeta] = useState(null);
  const [hoveredMeshId, setHoveredMeshId] = useState(null);
  const [hoveredZoneMeta, setHoveredZoneMeta] = useState(null);
  const [hoverWorldPoint, setHoverWorldPoint] = useState(null);

  const [calibrationMode, setCalibrationMode] = useState(false);
  const [calibrationOverrides, setCalibrationOverrides] = useState(() => load3DCalibrationMap());
  const [copiedCalibrationJson, setCopiedCalibrationJson] = useState(false);

  const [autoExplode, setAutoExplode] = useState(false);
  const [manualExplodePercent, setManualExplodePercent] = useState(0);
  const [internalIsolateMode, setInternalIsolateMode] = useState(false);
  const isolateMode =
    typeof isolateModeProp === 'boolean' ? isolateModeProp : internalIsolateMode;
  const setIsolateMode = (nextVal) => {
    const resolved = typeof nextVal === 'function' ? nextVal(isolateMode) : Boolean(nextVal);
    if (typeof onIsolateModeChange === 'function') {
      onIsolateModeChange(resolved);
    } else {
      setInternalIsolateMode(resolved);
    }
  };
  const [internalRenderMode, setInternalRenderMode] = useState('studio');
  const renderMode = renderModeProp || internalRenderMode;
  const setRenderMode = (modeId) => {
    if (typeof onRenderModeChange === 'function') {
      onRenderModeChange(modeId);
    } else {
      setInternalRenderMode(modeId);
    }
  };
  const [hudMetrics, setHudMetrics] = useState({ distance: 6.8, explodePct: 0, level: 1 });

  // Asistente Contextual Técnico 3D
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const [agentResult, setAgentResult] = useState(null);
  const [tutorialsOpen, setTutorialsOpen] = useState(false);

  const candidateUrlsKey = useMemo(() => {
    const rawList = [];
    if (model3DAsset?.glb_url) rawList.push(model3DAsset.glb_url);
    for (const c of candidateGlbUrls) {
      if (c && !rawList.includes(c)) rawList.push(c);
    }
    return JSON.stringify(rawList);
  }, [model3DAsset?.glb_url, candidateGlbUrls]);

  useEffect(() => {
    let active = true;
    const rawCandidates = JSON.parse(candidateUrlsKey);

    async function findFirstReachableGlb() {
      setGlbChecking(true);
      setGlbLoadFailed(false);
      setResolvedGlbUrl(null);
      setGlbStreaming(false);

      for (const rawPath of rawCandidates) {
        const absUrl = resolveBackendAssetUrl(rawPath);
        if (!absUrl) continue;
        try {
          const res = await fetch(absUrl, { method: 'HEAD' });
          const cType = (res.headers.get('content-type') || '').toLowerCase();
          if (
            res.ok &&
            !cType.includes('text/html') &&
            !cType.includes('application/json')
          ) {
            if (active) {
              setResolvedGlbUrl(absUrl);
              setGlbChecking(false);
              setGlbStreaming(true);
            }
            return;
          }
        } catch {
          // Intenta siguiente candidata
        }
      }

      if (active) {
        setGlbChecking(false);
      }
    }

    findFirstReachableGlb();
    return () => {
      active = false;
    };
  }, [candidateUrlsKey, glbRetryTick]);

  // Sincroniza selección desde props / árbol lateral o recalibración
  useEffect(() => {
    if (detectedMeshes.length === 0) {
      if (selectedMeshNodeId) setSelectedMeshId(selectedMeshNodeId);
      return;
    }

    const propChanged =
      prevPropSelectionRef.current.meshNodeId !== selectedMeshNodeId ||
      prevPropSelectionRef.current.systemName !== selectedPart?.system_name;
    prevPropSelectionRef.current = {
      meshNodeId: selectedMeshNodeId,
      systemName: selectedPart?.system_name,
    };

    const currentMatch =
      selectedMeshId &&
      detectedMeshes.find(
        (m) => m.id.toLowerCase() === String(selectedMeshId).toLowerCase()
      );
    const propMeshMatch =
      selectedMeshNodeId &&
      detectedMeshes.find(
        (m) => m.id.toLowerCase() === String(selectedMeshNodeId).toLowerCase()
      );
    const propSystemMatch =
      selectedPart?.system_name &&
      detectedMeshes.find((m) =>
        String(m.systemName || '')
          .toLowerCase()
          .includes(selectedPart.system_name.split(' ')[0].toLowerCase())
      );

    const matched = propChanged
      ? propMeshMatch || propSystemMatch || currentMatch || detectedMeshes[0]
      : currentMatch || propMeshMatch || propSystemMatch || detectedMeshes[0];

    if (matched) {
      setSelectedMeshId(matched.id);
      setSelectedMeshMeta((prev) => {
        if (
          prev &&
          prev.id === matched.id &&
          !matched.isCalibrated &&
          prev.isComposite &&
          prev.categoryKey !== matched.categoryKey &&
          !calibrationMode
        ) {
          return prev;
        }
        return matched;
      });
      if (propChanged && matched.sceneFocusPos) {
        cameraGoalRef.current = matched.sceneFocusPos.clone();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMeshNodeId, selectedPart?.system_name, detectedMeshes]);

  const handleMeshesExtracted = (list) => {
    setDetectedMeshes(list);
    setGlbStreaming(false);
    if (typeof onMeshesLoaded === 'function') {
      onMeshesLoaded(list);
    }
    if (list.length > 0 && !selectedMeshId) {
      setSelectedMeshId(list[0].id);
      setSelectedMeshMeta(list[0]);
    }
  };

  const handleHoverMesh = (meshId, zoneMeta = null, anchorPos = null) => {
    setHoveredMeshId(meshId);
    setHoveredZoneMeta(meshId && zoneMeta ? { meshId, ...zoneMeta } : null);
    setHoverWorldPoint(meshId && Array.isArray(anchorPos) ? anchorPos : null);
  };

  const handleGlbMeshSelect = (entry, focusTarget, resolvedMeta = null) => {
    const activeMeta = resolvedMeta || entry.techMeta;
    setSelectedMeshId(entry.id);
    const nodeMeta = {
      id: entry.id,
      mesh_node_id: entry.id,
      name: activeMeta.meshLabel,
      categoryKey: activeMeta.categoryKey,
      systemName: activeMeta.systemName,
      category: activeMeta.category,
      oemCode: activeMeta.oemCode,
      material: activeMeta.material,
      torqueNm: activeMeta.torqueNm,
      functionDesc: activeMeta.functionDesc,
      ancestorPath: entry.ancestorPath,
      sceneFocusPos: entry.sceneFocusPos,
      normAxes: activeMeta.normAxes || entry.techMeta?.normAxes,
      isComposite: entry.techMeta?.isComposite,
      isCalibrated: Boolean(activeMeta.isCalibrated),
    };
    setSelectedMeshMeta(nodeMeta);
    setAgentError('');

    if (focusTarget) {
      cameraGoalRef.current = focusTarget.clone();
    }

    if (typeof onSelectNode === 'function') {
      onSelectNode(nodeMeta);
    }
  };

  const handleCalibrateMeshCategory = (meshId, categoryKey) => {
    if (!meshId || !categoryKey) return;
    const updatedMap = save3DCalibrationEntry(meshId, categoryKey);
    setCalibrationOverrides(updatedMap);

    const spec = getOemAnatomicalSpec(categoryKey);
    const updatedNode = {
      ...(selectedMeshMeta || {}),
      id: meshId,
      mesh_node_id: meshId,
      name: spec.label,
      categoryKey: spec.key,
      systemName: spec.systemName,
      category: spec.category,
      oemCode: spec.oemCode,
      material: spec.material,
      torqueNm: spec.torqueNm,
      functionDesc: spec.functionDesc,
      isCalibrated: true,
    };
    setSelectedMeshMeta(updatedNode);
    if (typeof onSelectNode === 'function') {
      onSelectNode(updatedNode);
    }
  };

  const handleCopyCalibrationJson = async () => {
    const jsonText = build3DCalibrationExportJson(detectedMeshes, calibrationOverrides);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonText);
      } else {
        const area = document.createElement('textarea');
        area.value = jsonText;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopiedCalibrationJson(true);
      setTimeout(() => setCopiedCalibrationJson(false), 2200);
    } catch {
      setCopiedCalibrationJson(false);
    }
  };

  const handleDownloadCalibrationJson = () => {
    const jsonText = build3DCalibrationExportJson(detectedMeshes, calibrationOverrides);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'apex-oem-3d-calibration.json';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleResetCalibration = () => {
    setCalibrationOverrides(clear3DCalibrationMap());
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.object.position.set(4.8, 2.2, 5.2);
      controlsRef.current.target.set(0, 0.1, 0);
      controlsRef.current.update();
    }
    cameraGoalRef.current = null;
    setAutoExplode(false);
    setManualExplodePercent(0);
    setIsolateMode(false);
    setRenderMode('studio');
  };

  useEffect(() => {
    if (resetSignal > 0) {
      handleResetCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const handleConsultAgent3 = async () => {
    setAgentLoading(true);
    setAgentError('');
    try {
      const targetOemCode =
        selectedPart?.oem_code || selectedMeshMeta?.oemCode || '5TA-11311-00-00';
      const targetMoto = selectedPart?.motorcycle || {
        brand: 'Yamaha',
        model: 'YZ450F',
        year: 2024,
        engine_cc: 450,
      };

      const [garageRes, agentRes] = await Promise.allSettled([
        httpClient.get('/catalog/garage'),
        httpClient.post('/ai/agents/3/execute', {
          mesh_node_id: selectedMeshId || selectedPart?.mesh_node_id || 'Part1',
          part_id: selectedPart?.id || undefined,
          oem_code: targetOemCode,
          system_name: selectedPart?.system_name || selectedMeshMeta?.systemName || 'Motor y Cilindro',
        }),
      ]);

      const garageList =
        garageRes.status === 'fulfilled' && Array.isArray(garageRes.value?.data?.data)
          ? garageRes.value.data.data
          : [];
      const exactMatch = garageList.find((g) => {
        const m = g.motorcycle || {};
        return (
          (selectedPart?.motorcycle_id &&
            Number(g.motorcycle_id) === Number(selectedPart.motorcycle_id)) ||
          (String(m.brand || '').toLowerCase() === String(targetMoto.brand || '').toLowerCase() &&
            String(m.model || '').toLowerCase().includes(String(targetMoto.model || '').toLowerCase()))
        );
      });

      const torqueInfo = selectedMeshMeta?.torqueNm
        ? `Par de apriete: ${selectedMeshMeta.torqueNm}. Material: ${selectedMeshMeta.material || 'Especificación OEM'}.`
        : 'Par estándar OEM conforme a manual de servicio.';
      const compatLine = exactMatch
        ? `Compatible exacto con tu ${exactMatch.motorcycle?.brand} ${exactMatch.motorcycle?.model} (${exactMatch.motorcycle?.year} · ${exactMatch.motorcycle?.engine_cc}cc) en Garaje.`
        : garageList.length > 0
          ? `Referencia para ${targetMoto.brand} ${targetMoto.model} (${targetMoto.year || 2024} · ${targetMoto.engine_cc || 450}cc). Tu garaje tiene ${garageList
              .map((g) => `${g.motorcycle?.brand} ${g.motorcycle?.model}`)
              .join(', ')}.`
          : `Referencia oficial para ${targetMoto.brand} ${targetMoto.model} (${targetMoto.year || 2024} · ${targetMoto.engine_cc || 450}cc).`;

      const apiSummary =
        agentRes.status === 'fulfilled' ? agentRes.value?.data?.data?.summary : '';

      setAgentResult({
        summary: `${compatLine} ${torqueInfo}${apiSummary ? ` ${apiSummary}` : ''}`.trim(),
        latency_ms:
          agentRes.status === 'fulfilled' ? agentRes.value?.data?.data?.latency_ms ?? 12 : 12,
        sources_cited: [
          selectedMeshMeta?.oemCode || targetOemCode,
          selectedMeshMeta?.torqueNm || 'Manual de Torque OEM',
        ],
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      setAgentError(apiErr.message || 'No se pudo consultar la compatibilidad técnica de esta pieza.');
    } finally {
      setAgentLoading(false);
    }
  };

  const hoveredMeta = useMemo(() => {
    if (!hoveredMeshId) return null;
    const base =
      detectedMeshes.find((m) => m.id.toLowerCase() === hoveredMeshId.toLowerCase()) || null;
    if (
      hoveredZoneMeta &&
      hoveredZoneMeta.meshId &&
      hoveredZoneMeta.meshId.toLowerCase() === hoveredMeshId.toLowerCase()
    ) {
      return {
        ...(base || {}),
        id: hoveredMeshId,
        name: hoveredZoneMeta.meshLabel || base?.name,
        oemCode: hoveredZoneMeta.oemCode || base?.oemCode,
        category: hoveredZoneMeta.category || base?.category,
      };
    }
    return base;
  }, [hoveredMeshId, hoveredZoneMeta, detectedMeshes]);

  const activeCalibrationCategoryKey = useMemo(() => {
    if (selectedMeshId && calibrationOverrides?.[selectedMeshId]) {
      return calibrationOverrides[selectedMeshId];
    }
    return (
      selectedMeshMeta?.categoryKey ||
      (selectedMeshId ? DEFAULT_YZ450F_MESH_CATEGORY_MAP[selectedMeshId] : null) ||
      'engine_cylinder'
    );
  }, [selectedMeshId, calibrationOverrides, selectedMeshMeta]);

  const calibratedCount = Object.keys(calibrationOverrides || {}).length;

  const levelBadgeText =
    hudMetrics.level === 1
      ? 'Nivel 1 · Compacta'
      : hudMetrics.level === 2
      ? 'Nivel 2 · Subconjuntos'
      : 'Nivel 3 · Despiece Total';

  const canvasBackground =
    renderMode === 'hologram'
      ? 'linear-gradient(180deg, #FAF7FF 0%, #EDE9FE 100%)'
      : renderMode === 'blueprint'
      ? 'linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)'
      : 'linear-gradient(180deg, #F5F5F7 0%, #E5E7EB 100%)';

  return (
    <div className={`ios-card-lg flex flex-col overflow-hidden ${className}`}>
      {/* Barra superior (opcional cuando la página madre provee su propia barra compacta) */}
      {!hideHeaderBar && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9]">
              <Box className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#09090B]">{title}</h3>
                <span className="ios-pill bg-[#F3E8FF] font-mono-tech text-[10px] text-[#6D28D9]">
                  {resolvedGlbUrl && !glbLoadFailed ? 'VISTA 3D HD' : 'DIGITALIZACIÓN 3D'}
                </span>
              </div>
              <p className="font-mono-tech text-[11px] text-[#52525B]">
                {detectedMeshes.length > 0
                  ? `${detectedMeshes.length} piezas OEM · Activa: ${selectedMeshMeta?.name || '—'}`
                  : glbChecking
                  ? 'Preparando modelo 3D interactivo...'
                  : 'Cargando escena 3D...'}
              </p>
            </div>
          </div>

          {/* 4 Modos de Visualización + Reset */}
          <div className="flex flex-wrap items-center gap-1.5">
            {RENDER_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = renderMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setRenderMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleResetCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F7] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={() => setIsolateMode((prev) => !prev)}
              disabled={!selectedMeshId}
              title="Hacer translúcido el resto de la moto para inspeccionar esta pieza"
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-45 ${
                isolateMode
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'border border-[#E5E7EB] bg-[#FFFFFF] text-[#09090B] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]'
              }`}
            >
              <Focus className="h-3.5 w-3.5" />
              Aislar pieza
            </button>

            <button
              type="button"
              onClick={() => setCalibrationMode((prev) => !prev)}
              title="Calibrar Etiquetas 3D"
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                calibrationMode
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'border border-[#E5E7EB] bg-[#FFFFFF] text-[#52525B] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              Calibrar Piezas
            </button>
          </div>
        </div>
      )}

      <div
        className={
          hideSideInspector
            ? 'flex flex-1 min-h-0 flex-col'
            : 'grid flex-1 min-h-0 lg:grid-cols-12'
        }
      >
        {/* Lienzo WebGL con degradado suave de estudio */}
        <div
          className={`relative flex flex-1 min-h-0 flex-col ${
            hideSideInspector
              ? ''
              : 'lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#E5E7EB]'
          }`}
        >
          <div
            className={`relative w-full min-h-[380px] ${viewportHeightClass}`}
            style={{ background: canvasBackground }}
          >
            {resolvedGlbUrl && !glbLoadFailed ? (
              <Canvas
                shadows
                dpr={[1, 2]}
                gl={{
                  antialias: true,
                  alpha: true,
                  powerPreference: 'high-performance',
                  toneMapping: THREE.ACESFilmicToneMapping,
                  toneMappingExposure: 1.15,
                }}
                camera={{ position: [4.8, 2.2, 5.2], fov: 38 }}
              >
                {/* Iluminación de estudio de 3 puntos para volumen PBR real */}
                <ambientLight intensity={0.48} />
                <directionalLight
                  position={[6, 9, 6]}
                  intensity={1.35}
                  color="#FFFFFF"
                  castShadow
                  shadow-mapSize={[1024, 1024]}
                  shadow-bias={-0.0004}
                />
                <directionalLight position={[-6, 5, -5]} intensity={0.85} color="#EDE9FE" />
                <directionalLight position={[0, 4, -8]} intensity={0.65} color="#FFFFFF" />

                <Model3DErrorBoundary
                  resetKey="env-preset"
                  fallback={<LocalStudioEnvironment />}
                >
                  <Suspense fallback={<LocalStudioEnvironment />}>
                    <Environment preset="studio" environmentIntensity={0.7} />
                  </Suspense>
                </Model3DErrorBoundary>

                <CadCameraController
                  controlsRef={controlsRef}
                  autoExplode={autoExplode}
                  manualExplodePercent={manualExplodePercent}
                  cadTelemetryRef={cadTelemetryRef}
                  cameraGoalRef={cameraGoalRef}
                  onHudSync={setHudMetrics}
                />

                <HologramEffects active={renderMode === 'hologram'} />

                <Model3DErrorBoundary
                  resetKey={resolvedGlbUrl}
                  onError={() => {
                    setGlbLoadFailed(true);
                    setGlbStreaming(false);
                  }}
                  fallback={null}
                >
                  <Suspense fallback={null}>
                    <ExternalGlbAssembly
                      url={resolvedGlbUrl}
                      selectedMeshId={selectedMeshId}
                      hoveredMeshId={hoveredMeshId}
                      renderMode={renderMode}
                      isolateMode={isolateMode}
                      calibrationMode={calibrationMode}
                      calibrationOverrides={calibrationOverrides}
                      cadTelemetryRef={cadTelemetryRef}
                      onHoverMesh={handleHoverMesh}
                      onSelectMesh={handleGlbMeshSelect}
                      onMeshesExtracted={handleMeshesExtracted}
                      onSceneReady={() => setGlbStreaming(false)}
                    />
                  </Suspense>
                </Model3DErrorBoundary>

                {hoveredMeta && Array.isArray(hoverWorldPoint) && (
                  <Html
                    position={[hoverWorldPoint[0], hoverWorldPoint[1] + 0.14, hoverWorldPoint[2]]}
                    center
                    zIndexRange={[20, 0]}
                    style={{ pointerEvents: 'none' }}
                  >
                    <div className="pointer-events-none select-none whitespace-nowrap rounded-xl border border-[#DDD6FE] bg-white/95 px-2.5 py-1 shadow-lg backdrop-blur-md">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-[#09090B]">{hoveredMeta.name}</span>
                        <span className="rounded-full bg-[#F3E8FF] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#6D28D9]">
                          {hoveredMeta.oemCode}
                        </span>
                      </div>
                    </div>
                  </Html>
                )}

                <ContactShadows
                  position={[0, -0.98, 0]}
                  frames={1}
                  opacity={0.4}
                  scale={10}
                  blur={1.8}
                  far={4}
                />

                <OrbitControls
                  ref={controlsRef}
                  makeDefault
                  enableDamping
                  dampingFactor={0.08}
                  rotateSpeed={0.75}
                  zoomSpeed={0.85}
                  panSpeed={0.7}
                  minDistance={1.9}
                  maxDistance={10.5}
                  onStart={() => {
                    cameraGoalRef.current = null;
                  }}
                />
              </Canvas>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                {glbChecking ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#6D28D9]" />
                    <p className="mt-3 text-sm font-semibold text-[#09090B]">
                      Cargando modelo 3D original de alta definición...
                    </p>
                  </>
                ) : (
                  <div className="ios-card max-w-md space-y-3 p-6">
                    <Box className="mx-auto h-8 w-8 text-[#6D28D9]" />
                    <h4 className="text-sm font-bold text-[#09090B]">
                      No se pudo cargar el modelo 3D (.glb)
                    </h4>
                    <p className="text-xs text-[#52525B]">
                      Verifica tu conexión para descargar el ensamblaje 3D original o intenta recargar el archivo.
                    </p>
                    <button
                      type="button"
                      onClick={() => setGlbRetryTick((t) => t + 1)}
                      className="ios-btn-primary mx-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reintentar carga 3D
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Indicador de descarga en curso sin <Html> sobre el motor */}
            {resolvedGlbUrl && glbStreaming && detectedMeshes.length === 0 && !glbLoadFailed && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="ios-card flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#09090B]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                  <span>Cargando ensamblaje 3D HD...</span>
                </div>
              </div>
            )}

            {/* Telemetría superior izquierda */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-3 py-1 font-mono-tech text-[11px] font-bold text-[#6D28D9] shadow-sm backdrop-blur-md">
                {levelBadgeText}
              </span>
              <span className="rounded-xl border border-[#E5E7EB] bg-white/90 px-2.5 py-1 font-mono-tech text-[11px] text-[#18181B] shadow-sm backdrop-blur-md">
                Dist: {hudMetrics.distance}m · Despiece: {hudMetrics.explodePct}%
              </span>
            </div>

            {/* Botones Aislar Pieza + Calibrar Piezas en barra superior derecha del lienzo */}
            {hideHeaderBar && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsolateMode((prev) => !prev)}
                  disabled={!selectedMeshId}
                  title="Vista fantasma del resto de la moto para inspeccionar esta pieza"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md transition disabled:opacity-45 ${
                    isolateMode
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-white/95 text-[#09090B] hover:border-[#6D28D9]/45 hover:text-[#6D28D9]'
                  }`}
                >
                  <Focus className="h-3 w-3" />
                  Aislar pieza
                </button>

                <button
                  type="button"
                  onClick={() => setCalibrationMode((prev) => !prev)}
                  title="Calibrar Etiquetas 3D"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                    calibrationMode
                      ? 'bg-[#6D28D9] text-white'
                      : 'border border-[#E5E7EB] bg-white/90 text-[#52525B] hover:border-[#6D28D9]/45 hover:text-[#6D28D9]'
                  }`}
                >
                  <Wrench className="h-3 w-3" />
                  Calibrar Piezas
                  {calibratedCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono-tech text-[10px] ${
                        calibrationMode
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F3E8FF] text-[#6D28D9]'
                      }`}
                    >
                      {calibratedCount}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Panel Flotante de Calibración Manual (Calibrar Etiquetas 3D) */}
            {calibrationMode && (
              <div
                className={`absolute right-3 z-20 w-72 sm:w-80 rounded-2xl border border-[#6D28D9]/30 bg-white/95 p-3 shadow-xl backdrop-blur-md space-y-2.5 ${
                  hideHeaderBar ? 'top-12' : 'top-3'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span className="text-xs font-bold text-[#09090B]">
                      Calibrar Etiquetas 3D
                    </span>
                  </div>
                  <span className="rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                    {calibratedCount > 0 ? `${calibratedCount} en localStorage` : 'Mapeo base activo'}
                  </span>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#52525B]">ID malla (mesh.name):</span>
                    <code className="rounded-md bg-white px-2 py-0.5 font-mono-tech font-bold text-[#6D28D9] border border-[#E5E7EB]">
                      {selectedMeshId || 'Toca una pieza'}
                    </code>
                  </div>
                  {selectedMeshMeta?.normAxes && (
                    <div className="flex items-center justify-between text-[10px] font-mono-tech text-[#52525B]">
                      <span>Eje Z(Frente): {selectedMeshMeta.normAxes.nf}</span>
                      <span>Eje Y(Alt): {selectedMeshMeta.normAxes.ny}</span>
                    </div>
                  )}
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#52525B]">
                    Categoría OEM real
                  </span>
                  <select
                    aria-label="Selector de categoría OEM"
                    value={activeCalibrationCategoryKey}
                    disabled={!selectedMeshId}
                    onChange={(e) => handleCalibrateMeshCategory(selectedMeshId, e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] focus:border-[#6D28D9] focus:outline-none disabled:opacity-50"
                  >
                    {OEM_ANATOMICAL_CATALOG.map((cat) => (
                      <option key={cat.key} value={cat.key}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleCopyCalibrationJson}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F5F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#09090B] hover:border-[#6D28D9]/40 hover:bg-[#F3E8FF] hover:text-[#6D28D9] transition"
                  >
                    {copiedCalibrationJson ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copiar JSON</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCalibrationJson}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#09090B] hover:bg-[#F5F5F7] transition"
                  >
                    <Download className="h-3 w-3" />
                    <span>Exportar</span>
                  </button>

                  {calibratedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetCalibration}
                      title="Restaurar etiquetas automáticas"
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 transition"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Etiqueta discreta fija en esquina inferior izquierda SOLO cuando hay hover */}
            {hoveredMeta && (
              <div className="pointer-events-none absolute bottom-3 left-3 max-w-sm rounded-xl border border-[#E5E7EB] bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur-md">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-[#09090B] truncate">{hoveredMeta.name}</span>
                  {calibrationMode && hoveredMeta.id && (
                    <code className="shrink-0 rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#18181B]">
                      {hoveredMeta.id}
                    </code>
                  )}
                  <span className="shrink-0 rounded-full bg-[#F3E8FF] px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#6D28D9]">
                    {hoveredMeta.oemCode}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Barra inferior de Despiece Manual Opcional */}
          <div className="shrink-0 border-t border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#09090B]">
                  <Sliders className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Despiece manual opcional
                </span>
                {manualExplodePercent > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoExplode(false);
                      setManualExplodePercent(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] transition hover:bg-[#F3E8FF]"
                  >
                    Ensamblar (0%)
                  </button>
                )}
              </div>

              <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                {manualExplodePercent === 0 ? 'Ensamblada (0%)' : `${manualExplodePercent}%`}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={manualExplodePercent}
              onChange={(e) => {
                setAutoExplode(false);
                setManualExplodePercent(Number(e.target.value));
              }}
              aria-label="Control manual opcional de despiece"
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#E5E7EB] accent-[#6D28D9]"
            />
          </div>
        </div>

        {/* Inspector Lateral (solo si hideSideInspector=false) */}
        {!hideSideInspector && (
          <div className="flex flex-col justify-between bg-[#FFFFFF] p-5 lg:col-span-5 space-y-4">
            <div className="space-y-4">
              {selectedMeshMeta && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F5F7] p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-tech text-xs font-bold text-[#6D28D9]">
                        {selectedPart?.oem_code || selectedMeshMeta.oemCode}
                      </span>
                      <h4 className="mt-0.5 text-sm font-bold text-[#09090B]">
                        {selectedMeshMeta.name}
                      </h4>
                    </div>
                    <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                      {selectedMeshMeta.category}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-2">
                      <span className="text-[#52525B]">Material:</span>
                      <div className="font-semibold text-[#09090B]">
                        {selectedMeshMeta.material}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-2">
                      <span className="text-[#52525B]">Torque:</span>
                      <div className="font-mono-tech font-semibold text-[#6D28D9]">
                        {selectedMeshMeta.torqueNm}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#52525B]">
                    {selectedMeshMeta.functionDesc}
                  </p>
                </div>
              )}

              {detectedMeshes.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    Piezas del ensamblaje ({detectedMeshes.length})
                  </p>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {detectedMeshes.map((meshItem) => {
                      const isCurrent =
                        selectedMeshId &&
                        selectedMeshId.toLowerCase() === meshItem.id.toLowerCase();
                      return (
                        <button
                          key={meshItem.id}
                          type="button"
                          onClick={() => {
                            setSelectedMeshId(meshItem.id);
                            setSelectedMeshMeta(meshItem);
                            if (meshItem.sceneFocusPos) {
                              cameraGoalRef.current = meshItem.sceneFocusPos.clone();
                            }
                            if (typeof onSelectNode === 'function') {
                              onSelectNode(meshItem);
                            }
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            isCurrent
                              ? 'bg-[#6D28D9] text-white shadow-sm'
                              : 'border border-[#E5E7EB] bg-[#F5F5F7] text-[#18181B] hover:border-[#6D28D9]/40'
                          }`}
                        >
                          {meshItem.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-[#E5E7EB] pt-4 space-y-2">
                <button
                  type="button"
                  onClick={handleConsultAgent3}
                  disabled={agentLoading}
                  className="ios-btn-primary w-full py-2.5 text-xs"
                >
                  {agentLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Cpu className="h-4 w-4" />
                  )}
                  {agentLoading
                    ? 'Consultando compatibilidad...'
                    : 'Consultar compatibilidad y montaje'}
                </button>

                <button
                  type="button"
                  onClick={() => setTutorialsOpen(true)}
                  className="ios-btn-secondary w-full py-2 text-xs"
                >
                  <Youtube className="h-4 w-4 text-red-600" />
                  Ver Tutoriales de Montaje
                </button>

                {agentError && (
                  <div className="mt-3 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{agentError}</span>
                  </div>
                )}

                {agentResult && (
                  <div className="mt-3 space-y-2 rounded-2xl border border-[#6D28D9]/25 bg-[#F3E8FF]/45 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Asistente Técnico APEX · Respuesta
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#52525B]">
                        {agentResult.latency_ms ?? 0}ms
                      </span>
                    </div>
                    <p className="leading-relaxed text-[#18181B]">{agentResult.summary}</p>
                    {Array.isArray(agentResult.sources_cited) &&
                      agentResult.sources_cited.length > 0 && (
                        <div className="flex items-center gap-1 pt-1 text-[10px] text-[#52525B]">
                          <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
                          <span>Fuentes: {agentResult.sources_cited.join(' · ')}</span>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <YouTubeTutorialsModal
        open={tutorialsOpen}
        onClose={() => setTutorialsOpen(false)}
        query={`Yamaha YZ450F ${selectedMeshMeta?.oemCode || selectedPart?.oem_code || ''} ${selectedMeshMeta?.name || selectedPart?.name || 'mantenimiento'}`.trim()}
        subtitle={`Yamaha YZ450F · ${selectedMeshMeta?.name || selectedPart?.name || 'Guía de montaje'}`}
      />
    </div>
  );
}

export default OemAssemblyViewer3D;
