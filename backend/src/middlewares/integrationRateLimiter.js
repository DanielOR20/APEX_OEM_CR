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
  integrationRateLimiter,
  webhookRateLimiter,
};
