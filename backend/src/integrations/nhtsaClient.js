const NHTSA_VPIC_BASE_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles';
const DEFAULT_TIMEOUT_MS = 6000;

const UPPERCASE_BRANDS = new Set(['KTM', 'BMW', 'BSA', 'CCM', 'CFMOTO', 'SWM']);

export function normalizeVehicleMake(rawMake) {
  const cleaned = String(rawMake || '').trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase();
  if (upper === 'GASGAS' || upper === 'GAS GAS') return 'GasGas';
  if (UPPERCASE_BRANDS.has(upper)) return upper;

  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (UPPERCASE_BRANDS.has(word.toUpperCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

export function parseDisplacementCc(row = {}) {
  const rawCc = row.DisplacementCC ?? row.displacement_cc ?? row.displacementCc;
  if (rawCc !== undefined && rawCc !== null && String(rawCc).trim() !== '') {
    const parsedCc = Number.parseFloat(String(rawCc).trim());
    if (Number.isFinite(parsedCc) && parsedCc > 0) {
      return Math.round(parsedCc);
    }
  }

  const rawLiters = row.DisplacementL ?? row.displacement_l;
  if (rawLiters !== undefined && rawLiters !== null && String(rawLiters).trim() !== '') {
    const parsedLiters = Number.parseFloat(String(rawLiters).trim());
    if (Number.isFinite(parsedLiters) && parsedLiters > 0) {
      return Math.round(parsedLiters * 1000);
    }
  }

  return null;
}

export function createNhtsaClient({
  fetchImpl = globalThis.fetch,
  baseUrl = NHTSA_VPIC_BASE_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  async function fetchJsonWithTimeout(url) {
    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        timedOut: false,
        statusCode: 500,
        reason: 'Fetch nativo no disponible en este entorno Node.js.',
        latencyMs: 0,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        return {
          ok: false,
          timedOut: false,
          statusCode: response.status >= 500 ? 502 : response.status,
          reason: `Respuesta HTTP ${response.status} desde NHTSA vPIC.`,
          latencyMs,
        };
      }

      const data = await response.json();
      return { ok: true, data, latencyMs };
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      const isTimeout = error?.name === 'AbortError' || error?.name === 'TimeoutError';
      return {
        ok: false,
        timedOut: isTimeout,
        statusCode: isTimeout ? 504 : 502,
        reason: isTimeout
          ? `Tiempo de espera agotado (${timeoutMs} ms) al consultar NHTSA vPIC.`
          : error?.message || 'Error de conexión al consultar NHTSA vPIC.',
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async getModelsByMakeAndYear(rawMake, rawYear) {
      const makeParam = String(rawMake || '').trim();
      const yearNum = Number.parseInt(String(rawYear || ''), 10);

      if (!makeParam || Number.isNaN(yearNum) || yearNum < 1970 || yearNum > 2100) {
        return {
          ok: false,
          timedOut: false,
          statusCode: 400,
          reason: 'Marca y año válidos (1970-2100) son requeridos.',
          make: normalizeVehicleMake(makeParam),
          year: Number.isNaN(yearNum) ? null : yearNum,
          models: [],
          latencyMs: 0,
        };
      }

      const url = `${baseUrl}/GetModelsForMakeYear/make/${encodeURIComponent(
        makeParam
      )}/modelyear/${encodeURIComponent(yearNum)}/vehicletype/motorcycle?format=json`;

      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) {
        return {
          ...res,
          make: normalizeVehicleMake(makeParam),
          year: yearNum,
          models: [],
        };
      }

      const rawResults = Array.isArray(res.data?.Results) ? res.data.Results : [];
      const seen = new Set();
      const models = [];

      for (const row of rawResults) {
        const modelName = String(row?.Model_Name || row?.Model || '').trim();
        if (!modelName) continue;
        const dedupKey = modelName.toLowerCase();
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        models.push({
          make: normalizeVehicleMake(row?.Make_Name || makeParam),
          model: modelName,
          year: yearNum,
          displacement_cc: parseDisplacementCc(row),
        });
      }

      models.sort((a, b) => a.model.localeCompare(b.model, 'es'));

      return {
        ok: true,
        source: 'NHTSA_VPIC',
        make: normalizeVehicleMake(makeParam),
        year: yearNum,
        count: models.length,
        models,
        latencyMs: res.latencyMs,
      };
    },

    async decodeVin(rawVin) {
      const cleanVin = String(rawVin || '').trim().toUpperCase();
      if (!cleanVin || cleanVin.length < 8 || cleanVin.length > 25 || !/^[A-Z0-9]+$/.test(cleanVin)) {
        return {
          ok: false,
          timedOut: false,
          statusCode: 400,
          reason: 'El número de serie (VIN) debe contener entre 8 y 25 caracteres alfanuméricos.',
          vin: cleanVin,
          make: null,
          model: null,
          year: null,
          displacement_cc: null,
          found: false,
          latencyMs: 0,
        };
      }

      const url = `${baseUrl}/DecodeVinValues/${encodeURIComponent(cleanVin)}?format=json`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) {
        return {
          ...res,
          vin: cleanVin,
          make: null,
          model: null,
          year: null,
          displacement_cc: null,
          found: false,
        };
      }

      const row = Array.isArray(res.data?.Results) && res.data.Results[0] ? res.data.Results[0] : {};
      const make = normalizeVehicleMake(row.Make);
      const model = row.Model ? String(row.Model).trim() || null : null;
      const parsedYear = Number.parseInt(String(row.ModelYear || '').trim(), 10);
      const year =
        !Number.isNaN(parsedYear) && parsedYear >= 1970 && parsedYear <= 2100 ? parsedYear : null;
      const displacement_cc = parseDisplacementCc(row);
      const vehicleType = row.VehicleType ? String(row.VehicleType).trim() || null : null;
      const found = Boolean(make || model);

      return {
        ok: true,
        source: 'NHTSA_VPIC',
        vin: cleanVin,
        found,
        make,
        model,
        year,
        displacement_cc,
        vehicle_type: vehicleType,
        latencyMs: res.latencyMs,
      };
    },
  };
}

export const nhtsaClient = createNhtsaClient();
export default nhtsaClient;
