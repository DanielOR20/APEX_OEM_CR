import { checkDatabaseHealth } from '../config/database.js';
import { env } from '../config/env.js';

/**
 * Servicio determinista para reportar el estado de salud del servidor y MySQL.
 */
export async function getHealthStatus() {
  const database = await checkDatabaseHealth();

  return {
    success: true,
    service: 'APEX OEM CR API',
    status: database.connected ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    environment: env.nodeEnv,
    uptime_seconds: Math.round(process.uptime()),
    database,
  };
}
