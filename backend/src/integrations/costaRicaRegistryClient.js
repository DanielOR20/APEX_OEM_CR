const DEFAULT_HACIENDA_PUBLIC_URL = 'https://api.hacienda.go.cr/fe/ae';
const DEFAULT_TIMEOUT_MS = 6000;

export function normalizeCostaRicaCedula(rawCedula = '') {
  const clean = String(rawCedula || '').replace(/[\s-]/g, '').trim();
  if (/^\d{9}$/.test(clean)) {
    return { valid: true, cedula: clean, id_type: 'fisica' };
  }
  if (/^\d{10}$/.test(clean)) {
    return { valid: true, cedula: clean, id_type: 'juridica' };
  }
  return {
    valid: false,
    cedula: clean,
    id_type: null,
    reason: 'La cédula debe tener 9 dígitos (física) o 10 dígitos (jurídica).',
  };
}

export function toSpanishTitleCase(rawName = '') {
  const normalized = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es-CR');
  if (!normalized) return '';

  return normalized
    .split(' ')
    .map((word) => {
      if (!word) return '';
      return word.charAt(0).toLocaleUpperCase('es-CR') + word.slice(1);
    })
    .join(' ');
}

export function createCostaRicaRegistryClient({
  fetchImpl = globalThis.fetch,
  apiBaseUrl = DEFAULT_HACIENDA_PUBLIC_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  return {
    async lookupByCedula(rawCedula) {
      const check = normalizeCostaRicaCedula(rawCedula);
      if (!check.valid) {
        return {
          valid: false,
          found: false,
          cedula: check.cedula,
          full_name: null,
          id_type: null,
          status: 'invalid_format',
          reason: check.reason,
        };
      }

      if (typeof fetchImpl !== 'function') {
        return {
          valid: true,
          found: false,
          cedula: check.cedula,
          full_name: null,
          id_type: check.id_type,
          status: 'unavailable',
          reason: 'Cliente HTTP fetch no disponible en este entorno.',
        };
      }

      const cedulaLimpia = check.cedula;
      const url = `${apiBaseUrl}?identificacion=${encodeURIComponent(cedulaLimpia)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchImpl(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });

        if (response.status === 404) {
          return {
            valid: true,
            found: false,
            cedula: cedulaLimpia,
            full_name: null,
            id_type: check.id_type,
            status: 'not_found',
          };
        }

        if (!response.ok) {
          return {
            valid: true,
            found: false,
            cedula: cedulaLimpia,
            full_name: null,
            id_type: check.id_type,
            status: 'unavailable',
          };
        }

        const data = await response.json();
        const formattedName = toSpanishTitleCase(data?.nombre || '');
        if (!formattedName) {
          return {
            valid: true,
            found: false,
            cedula: cedulaLimpia,
            full_name: null,
            id_type: check.id_type,
            status: 'not_found',
          };
        }

        return {
          valid: true,
          found: true,
          cedula: cedulaLimpia,
          full_name: formattedName,
          id_type: check.id_type,
          status: String(data?.situacion?.estado || 'verificado').toLocaleLowerCase('es-CR'),
        };
      } catch {
        return {
          valid: true,
          found: false,
          cedula: cedulaLimpia,
          full_name: null,
          id_type: check.id_type,
          status: 'unavailable',
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const costaRicaRegistryClient = createCostaRicaRegistryClient();
export default costaRicaRegistryClient;
