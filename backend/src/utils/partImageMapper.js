import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.resolve(__dirname, '../config/partPhotosManifest.json');

let cachedManifest = null;

function loadManifest() {
  if (cachedManifest) return cachedManifest;
  try {
    cachedManifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    cachedManifest = { categories: {} };
  }
  return cachedManifest;
}

// Diccionario curado exacto para las primeras 36 piezas OEM (páginas 1 a 4 del catálogo).
// Todas las claves se normalizan en mayúsculas para coincidencia exacta e idempotente en arranque.
export const CURATED_EXACT_PART_IMAGES = Object.freeze({
  // Página 1 (piezas 1–9)
  '5TA-11311-00-00': '/images/parts/cylinders/cylinders-01.png',
  '55430038000': '/images/parts/efi/efi-01.jpg',
  '5D3-13440-09-00': '/images/parts/filters/filters-01.jpg',
  '79013060000': '/images/parts/brakes-disc/brakes-disc-01.png',
  '5XC-2580T-G0-00': '/images/parts/brakes-caliper/brakes-caliper-02.jpg',
  '79632011000': '/images/parts/clutch/clutch-02.jpg',
  '5TJ-12111-00-00': '/images/parts/valves/valves-01.jpg',
  '77704083010': '/images/parts/fork/fork-01.jpg',
  '55435001000': '/images/parts/cooling/cooling-01.jpg',

  // Página 2 (piezas 10–18)
  '1SL-11631-00-00': '/images/parts/pistons/pistons-01.jpg',
  '79010051000': '/images/parts/drivetrain/drivetrain-01.jpg',
  '55407088000': '/images/parts/efi/efi-02.jpg',
  'B2W-11311-00-00': '/images/parts/expo/pieza-01.jpg',
  '5XC-14451-00-00': '/images/parts/expo/pieza-02.jpg',
  'B7B-16321-00-00': '/images/parts/expo/pieza-03.jpg',
  'B7B-23145-00-00': '/images/parts/fork/fork-02.jpg',
  'B7B-85510-00-00': '/images/parts/electrical/electrical-03.jpg',
  '5XC-2582W-00-00': '/images/parts/expo/pieza-04.jpg',

  // Página 3 (piezas 19–27)
  '15410-MEN-A01': '/images/parts/expo/pieza-05.jpg',
  '13101-MKE-A70': '/images/parts/expo/pieza-06.jpg',
  '06455-KRN-405': '/images/parts/expo/pieza-07.jpg',
  '45120-MKE-A01': '/images/parts/expo/pieza-08.jpg',
  '51490-MKE-A01': '/images/parts/fork/fork-03.jpg',
  '22201-MKE-A00': '/images/parts/expo/pieza-09.jpg',
  '31120-MKE-A71': '/images/parts/expo/pieza-10.jpg',
  '55430007000I': '/images/parts/expo/pieza-11.jpg',
  '79013030000': '/images/parts/expo/pieza-12.jpg',

  // Página 4 (piezas 28–36)
  '48601799S1': '/images/parts/expo/pieza-13.jpg',
  '55440001000': '/images/parts/expo/pieza-14.jpg',
  '11005-0688': '/images/parts/expo/pieza-15.jpg',
  '13001-0798': '/images/parts/expo/pieza-16.jpg',
  '52010-1053': '/images/parts/expo/pieza-17.jpg',
  '41080-0687': '/images/parts/expo/pieza-18.jpg',
  '92049-0797': '/images/parts/fork/fork-02.jpg',
  '13088-0591': '/images/parts/clutch/clutch-01.jpg',
  '21003-0185': '/images/parts/electrical/electrical-01.jpg',
});

// Orden importante: fork, shock, cooling y drivetrain se evalúan antes de gaskets, cylinders y clutch
// para evitar colisiones de retenes de horquilla, bombas de agua o coronas contra categorías genéricas.
const CATEGORY_RULES = [
  ['fork', /horquilla|fork|tija|barra interna|inner tube|suspension delantera|front suspension/],
  ['shock', /amortiguador|shock|monoshock|bieleta|basculante|suspension trasera|rear suspension/],
  ['cooling', /radiador|radiator|termostato|thermostat|bomba de agua|water pump|ventilador|\bfan\b|manguera|hose|refrigera|coolant/],
  ['drivetrain', /cadena|chain|pinon|sprocket|corona|transmision|caja de cambios|gear|engranaje/],
  ['gaskets', /junta|empaque|gasket|o-?ring|oring|reten|sello|\bseal|torica|empaquetadura/],
  ['clutch', /embrague|clutch|friccion|campana/],
  ['brakes-caliper', /caliper|calibre|mordaza|bomba de freno|master cylinder|latiguillo|brake line/],
  ['brakes-disc', /disco de freno|disco|rotor|pastilla|brake disc|brake pad|freno/],
  ['carburetors', /carburador|carburetor|carb\b|chicler|aguja|flotador|float bowl/],
  ['efi', /inyector|injector|efi\b|throttle body|cuerpo de aceleracion|tps|bomba de combustible|fuel pump|\becu\b/],
  ['filters', /filtro|filter|coladera|strainer/],
  ['pistons', /piston|anillo|\bring\b|pasador|wrist pin|bulon|circlip/],
  ['crankshafts', /ciguenal|crank|biela|\brods?\b|balanceador|munon/],
  ['valves', /valvula|valve|leva|cam\b|camshaft|distribucion|balancin|taque|tappet|resorte de valvula/],
  ['cylinders', /cilindro|cylinder|camisa|sleeve|culata|cabeza de cilindro|cylinder head/],
  ['exhaust', /escape|exhaust|silenciador|muffler|cabezal|header|pipa|mofle/],
  ['electrical', /estator|stator|bobina|coil|bujia|spark plug|cdi|arranque|starter|bateria|battery|regulador|rectificador|cableado|wiring|alternador|magneto/],
  ['wheels', /rueda|llanta|\brim\b|buje|\bhub\b|maza|\bradios?\b|spoke|neumatico|\btire\b|tyre|wheel/],
];

function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Determina la categoría de foto (carpeta en frontend/public/images/parts/)
 * evaluando primero el nombre específico de la pieza y solo como respaldo sistema/marca.
 * @returns {string|null}
 */
export function resolvePartCategory({ name, system, brand } = {}) {
  const normalizedName = normalize(name).trim();
  if (normalizedName) {
    for (const [category, pattern] of CATEGORY_RULES) {
      if (pattern.test(normalizedName)) return category;
    }
  }

  const normalizedFallback = normalize(`${system || ''} ${brand || ''}`).trim();
  if (normalizedFallback) {
    for (const [category, pattern] of CATEGORY_RULES) {
      if (pattern.test(normalizedFallback)) return category;
    }
  }

  return null;
}

function stableOffset(oemCode) {
  const digest = createHash('sha256').update(String(oemCode || '')).digest();
  return digest.readUInt32BE(0);
}

export function getCuratedExactPartImage(oemCode) {
  const cleanCode = String(oemCode || '').trim().toUpperCase();
  if (!cleanCode) return null;
  return CURATED_EXACT_PART_IMAGES[cleanCode] || null;
}

/**
 * Devuelve la URL pública (/images/parts/<cat>/<archivo>) de una foto real de la pieza.
 * Prioriza el diccionario CURATED_EXACT_PART_IMAGES cuando index === 0.
 *
 * @returns {string|null} null si no hay categoría o no hay fotos sincronizadas.
 */
export function resolveExactPartImage({ oem_code, name, system, brand } = {}, index = 0) {
  const safeIndex = Math.max(0, Number(index) || 0);
  if (safeIndex === 0) {
    const exactMatch = getCuratedExactPartImage(oem_code);
    if (exactMatch) return exactMatch;
  }

  const category = resolvePartCategory({ name, system, brand });
  if (!category) return null;

  const photos = loadManifest().categories?.[category]?.photos ?? [];
  if (photos.length === 0) return null;

  const position = (stableOffset(oem_code) + safeIndex) % photos.length;
  return photos[position].path;
}
