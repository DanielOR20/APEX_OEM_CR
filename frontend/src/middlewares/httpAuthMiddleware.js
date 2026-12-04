import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';

export const STORAGE_TOKEN_KEY = 'apex_oem_cr_token';
export const STORAGE_USER_KEY = 'apex_oem_cr_user';
export const CANONICAL_TOKEN_KEY = 'apex_token';
export const CANONICAL_USER_KEY = 'apex_user';

const SENSITIVE_FIELD_KEYS = new Set(['password', 'confirmPassword', 'currentPassword', 'cvv', 'pin']);

export function sanitizeOutboundPayload(value, keyName = '') {
  if (value === null || value === undefined) return value;
  if (typeof FormData !== 'undefined' && value instanceof FormData) return value;
  if (SENSITIVE_FIELD_KEYS.has(keyName)) return value;

  if (typeof value === 'string') {
    return value
      .replace(/<\s*script[^>]*>.*?<\s*\/\s*script\s*>/gis, '')
      .replace(/javascript\s*:/gi, '');
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeOutboundPayload(item));
  }

  if (typeof value === 'object' && value.constructor === Object) {
    const cleanObj = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      cleanObj[k] = sanitizeOutboundPayload(v, k);
    }
    return cleanObj;
  }

  return value;
}

export function extractApiError(error) {
  const responseData = error?.response?.data;
  const apiErr = responseData?.error;

  return {
    status: error?.response?.status || 0,
    code: apiErr?.code || 'NETWORK_ERROR',
    message:
      apiErr?.message ||
      responseData?.message ||
      (error?.code === 'ECONNABORTED'
        ? 'Tiempo de espera agotado al conectar con el servidor.'
        : 'No se pudo completar la comunicación con el servidor APEX OEM CR.'),
    details: apiErr?.details || null,
  };
}

export function readStoredAuthToken() {
  try {
    return (
      localStorage.getItem(STORAGE_TOKEN_KEY) ||
      localStorage.getItem(CANONICAL_TOKEN_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function attachHttpAuthMiddleware(axiosInstance) {
  axiosInstance.interceptors.request.use(
    (config) => {
      const token = readStoredAuthToken();
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
      if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
        if (config.headers) {
          delete config.headers['Content-Type'];
          delete config.headers['content-type'];
        }
      } else if (config.data) {
        config.data = sanitizeOutboundPayload(config.data);
      }
      if (config.params && typeof config.params === 'object') {
        config.params = sanitizeOutboundPayload(config.params);
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error?.response?.status;
      const requestUrl = String(error?.config?.url || '');
      const isLoginAttempt = requestUrl.includes('/auth/login');
      const isLogoutAttempt = requestUrl.includes('/auth/logout');

      if (status === 401 && !isLoginAttempt && !isLogoutAttempt) {
        const hadToken = Boolean(readStoredAuthToken());
        syncSessionStorageAliases(null, null);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('apex:auth-expired'));
          if (hadToken && !window.location.pathname.startsWith('/login')) {
            window.location.assign('/login?expired=1');
          }
        }
      } else if (status === 403 && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('apex:access-forbidden', {
            detail: { url: requestUrl, error: extractApiError(error) },
          })
        );
      }

      error.apiError = extractApiError(error);
      return Promise.reject(error);
    }
  );

  return axiosInstance;
}
