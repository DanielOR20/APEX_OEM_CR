import { sanitizeStringValue } from './sanitizeMiddleware.js';

const PROTECTED_SECRET_FIELDS = new Set([
  'password',
  'new_password',
  'current_password',
  'password_hash',
  'code_hash',
]);

// Campos de confianza/lealtad calculados EXCLUSIVAMENTE en el servidor (nunca aceptados del cliente)
export const PROTECTED_SERVER_TRUST_FIELDS = new Set([
  'is_trusted_customer',
  'completed_orders_count',
  'free_vouchers_available',
  'free_vouchers_redeemed',
  'oil_change_count',
  'total_services_count',
  'phone_verified',
]);

const LONG_CONTENT_FIELDS = new Set(['content', 'description', 'exact_address', 'credential']);

export function sanitizeValueWithLimits(value, currentKey = '', depth = 0) {
  if (depth > 8) return undefined;

  const lowerKey = String(currentKey || '').toLowerCase();
  if (PROTECTED_SECRET_FIELDS.has(lowerKey)) {
    return typeof value === 'string' ? value.slice(0, 512) : value;
  }

  if (typeof value === 'string') {
    const cleaned = sanitizeStringValue(value);
    const maxLen = LONG_CONTENT_FIELDS.has(lowerKey) ? 12000 : 2000;
    return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 250).map((item) => sanitizeValueWithLimits(item, currentKey, depth + 1));
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype' ||
        key.startsWith('$')
      ) {
        continue;
      }
      cleaned[key] = sanitizeValueWithLimits(val, key, depth + 1);
    }
    return cleaned;
  }

  return value;
}

/**
 * Elimina cualquier bandera privilegiada calculada por el servidor en req.body.
 */
export function stripPrivilegedAccountFields(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const copy = { ...payload };
  for (const field of PROTECTED_SERVER_TRUST_FIELDS) {
    delete copy[field];
  }
  return copy;
}

export function guardServerComputedFieldsMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    for (const field of PROTECTED_SERVER_TRUST_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        delete req.body[field];
      }
    }
  }
  return next();
}

/**
 * Sanitizador modular OWASP para req.body, req.query y req.params (XSS, inyección NoSQL/SQL y DoS de longitud).
 */
export function requestSanitizer(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValueWithLimits(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    for (const [k, v] of Object.entries(req.params)) {
      if (typeof v === 'string') {
        req.params[k] = sanitizeStringValue(v).slice(0, 300);
      }
    }
  }

  if (req.query && typeof req.query === 'object') {
    const cleanedQuery = sanitizeValueWithLimits(req.query);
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

export { sanitizeStringValue };
export default requestSanitizer;
