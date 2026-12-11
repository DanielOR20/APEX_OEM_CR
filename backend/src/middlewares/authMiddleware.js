import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';
import { User } from '../models/index.js';
import { AppError } from './errorHandler.js';
import { userRepository } from '../repositories/userRepository.js';

export const AUTH_COOKIE_NAME = 'apex_access_token';

/**
 * Extrae el token JWT desde cookie httpOnly (`req.cookies` o cabecera `Cookie`)
 * manteniendo respaldo completo con `Authorization: Bearer <token>`.
 */
export function extractAuthToken(req) {
  const authHeader = req?.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  if (req?.cookies && typeof req.cookies[AUTH_COOKIE_NAME] === 'string') {
    return req.cookies[AUTH_COOKIE_NAME].trim();
  }

  const rawCookieHeader = req?.headers?.cookie;
  if (typeof rawCookieHeader === 'string' && rawCookieHeader.length > 0) {
    const parts = rawCookieHeader.split(';');
    for (const part of parts) {
      const eqIdx = part.indexOf('=');
      if (eqIdx === -1) continue;
      const key = part.slice(0, eqIdx).trim();
      if (key === AUTH_COOKIE_NAME) {
        const val = part.slice(eqIdx + 1).trim();
        try {
          return decodeURIComponent(val);
        } catch {
          return val;
        }
      }
    }
  }

  return '';
}

/**
 * Crea el middleware de autenticación JWT (cookie httpOnly o Bearer) con verificación
 * de revocación (RevokedToken) y validación en tiempo real en MySQL (User.findByPk).
 */
export function createAuthenticateJWT({
  checkTokenRevoked = (jti) => userRepository.isTokenRevoked(jti),
  findUserById,
} = {}) {
  const hasCustomUserFinder = typeof findUserById === 'function';
  const lookupUser = hasCustomUserFinder
    ? findUserById
    : (userId) =>
        User.findByPk(userId, {
          attributes: ['id', 'email', 'role', 'status'],
        });

  return function authenticateJWT(req, _res, next) {
    const token = extractAuthToken(req);
    if (!token) {
      return next(
        new AppError(
          'Acceso no autorizado: se requiere cookie httpOnly o cabecera Authorization Bearer con token JWT.',
          401,
          'UNAUTHORIZED'
        )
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

    const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
    const isTestWithMockedFinder = Boolean(User?.findByPk?.mock);
    const shouldVerifyLiveUser =
      activeNodeEnv !== 'test' ||
      hasCustomUserFinder ||
      isTestWithMockedFinder ||
      process.env.ENFORCE_JWT_DB_CHECK === 'true';

    if (!decoded.jti && !shouldVerifyLiveUser) {
      return next();
    }

    (async () => {
      if (decoded.jti) {
        const revoked = await checkTokenRevoked(decoded.jti);
        if (revoked) {
          return next(
            new AppError(
              'La sesión fue cerrada o el token fue revocado. Inicia sesión nuevamente.',
              401,
              'TOKEN_REVOKED'
            )
          );
        }
      }

      if (shouldVerifyLiveUser) {
        const dbUser = await lookupUser(decoded.id);
        if (!dbUser) {
          return next(
            new AppError(
              'El usuario asociado al token no existe o fue eliminado.',
              401,
              'USER_NOT_FOUND'
            )
          );
        }
        if (dbUser.status !== USER_STATUSES.ACTIVO) {
          return next(
            new AppError(
              'Tu cuenta ya no se encuentra activa. Contacta a soporte o inicia sesión nuevamente.',
              403,
              'ACCOUNT_INACTIVE'
            )
          );
        }
        req.user = {
          id: dbUser.id ?? decoded.id,
          email: dbUser.email ?? decoded.email,
          role: dbUser.role,
          status: dbUser.status,
          jti: decoded.jti ?? null,
          exp: decoded.exp ?? null,
        };
      }

      return next();
    })().catch((error) => next(error));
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
