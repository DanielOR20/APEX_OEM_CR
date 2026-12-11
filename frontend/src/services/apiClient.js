import axios from 'axios';
import {
  attachHttpAuthMiddleware,
  CANONICAL_TOKEN_KEY,
  CANONICAL_USER_KEY,
  extractApiError,
  STORAGE_TOKEN_KEY,
  STORAGE_USER_KEY,
} from '../middlewares/httpAuthMiddleware.js';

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

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

attachHttpAuthMiddleware(apiClient);

export const httpClient = apiClient;
export {
  STORAGE_TOKEN_KEY,
  STORAGE_USER_KEY,
  CANONICAL_TOKEN_KEY,
  CANONICAL_USER_KEY,
  extractApiError,
};

export default apiClient;
