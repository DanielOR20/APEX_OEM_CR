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
    const appSecret = process.env.WHATSAPP_APP_SECRET || env.integrations.whatsapp.appSecret;
    if (!appSecret) {
      return next(
        new AppError(
          'WHATSAPP_APP_SECRET no configurado para validar firmas Meta.',
          401,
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
    const expectedN8nSecret = process.env.N8N_WEBHOOK_SECRET || env.n8n.webhookSecret;
    if (!expectedN8nSecret || !timingSafeEqualStr(n8nSecret, expectedN8nSecret)) {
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

  const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
  if (activeNodeEnv === 'test' && req.headers?.['x-test-whatsapp-webhook'] === 'true') {
    req.webhookChannel = 'test_webhook';
    return next();
  }

  // Fail-closed en todos los entornos si falta firma HMAC, secreto n8n o sesión válida
  return next(
    new AppError(
      'Autenticación requerida para el webhook de WhatsApp (firma HMAC X-Hub-Signature-256 o token autorizado).',
      401,
      'WEBHOOK_AUTH_REQUIRED'
    )
  );
}

export default {
  timingSafeEqualStr,
  verifyWebhookAuth,
};
