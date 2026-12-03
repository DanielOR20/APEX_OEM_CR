import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function timingSafeEqualStr(provided, expected) {
  if (!provided || !expected) return false;
  const bufA = Buffer.from(String(provided), 'utf8');
  const bufB = Buffer.from(String(expected), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifica firma HMAC-SHA256 de Meta WhatsApp (X-Hub-Signature-256), secreto n8n
 * o sesión JWT de comprador para el simulador interactivo web.
 */
export function verifyWebhookAuth(req, _res, next) {
  const signature = req.headers?.['x-hub-signature-256'];
  const n8nSecret = req.headers?.['x-n8n-secret'];
  const authHeader = req.headers?.authorization;

  if (signature) {
    const appSecret = env.integrations.whatsapp.appSecret;
    if (!appSecret) {
      return next(
        new AppError(
          'WHATSAPP_APP_SECRET no configurado para validar firmas Meta.',
          503,
          'WEBHOOK_SECRET_NOT_CONFIGURED'
        )
      );
    }

    const rawBody = req.rawBody
      ? req.rawBody
      : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const expectedSig = `sha256=${crypto
      .createHmac('sha256', appSecret)
      .update(rawBody)
      .digest('hex')}`;

    if (!timingSafeEqualStr(signature, expectedSig)) {
      return next(
        new AppError(
          'Firma HMAC X-Hub-Signature-256 inválida.',
          401,
          'INVALID_WHATSAPP_SIGNATURE'
        )
      );
    }
    req.webhookChannel = 'meta_cloud_api';
    return next();
  }

  if (n8nSecret) {
    if (!env.n8n.webhookSecret || !timingSafeEqualStr(n8nSecret, env.n8n.webhookSecret)) {
      return next(
        new AppError(
          'Acceso denegado: cabecera x-n8n-secret inválida.',
          401,
          'INVALID_N8N_SECRET'
        )
      );
    }
    req.webhookChannel = 'n8n_workflow';
    return next();
  }

  if (authHeader && String(authHeader).startsWith('Bearer ')) {
    const token = String(authHeader).slice(7).trim();
    try {
      const decoded = jwt.verify(token, env.jwt.secret);
      req.user = decoded;
      req.webhookChannel = 'web_simulator';
      return next();
    } catch {
      return next(
        new AppError(
          'Token Bearer inválido o expirado al probar el bot WhatsApp.',
          401,
          'INVALID_TOKEN'
        )
      );
    }
  }

  // En producción estricto con secreto configurado exige autenticación
  if (env.nodeEnv === 'production' && env.integrations.whatsapp.appSecret) {
    return next(
      new AppError(
        'Autenticación requerida para el webhook de WhatsApp.',
        401,
        'WEBHOOK_AUTH_REQUIRED'
      )
    );
  }

  req.webhookChannel = 'direct_webhook';
  return next();
}

export default {
  timingSafeEqualStr,
  verifyWebhookAuth,
};
