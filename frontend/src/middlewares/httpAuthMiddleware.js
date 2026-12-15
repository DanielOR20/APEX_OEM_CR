import { syncSessionStorageAliases } from '../migrations/storageMigrationRunner.js';

export const STORAGE_USER_KEY = 'apex_oem_cr_user';
export const CANONICAL_USER_KEY = 'apex_user';

const SENSITIVE_FIELD_KEYS = new Set(['password', 'confirmPassword', 'currentPassword', 'cvv', 'pin']);

const CLIENT_STATUS_FALLBACKS = {
  301: {
    category: '3xx',
    title: 'Recurso Movido Permanentemente',
    suggestion: 'Redirigiendo al recurso canónico actualizado.',
  },
  302: {
    category: '3xx',
    title: 'Redirección Temporal Encontrada',
    suggestion: 'Sigue el destino actualizado para consultar esta pieza.',
  },
  308: {
    category: '3xx',
    title: 'Redirección Permanente de Operación',
    suggestion: 'Operación redirigida conservando los datos de envío.',
  },
  400: {
    category: '4xx',
    title: 'Solicitud Inválida',
    suggestion: 'Revisa los campos obligatorios antes de continuar.',
  },
  401: {
    category: '4xx',
    title: 'Sesión Expirada o No Autenticada',
    suggestion: 'Inicia sesión nuevamente para continuar.',
  },
  403: {
    category: '4xx',
    title: 'Acceso Restringido',
    suggestion: 'No cuentas con permisos para esta operación.',
  },
  404: {
    category: '4xx',
    title: 'Recurso No Encontrado',
    suggestion: 'Verifica la ruta o busca nuevamente en el catálogo.',
  },
  409: {
    category: '4xx',
    title: 'Conflicto de Estado o Stock',
    suggestion: 'Actualiza los datos de stock o estado de la orden.',
  },
  422: {
    category: '4xx',
    title: 'Validación de Regla de Negocio',
    suggestion: 'Ajusta el valor según las reglas técnicas mostradas.',
  },
  429: {
    category: '4xx',
    title: 'Límite Temporal Alcanzado',
    suggestion: 'Espera unos segundos antes de volver a intentar.',
  },
  500: {
    category: '5xx',
    title: 'Error Interno del Servidor',
    suggestion: 'Intenta de nuevo en unos instantes.',
  },
  502: {
    category: '5xx',
    title: 'Servicio Externo No Disponible',
    suggestion: 'La pasarela o API externa presentó un fallo temporal.',
  },
  503: {
    category: '5xx',
    title: 'Servicio en Mantenimiento',
    suggestion: 'Reintenta en unos segundos.',
  },
  504: {
    category: '5xx',
    title: 'Tiempo de Espera Excedido',
    suggestion: 'El conector externo superó el límite de respuesta.',
  },
};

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
  const response = error?.response;
  const responseData = response?.data || {};
  const apiErr = responseData?.error || {};
  const status = Number(response?.status || responseData?.status || apiErr?.status || 0);
  const fallback = CLIENT_STATUS_FALLBACKS[status] || {
    category: status >= 500 ? '5xx' : status >= 400 ? '4xx' : status >= 300 ? '3xx' : 'network',
    title: 'Error de Comunicación',
    suggestion: 'Verifica tu conexión e intenta nuevamente.',
  };

  const resolvedDetail =
    apiErr?.message ||
    responseData?.detail ||
    apiErr?.detail ||
    responseData?.message ||
    (error?.code === 'ECONNABORTED'
      ? 'Tiempo de espera agotado al conectar con el servidor.'
      : 'No se pudo completar la comunicación con el servidor APEX OEM CR.');

  return {
    status,
    category: responseData?.category || apiErr?.category || fallback.category,
    code: responseData?.code || apiErr?.code || 'NETWORK_ERROR',
    title: responseData?.title || apiErr?.title || fallback.title,
    detail: resolvedDetail,
    message: resolvedDetail,
    suggestion: responseData?.suggestion || apiErr?.suggestion || fallback.suggestion,
    details: apiErr?.details || responseData?.details || null,
    location: response?.headers?.location || responseData?.location || null,
  };
}

function hasStoredUserMetadata() {
  try {
    return Boolean(
      localStorage.getItem(STORAGE_USER_KEY) || localStorage.getItem(CANONICAL_USER_KEY)
    );
  } catch {
    return false;
  }
}

export function attachHttpAuthMiddleware(axiosInstance, tokenStore = {}) {
  axiosInstance.interceptors.request.use(
    (config) => {
      config.headers = config.headers || {};
      config.headers['X-Requested-With'] = 'XMLHttpRequest';
      const token = typeof tokenStore.getToken === 'function' ? tokenStore.getToken() : null;
      if (token) {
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
    (response) => {
      if (
        response?.status >= 300 &&
        response?.status < 400 &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(
          new CustomEvent('apex:http-status', {
            detail: {
              status: response.status,
              category: '3xx',
              code: response.data?.code || 'HTTP_REDIRECT',
              title: response.data?.title || 'Redirección Canónica',
              detail: response.data?.detail || 'Recurso reubicado hacia ruta canónica.',
              suggestion: response.data?.suggestion || '',
              location: response.headers?.location || response.data?.location || '',
              url: String(response?.config?.url || ''),
            },
          })
        );
      }
      return response;
    },
    (error) => {
      const status = error?.response?.status || 0;
      const requestUrl = String(error?.config?.url || '');
      const isLoginAttempt = requestUrl.includes('/auth/login');
      const isLogoutAttempt = requestUrl.includes('/auth/logout');
      const isSilentAuthCheck = Boolean(error?.config?._silentAuthCheck);
      const parsedError = extractApiError(error);

      const isGuestPublic401 =
        status === 401 && !isLoginAttempt && !isLogoutAttempt && !hasStoredUserMetadata() && !(typeof tokenStore.getToken === 'function' && tokenStore.getToken());

      if (status === 401 && !isLoginAttempt && !isLogoutAttempt) {
        const hadSession = Boolean(
          (typeof tokenStore.getToken === 'function' && tokenStore.getToken()) ||
            hasStoredUserMetadata()
        );
        if (typeof tokenStore.clearToken === 'function') {
          tokenStore.clearToken();
        }
        syncSessionStorageAliases(null, null);
        if (!isSilentAuthCheck && hadSession && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('apex:auth-expired'));
          if (!window.location.pathname.startsWith('/login')) {
            window.location.assign('/login?expired=1');
          }
        }
      } else if (status === 403 && !isSilentAuthCheck && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('apex:access-forbidden', {
            detail: { url: requestUrl, error: parsedError },
          })
        );
      }

      if (
        typeof window !== 'undefined' &&
        !isSilentAuthCheck &&
        !isGuestPublic401 &&
        (status >= 300 || status === 0)
      ) {
        window.dispatchEvent(
          new CustomEvent('apex:http-status', {
            detail: {
              ...parsedError,
              url: requestUrl,
            },
          })
        );
      }

      error.apiError = parsedError;
      return Promise.reject(error);
    }
  );

  return axiosInstance;
}
