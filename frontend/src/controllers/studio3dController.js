import { useCallback } from 'react';
import { extractApiError } from '../middlewares/httpAuthMiddleware.js';
import { catalogService } from '../services/catalogService.js';
import { integrationService } from '../services/integrationService.js';

export const STUDIO_DEFAULT_GLB_ASSET = Object.freeze({
  glb_url: '/models/Yamaha_YZ_450F.glb',
  version: '2.0.0',
  system_name: 'Ensamble CAD 3D Base',
  is_active: true,
});

export const STUDIO_MOTORCYCLE_SPECS = [
  {
    slug: 'yamaha-yz450f',
    brand: 'Yamaha',
    model: 'YZ450F',
    year: 2024,
    engine_cc: 449,
    category: 'Motocross 4T',
    subtitle: '4T DOHC · Culata Invertida',
    hasInteractive3D: true,
    matchVehicle: (v) =>
      String(v?.brand || '').toLowerCase().includes('yamaha') &&
      String(v?.model || '').toLowerCase().includes('yz450'),
    fallbackMatch: (v) => String(v?.brand || '').toLowerCase().includes('yamaha'),
  },
  {
    slug: 'honda-crf450r',
    brand: 'Honda',
    model: 'CRF450R',
    year: 2024,
    engine_cc: 449,
    category: 'Motocross 4T',
    subtitle: '4T Unicam HRC · Chasis Aluminio',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('honda'),
  },
  {
    slug: 'ktm-300-exc',
    brand: 'KTM',
    model: '300 EXC TPI',
    year: 2024,
    engine_cc: 293,
    category: 'Enduro 2T',
    subtitle: '2T Inyección Electrónica · WP XPLOR',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('ktm'),
  },
  {
    slug: 'kawasaki-kx250',
    brand: 'Kawasaki',
    model: 'KX250',
    year: 2024,
    engine_cc: 249,
    category: 'Motocross 4T',
    subtitle: '4T Dual-Injector · Embrague Hidráulico',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('kawasaki'),
  },
  {
    slug: 'husqvarna-fe350',
    brand: 'Husqvarna',
    model: 'FE 350',
    year: 2024,
    engine_cc: 349,
    category: 'Enduro 4T',
    subtitle: '4T Enduro Pro · Subchasis Compuesto',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('husqvarna'),
  },
  {
    slug: 'gasgas-ec300',
    brand: 'GasGas',
    model: 'EC 300',
    year: 2024,
    engine_cc: 293,
    category: 'Enduro 2T',
    subtitle: '2T Enduro · Chasis Acero Cromoly',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('gasgas'),
  },
  {
    slug: 'suzuki-rmz450',
    brand: 'Suzuki',
    model: 'RM-Z450',
    year: 2024,
    engine_cc: 450,
    category: 'Motocross 4T',
    subtitle: '4T DOHC · Chasis Doble Viga Aluminio',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('suzuki'),
  },
  {
    slug: 'beta-rr300',
    brand: 'Beta',
    model: 'RR 300 Racing',
    year: 2024,
    engine_cc: 300,
    category: 'Enduro 2T',
    subtitle: '2T Enduro · Suspensión Kayaba AOS',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('beta'),
  },
  {
    slug: 'sherco-300se',
    brand: 'Sherco',
    model: '300 SE Factory',
    year: 2024,
    engine_cc: 300,
    category: 'Enduro 2T',
    subtitle: '2T Válvula Electrónica + Brembo',
    hasInteractive3D: false,
    matchVehicle: (v) => String(v?.brand || '').toLowerCase().includes('sherco'),
  },
];

export function extractActiveModel3D(vehicle) {
  if (!vehicle || typeof vehicle !== 'object') return null;
  if (vehicle.model3d_asset?.glb_url && vehicle.model3d_asset.is_active !== false) {
    return vehicle.model3d_asset;
  }
  if (Array.isArray(vehicle.models3D)) {
    return vehicle.models3D.find((m) => m && m.glb_url && m.is_active !== false) || null;
  }
  return null;
}

function getSeriesPrefixToken(modelName = '') {
  const clean = String(modelName || '').trim().toLowerCase();
  const match = clean.match(/^([a-z]{2,4}|\d{3})/);
  return match ? match[1] : clean.split(/\s+/)[0] || '';
}

export function resolveBestModel3DForSpec(spec, vehicles = []) {
  const safeList = Array.isArray(vehicles) ? vehicles : [];
  const brandLower = String(spec?.brand || '').trim().toLowerCase();
  const modelLower = String(spec?.model || '').trim().toLowerCase();
  const seriesToken = getSeriesPrefixToken(modelLower);

  const vehiclesWithModel = safeList
    .map((v) => ({ vehicle: v, asset: extractActiveModel3D(v) }))
    .filter((entry) => Boolean(entry.asset?.glb_url));

  // 1. Coincidencia exacta por marca + modelo + año
  const exactYearMatch = vehiclesWithModel.find(
    ({ vehicle }) =>
      String(vehicle?.brand || '').toLowerCase() === brandLower &&
      String(vehicle?.model || '').toLowerCase() === modelLower &&
      Number(vehicle?.year || 0) === Number(spec?.year || 0)
  );
  if (exactYearMatch) {
    return { asset: exactYearMatch.asset, matchLevel: 'exact' };
  }

  // 2. Coincidencia exacta por marca + modelo (cualquier año)
  const exactModelMatch = vehiclesWithModel.find(
    ({ vehicle }) =>
      String(vehicle?.brand || '').toLowerCase() === brandLower &&
      String(vehicle?.model || '').toLowerCase() === modelLower
  );
  if (exactModelMatch) {
    return { asset: exactModelMatch.asset, matchLevel: 'exact' };
  }

  // 3. Coincidencia flexible por marca + línea / prefijo (ej. Yamaha YZ250F <-> YZ450F)
  if (seriesToken) {
    const seriesMatch = vehiclesWithModel.find(
      ({ vehicle }) =>
        String(vehicle?.brand || '').toLowerCase().includes(brandLower) &&
        String(vehicle?.model || '').toLowerCase().includes(seriesToken)
    );
    if (seriesMatch) {
      return { asset: seriesMatch.asset, matchLevel: 'series' };
    }
  }

  // 4. Coincidencia por marca
  const brandMatch = vehiclesWithModel.find(({ vehicle }) =>
    String(vehicle?.brand || '').toLowerCase().includes(brandLower)
  );
  if (brandMatch) {
    return { asset: brandMatch.asset, matchLevel: 'brand' };
  }

  // 5. Respaldo garantizado: primer activo 3D real registrado en sistema o GLB estático de fábrica
  if (vehiclesWithModel.length > 0) {
    return { asset: vehiclesWithModel[0].asset, matchLevel: 'studio_fallback' };
  }

  return { asset: { ...STUDIO_DEFAULT_GLB_ASSET }, matchLevel: 'studio_fallback' };
}

export function mergeStudioShowcaseBikes(vehicles = []) {
  const safeList = Array.isArray(vehicles) ? vehicles : [];

  return STUDIO_MOTORCYCLE_SPECS.map((spec) => {
    const brandLower = spec.brand.toLowerCase();
    const modelLower = spec.model.toLowerCase();
    const matched =
      safeList.find(
        (v) =>
          String(v?.brand || '').toLowerCase() === brandLower &&
          String(v?.model || '').toLowerCase() === modelLower &&
          Number(v?.year || 0) === Number(spec.year)
      ) ||
      safeList.find(spec.matchVehicle) ||
      (spec.fallbackMatch ? safeList.find(spec.fallbackMatch) : null);

    const { asset: resolvedAsset, matchLevel } = resolveBestModel3DForSpec(spec, safeList);

    const dbImage = matched?.image_url ? String(matched.image_url).trim() : '';
    const photoSrc =
      dbImage.endsWith('.jpg') || dbImage.endsWith('.png')
        ? dbImage
        : `/images/motos/${spec.slug}.jpg`;

    return {
      ...spec,
      id: matched?.id ?? null,
      brand: matched?.brand || spec.brand,
      model: matched?.model || spec.model,
      year: matched?.year || spec.year,
      engine_cc: matched?.engine_cc || spec.engine_cc,
      category: matched?.category || spec.category,
      model3d_asset: resolvedAsset,
      model3d_match_level: matchLevel,
      hasInteractive3D: Boolean(spec.hasInteractive3D || resolvedAsset?.glb_url),
      photoSrc,
    };
  });
}

export const OEM_3D_CALIBRATION_STORAGE_KEY = 'apex_oem_3d_calibration_v1';

/**
 * Catálogo anatómico OEM canónico para motocicletas Motocross / Enduro (Yamaha YZ450F base).
 */
export const OEM_ANATOMICAL_CATALOG = [
  {
    key: 'front_wheel',
    label: 'Llanta y Neumático Delantero',
    systemName: 'Ruedas y Frenos',
    category: 'Llanta y Neumático Delantero',
    oemCode: 'B2W-25111-00-00',
    material: 'Compuesto MX + Aro Aluminio DID 21" + Radios Acero',
    torqueNm: 'Eje Delantero · 105 Nm',
    functionDesc:
      'Conjunto delantero de 21 pulgadas con neumático de tacos MX, aro Excel/DID y radios templados de alta resistencia.',
  },
  {
    key: 'front_caliper_disc',
    label: 'Caliper y Disco de Freno Delantero',
    systemName: 'Ruedas y Frenos',
    category: 'Caliper y Disco Delantero',
    oemCode: 'B2W-2581T-00-00',
    material: 'Acero Inoxidable SUS420 270mm + Pinza Doble Pistón',
    torqueNm: 'Pernos Pinza M8 · 28 Nm / Disco M6 · 12 Nm',
    functionDesc:
      'Disco lobulado delantero de 270 mm montado en maza izquierda y pinza hidráulica Nissin de doble pistón.',
  },
  {
    key: 'front_fork',
    label: 'Horquilla Telescópica Invertida',
    systemName: 'Suspensión y Dirección',
    category: 'Horquilla KYB SSS 48mm',
    oemCode: 'B2W-23102-00-00',
    material: 'Aluminio Anodizado + Barras Cromadas 48mm',
    torqueNm: 'Tija Sup. 17 Nm / Inf. 12 Nm / Puntera 21 Nm',
    functionDesc:
      'Suspensión delantera invertida KYB Speed-Sensitive System de 48 mm entre eje delantero y tija de dirección.',
  },
  {
    key: 'handlebar_controls',
    label: 'Manubrio, Controles y Tija Superior',
    systemName: 'Suspensión y Dirección',
    category: 'Puesto de Control CNC',
    oemCode: 'B2W-26111-00-00',
    material: 'Aluminio Cónico 7075-T6 + Billet CNC',
    torqueNm: 'Torretas M8 · 22 Nm / Manetas 10 Nm',
    functionDesc:
      'Manillar cónico sin barra transversal, tija superior mecanizada CNC, puños, bomba de freno y mando de embrague.',
  },
  {
    key: 'tank_seat',
    label: 'Tanque de Combustible y Asiento',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Carrocería, EFI y Ergonomía',
    oemCode: 'B2W-24710-00-00',
    material: 'Polímero Translúcido 6.2L + Espuma Alta Densidad Grip',
    torqueNm: 'Perno Asiento M8 · 12 Nm / Soportes · 8 Nm',
    functionDesc:
      'Depósito central de combustible EFI con bomba sumergida, aletas de radiador laterales y asiento plano racing antideslizante.',
  },
  {
    key: 'engine_cylinder',
    label: 'Motor, Cilindro y Pistón OEM',
    systemName: 'Motor y Cilindro',
    category: 'Bloque Motor 450cc DOHC',
    oemCode: 'B2W-11311-00-00',
    material: 'Aluminio A356-T6 + Cilindro Nikasil + Pistón Forjado',
    torqueNm: 'Espárragos Culata · 52 Nm / Cárter · 12 Nm',
    functionDesc:
      'Conjunto motor 4T de culata invertida DOHC, cilindro con recubrimiento Nikasil, pistón forjado, cárter y embrague.',
  },
  {
    key: 'exhaust_system',
    label: 'Sistema de Escape y Silenciador',
    systemName: 'Chasis, Escape y Carrocería',
    category: 'Escape Racing Titanio',
    oemCode: 'B2W-14610-00-00',
    material: 'Titanio Grado 5 + Acero Inoxidable + Fibra Cerámica',
    torqueNm: 'Brida Escape 12 Nm / Soporte Silenciador 22 Nm',
    functionDesc:
      'Colector envolvente trasero desde salida posterior de culata hasta silenciador lateral derecho para centralización de masas.',
  },
  {
    key: 'rear_monoshock',
    label: 'Monoamortiguador Trasero',
    systemName: 'Suspensión y Dirección',
    category: 'Monoshock KYB Trasero',
    oemCode: 'B2W-22210-00-00',
    material: 'Acero Alta Tenacidad + Cuerpo Aluminio Kashima',
    torqueNm: 'Pernos Anclaje M10 · 40 Nm',
    functionDesc:
      'Amortiguador central trasero KYB con depósito de nitrógeno y ajuste completo de compresión en alta/baja velocidad y rebote.',
  },
  {
    key: 'swingarm_chain',
    label: 'Basculante y Cadena de Transmisión',
    systemName: 'Suspensión y Dirección',
    category: 'Basculante y Transmisión Final',
    oemCode: 'B2W-22110-00-00',
    material: 'Aluminio Forjado 7003 + Cadena 520 O-Ring + Corona 49T',
    torqueNm: 'Eje Pivote Principal · 85 Nm / Guía · 10 Nm',
    functionDesc:
      'Brazo oscilante trasero de aluminio extruido con bieletas progresivas, deslizador lateral izquierdo y cadena de paso 520.',
  },
  {
    key: 'rear_wheel',
    label: 'Llanta y Neumático Trasero',
    systemName: 'Ruedas y Frenos',
    category: 'Llanta y Neumático Trasero 19"',
    oemCode: 'B2W-25311-00-00',
    material: 'Compuesto MX + Aro Aluminio 7050 19" + Buje CNC',
    torqueNm: 'Eje Trasero · 125 Nm',
    functionDesc:
      'Conjunto trasero de 19 pulgadas con neumático de tracción MX, aro 7050 reforzado, radios de acero y maza trasera.',
  },
  {
    key: 'rear_brake',
    label: 'Freno Trasero (Disco y Pinza OEM)',
    systemName: 'Ruedas y Frenos',
    category: 'Freno Trasero 240mm',
    oemCode: 'B2W-2582W-00-00',
    material: 'Acero Inoxidable SUS420 240mm + Pinza Flotante Nissin',
    torqueNm: 'Pernos Disco M6 · 14 Nm / Soporte · 26 Nm',
    functionDesc:
      'Disco sólido/ranurado trasero de 240 mm montado en lado derecho de la rueda posterior junto con pinza trasera OEM.',
  },
];

const CATALOG_BY_KEY = new Map(OEM_ANATOMICAL_CATALOG.map((item) => [item.key, item]));

/**
 * Mapeo anatómico permanente por defecto calibrado visualmente sobre Yamaha YZ450F.glb.
 * Conserva correspondencia exacta 1-a-1 por nombre técnico de malla y permite sobrescrituras en localStorage.
 */
export const DEFAULT_YZ450F_MESH_CATEGORY_MAP = Object.freeze({
  Part1: 'engine_cylinder',
  Part1_1: 'tank_seat',
  Part2: 'handlebar_controls',
  Part3: 'handlebar_controls',
  Part4: 'handlebar_controls',
  Part5: 'handlebar_controls',
  Part6: 'front_fork',
  Part7: 'exhaust_system',
  Part8: 'swingarm_chain',
  Part9: 'swingarm_chain',
  Part10: 'rear_brake',
  Part11: 'front_caliper_disc',
  Part12: 'front_wheel',
  Part12_1: 'rear_wheel',
  Part13: 'front_wheel',
  Part13_1: 'rear_wheel',
});

/**
 * Etiquetas únicas y descriptivas por nodo real del archivo Yamaha_YZ_450F.glb,
 * evitando duplicados en la lista "Piezas del Ensamblaje".
 */
export const DEFAULT_YZ450F_NODE_DESCRIPTORS = Object.freeze({
  Part1: {
    label: 'Motor DOHC 450cc, Chasis y Cilindro OEM',
    oemCode: 'B2W-11311-00-00',
    category: 'Bloque Motor 450cc y Chasis',
  },
  Part1_1: {
    label: 'Tanque EFI, Asiento y Carrocería Racing',
    oemCode: 'B2W-24710-00-00',
    category: 'Carrocería y Combustible',
  },
  Part2: {
    label: 'Manubrio Cónico Yamaha ProTaper',
    oemCode: 'B2W-26111-00-00',
    category: 'Manubrio Cónico 28.6mm',
    material: 'Aluminio 7075-T6 Anodizado Sin Barra',
    torqueNm: 'Torretas M8 · 22 Nm',
  },
  Part3: {
    label: 'Puños, Comandos y Manetas Freno/Embrague',
    oemCode: 'B2W-83912-00-00',
    category: 'Controles y Palancas',
    material: 'Aluminio Forjado + Compuesto Grip Dual',
    torqueNm: 'Abrazadera Manetas · 10 Nm',
  },
  Part4: {
    label: 'Tija Superior CNC y Torretas de Dirección',
    oemCode: 'B2W-23435-00-00',
    category: 'Tija Superior y Dirección',
    material: 'Aluminio Billet Mecanizado CNC',
    torqueNm: 'Tuerca Vástago · 105 Nm / Abrazaderas · 17 Nm',
  },
  Part5: {
    label: 'Porta Número y Guardabarros Delantero',
    oemCode: 'B2W-21511-00-00',
    category: 'Plásticos Frontales MX',
    material: 'Polipropileno Inyectado Yamaha Racing Blue',
    torqueNm: 'Pernos M6 · 7 Nm',
  },
  Part6: {
    label: 'Horquilla Invertida KYB 48mm y Subchasis Frontal',
    oemCode: 'B2W-23102-00-00',
    category: 'Horquilla KYB SSS 48mm',
  },
  Part7: {
    label: 'Sistema de Escape y Silenciador Titanio',
    oemCode: 'B2W-14610-00-00',
    category: 'Escape Racing Titanio',
  },
  Part8: {
    label: 'Cadena de Transmisión 520 O-Ring',
    oemCode: '94568-H6114-00',
    category: 'Cadena Reforzada 520',
    material: 'Acero Tratado con Sellos O-Ring (114 eslabones)',
    torqueNm: 'Holgura Off-Road · 50–55 mm',
  },
  Part9: {
    label: 'Corona Trasera 49T, Piñón y Guía',
    oemCode: 'B2W-25449-00-00',
    category: 'Transmisión Final 49T',
    material: 'Aluminio 7075-T6 CNC + Guía Polímero',
    torqueNm: 'Pernos Corona M8 · 35 Nm',
  },
  Part10: {
    label: 'Disco y Caliper de Freno Trasero 240mm',
    oemCode: 'B2W-2582W-00-00',
    category: 'Freno Trasero 240mm',
  },
  Part11: {
    label: 'Disco Lobulado 270mm y Caliper Delantero',
    oemCode: 'B2W-2581T-00-00',
    category: 'Freno Delantero 270mm',
  },
  Part12: {
    label: 'Aro Aluminio DID 21" y Maza Delantera',
    oemCode: 'B2W-25111-00-00',
    category: 'Rueda Delantera DID 21"',
    material: 'Aro DID DirtStar Aluminio + Radios Acero + Maza CNC',
    torqueNm: 'Eje Delantero · 105 Nm / Radios · 4 Nm',
  },
  Part13: {
    label: 'Neumático Delantero MX 80/100-21',
    oemCode: '94108-21015-00',
    category: 'Neumático Delantero 21"',
    material: 'Compuesto Motocross Intermedio/Blando',
    torqueNm: 'Presión Off-Road · 12–13 PSI',
  },
  Part12_1: {
    label: 'Aro Aluminio 19", Radios y Maza Trasera',
    oemCode: 'B2W-25311-00-00',
    category: 'Rueda Trasera DID 19"',
    material: 'Aro Aluminio 7050 19" + Buje CNC reforzado',
    torqueNm: 'Eje Trasero · 125 Nm / Radios · 4.5 Nm',
  },
  Part13_1: {
    label: 'Neumático Trasero MX 110/90-19',
    oemCode: '94111-19015-00',
    category: 'Neumático Trasero 19"',
    material: 'Compuesto Motocross Tracción Alta',
    torqueNm: 'Presión Off-Road · 12 PSI',
  },
});

export function getOemAnatomicalSpec(categoryKey) {
  return CATALOG_BY_KEY.get(categoryKey) || CATALOG_BY_KEY.get('engine_cylinder');
}

export function load3DCalibrationMap() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(OEM_3D_CALIBRATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function save3DCalibrationEntry(meshName, categoryKey) {
  const safeMesh = String(meshName || '').trim();
  if (!safeMesh || !CATALOG_BY_KEY.has(categoryKey)) return load3DCalibrationMap();
  const current = load3DCalibrationMap();
  const updated = { ...current, [safeMesh]: categoryKey };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(OEM_3D_CALIBRATION_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // Silencioso si almacenamiento restringido
  }
  return updated;
}

export function clear3DCalibrationMap() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(OEM_3D_CALIBRATION_STORAGE_KEY);
    }
  } catch {
    // Silencioso
  }
  return {};
}

export function build3DCalibrationExportJson(detectedMeshes = [], calibrationMap = {}) {
  const mapping = {};
  for (const node of detectedMeshes) {
    const id = node?.id || node?.mesh_node_id;
    if (!id) continue;
    const overrideKey = calibrationMap?.[id];
    const resolvedKey = overrideKey || node?.categoryKey || 'engine_cylinder';
    const spec = getOemAnatomicalSpec(resolvedKey);
    mapping[id] = {
      categoryKey: spec.key,
      label: spec.label,
      oemCode: spec.oemCode,
      systemName: spec.systemName,
      calibrated: Boolean(overrideKey),
    };
  }
  for (const [meshName, catKey] of Object.entries(calibrationMap || {})) {
    if (mapping[meshName]) continue;
    const spec = getOemAnatomicalSpec(catKey);
    mapping[meshName] = {
      categoryKey: spec.key,
      label: spec.label,
      oemCode: spec.oemCode,
      systemName: spec.systemName,
      calibrated: true,
    };
  }
  return JSON.stringify(mapping, null, 2);
}

/**
 * Detecta automáticamente cuál eje horizontal corresponde a la longitud de la moto
 * (Z o X) y qué signo (+1 o -1) apunta hacia la rueda/manillar delantero.
 */
export function inferBikeAxisOrientation(meshRecords = [], refSize = { x: 1, y: 1, z: 2 }) {
  const longAxis = Number(refSize?.z || 0) >= Number(refSize?.x || 0) ? 'z' : 'x';
  const latAxis = longAxis === 'z' ? 'x' : 'z';

  const normAxisVal = (normPoint, axis) =>
    axis === 'z' ? Number(normPoint?.nz ?? 0.5) : Number(normPoint?.nx ?? 0.5);

  const highFrontScores = [];
  const wheelCandidates = [];

  for (const rec of meshRecords) {
    const pos = normAxisVal(rec.normCentroid, longAxis);
    const ny = Number(rec.normCentroid?.ny ?? 0.5);
    const sizeL = longAxis === 'z' ? rec.worldSize.z : rec.worldSize.x;
    const sizeW = longAxis === 'z' ? rec.worldSize.x : rec.worldSize.z;
    const sizeH = rec.worldSize.y;
    const maxHL = Math.max(sizeH, sizeL, 0.001);
    const isWheel = Math.abs(sizeH - sizeL) < maxHL * 0.25 && sizeW < maxHL * 0.45 && maxHL > 0.35;

    if (ny > 0.72 && Math.abs(pos - 0.5) > 0.05) {
      highFrontScores.push(pos);
    }
    if (isWheel && Math.abs(pos - 0.5) > 0.2) {
      wheelCandidates.push({ pos, diameter: maxHL, width: sizeW });
    }
  }

  let forwardSign = 1;
  if (highFrontScores.length > 0) {
    const avgHighPos =
      highFrontScores.reduce((acc, v) => acc + v, 0) / highFrontScores.length;
    if (avgHighPos < 0.48) forwardSign = -1;
  } else if (wheelCandidates.length >= 2) {
    const sortedByDiam = [...wheelCandidates].sort((a, b) => b.diameter - a.diameter);
    if (sortedByDiam[0].pos < 0.5) forwardSign = -1;
  }

  return { longAxis, latAxis, forwardSign };
}

function projectNormalizedAxes(normPoint, orientation) {
  const rawLong =
    orientation.longAxis === 'z' ? Number(normPoint?.nz ?? 0.5) : Number(normPoint?.nx ?? 0.5);
  const rawLat =
    orientation.latAxis === 'z' ? Number(normPoint?.nz ?? 0.5) : Number(normPoint?.nx ?? 0.5);
  const nf = orientation.forwardSign === 1 ? rawLong : 1 - rawLong;
  const ny = Number(normPoint?.ny ?? 0.5);
  const nLat = rawLat;
  return { nf, ny, nLat };
}

function matchCategoryByMeshName(fullName = '', nf = 0.5) {
  const txt = String(fullName || '').toLowerCase();
  if (!txt) return null;

  // Ignora identificadores genéricos tipo Part1, Part12, Mesh.001
  const meaningfulTokens = txt.replace(/\b(yamaha[_\s-]*yz[_\s-]*450f|part\d+(?:_\d+)?|mesh(?:\.\d+)?|glb_mesh_\d+)\b/g, '').trim();
  if (!meaningfulTokens) return null;

  if (/(caliper|pinza|pad|pastilla|brake|freno|disc|disco|rotor)/.test(meaningfulTokens)) {
    if (/(front|delant)/.test(meaningfulTokens)) return 'front_caliper_disc';
    if (/(rear|tras)/.test(meaningfulTokens)) return 'rear_brake';
    return nf >= 0.5 ? 'front_caliper_disc' : 'rear_brake';
  }
  if (/(wheel|tire|tyre|rim|llanta|neum|aro|rueda|spoke|radio|hub|maza)/.test(meaningfulTokens)) {
    if (/(front|delant)/.test(meaningfulTokens)) return 'front_wheel';
    if (/(rear|tras)/.test(meaningfulTokens)) return 'rear_wheel';
    return nf >= 0.5 ? 'front_wheel' : 'rear_wheel';
  }
  if (/(fork|horquilla|stanchion|telescop|botella)/.test(meaningfulTokens)) {
    return 'front_fork';
  }
  if (/(handlebar|manillar|manubrio|grip|puno|puño|lever|maneta|tija|triple_clamp|throttle|cockpit)/.test(meaningfulTokens)) {
    return 'handlebar_controls';
  }
  if (/(tank|tanque|combustible|fuel|seat|asiento|sillin|sillín|shroud|radiator_cover)/.test(meaningfulTokens)) {
    return 'tank_seat';
  }
  if (/(exhaust|escape|muffler|silenciador|header|colector|mofle|pipe)/.test(meaningfulTokens)) {
    return 'exhaust_system';
  }
  if (/(shock|monoshock|amortiguador|monoamortiguador|spring)/.test(meaningfulTokens)) {
    return 'rear_monoshock';
  }
  if (/(swingarm|basculante|chain|cadena|sprocket|corona|bieleta|linkage)/.test(meaningfulTokens)) {
    return 'swingarm_chain';
  }
  if (/(engine|motor|cylinder|cilindro|piston|pistón|crank|clutch|embrague|culata|block)/.test(meaningfulTokens)) {
    return 'engine_cylinder';
  }

  return null;
}

function matchCategoryBySpatialPoint({
  nf,
  ny,
  nLat,
  sizeLong = 0,
  sizeY = 0,
  sizeLat = 0,
  relLong = 0,
  relY = 0,
  isWheelShape = false,
  isDiscShape = false,
  isCompositeMesh = false,
}) {
  // 1. Extremo delantero inferior: disco/pinza vs llanta y neumático delantero
  if (isDiscShape && ny < 0.48) {
    return nf >= 0.5 ? 'front_caliper_disc' : 'rear_brake';
  }
  if (isWheelShape && ny < 0.48) {
    return nf >= 0.5 ? 'front_wheel' : 'rear_wheel';
  }

  // 2. Parte superior frontal: manillar, controles y tija superior
  if (ny >= 0.84 && nf >= 0.48 && nf <= 0.78) {
    return 'handlebar_controls';
  }

  // 3. Tubos telescópicos inclinados entre eje delantero y tija (Horquilla Invertida)
  if (
    !isWheelShape &&
    !isDiscShape &&
    !isCompositeMesh &&
    nf >= 0.58 &&
    ny >= 0.35 &&
    ny < 0.88 &&
    relLong < 0.42
  ) {
    return 'front_fork';
  }

  // En clic directo sobre una malla compuesta (ej. Part1) siguiendo el ángulo real de la horquilla
  const forkLineNf = 0.90 - ny * 0.30;
  if (
    isCompositeMesh &&
    ny >= 0.27 &&
    ny <= 0.86 &&
    nf >= forkLineNf - 0.07 &&
    nf <= Math.min(0.90, forkLineNf + 0.14)
  ) {
    if (nf >= 0.78 && ny < 0.39 && Math.abs(nLat - 0.5) > 0.04) {
      return 'front_caliper_disc';
    }
    return 'front_fork';
  }

  // 4. Colector lateral/trasero (Sistema de Escape y Silenciador)
  const isLongExhaustCandidate =
    !isWheelShape &&
    !isDiscShape &&
    !isCompositeMesh &&
    sizeLong > sizeY * 1.45 &&
    nf >= 0.24 &&
    nf <= 0.64 &&
    ny >= 0.42 &&
    ny <= 0.82;
  if (isLongExhaustCandidate) {
    return 'exhaust_system';
  }
  if (isCompositeMesh && nf >= 0.14 && nf <= 0.44 && ny >= 0.48 && ny <= 0.76 && nLat < 0.44) {
    return 'exhaust_system';
  }

  // 5. Suspensión central trasera (Monoamortiguador Trasero)
  if (
    !isWheelShape &&
    !isDiscShape &&
    !isCompositeMesh &&
    nf >= 0.28 &&
    nf <= 0.48 &&
    ny >= 0.38 &&
    ny <= 0.68 &&
    Math.abs(nLat - 0.5) <= 0.22
  ) {
    return 'rear_monoshock';
  }
  if (isCompositeMesh && nf >= 0.29 && nf <= 0.46 && ny >= 0.40 && ny <= 0.64 && Math.abs(nLat - 0.5) <= 0.16) {
    return 'rear_monoshock';
  }

  // 6. Brazo trasero inferior (Basculante y Cadena de Transmisión)
  if (!isWheelShape && !isDiscShape && nf >= 0.12 && nf <= 0.46 && ny >= 0.14 && ny < 0.44) {
    return 'swingarm_chain';
  }

  // 7. Extremos rueda en clics compuestos sin malla dedicada
  if (nf >= 0.68 && ny < 0.45) {
    return 'front_wheel';
  }
  if (nf <= 0.32 && ny < 0.45) {
    return 'rear_wheel';
  }

  // 8. Parte superior central (Tanque de Combustible y Asiento)
  if (ny >= 0.57 && nf >= 0.20 && nf <= 0.70) {
    return 'tank_seat';
  }

  // 9. Bloque central inferior (Motor, Cilindro y Pistón OEM)
  if (nf >= 0.34 && nf <= 0.68 && ny < 0.60) {
    return 'engine_cylinder';
  }

  // Respaldo espacial final consistente por región dominante
  if (ny >= 0.58) return 'tank_seat';
  if (nf < 0.36) return 'swingarm_chain';
  if (nf > 0.66) return 'front_fork';
  return 'engine_cylinder';
}

function buildDisplayLabel(spec) {
  return spec.label;
}

/**
 * Clasifica una malla 3D combinando calibración guardada, mapeo permanente validado,
 * nombre técnico de malla y coordenadas espaciales relativas en los ejes (nf, ny, nLat).
 */
export function classifyMeshAnatomicalPart({
  nodeName = '',
  ancestorPath = '',
  normCentroid = { nx: 0.5, ny: 0.5, nz: 0.5 },
  meshSize = { x: 0.2, y: 0.2, z: 0.2 },
  refSize = { x: 0.9, y: 1.3, z: 2.2 },
  orientation = { longAxis: 'z', latAxis: 'x', forwardSign: 1 },
  calibrationMap = {},
}) {
  const { nf, ny, nLat } = projectNormalizedAxes(normCentroid, orientation);
  const sizeLong = orientation.longAxis === 'z' ? meshSize.z : meshSize.x;
  const sizeLat = orientation.latAxis === 'x' ? meshSize.x : meshSize.z;
  const sizeY = meshSize.y;

  const refLong = Math.max(orientation.longAxis === 'z' ? refSize.z : refSize.x, 0.001);
  const refY = Math.max(refSize.y, 0.001);
  const relLong = sizeLong / refLong;
  const relY = sizeY / refY;

  const maxYL = Math.max(sizeY, sizeLong, 0.001);
  const isCircularYZ = Math.abs(sizeY - sizeLong) < maxYL * 0.12 && sizeLat < maxYL * 0.42;
  const isDiscShape = isCircularYZ && sizeLat < 0.045 && maxYL >= 0.14 && maxYL <= 0.36;
  const isWheelShape = isCircularYZ && !isDiscShape && maxYL >= 0.36 && maxYL <= 0.85;
  const isCompositeMesh = !isWheelShape && !isDiscShape && relLong > 0.58 && relY > 0.48;
  const normAxes = {
    nf: Number(nf.toFixed(3)),
    ny: Number(ny.toFixed(3)),
    nLat: Number(nLat.toFixed(3)),
  };

  const manualKey = calibrationMap?.[nodeName];
  if (manualKey && CATALOG_BY_KEY.has(manualKey)) {
    const spec = getOemAnatomicalSpec(manualKey);
    return {
      categoryKey: spec.key,
      meshLabel: spec.label,
      systemName: spec.systemName,
      category: spec.category,
      oemCode: spec.oemCode,
      material: spec.material,
      torqueNm: spec.torqueNm,
      functionDesc: spec.functionDesc,
      isComposite: isCompositeMesh,
      isFixedDefault: false,
      isCalibrated: true,
      normAxes,
    };
  }

  const fixedDefaultKey = DEFAULT_YZ450F_MESH_CATEGORY_MAP[nodeName];
  if (fixedDefaultKey && CATALOG_BY_KEY.has(fixedDefaultKey)) {
    const spec = getOemAnatomicalSpec(fixedDefaultKey);
    const nodeCustom = DEFAULT_YZ450F_NODE_DESCRIPTORS[nodeName] || {};
    return {
      categoryKey: spec.key,
      meshLabel: nodeCustom.label || spec.label,
      systemName: spec.systemName,
      category: nodeCustom.category || spec.category,
      oemCode: nodeCustom.oemCode || spec.oemCode,
      material: nodeCustom.material || spec.material,
      torqueNm: nodeCustom.torqueNm || spec.torqueNm,
      functionDesc: nodeCustom.functionDesc || spec.functionDesc,
      isComposite: false,
      isFixedDefault: true,
      isCalibrated: false,
      normAxes,
    };
  }

  const byName = matchCategoryByMeshName(`${ancestorPath} ${nodeName}`, nf);
  const resolvedKey =
    byName ||
    matchCategoryBySpatialPoint({
      nf,
      ny,
      nLat,
      sizeLong,
      sizeY,
      sizeLat,
      relLong,
      relY,
      isWheelShape,
      isDiscShape,
      isCompositeMesh,
    });

  const spec = getOemAnatomicalSpec(resolvedKey);

  return {
    categoryKey: spec.key,
    meshLabel: buildDisplayLabel(spec),
    systemName: spec.systemName,
    category: spec.category,
    oemCode: spec.oemCode,
    material: spec.material,
    torqueNm: spec.torqueNm,
    functionDesc: spec.functionDesc,
    isComposite: isCompositeMesh,
    isFixedDefault: false,
    isCalibrated: false,
    normAxes,
  };
}

/**
 * Refina la etiqueta anatómica cuando el cursor toca un punto específico (hitNormPoint)
 * dentro de una malla compuesta genérica sin mapeo fijo ni calibración manual.
 */
export function classifyCompositeHitZone({
  nodeName = '',
  hitNormPoint,
  orientation = { longAxis: 'z', latAxis: 'x', forwardSign: 1 },
  calibrationMap = {},
}) {
  if (calibrationMap?.[nodeName]) {
    const spec = getOemAnatomicalSpec(calibrationMap[nodeName]);
    return {
      categoryKey: spec.key,
      meshLabel: spec.label,
      systemName: spec.systemName,
      category: spec.category,
      oemCode: spec.oemCode,
      material: spec.material,
      torqueNm: spec.torqueNm,
      functionDesc: spec.functionDesc,
      isFixedDefault: false,
      isCalibrated: true,
    };
  }

  if (DEFAULT_YZ450F_MESH_CATEGORY_MAP[nodeName]) {
    const spec = getOemAnatomicalSpec(DEFAULT_YZ450F_MESH_CATEGORY_MAP[nodeName]);
    return {
      categoryKey: spec.key,
      meshLabel: spec.label,
      systemName: spec.systemName,
      category: spec.category,
      oemCode: spec.oemCode,
      material: spec.material,
      torqueNm: spec.torqueNm,
      functionDesc: spec.functionDesc,
      isFixedDefault: true,
      isCalibrated: false,
    };
  }

  const { nf, ny, nLat } = projectNormalizedAxes(hitNormPoint, orientation);
  const resolvedKey = matchCategoryBySpatialPoint({
    nf,
    ny,
    nLat,
    isCompositeMesh: true,
  });
  const spec = getOemAnatomicalSpec(resolvedKey);
  return {
    categoryKey: spec.key,
    meshLabel: spec.label,
    systemName: spec.systemName,
    category: spec.category,
    oemCode: spec.oemCode,
    material: spec.material,
    torqueNm: spec.torqueNm,
    functionDesc: spec.functionDesc,
    isFixedDefault: false,
    isCalibrated: false,
    normAxes: { nf: Number(nf.toFixed(3)), ny: Number(ny.toFixed(3)), nLat: Number(nLat.toFixed(3)) },
  };
}

export const studio3dController = {
  extractError(error) {
    return extractApiError(error);
  },

  mergeStudioShowcaseBikes,
  resolveBestModel3DForSpec,
  extractActiveModel3D,
  STUDIO_DEFAULT_GLB_ASSET,
  OEM_ANATOMICAL_CATALOG,
  DEFAULT_YZ450F_MESH_CATEGORY_MAP,
  getOemAnatomicalSpec,
  load3DCalibrationMap,
  save3DCalibrationEntry,
  clear3DCalibrationMap,
  build3DCalibrationExportJson,
  inferBikeAxisOrientation,
  classifyMeshAnatomicalPart,
  classifyCompositeHitZone,

  async loadStudioVehicles() {
    const res = await catalogService.listVehicles({ limit: 500 });
    return Array.isArray(res?.items) ? res.items : [];
  },

  async loadBikeTechnicalParts(params = {}) {
    const res = await catalogService.listParts(params);
    return Array.isArray(res?.items) ? res.items : [];
  },

  async consult3DNodeCompatibility({ mesh_node_id, part_id, oem_code, system_name }) {
    return integrationService.consultAgent(3, {
      mesh_node_id: mesh_node_id || 'engine_block',
      part_id: part_id || undefined,
      oem_code,
      system_name,
    });
  },

  async searchYoutubeRepairTutorials(query, maxResults = 6) {
    return integrationService.searchYoutubeTutorials(query, maxResults);
  },
};

export function useStudio3DController() {
  const loadStudioVehicles = useCallback(studio3dController.loadStudioVehicles, []);
  const loadBikeTechnicalParts = useCallback(studio3dController.loadBikeTechnicalParts, []);
  const consult3DNodeCompatibility = useCallback(
    studio3dController.consult3DNodeCompatibility,
    []
  );
  const searchYoutubeRepairTutorials = useCallback(
    studio3dController.searchYoutubeRepairTutorials,
    []
  );

  return {
    ...studio3dController,
    loadStudioVehicles,
    loadBikeTechnicalParts,
    consult3DNodeCompatibility,
    searchYoutubeRepairTutorials,
  };
}

export default studio3dController;
