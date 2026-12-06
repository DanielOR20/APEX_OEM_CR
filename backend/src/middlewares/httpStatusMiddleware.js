export const HTTP_STATUS_CATALOG = Object.freeze({
  301: {
    status: 301,
    category: '3xx',
    code: 'MOVED_PERMANENTLY',
    title: 'Recurso Movido Permanentemente',
    detail: 'La ruta solicitada fue migrada permanentemente a su endpoint canónico.',
    suggestion: 'Actualiza tu marcador o integración al nuevo destino indicado en Location.',
  },
  302: {
    status: 302,
    category: '3xx',
    code: 'FOUND_REDIRECT',
    title: 'Redirección Temporal Encontrada',
    detail: 'El recurso solicitado se encuentra disponible en la ruta canónica especificada.',
    suggestion: 'Sigue la cabecera Location para acceder al recurso actualizado.',
  },
  307: {
    status: 307,
    category: '3xx',
    code: 'TEMPORARY_REDIRECT',
    title: 'Redirección Temporal Estricta',
    detail: 'La solicitud se redirige temporalmente manteniendo el mismo método HTTP.',
    suggestion: 'Reenvía la petición al destino temporal conservando el método original.',
  },
  308: {
    status: 308,
    category: '3xx',
    code: 'PERMANENT_REDIRECT',
    title: 'Redirección Permanente Conservando Método',
    detail: 'La operación fue reubicada permanentemente conservando el método y cuerpo HTTP.',
    suggestion: 'Dirige futuras solicitudes POST/PATCH directamente a la ruta destino.',
  },
  400: {
    status: 400,
    category: '4xx',
    code: 'VALIDATION_ERROR',
    title: 'Solicitud Inválida',
    detail: 'Uno o más parámetros o campos enviados no cumplen el formato requerido.',
    suggestion: 'Verifica los datos ingresados y vuelve a enviar la solicitud.',
  },
  401: {
    status: 401,
    category: '4xx',
    code: 'UNAUTHORIZED',
    title: 'Autenticación Requerida',
    detail: 'Tu sesión expiró, fue revocada o no proporcionaste un token Bearer válido.',
    suggestion: 'Inicia sesión nuevamente para continuar operando con seguridad.',
  },
  403: {
    status: 403,
    category: '4xx',
    code: 'FORBIDDEN',
    title: 'Acceso Restringido',
    detail: 'No tienes permisos suficientes para acceder a este recurso o acción.',
    suggestion: 'Utiliza una cuenta autorizada para este portal o contacta a Administración.',
  },
  404: {
    status: 404,
    category: '4xx',
    code: 'ROUTE_NOT_FOUND',
    title: 'Recurso No Encontrado',
    detail: 'El recurso, pieza o ruta solicitada no existe en APEX OEM CR.',
    suggestion: 'Comprueba la URL o regresa al catálogo principal.',
  },
  409: {
    status: 409,
    category: '4xx',
    code: 'CONFLICT',
    title: 'Conflicto de Estado o Stock',
    detail: 'La operación entra en conflicto con el estado actual (stock, idempotencia o unicidad).',
    suggestion: 'Actualiza la disponibilidad actual o revisa registros existentes.',
  },
  422: {
    status: 422,
    category: '4xx',
    code: 'UNPROCESSABLE_ENTITY',
    title: 'Entidad No Procesable',
    detail: 'La estructura de la solicitud es correcta, pero incumple reglas de negocio o validación de dominio.',
    suggestion: 'Ajusta el contenido según las reglas de negocio mostradas.',
  },
  429: {
    status: 429,
    category: '4xx',
    code: 'RATE_LIMIT_EXCEEDED',
    title: 'Demasiadas Solicitudes',
    detail: 'Se alcanzó temporalmente el límite de seguridad de solicitudes por minuto.',
    suggestion: 'Espera unos segundos antes de intentar nuevamente.',
  },
  500: {
    status: 500,
    category: '5xx',
    code: 'INTERNAL_ERROR',
    title: 'Error Interno del Servidor',
    detail: 'Ocurrió una incidencia inesperada al procesar tu operación.',
    suggestion: 'Intenta nuevamente en unos instantes o reporta el código de referencia.',
  },
  502: {
    status: 502,
    category: '5xx',
    code: 'BAD_GATEWAY',
    title: 'Pasarela o Servicio Externo No Disponible',
    detail: 'Un proveedor o API externa (BCCR, NHTSA, PayPal o catálogo externo) respondió con error.',
    suggestion: 'Reintenta en unos segundos; los datos locales permanecen disponibles.',
  },
  503: {
    status: 503,
    category: '5xx',
    code: 'SERVICE_UNAVAILABLE',
    title: 'Servicio Temporalmente No Disponible',
    detail: 'La base de datos o servicio solicitado se encuentra en mantenimiento o saturado.',
    suggestion: 'Espera un momento y vuelve a cargar la página.',
  },
  504: {
    status: 504,
    category: '5xx',
    code: 'GATEWAY_TIMEOUT',
    title: 'Tiempo de Espera Excedido en Integración',
    detail: 'El servicio externo excedió el tiempo máximo de respuesta permitido (6s).',
    suggestion: 'Reintenta la operación o usa la consulta directa al catálogo local.',
  },
});

export function getHttpStatusDescriptor(statusCode = 500) {
  const codeNum = Number(statusCode) || 500;
  if (HTTP_STATUS_CATALOG[codeNum]) {
    return HTTP_STATUS_CATALOG[codeNum];
  }
  const category = codeNum >= 500 ? '5xx' : codeNum >= 400 ? '4xx' : codeNum >= 300 ? '3xx' : '2xx';
  if (category === '5xx') return { ...HTTP_STATUS_CATALOG[500], status: codeNum, category };
  if (category === '3xx') return { ...HTTP_STATUS_CATALOG[302], status: codeNum, category };
  return { ...HTTP_STATUS_CATALOG[400], status: codeNum, category };
}

export function buildRfc7807Payload({
  statusCode = 500,
  code = null,
  message = null,
  details = null,
  path = '',
  stack = null,
} = {}) {
  const descriptor = getHttpStatusDescriptor(statusCode);
  const resolvedCode = code || descriptor.code;
  const resolvedDetail = message || descriptor.detail;
  const timestamp = new Date().toISOString();

  return {
    success: false,
    status: descriptor.status,
    category: descriptor.category,
    type: `https://apex-oem-cr.local/http-status/${descriptor.status}`,
    code: resolvedCode,
    title: descriptor.title,
    detail: resolvedDetail,
    suggestion: descriptor.suggestion,
    instance: path || undefined,
    path: path || undefined,
    timestamp,
    error: {
      status: descriptor.status,
      category: descriptor.category,
      code: resolvedCode,
      title: descriptor.title,
      message: resolvedDetail,
      detail: resolvedDetail,
      suggestion: descriptor.suggestion,
      ...(details ? { details } : {}),
      ...(stack ? { stack } : {}),
    },
  };
}

export function sendHttpRedirect(
  res,
  { statusCode = 301, location = '/api/v1/catalog/parts', reason = null, req = null } = {}
) {
  const safeStatus = [301, 302, 307, 308].includes(Number(statusCode)) ? Number(statusCode) : 302;
  const descriptor = getHttpStatusDescriptor(safeStatus);
  res.setHeader('Location', location);
  res.setHeader('X-Apex-Redirect-Category', '3xx');
  return res.status(safeStatus).json({
    success: true,
    status: safeStatus,
    category: '3xx',
    code: descriptor.code,
    title: descriptor.title,
    detail: reason || descriptor.detail,
    suggestion: descriptor.suggestion,
    location,
    method_preserved: safeStatus === 307 || safeStatus === 308,
    path: req?.originalUrl || undefined,
    timestamp: new Date().toISOString(),
  });
}

export default {
  HTTP_STATUS_CATALOG,
  getHttpStatusDescriptor,
  buildRfc7807Payload,
  sendHttpRedirect,
};
