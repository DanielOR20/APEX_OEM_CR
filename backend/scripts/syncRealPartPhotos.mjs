#!/usr/bin/env node
/**
 * Descarga fotos reales de piezas desde Wikimedia Commons por categoría.
 *
 * Salida:
 *   - frontend/public/images/parts/<cat>/<cat>-NN.<ext>  (JPEG/PNG reales, > 5 KB)
 *   - backend/src/config/partPhotosManifest.json          (índice de fotos y atribución)
 *
 * Uso: node backend/scripts/syncRealPartPhotos.mjs
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PARTS_DIR = path.resolve(__dirname, '../../frontend/public/images/parts');
const MANIFEST_PATH = path.resolve(__dirname, '../src/config/partPhotosManifest.json');

const API_URL = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'ApexOemCr/1.0';
const REQUEST_DELAY_MS = 300;
const REQUEST_TIMEOUT_MS = 15000;
const MIN_BYTES = 5 * 1024;
const TARGET_PER_CATEGORY = 3;
const MIN_PER_CATEGORY = 2;
const THUMB_WIDTH = 1000;

const CATEGORY_QUERIES = {
  pistons: ['motorcycle piston', 'engine piston pin ring'],
  cylinders: ['motorcycle cylinder block', 'motorcycle cylinder head'],
  crankshafts: ['motorcycle crankshaft', 'motorcycle connecting rod'],
  valves: ['motorcycle engine valves', 'motorcycle camshaft'],
  gaskets: ['motorcycle engine gasket', 'cylinder head gasket', 'motorcycle oil seal'],
  carburetors: ['motorcycle carburetor', 'carburetor jets'],
  efi: ['motorcycle fuel injector', 'motorcycle throttle body'],
  filters: ['motorcycle air filter', 'motorcycle oil filter'],
  clutch: ['motorcycle clutch plates', 'motorcycle clutch'],
  drivetrain: ['motorcycle drive chain sprocket', 'motorcycle chain sprocket'],
  'brakes-disc': ['motorcycle brake disc', 'motorcycle brake rotor'],
  'brakes-caliper': ['motorcycle brake caliper', 'motorcycle brake master cylinder'],
  fork: ['motorcycle front fork', 'motocross fork suspension'],
  shock: ['motorcycle rear shock absorber', 'motorcycle monoshock'],
  cooling: ['motorcycle radiator', 'motorcycle water pump'],
  exhaust: ['motorcycle exhaust pipe', 'motorcycle muffler'],
  electrical: ['motorcycle stator', 'motorcycle spark plug', 'motorcycle battery'],
  wheels: ['motorcycle wheel rim', 'motorcycle spoke wheel'],
};

// Títulos que suelen ser diagramas, logos o ilustraciones y no fotos de la pieza.
const EXCLUDED_TITLE_RE = /logo|diagram|drawing|schematic|sketch|icon|map|poster|blueprint|dwg|cutaway|illustration|parts?\s*list|manual/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch con User-Agent, pausa de 300 ms previa y timeout.
 * Ante 429/5xx o error de red reintenta con backoff exponencial (respeta Retry-After).
 */
async function polite(url, { retries = 4 } = {}) {
  await sleep(REQUEST_DELAY_MS);
  let response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (retries > 0) {
      await sleep(backoffMs(retries));
      return polite(url, { retries: retries - 1 });
    }
    throw error;
  }
  if ((response.status === 429 || response.status >= 500) && retries > 0) {
    const retryAfter = Number(response.headers.get('retry-after'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoffMs(retries);
    console.warn(`  HTTP ${response.status}; reintentando en ${Math.round(waitMs / 1000)} s`);
    await sleep(waitMs);
    return polite(url, { retries: retries - 1 });
  }
  return response;
}

function backoffMs(retriesLeft) {
  // retries=4 → 4 s, 3 → 8 s, 2 → 16 s, 1 → 32 s
  return 2 ** (6 - retriesLeft) * 1000;
}

function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length >= 8 && pngSignature.every((byte, i) => buffer[i] === byte)) {
    return { ext: 'png', mime: 'image/png' };
  }
  return null;
}

function stripHtml(value = '') {
  return String(value).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/** Busca archivos en Commons y devuelve candidatos con su metadata de imageinfo. */
async function searchCommons(query) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '25',
    gsrsearch: `${query} filetype:bitmap`,
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(THUMB_WIDTH),
  });
  const response = await polite(`${API_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Commons API HTTP ${response.status}`);
  const data = await response.json();
  const pages = data?.query?.pages ?? [];
  return pages
    .slice()
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((page) => {
      const info = page.imageinfo?.[0];
      if (!info) return false;
      if (!['image/jpeg', 'image/png'].includes(info.mime)) return false;
      if (EXCLUDED_TITLE_RE.test(page.title || '')) return false;
      return true;
    });
}

async function clearPreviousSyncedFiles(categoryDir, category) {
  const entries = await fs.readdir(categoryDir).catch(() => []);
  const pattern = new RegExp(`^${category}-\\d{2}\\.(jpg|png)$`);
  await Promise.all(
    entries.filter((name) => pattern.test(name)).map((name) => fs.unlink(path.join(categoryDir, name))),
  );
}

async function syncCategory(category, queries, usedPageIds) {
  const categoryDir = path.join(PARTS_DIR, category);
  await fs.mkdir(categoryDir, { recursive: true });
  await clearPreviousSyncedFiles(categoryDir, category);

  const photos = [];
  const seenHashes = new Set();

  for (const query of queries) {
    if (photos.length >= TARGET_PER_CATEGORY) break;
    let candidates;
    try {
      candidates = await searchCommons(query);
    } catch (error) {
      console.warn(`  [${category}] búsqueda "${query}" falló: ${error.message}`);
      continue;
    }
    console.log(`  [${category}] "${query}": ${candidates.length} candidato(s)`);

    for (const page of candidates) {
      if (photos.length >= TARGET_PER_CATEGORY) break;
      if (usedPageIds.has(page.pageid)) continue;

      const info = page.imageinfo[0];
      const downloadUrl = info.thumburl || info.url;
      try {
        const response = await polite(downloadUrl);
        if (!response.ok) continue;
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length <= MIN_BYTES) continue;

        const type = detectImageType(buffer);
        if (!type) continue;

        const sha256 = createHash('sha256').update(buffer).digest('hex');
        if (seenHashes.has(sha256)) continue;
        seenHashes.add(sha256);

        const index = photos.length + 1;
        const fileName = `${category}-${String(index).padStart(2, '0')}.${type.ext}`;
        await fs.writeFile(path.join(categoryDir, fileName), buffer);
        usedPageIds.add(page.pageid);

        const meta = info.extmetadata || {};
        photos.push({
          path: `/images/parts/${category}/${fileName}`,
          title: page.title,
          source_url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title).replace(/ /g, '_'))}`,
          author: stripHtml(meta.Artist?.value) || null,
          license: stripHtml(meta.LicenseShortName?.value) || null,
          mime: type.mime,
          bytes: buffer.length,
          sha256,
        });
      } catch (error) {
        console.warn(`  [${category}] descarga fallida (${page.title}): ${error.message}`);
      }
    }
  }

  return photos;
}

async function main() {
  console.log(`Sincronizando fotos reales en ${PARTS_DIR}`);
  const usedPageIds = new Set();
  const manifest = {
    generated_at: new Date().toISOString(),
    source: 'Wikimedia Commons (commons.wikimedia.org)',
    user_agent: USER_AGENT,
    min_bytes: MIN_BYTES,
    categories: {},
  };
  const underfilled = [];

  for (const [category, queries] of Object.entries(CATEGORY_QUERIES)) {
    console.log(`→ ${category}`);
    const photos = await syncCategory(category, queries, usedPageIds);
    manifest.categories[category] = { photos };
    console.log(`  ${photos.length} foto(s)`);
    if (photos.length < MIN_PER_CATEGORY) underfilled.push(`${category} (${photos.length})`);
  }

  await fs.mkdir(path.dirname(MANIFEST_PATH), { recursive: true });
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const total = Object.values(manifest.categories).reduce((sum, c) => sum + c.photos.length, 0);
  console.log(`\nManifest: ${MANIFEST_PATH}`);
  console.log(`Total de fotos: ${total}`);
  if (underfilled.length) {
    console.warn(`Categorías con menos de ${MIN_PER_CATEGORY} fotos: ${underfilled.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('Sincronización fallida:', error);
  process.exitCode = 1;
});
