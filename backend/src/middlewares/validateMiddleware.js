import { AppError } from './errorHandler.js';

/**
 * Ejecuta un esquema Zod y lanza AppError 400 estructurado si falla.
 */
export function parseSchema(schema, payload, errorCode = 'VALIDATION_ERROR') {
  const result = schema.safeParse(payload);
  if (result.success) return result.data;

  const issues = result.error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));

  throw new AppError(
    issues[0]?.message || 'Datos de entrada inválidos.',
    400,
    errorCode,
    issues
  );
}

/**
 * Valida y convierte identificadores numéricos de ruta.
 */
export function parsePositiveId(rawId, label = 'recurso') {
  const parsed = Number.parseInt(String(rawId ?? ''), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || String(parsed) !== String(rawId).trim()) {
    throw new AppError(`Identificador de ${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

/**
 * Middleware de validación declarativa con esquemas Zod.
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    try {
      const target =
        source === 'body' && (req.body === undefined || req.body === null) ? {} : req[source];
      const parsed = schema.parse(target);
      req[source] = parsed;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
