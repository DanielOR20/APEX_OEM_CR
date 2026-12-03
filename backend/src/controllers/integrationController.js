import { exchangeRateService } from '../services/exchangeRateService.js';
import { haciendaService } from '../services/haciendaService.js';
import { pricingService } from '../services/pricingService.js';
import { integrationRepository } from '../repositories/integrationRepository.js';
import { runDailyBccrSync } from '../jobs/bccrSyncJob.js';

export async function getCurrentBccrRate(_req, res, next) {
  try {
    const rate = await exchangeRateService.getCurrentRate();
    return res.status(200).json({
      success: true,
      data: rate,
    });
  } catch (error) {
    return next(error);
  }
}

export async function forceSyncBccrRate(req, res, next) {
  try {
    const result = await runDailyBccrSync({ actor: req.user });
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function lookupHaciendaTaxpayer(req, res, next) {
  try {
    const result = await haciendaService.verifyTaxpayerId(req.params.legalId, req.user);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function calculatePricing(req, res, next) {
  try {
    const result = await pricingService.calculateComparativePricing(req.body);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getIntegrationLogs(req, res, next) {
  try {
    const parsedLimit = Number.parseInt(req.query?.limit ?? '50', 10);
    const limit = Number.isNaN(parsedLimit) || parsedLimit <= 0 ? 50 : Math.min(parsedLimit, 200);
    const logs = await integrationRepository.getIntegrationAuditLogs({ limit });
    return res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (error) {
    return next(error);
  }
}
