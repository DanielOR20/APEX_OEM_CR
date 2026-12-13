import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const EXEMPT_WEBHOOK_PREFIXES = [
  '/api/v1/webhooks',
  '/api/v1/n8n',
  '/api/v1/integrations/whatsapp/webhook',
];

function stripQueryString(rawUrl) {
  return String(rawUrl || '').split('?')[0].toLowerCase();
}

function isExemptWebhookRequest(req) {
  const path = stripQueryString(req.originalUrl || req.url || req.path);
  return EXEMPT_WEBHOOK_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function resolveAllowedOrigins() {
  const dynamicSources = [
    process.env.CORS_ALLOWED_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.CORS_ORIGINS,
  ]
    .filter(Boolean)
    .flatMap((raw) => String(raw).split(','))
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const staticOrigins = (env.corsOrigins || [])
    .map((item) => String(item).trim().toLowerCase())
    .filter(Boolean);

  return [...new Set([...staticOrigins, ...dynamicSources])];
}

function isOriginAllowed(candidateOrigin, allowedOrigins) {
  if (!candidateOrigin || candidateOrigin === 'null') {
    return false;
  }
  const normalized = String(candidateOrigin).trim().toLowerCase();
  if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
    return true;
  }
  return allowedOrigins.some((pattern) => {
    if (!pattern.includes('*')) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+');
    return new RegExp(`^${escaped}$`, 'i').test(normalized);
  });
}

function extractRefererOrigin(refererHeader) {
  try {
    return new URL(String(refererHeader)).origin;
  } catch {
    return null;
  }
}

function hasAccessTokenCookie(req) {
  const rawCookie = req.headers?.cookie || '';
  return /(?:^|;\s*)apex_access_token=/.test(rawCookie);
}

function hasCustomCsrfOrBearerHeader(req) {
  const xRequestedWith = String(req.get('x-requested-with') || '').trim().toLowerCase();
  if (xRequestedWith === 'xmlhttprequest') {
    return true;
  }
  const authorization = String(req.get('authorization') || '').trim();
  return /^bearer\s+.+/i.test(authorization);
}

function failCsrf(next, detail) {
  return next(new AppError(`CSRF validation failed: ${detail}`, 403, 'CSRF_VALIDATION_FAILED'));
}

/**
 * Middleware de protección CSRF por doble capa:
 * 1) Valida Origin (o Referer) contra los orígenes CORS autorizados.
 * 2) Exige X-Requested-With: XMLHttpRequest (o Authorization Bearer) cuando
 *    exista autenticación vía cookie apex_access_token.
 */
export function csrfProtectionMiddleware(req, _res, next) {
  const method = String(req.method || 'GET').toUpperCase();
  if (!MUTATING_METHODS.has(method)) {
    return next();
  }

  if (isExemptWebhookRequest(req)) {
    return next();
  }

  const allowedOrigins = resolveAllowedOrigins();
  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');
  const currentEnv = process.env.NODE_ENV || env.nodeEnv;

  if (originHeader !== undefined) {
    if (!isOriginAllowed(originHeader, allowedOrigins)) {
      return failCsrf(next, 'origen no permitido');
    }
  } else if (refererHeader) {
    const refererOrigin = extractRefererOrigin(refererHeader);
    if (!isOriginAllowed(refererOrigin, allowedOrigins)) {
      return failCsrf(next, 'referer no permitido');
    }
  } else if (currentEnv !== 'test') {
    return failCsrf(next, 'encabezado Origin o Referer requerido');
  }

  if (hasAccessTokenCookie(req) && !hasCustomCsrfOrBearerHeader(req)) {
    return failCsrf(next, 'encabezado X-Requested-With: XMLHttpRequest requerido para sesión por cookie');
  }

  return next();
}

export default csrfProtectionMiddleware;
