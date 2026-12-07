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

// Orden importante: las reglas más específicas van primero.
// Los textos se normalizan (minúsculas, sin acentos) antes de evaluar.
const CATEGORY_RULES = [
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
  ['drivetrain', /cadena|chain|pinon|sprocket|corona|transmision|caja de cambios|gear|engranaje/],
  ['fork', /horquilla|fork|tija|barra interna|inner tube|suspension delantera|front suspension/],
  ['shock', /amortiguador|shock|monoshock|bieleta|basculante|suspension trasera|rear suspension/],
  ['cooling', /radiador|radiator|termostato|thermostat|bomba de agua|water pump|ventilador|\bfan\b|manguera|hose|refrigera|coolant/],
  ['exhaust', /escape|exhaust|silenciador|muffler|cabezal|header|pipa|mofle/],
  ['electrical', /estator|stator|bobina|coil|bujia|spark plug|cdi|arranque|starter|bateria|battery|regulador|rectificador|cableado|wiring|alternador|magneto/],
  ['wheels', /rueda|llanta|\brim\b|buje|\bhub\b|maza|\bradios?\b|spoke|neumatico|\btire\b|tyre|wheel/],
];

function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/**
 * Determina la categoría de foto (carpeta en frontend/public/images/parts/)
 * a partir de nombre, sistema y marca de la pieza.
 * @returns {string|null}
 */
export function resolvePartCategory({ name, system, brand } = {}) {
  // La marca se incluye solo para casos como "Brembo" (frenos); no suele aportar categoría.
  const text = normalize(`${system || ''} ${name || ''} ${brand || ''}`);
  for (const [category, pattern] of CATEGORY_RULES) {
    if (pattern.test(text)) return category;
  }
  return null;
}

function stableOffset(oemCode) {
  const digest = createHash('sha256').update(String(oemCode || '')).digest();
  return digest.readUInt32BE(0);
}

/**
 * Devuelve la URL pública (/images/parts/<cat>/<archivo>) de una foto real de la pieza.
 * Rota entre las fotos de la misma categoría usando un hash estable de oem_code:
 * la misma pieza siempre recibe la misma foto, y piezas distintas se reparten entre ellas.
 * El parámetro `index` permite obtener otra foto de la misma categoría (0, 1, 2…).
 *
 * @returns {string|null} null si no hay categoría o no hay fotos sincronizadas.
 */
export function resolveExactPartImage({ oem_code, name, system, brand } = {}, index = 0) {
  const category = resolvePartCategory({ name, system, brand });
  if (!category) return null;

  const photos = loadManifest().categories?.[category]?.photos ?? [];
  if (photos.length === 0) return null;

  const position = (stableOffset(oem_code) + Math.max(0, Number(index) || 0)) % photos.length;
  return photos[position].path;
}
