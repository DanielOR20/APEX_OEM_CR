import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { AppError } from './errorHandler.js';
import { userRepository } from '../repositories/userRepository.js';

/**
 * Crea el middleware de autenticación JWT Bearer con verificación de revocación (RevokedToken).
 */
export function createAuthenticateJWT({
  checkTokenRevoked = (jti) => userRepository.isTokenRevoked(jti),
} = {}) {
  return function authenticateJWT(req, _res, next) {
    const authHeader = req.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(
        new AppError(
          'Acceso no autorizado: se requiere cabecera Authorization Bearer con token JWT.',
          401,
          'UNAUTHORIZED'
        )
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(
        new AppError('Acceso no autorizado: el token de autenticación está vacío.', 401, 'UNAUTHORIZED')
      );
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwt.secret);
    } catch (error) {
      const message =
        error.name === 'TokenExpiredError'
          ? 'El token de sesión ha expirado. Inicia sesión nuevamente.'
          : 'Token de autenticación inválido o firma corrupta.';
      return next(new AppError(message, 401, 'INVALID_TOKEN'));
    }

    if (!decoded || decoded.id === undefined || !decoded.role) {
      return next(
        new AppError('Token de autenticación malformado o incompleto.', 401, 'INVALID_TOKEN')
      );
    }

    if (
      decoded.status === USER_STATUSES.SUSPENDIDO ||
      decoded.status === USER_STATUSES.ANONIMIZADO
    ) {
      return next(
        new AppError(
          'Tu sesión ya no es válida porque la cuenta está suspendida o anonimizada.',
          401,
          'ACCOUNT_INACTIVE'
        )
      );
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      status: decoded.status,
      jti: decoded.jti ?? null,
      exp: decoded.exp ?? null,
    };

    if (!decoded.jti) {
      return next();
    }

    Promise.resolve(checkTokenRevoked(decoded.jti))
      .then((revoked) => {
        if (revoked) {
          return next(
            new AppError(
              'La sesión fue cerrada o el token fue revocado. Inicia sesión nuevamente.',
              401,
              'TOKEN_REVOKED'
            )
          );
        }
        return next();
      })
      .catch((error) => next(error));
  };
}

export const authenticateJWT = createAuthenticateJWT();

/**
 * Middleware de autorización basado en roles (RBAC).
 * Devuelve 403 Forbidden cuando el rol autenticado no tiene permiso.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Usuario no autenticado.', 401, 'UNAUTHORIZED'));
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'Acceso denegado por RBAC: no cuentas con los permisos de rol requeridos.',
          403,
          'FORBIDDEN'
        )
      );
    }

    return next();
  };
}

/**
 * Middleware de propiedad o privilegio administrativo.
 * Permite el acceso solo si el recurso pertenece a req.user.id o si req.user.role === 'admin'.
 */
export function requireOwnershipOrAdmin(paramKey = 'id') {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Usuario no autenticado.', 401, 'UNAUTHORIZED'));
    }

    if (req.user.role === USER_ROLES.ADMIN) {
      return next();
    }

    const resourceOwnerId = req.params?.[paramKey];
    if (!resourceOwnerId || String(resourceOwnerId) !== String(req.user.id)) {
      return next(
        new AppError(
          'Acceso denegado: solo el titular del recurso o un administrador puede realizar esta acción.',
          403,
          'FORBIDDEN'
        )
      );
    }

    return next();
  };
}

export const authenticate = authenticateJWT;
export const authorize = authorizeRoles;
