import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createRateLimitResponse(code, message) {
  return {
    success: false,
    error: {
      code,
      message,
    },
  };
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createRateLimitResponse(
    'RATE_LIMIT_EXCEEDED',
    'Demasiados intentos de autenticación o recuperación. Espera 15 minutos antes de reintentar.'
  ),
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createRateLimitResponse(
    'RATE_LIMIT_EXCEEDED',
    'Has excedido el límite de 200 peticiones por minuto. Intenta nuevamente en breve.'
  ),
});
