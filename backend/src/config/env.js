import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath, quiet: true });

function parsePositiveInt(rawValue, fallback) {
  const parsed = Number.parseInt(rawValue ?? String(fallback), 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
}

function cleanEnvString(rawValue, fallback = '') {
  const cleaned = String(rawValue ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  return cleaned || fallback;
}

function parseCorsOrigins(rawValue) {
  const source =
    rawValue ||
    'http://localhost:5173,http://localhost:3000,http://localhost:4000';
  return Object.freeze(
    String(source)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const ephemeralTestSecrets = isTest
  ? Object.freeze({
      jwtSecret: crypto.randomBytes(32).toString('hex'),
      dataEncryptionKey: crypto.randomBytes(32).toString('hex'),
      whatsappVerifyToken: crypto.randomBytes(32).toString('hex'),
    })
  : null;

export const env = Object.freeze({
  nodeEnv,
  port: parsePositiveInt(process.env.PORT, 4000),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN || process.env.CORS_ORIGINS),
  db: Object.freeze({
    host: process.env.DB_HOST || 'localhost',
    port: parsePositiveInt(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || 'apex_oem_cr',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    ssl: process.env.DB_SSL === 'true',
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
    sync: process.env.DB_SYNC === 'true',
    logging: process.env.DB_LOGGING === 'true',
  }),
  jwt: Object.freeze({
    secret:
      process.env.JWT_SECRET ||
      (isTest ? ephemeralTestSecrets.jwtSecret : ''),
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  }),
  security: Object.freeze({
    dataEncryptionKey:
      process.env.DATA_ENCRYPTION_KEY ||
      (isTest ? ephemeralTestSecrets.dataEncryptionKey : ''),
  }),
  integrations: Object.freeze({
    bccr: Object.freeze({
      apiUrl:
        process.env.BCCR_API_URL ||
        'https://gee.bccr.fi.cr/Indicadores/Suscripciones/WS/wsindicadoreseconomicos.asmx/ObtenerIndicadoresEconomicosXML',
      token: process.env.BCCR_TOKEN || '',
      email: process.env.BCCR_EMAIL || '',
      nombre: process.env.BCCR_NOMBRE || 'APEX_OEM_CR',
      timeoutMs: parsePositiveInt(process.env.BCCR_TIMEOUT_MS, 6000),
    }),
    hacienda: Object.freeze({
      apiUrl: process.env.HACIENDA_API_URL || 'https://api.hacienda.go.cr/fe/ae',
      timeoutMs: parsePositiveInt(process.env.HACIENDA_TIMEOUT_MS, 6000),
    }),
    whatsapp: Object.freeze({
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      verifyToken:
        process.env.WHATSAPP_VERIFY_TOKEN ||
        (isTest ? ephemeralTestSecrets.whatsappVerifyToken : ''),
      appSecret: process.env.WHATSAPP_APP_SECRET || '',
      businessNumber:
        String(
          process.env.WHATSAPP_BUSINESS_NUMBER ||
            process.env.WHATSAPP_SUPPORT_PHONE ||
            '50664846457'
        ).replace(/\D/g, '') || '50664846457',
      apiVersion: process.env.WHATSAPP_API_VERSION || 'v20.0',
      timeoutMs: parsePositiveInt(process.env.WHATSAPP_TIMEOUT_MS, 6000),
    }),
    gmail: Object.freeze({
      user: process.env.GMAIL_USER || '',
      appPassword: process.env.GMAIL_APP_PASSWORD || '',
      clientId: process.env.GMAIL_CLIENT_ID || '',
      clientSecret: process.env.GMAIL_CLIENT_SECRET || '',
      refreshToken: process.env.GMAIL_REFRESH_TOKEN || '',
      accessToken: process.env.GMAIL_ACCESS_TOKEN || '',
      fromName: process.env.GMAIL_FROM_NAME || 'APEX OEM CR',
      timeoutMs: parsePositiveInt(process.env.GMAIL_TIMEOUT_MS, 8000),
    }),
    youtube: Object.freeze({
      apiKey: process.env.YOUTUBE_API_KEY || '',
      timeoutMs: parsePositiveInt(process.env.YOUTUBE_TIMEOUT_MS, 6000),
    }),
    google: Object.freeze({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      timeoutMs: parsePositiveInt(process.env.GOOGLE_AUTH_TIMEOUT_MS, 6000),
      allowTestSandbox:
        nodeEnv === 'test' && process.env.ALLOW_TEST_GOOGLE_SANDBOX === 'true',
    }),
  }),
  ai: Object.freeze({
    provider: cleanEnvString(process.env.AI_PROVIDER, 'openrouter').toLowerCase(),
    geminiApiKey: cleanEnvString(process.env.GEMINI_API_KEY),
    geminiModel: cleanEnvString(process.env.GEMINI_MODEL, 'gemini-2.5-flash'),
    openrouterApiKey: cleanEnvString(process.env.OPENROUTER_API_KEY),
    openrouterModel: cleanEnvString(process.env.OPENROUTER_MODEL, 'openai/gpt-4o-mini'),
    deepseekApiKey: cleanEnvString(process.env.DEEPSEEK_API_KEY),
    openaiApiKey: cleanEnvString(process.env.OPENAI_API_KEY),
  }),
  n8n: Object.freeze({
    webhookSecret: process.env.N8N_WEBHOOK_SECRET || '',
    baseUrl: process.env.N8N_WEBHOOK_BASE_URL || process.env.N8N_BASE_URL || '',
    logisticsWebhookUrl: process.env.N8N_WEBHOOK_LOGISTICS_URL || '',
    privacyDeletionWebhookUrl: process.env.N8N_WEBHOOK_PRIVACY_DELETION_URL || '',
    timeoutMs: parsePositiveInt(process.env.N8N_TIMEOUT_MS, 5000),
  }),
  payments: Object.freeze({
    cardProcessor: process.env.PAYMENT_CARD_PROVIDER || 'sandbox_gateway',
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    tilopayApiKey: process.env.TILOPAY_API_KEY || '',
    paypalClientId: process.env.PAYPAL_CLIENT_ID || '',
    paypalClientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
    paypalApiBase: process.env.PAYPAL_API_BASE || 'https://api-m.sandbox.paypal.com',
    codMaxLimitUsd: parsePositiveInt(process.env.COD_MAX_LIMIT_USD, 500),
    voucherThreshold: parsePositiveInt(process.env.LOYALTY_VOUCHER_THRESHOLD, 4),
    trustedMinOrders: parsePositiveInt(process.env.TRUSTED_MIN_ORDERS, 3),
    trustedMinUsd: parsePositiveInt(process.env.TRUSTED_MIN_USD, 250),
  }),
});

/**
 * En producción (NODE_ENV=production) exige JWT_SECRET y DATA_ENCRYPTION_KEY
 * de al menos 32 caracteres antes de exponer cualquier endpoint o cifrado.
 */
export function validateProductionSecrets({
  activeNodeEnv = env.nodeEnv,
  jwtSecret = env.jwt.secret,
  dataEncryptionKey = env.security.dataEncryptionKey,
  exitFn = (code) => process.exit(code),
  logger = console,
} = {}) {
  if (activeNodeEnv === 'test') {
    return { ok: true, missing: [] };
  }

  const missing = [];
  const cleanJwt = String(jwtSecret || '').trim();
  const cleanEnc = String(dataEncryptionKey || '').trim();

  if (activeNodeEnv === 'production') {
    if (!cleanJwt || cleanJwt.length < 32) {
      missing.push('JWT_SECRET (mínimo 32 caracteres)');
    }
    if (!cleanEnc || cleanEnc.length < 32) {
      missing.push('DATA_ENCRYPTION_KEY (mínimo 32 caracteres)');
    }
  } else if (!cleanJwt) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    logger.error(
      `[SECURITY FATAL] Secretos obligatorios faltantes o inseguros en ${activeNodeEnv}: ${missing.join(
        ', '
      )}. Deteniendo servidor.`
    );
    exitFn(1);
    return { ok: false, missing };
  }

  return { ok: true, missing: [] };
}

if (isProduction || nodeEnv === 'development') {
  validateProductionSecrets();
}

export default env;
