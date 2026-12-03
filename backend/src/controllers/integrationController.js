import { z } from 'zod';
import { exchangeRateService } from '../services/exchangeRateService.js';
import { haciendaService } from '../services/haciendaService.js';
import { pricingService } from '../services/pricingService.js';
import { integrationRepository } from '../repositories/integrationRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { nhtsaClient } from '../integrations/nhtsaClient.js';
import { runDailyBccrSync } from '../jobs/bccrSyncJob.js';
import { parseSchema } from '../middlewares/validateMiddleware.js';
import { AppError } from '../middlewares/errorHandler.js';

const vehicleModelsQuerySchema = z.object({
  make: z.string().trim().min(1, 'El parámetro "make" (marca) es obligatorio.').max(80),
  year: z.coerce
    .number()
    .int()
    .min(1970, 'El año debe ser igual o posterior a 1970.')
    .max(2100, 'El año debe ser válido.'),
});

const vinParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(8, 'El VIN debe contener al menos 8 caracteres.')
  .max(25, 'El VIN no puede exceder 25 caracteres.')
  .regex(/^[A-Z0-9]+$/, 'El VIN solo puede contener letras y números.');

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

export async function getVehicleModelsByMakeYear(req, res, next) {
  try {
    const { make, year } = parseSchema(vehicleModelsQuerySchema, req.query);
    const result = await nhtsaClient.getModelsByMakeAndYear(make, year);

    if (result.ok) {
      return res.status(200).json({
        success: true,
        data: {
          source: result.source,
          offline_fallback: false,
          make: result.make,
          year: result.year,
          count: result.count,
          models: result.models,
        },
      });
    }

    const localCatalog = await catalogRepository.listVehicles({
      brand: make,
      year,
      limit: 100,
    });

    const fallbackModels = (localCatalog.items || []).map((v) => ({
      make: v.brand,
      model: v.model,
      year: v.year,
      displacement_cc: v.engine_cc ?? null,
    }));

    return res.status(200).json({
      success: true,
      data: {
        source: 'CATALOG_FALLBACK',
        offline_fallback: true,
        reason: result.reason,
        make: result.make,
        year: result.year,
        count: fallbackModels.length,
        models: fallbackModels,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function decodeVehicleVin(req, res, next) {
  try {
    const vin = parseSchema(vinParamSchema, req.params?.vin);
    const result = await nhtsaClient.decodeVin(vin);

    if (!result.ok) {
      throw new AppError(
        result.reason || 'No se pudo consultar el servicio vehicular NHTSA.',
        result.statusCode || 502,
        'NHTSA_UNAVAILABLE'
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        source: result.source,
        vin: result.vin,
        found: result.found,
        make: result.make,
        model: result.model,
        year: result.year,
        displacement_cc: result.displacement_cc,
        vehicle_type: result.vehicle_type,
      },
    });
  } catch (error) {
    return next(error);
  }
}
