const PROTECTED_SECRET_FIELDS = new Set([
  'password',
  'new_password',
  'current_password',
  'password_hash',
  'code_hash',
]);

/**
 * Neutraliza cargas útiles peligrosas de XSS almacenado y bytes nulos en cadenas,
 * sin alterar contraseñas ni hashes criptográficos.
 */
export function sanitizeStringValue(raw) {
  if (typeof raw !== 'string') return raw;

  return raw
    .replace(/\0/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?script\b[^>]*>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<\/?iframe\b[^>]*>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/data\s*:\s*text\/html/gi, '')
    .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '');
}

export function sanitizePayloadRecursively(value, currentKey = '') {
  if (PROTECTED_SECRET_FIELDS.has(String(currentKey).toLowerCase())) {
    return value;
  }

  if (typeof value === 'string') {
    return sanitizeStringValue(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayloadRecursively(item));
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      cleaned[key] = sanitizePayloadRecursively(val, key);
    }
    return cleaned;
  }

  return value;
}

/**
 * Middleware global anti-XSS / sanitización de req.body y req.query (compatible con Express 5).
 */
export function sanitizeMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizePayloadRecursively(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizePayloadRecursively(req.query);
    try {
      Object.defineProperty(req, 'query', {
        value: sanitizedQuery,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } catch {
      for (const key of Object.keys(req.query)) {
        req.query[key] = sanitizedQuery[key];
      }
    }
  }

  return next();
}

export default sanitizeMiddleware;
