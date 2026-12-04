import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createLimitError(code, message) {
  return {
    success: false,
    error: {
      code,
      message,
    },
  };
}

/**
 * Límite estricto para endpoints de autenticación rápida (Google / Login / Registro).
 */
export const authEndpointLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createLimitError(
    'AUTH_RATE_LIMIT_EXCEEDED',
    'Demasiados intentos de acceso. Espera 15 minutos antes de intentar nuevamente.'
  ),
});

/**
 * Límite estricto anti-fuerza bruta para solicitudes y verificación de códigos OTP telefónicos.
 */
export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createLimitError(
    'OTP_RATE_LIMIT_EXCEEDED',
    'Has excedido el límite de verificaciones por teléfono. Por seguridad espera 15 minutos.'
  ),
});

/**
 * Límite para endpoints transaccionales de órdenes y pasarelas de pago.
 */
export const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createLimitError(
    'PAYMENT_RATE_LIMIT_EXCEEDED',
    'Demasiadas operaciones de pago en un corto periodo. Intenta nuevamente en unos minutos.'
  ),
});

/**
 * Límite dedicado para endpoints de integraciones externas (YouTube, Gmail, NHTSA, BCCR).
 */
export const integrationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createLimitError(
    'INTEGRATION_RATE_LIMIT',
    'Has excedido el límite de consultas a integraciones externas por minuto. Intenta en unos segundos.'
  ),
});

/**
 * Límite para webhooks entrantes (Meta WhatsApp Cloud API y automatizaciones n8n).
 */
export const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: createLimitError(
    'WEBHOOK_RATE_LIMIT',
    'Límite de eventos webhook excedido temporalmente.'
  ),
});

export default {
  authEndpointLimiter,
  otpRateLimiter,
  paymentLimiter,
  integrationRateLimiter,
  webhookRateLimiter,
};
