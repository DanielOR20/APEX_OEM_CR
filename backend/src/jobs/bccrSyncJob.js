import { exchangeRateService } from '../services/exchangeRateService.js';

/**
 * Tarea programada para sincronización diaria del tipo de cambio oficial BCCR.
 * Puede invocarse desde un scheduler interno o vía endpoint administrativo (Workflow 01 n8n).
 */
export async function runDailyBccrSync({ actor = { id: null, role: 'cron_job' } } = {}) {
  const executedAt = new Date().toISOString();
  const rateResult = await exchangeRateService.syncBccrRate(actor);

  return {
    job: 'bccr_daily_sync',
    executed_at: executedAt,
    ...rateResult,
  };
}

export default runDailyBccrSync;
