import {
  sanitizePayloadRecursively,
  sanitizeStringValue,
} from './sanitizeMiddleware.js';

/**
 * Sanitizador modular de peticiones entrantes para webhooks, formularios y API.
 * Limpia XSS, secuencias nulas, URIs peligrosas y protege campos de contraseñas/hashes.
 */
export function requestSanitizer(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizePayloadRecursively(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    for (const [k, v] of Object.entries(req.params)) {
      if (typeof v === 'string') {
        req.params[k] = sanitizeStringValue(v);
      }
    }
  }

  if (req.query && typeof req.query === 'object') {
    const cleanedQuery = sanitizePayloadRecursively(req.query);
    try {
      Object.defineProperty(req, 'query', {
        value: cleanedQuery,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } catch {
      for (const key of Object.keys(req.query)) {
        req.query[key] = cleanedQuery[key];
      }
    }
  }

  return next();
}

export { sanitizePayloadRecursively, sanitizeStringValue };
export default requestSanitizer;
