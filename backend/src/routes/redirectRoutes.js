import { Router } from 'express';
import { API_PREFIX } from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import {
  getHttpStatusDescriptor,
  sendHttpRedirect,
} from '../middlewares/httpStatusMiddleware.js';

const router = Router();

// Redirecciones HTTP 3xx canónicas
router.get('/legacy/catalogo', (req, res) => {
  return sendHttpRedirect(res, {
    statusCode: 301,
    location: `${API_PREFIX}/catalog/parts`,
    reason: 'El catálogo legado fue migrado permanentemente al catálogo OEM unificado.',
    req,
  });
});

router.get('/legacy/piezas/:oemCode', (req, res) => {
  const oemCode = encodeURIComponent(String(req.params.oemCode || '').trim());
  return sendHttpRedirect(res, {
    statusCode: 302,
    location: `${API_PREFIX}/catalog/parts?oem_code=${oemCode}`,
    reason: 'Redirección temporal hacia la búsqueda canónica por código OEM.',
    req,
  });
});

router.post('/legacy/checkout', (req, res) => {
  return sendHttpRedirect(res, {
    statusCode: 308,
    location: `${API_PREFIX}/payments/process`,
    reason: 'El endpoint legado de checkout fue movido permanentemente conservando POST.',
    req,
  });
});

// Diagnóstico controlado de estados HTTP 3xx / 4xx / 5xx bajo formato RFC 7807
router.get('/system/http-status/:code', (req, res, next) => {
  const parsedCode = Number.parseInt(String(req.params.code || ''), 10);
  const allowedDiagnostics = new Set([301, 302, 307, 308, 400, 401, 403, 404, 409, 422, 429, 500, 502, 503, 504]);

  if (!allowedDiagnostics.has(parsedCode)) {
    return next(
      new AppError(
        `Código de diagnóstico HTTP "${req.params.code}" no soportado.`,
        400,
        'UNSUPPORTED_HTTP_STATUS_CODE'
      )
    );
  }

  if (parsedCode >= 300 && parsedCode < 400) {
    return sendHttpRedirect(res, {
      statusCode: parsedCode,
      location: `${API_PREFIX}/catalog/parts`,
      reason: `Respuesta de redirección controlada HTTP ${parsedCode}.`,
      req,
    });
  }

  const descriptor = getHttpStatusDescriptor(parsedCode);
  return next(new AppError(descriptor.detail, parsedCode, descriptor.code));
});

export default router;
