import axios from 'axios';
import {
  attachHttpAuthMiddleware,
  CANONICAL_USER_KEY,
  extractApiError,
  STORAGE_USER_KEY,
} from '../middlewares/httpAuthMiddleware.js';

// Token de respaldo efímero únicamente en memoria RAM durante la pestaña activa
// (nunca se escribe en localStorage ni sessionStorage).
let inMemoryAuthToken = null;

export function setInMemoryAuthToken(nextToken) {
  inMemoryAuthToken =
    typeof nextToken === 'string' && nextToken.trim() ? nextToken.trim() : null;
  return inMemoryAuthToken;
}

export function getInMemoryAuthToken() {
  return inMemoryAuthToken;
}

export function clearInMemoryAuthToken() {
  inMemoryAuthToken = null;
}

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

export const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function resolveBackendAssetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  if (clean.startsWith('/uploads/')) return `${API_ORIGIN}${clean}`;
  return clean;
}

const MAX_COLD_START_GET_RETRIES = 2;
const COLD_START_RETRY_DELAY_MS = 3500;
const COLD_START_RETRY_STATUSES = new Set([0, 502, 503, 504]);

function isColdStartGetFailure(error) {
  const config = error?.config;
  if (!config) return false;
  const method = String(config.method || 'get').toLowerCase();
  if (method !== 'get') return false;
  if (error?.code === 'ERR_CANCELED' || config?.signal?.aborted) return false;

  const status = Number(error?.response?.status || 0);
  return (
    COLD_START_RETRY_STATUSES.has(status) ||
    error?.code === 'ECONNABORTED' ||
    !error?.response
  );
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

// Se registra ANTES de attachHttpAuthMiddleware para reintentar GET en frío
// sin disparar eventos globales apex:http-status durante el despertar de Render.
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    if (isColdStartGetFailure(error)) {
      const currentRetries = Number(config._coldStartRetryCount || 0);
      if (currentRetries < MAX_COLD_START_GET_RETRIES) {
        config._coldStartRetryCount = currentRetries + 1;
        await new Promise((resolve) => setTimeout(resolve, COLD_START_RETRY_DELAY_MS));
        return apiClient.request(config);
      }
    }
    return Promise.reject(error);
  }
);

attachHttpAuthMiddleware(apiClient, {
  getToken: getInMemoryAuthToken,
  clearToken: clearInMemoryAuthToken,
});

export const httpClient = apiClient;
export {
  STORAGE_USER_KEY,
  CANONICAL_USER_KEY,
  extractApiError,
};

export default apiClient;
