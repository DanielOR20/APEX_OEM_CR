import axios from 'axios';

export const STORAGE_TOKEN_KEY = 'apex_oem_cr_token';
export const STORAGE_USER_KEY = 'apex_oem_cr_user';
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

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

httpClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || '');
    const isLoginAttempt = requestUrl.includes('/auth/login');
    const isLogoutAttempt = requestUrl.includes('/auth/logout');

    if (status === 401 && !isLoginAttempt && !isLogoutAttempt) {
      const hadToken = Boolean(localStorage.getItem(STORAGE_TOKEN_KEY));
      localStorage.removeItem(STORAGE_TOKEN_KEY);
      localStorage.removeItem(STORAGE_USER_KEY);
      window.dispatchEvent(new CustomEvent('apex:auth-expired'));

      if (hadToken && !window.location.pathname.startsWith('/login')) {
        window.location.assign('/login?expired=1');
      }
    }

    error.apiError = extractApiError(error);
    return Promise.reject(error);
  }
);

export default httpClient;
