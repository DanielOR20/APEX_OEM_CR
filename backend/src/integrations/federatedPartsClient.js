import { z } from 'zod';
import { AppError } from '../middlewares/errorHandler.js';
import { parseSchema } from '../middlewares/validateMiddleware.js';
import { ExternalSupplierSource } from '../models/index.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { exchangeRateService } from '../services/exchangeRateService.js';
import {
  evaluateMotocrossEnduroFit,
  filterMotocrossEnduroItems,
} from '../services/motocrossEnduroDomainFilter.js';
import { validateSafeExternalUrl } from '../utils/ssrfGuard.js';
import { createNhtsaClient } from './nhtsaClient.js';

const DEFAULT_TIMEOUT_MS = 6000;
const ML_MCR_URL = 'https://api.mercadolibre.com/sites/MCR/search';
const ML_MLM_URL = 'https://api.mercadolibre.com/sites/MLM/search';

const registerSupplierSchema = z.object({
  name: z.string().trim().min(2).max(150),
  code: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Código de proveedor debe ser alfanumérico sin espacios.'),
  base_url: z.string().trim().url('Debes proporcionar una URL HTTPS válida.'),
  api_type: z.enum(['json_rest', 'marketplace', 'b2b_feed']).default('b2b_feed'),
  country_code: z.string().trim().min(2).max(8).default('CR'),
  only_mx_enduro: z.boolean().default(true),
  timeout_ms: z.coerce.number().int().min(1000).max(15000).default(6000),
  priority_order: z.coerce.number().int().min(1).max(100).default(10),
});

function inferMakeAndYear(queryText = '', bikeText = '') {
  const combined = `${bikeText} ${queryText}`.trim();
  const knownMakes = [
    'Yamaha',
    'KTM',
    'Honda',
    'Kawasaki',
    'Husqvarna',
    'Suzuki',
    'GasGas',
    'Beta',
    'Sherco',
  ];
  const matchedMake =
    knownMakes.find((m) => new RegExp(`\\b${m}\\b`, 'i').test(combined)) ||
    (/\b(yz|yzf|wr)\b/i.test(combined)
      ? 'Yamaha'
      : /\b(exc|sx|sxf|xcw)\b/i.test(combined)
        ? 'KTM'
        : /\b(crf|cr)\b/i.test(combined)
          ? 'Honda'
          : /\b(kx|kxf|klx)\b/i.test(combined)
            ? 'Kawasaki'
            : /\b(fe|te|fc|tc)\b/i.test(combined)
              ? 'Husqvarna'
              : /\b(rmz|rm)\b/i.test(combined)
                ? 'Suzuki'
                : /\b(ec|mc)\b/i.test(combined)
                  ? 'GasGas'
                  : /\b(rr|xtrainer)\b/i.test(combined)
                    ? 'Beta'
                    : /\b(sef?)\b/i.test(combined)
                      ? 'Sherco'
                      : 'Yamaha');

  const yearMatch = combined.match(/\b(20[0-2]\d)\b/);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : 2024;
  return { make: matchedMake, year };
}

function normalizePricePair(rawAmount, rawCurrency, sellRate) {
  const amount = Number(rawAmount);
  const safeRate = Number(sellRate) > 0 ? Number(sellRate) : 512.8;
  if (!Number.isFinite(amount) || amount <= 0) {
    return { price_usd: 0, price_crc: 0 };
  }
  const currency = String(rawCurrency || 'USD').toUpperCase();
  if (currency === 'CRC') {
    return {
      price_crc: Math.round(amount * 100) / 100,
      price_usd: Math.round((amount / safeRate) * 100) / 100,
    };
  }
  if (currency === 'MXN') {
    const usd = amount / 18.5;
    return {
      price_usd: Math.round(usd * 100) / 100,
      price_crc: Math.round(usd * safeRate * 100) / 100,
    };
  }
  return {
    price_usd: Math.round(amount * 100) / 100,
    price_crc: Math.round(amount * safeRate * 100) / 100,
  };
}

async function fetchJsonWithAbort(fetchImpl, url, { timeoutMs = DEFAULT_TIMEOUT_MS, headers = {} } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, statusCode: 500, reason: 'fetch no disponible', latencyMs: 0 };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const resp = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'APEX-OEM-CR-FederatedCatalog/1.0',
        ...headers,
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    if (!resp.ok) {
      return {
        ok: false,
        statusCode: resp.status >= 500 ? 502 : resp.status,
        reason: `HTTP ${resp.status}`,
        latencyMs,
      };
    }
    const data = await resp.json();
    return { ok: true, data, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const timedOut = err?.name === 'AbortError' || err?.name === 'TimeoutError';
    return {
      ok: false,
      statusCode: timedOut ? 504 : 502,
      reason: timedOut ? `Timeout (${timeoutMs} ms)` : err?.message || 'Error de conexión externa',
      latencyMs,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createFederatedPartsClient({
  fetchImpl = globalThis.fetch,
  catalogRepo = catalogRepository,
  supplierModel = ExternalSupplierSource,
  rateService = exchangeRateService,
  nhtsaSvc = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const nhtsaClient = nhtsaSvc || createNhtsaClient({ fetchImpl, timeoutMs });

  async function queryLocalCatalog({ q, bike, sellRate }) {
    const startedAt = Date.now();
    const partsRes = await catalogRepo.searchParts({
      q: q || bike || undefined,
      limit: 18,
      page: 1,
    });
    const rows = Array.isArray(partsRes?.items) ? partsRes.items : [];
    const items = rows.map((raw) => {
      const p = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
      const motoLabel = p.motorcycle
        ? `${p.motorcycle.brand} ${p.motorcycle.model} ${p.motorcycle.year}`
        : '';
      const refUsd = Number(p.reference_usd || 0);
      const { price_usd, price_crc } = normalizePricePair(refUsd, 'USD', sellRate);
      return {
        federated_id: `local_${p.id}`,
        source_key: 'local_mysql',
        source_label: 'Catálogo Maestro Local (MySQL)',
        source_country: 'CR',
        local_part_id: p.id,
        title: p.name,
        oem_code: p.oem_code,
        description: p.description || '',
        brand: p.motorcycle?.brand || '',
        model: p.motorcycle?.model || '',
        compatible_models: motoLabel || 'Motocross / Enduro',
        engine_cc: p.motorcycle?.engine_cc || null,
        category: p.system_name || 'Repuesto OEM',
        price_usd,
        price_crc,
        image_url: p.image_url || null,
        external_url: null,
        approved_offers_count: Array.isArray(p.workshopOffers) ? p.workshopOffers.length : 0,
        importable: true,
      };
    });
    return {
      source_key: 'local_mysql',
      source_label: 'Catálogo Maestro Local (MySQL)',
      ok: true,
      latency_ms: Date.now() - startedAt,
      items,
    };
  }

  async function queryMercadoLibre({ q, bike, sellRate }) {
    const startedAt = Date.now();
    const searchTerm = [q, bike, 'motocross enduro'].filter(Boolean).join(' ').trim();
    const mcrUrl = `${ML_MCR_URL}?q=${encodeURIComponent(searchTerm)}&category=MCR1747&limit=15`;
    let res = await fetchJsonWithAbort(fetchImpl, mcrUrl, {
      timeoutMs: Math.min(timeoutMs, 3500),
    });
    let activeSite = 'MCR (Costa Rica)';

    const remainingMs = timeoutMs - (Date.now() - startedAt);
    if (
      (!res.ok || !Array.isArray(res.data?.results) || res.data.results.length === 0) &&
      remainingMs > 800
    ) {
      const mlmUrl = `${ML_MLM_URL}?q=${encodeURIComponent(searchTerm)}&category=MLM1747&limit=15`;
      const fallback = await fetchJsonWithAbort(fetchImpl, mlmUrl, {
        timeoutMs: Math.min(remainingMs, 3500),
      });
      if (fallback.ok) {
        res = fallback;
        activeSite = 'MLM (Respaldo Latam)';
      }
    }

    if (!res.ok) {
      return {
        source_key: 'mercadolibre_cr',
        source_label: `Marketplace Público ${activeSite}`,
        ok: false,
        latency_ms: res.latencyMs,
        reason: res.reason,
        items: [],
      };
    }

    const rawResults = Array.isArray(res.data?.results) ? res.data.results : [];
    const items = rawResults.map((row) => {
      const attrs = Array.isArray(row.attributes) ? row.attributes : [];
      const brandAttr = attrs.find((a) => String(a.id).toUpperCase() === 'BRAND')?.value_name || '';
      const partNumAttr =
        attrs.find((a) => String(a.id).toUpperCase() === 'PART_NUMBER')?.value_name || '';
      const { price_usd, price_crc } = normalizePricePair(row.price, row.currency_id, sellRate);
      return {
        federated_id: `ml_${row.id}`,
        source_key: 'mercadolibre_cr',
        source_label: `MercadoLibre ${activeSite}`,
        source_country: activeSite.startsWith('MCR') ? 'CR' : 'MX',
        local_part_id: null,
        title: String(row.title || '').trim(),
        oem_code: partNumAttr || String(row.id || ''),
        description: attrs.map((a) => `${a.name}: ${a.value_name}`).join(' · '),
        brand: brandAttr,
        model: bike || '',
        compatible_models: bike || brandAttr || 'MX / Enduro',
        category: 'Marketplace Externo',
        price_usd,
        price_crc,
        image_url: row.thumbnail ? String(row.thumbnail).replace(/^http:/i, 'https:') : null,
        external_url: row.permalink || null,
        importable: true,
      };
    });

    return {
      source_key: 'mercadolibre_cr',
      source_label: `Marketplace ${activeSite}`,
      ok: true,
      latency_ms: res.latencyMs,
      items,
    };
  }

  async function queryNhtsaValidation({ q, bike }) {
    const { make, year } = inferMakeAndYear(q, bike);
    const nhtsaRes = await nhtsaClient.getModelsByMakeAndYear(make, year);
    if (!nhtsaRes.ok) {
      return {
        source_key: 'nhtsa_vpic',
        source_label: 'API Vehicular NHTSA vPIC',
        ok: false,
        latency_ms: nhtsaRes.latencyMs || 0,
        reason: nhtsaRes.reason,
        make,
        year,
        verified_models: [],
      };
    }

    const filteredModels = (nhtsaRes.models || []).filter(
      (m) =>
        evaluateMotocrossEnduroFit({
          title: `${m.make} ${m.model}`,
          brand: m.make,
          model: m.model,
          engine_cc: m.displacement_cc,
        }).accepted
    );

    return {
      source_key: 'nhtsa_vpic',
      source_label: 'API Vehicular NHTSA vPIC',
      ok: true,
      latency_ms: nhtsaRes.latencyMs || 0,
      make,
      year,
      total_nhtsa_models: (nhtsaRes.models || []).length,
      verified_models: filteredModels,
    };
  }

  async function queryExternalB2BSources({ q, bike, sellRate }) {
    if (!supplierModel || typeof supplierModel.findAll !== 'function') {
      return [];
    }

    const sources = await supplierModel.findAll({
      where: { is_active: true },
      order: [['priority_order', 'ASC']],
    });

    const settled = await Promise.allSettled(
      sources.map(async (srcRow) => {
        const src = typeof srcRow.toJSON === 'function' ? srcRow.toJSON() : { ...srcRow };
        const safeCheck = validateSafeExternalUrl(src.base_url);
        if (!safeCheck.safe) {
          return {
            source_key: `b2b_${src.code}`,
            source_label: src.name,
            ok: false,
            latency_ms: 0,
            reason: safeCheck.reason,
            items: [],
          };
        }

        const urlObj = new URL(safeCheck.normalizedUrl);
        if (q) urlObj.searchParams.set('q', q);
        if (bike) urlObj.searchParams.set('bike', bike);

        const res = await fetchJsonWithAbort(fetchImpl, urlObj.toString(), {
          timeoutMs: Math.min(Number(src.timeout_ms) || timeoutMs, 6000),
        });
        if (!res.ok) {
          return {
            source_key: `b2b_${src.code}`,
            source_label: src.name,
            ok: false,
            latency_ms: res.latencyMs,
            reason: res.reason,
            items: [],
          };
        }

        const rawList = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.items)
            ? res.data.items
            : Array.isArray(res.data?.results)
              ? res.data.results
              : [];

        const items = rawList.map((row, idx) => {
          const { price_usd, price_crc } = normalizePricePair(
            row.price_usd ?? row.price ?? 0,
            row.currency || (row.price_usd ? 'USD' : 'CRC'),
            sellRate
          );
          return {
            federated_id: `b2b_${src.code}_${row.id || row.oem_code || idx}`,
            source_key: `b2b_${src.code}`,
            source_label: src.name,
            source_country: src.country_code || 'CR',
            local_part_id: null,
            title: String(row.title || row.name || '').trim(),
            oem_code: String(row.oem_code || row.sku || `EXT-${idx + 1}`).trim(),
            description: String(row.description || '').trim(),
            brand: String(row.brand || '').trim(),
            model: String(row.model || bike || '').trim(),
            compatible_models: row.compatible_models || row.model || bike || 'MX / Enduro',
            engine_cc: row.engine_cc ?? null,
            category: row.category || 'Proveedor Externo B2B',
            price_usd,
            price_crc,
            image_url: row.image_url || null,
            external_url: row.url || src.base_url,
            importable: true,
          };
        });

        return {
          source_key: `b2b_${src.code}`,
          source_label: src.name,
          ok: true,
          latency_ms: res.latencyMs,
          items,
        };
      })
    );

    return settled
      .filter((r) => r.status === 'fulfilled')
      .map((r) => r.value);
  }

  return {
    async searchFederatedParts({ q = '', bike = '', only_mx_enduro = true } = {}) {
      const cleanQ = String(q || '').trim();
      const cleanBike = String(bike || '').trim();
      const strictFilter = only_mx_enduro !== false && String(only_mx_enduro) !== 'false';

      const exchangeRate = await rateService.getCurrentRate().catch(() => ({
        sell_rate: 512.8,
        buy_rate: 504.2,
        source: 'BCCR',
      }));
      const sellRate = Number(exchangeRate?.sell_rate || 512.8);

      const [localSettled, mlSettled, nhtsaSettled, b2bSettled] = await Promise.allSettled([
        queryLocalCatalog({ q: cleanQ, bike: cleanBike, sellRate }),
        queryMercadoLibre({ q: cleanQ, bike: cleanBike, sellRate }),
        queryNhtsaValidation({ q: cleanQ, bike: cleanBike }),
        queryExternalB2BSources({ q: cleanQ, bike: cleanBike, sellRate }),
      ]);

      const sourceResults = [];
      if (localSettled.status === 'fulfilled') sourceResults.push(localSettled.value);
      else sourceResults.push({ source_key: 'local_mysql', source_label: 'Catálogo Maestro Local (MySQL)', ok: false, reason: localSettled.reason?.message, items: [] });

      if (mlSettled.status === 'fulfilled') sourceResults.push(mlSettled.value);
      else sourceResults.push({ source_key: 'mercadolibre_cr', source_label: 'Marketplace MCR / MLM', ok: false, reason: mlSettled.reason?.message, items: [] });

      if (b2bSettled.status === 'fulfilled') {
        for (const b2bEntry of b2bSettled.value) {
          sourceResults.push(b2bEntry);
        }
      }

      const nhtsaInfo =
        nhtsaSettled.status === 'fulfilled'
          ? nhtsaSettled.value
          : {
              source_key: 'nhtsa_vpic',
              source_label: 'API Vehicular NHTSA vPIC',
              ok: false,
              verified_models: [],
            };

      const verifiedNhtsaNames = new Set(
        (nhtsaInfo.verified_models || []).map((m) => String(m.model || '').toLowerCase())
      );

      const allRawItems = [];
      const sourcesStatus = [];

      for (const src of sourceResults) {
        const srcRaw = Array.isArray(src.items) ? src.items : [];
        const filtered = filterMotocrossEnduroItems(srcRaw, { enforceStrict: strictFilter });
        sourcesStatus.push({
          source_key: src.source_key,
          source_label: src.source_label,
          ok: Boolean(src.ok),
          latency_ms: src.latency_ms ?? 0,
          raw_count: srcRaw.length,
          accepted_count: filtered.acceptedItems.length,
          rejected_count: filtered.rejectedCount,
          ...(src.reason ? { reason: src.reason } : {}),
        });
        for (const entry of filtered.acceptedItems) {
          const textLower = `${entry.title} ${entry.compatible_models} ${entry.model}`.toLowerCase();
          const nhtsaVerified =
            Array.from(verifiedNhtsaNames).some((name) => name && textLower.includes(name)) ||
            (nhtsaInfo.ok &&
              nhtsaInfo.make &&
              textLower.includes(String(nhtsaInfo.make).toLowerCase()) &&
              entry.mx_enduro_filter?.accepted);
          allRawItems.push({
            ...entry,
            nhtsa_verified: Boolean(nhtsaVerified),
          });
        }
      }

      sourcesStatus.push({
        source_key: 'nhtsa_vpic',
        source_label: 'API Vehicular NHTSA vPIC',
        ok: Boolean(nhtsaInfo.ok),
        latency_ms: nhtsaInfo.latency_ms ?? 0,
        verified_models_count: (nhtsaInfo.verified_models || []).length,
        make: nhtsaInfo.make || null,
        year: nhtsaInfo.year || null,
        ...(nhtsaInfo.reason ? { reason: nhtsaInfo.reason } : {}),
      });

      const totalRaw = sourceResults.reduce((sum, s) => sum + (s.items?.length || 0), 0);

      return {
        query: cleanQ,
        bike: cleanBike,
        only_mx_enduro: strictFilter,
        domain_policy: 'Solo Motocross y Enduro (Rechazo automático calle/scooter/autos)',
        exchange_rate: exchangeRate,
        total: allRawItems.length,
        items: allRawItems,
        filter_stats: {
          total_raw: totalRaw,
          total_accepted: allRawItems.length,
          rejected_off_domain: Math.max(0, totalRaw - allRawItems.length),
        },
        sources_status: sourcesStatus,
        nhtsa_validation: {
          ok: Boolean(nhtsaInfo.ok),
          make: nhtsaInfo.make || null,
          year: nhtsaInfo.year || null,
          verified_models: (nhtsaInfo.verified_models || []).slice(0, 12),
        },
      };
    },

    async listSupplierSources() {
      return supplierModel.findAll({
        order: [
          ['priority_order', 'ASC'],
          ['id', 'ASC'],
        ],
      });
    },

    async registerSupplierSource(payload = {}) {
      const data = parseSchema(registerSupplierSchema, payload);
      const safe = validateSafeExternalUrl(data.base_url);
      if (!safe.safe) {
        throw new AppError(safe.reason, 400, 'UNSAFE_EXTERNAL_URL');
      }
      return supplierModel.create({
        ...data,
        base_url: safe.normalizedUrl,
      });
    },
  };
}

export const federatedPartsClient = createFederatedPartsClient();
export default federatedPartsClient;
