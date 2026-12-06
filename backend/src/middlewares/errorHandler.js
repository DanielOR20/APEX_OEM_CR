import { env } from '../config/env.js';
import { buildRfc7807Payload } from './httpStatusMiddleware.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export function notFoundHandler(req, _res, next) {
  next(
    new AppError(
      `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
      404,
      'ROUTE_NOT_FOUND'
    )
  );
}

function normalizeSequelizeError(err) {
  if (err.name === 'SequelizeUniqueConstraintError') {
    const fields = err.errors?.map((e) => e.path) ?? [];
    return new AppError(
      'Ya existe un registro con los datos únicos proporcionados.',
      409,
      'UNIQUE_CONSTRAINT_VIOLATION',
      fields
    );
  }

  if (err.name === 'SequelizeValidationError') {
    const details = err.errors?.map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return new AppError(
      'Error de validación de datos en el modelo.',
      422,
      'MODEL_VALIDATION_ERROR',
      details
    );
  }

  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return new AppError(
      'Referencia relacional inválida o en uso.',
      400,
      'FOREIGN_KEY_CONSTRAINT_ERROR'
    );
  }

  if (err.name === 'SequelizeConnectionError' || err.name === 'SequelizeConnectionRefusedError') {
    return new AppError(
      'Servicio de base de datos temporalmente no disponible.',
      503,
      'DATABASE_UNAVAILABLE'
    );
  }

  return null;
}

export function errorHandler(err, req, res, _next) {
  let normalized = err;

  if (err?.name === 'ZodError') {
    const issues = (err.issues || err.errors || []).map((issue) => ({
      path: issue.path?.join('.') || '',
      message: issue.message,
    }));
    normalized = new AppError('Datos de entrada inválidos.', 400, 'VALIDATION_ERROR', issues);
  } else if (err?.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'El archivo excede el tamaño máximo permitido.'
        : `Error al procesar archivo adjunto: ${err.message}`;
    normalized = new AppError(message, 400, 'UPLOAD_ERROR');
  } else if (err?.name === 'AbortError' || err?.name === 'TimeoutError' || err?.code === 'ETIMEDOUT') {
    normalized = new AppError(
      'Tiempo de espera agotado comunicándose con servicio externo.',
      504,
      'GATEWAY_TIMEOUT'
    );
  } else if (err?.code === 'ECONNREFUSED' || err?.code === 'ENOTFOUND' || err?.code === 'BAD_GATEWAY') {
    normalized = new AppError(
      err?.message || 'Error de comunicación con servicio externo.',
      502,
      'BAD_GATEWAY'
    );
  } else if (!(err instanceof AppError)) {
    const seqErr = normalizeSequelizeError(err);
    if (seqErr) {
      normalized = seqErr;
    } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      normalized = new AppError('JSON malformado en el cuerpo de la solicitud.', 400, 'INVALID_JSON');
    } else {
      normalized = new AppError(
        env.nodeEnv === 'production'
          ? 'Error interno del servidor.'
          : err?.message || 'Error interno del servidor.',
        err?.statusCode || err?.status || 500,
        err?.code || 'INTERNAL_ERROR'
      );
    }
  }

  const payload = buildRfc7807Payload({
    statusCode: normalized.statusCode,
    code: normalized.code,
    message: normalized.message,
    details: normalized.details,
    path: req?.originalUrl || '',
    stack: env.nodeEnv === 'development' && err?.stack ? err.stack : null,
  });

  if (normalized.statusCode >= 500 && env.nodeEnv !== 'test') {
    console.error(`[ErrorHandler] ${normalized.statusCode} ${normalized.code}: ${err?.message || normalized.message}`);
  }

  res.status(normalized.statusCode).json(payload);
}

export default errorHandler;
