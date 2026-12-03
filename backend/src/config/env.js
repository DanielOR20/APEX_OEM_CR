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

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePositiveInt(process.env.PORT, 4000),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
  db: Object.freeze({
    host: process.env.DB_HOST || 'localhost',
    port: parsePositiveInt(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || 'apex_oem_cr',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    sync: process.env.DB_SYNC === 'true',
    logging: process.env.DB_LOGGING === 'true',
  }),
  jwt: Object.freeze({
    secret: process.env.JWT_SECRET || 'apex_oem_cr_dev_fallback_secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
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
  }),
  ai: Object.freeze({
    provider: process.env.AI_PROVIDER || 'hybrid_local',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  }),
  n8n: Object.freeze({
    webhookSecret: process.env.N8N_WEBHOOK_SECRET || '',
  }),
});

export default env;
