import { z } from 'zod';
import { exchangeRateService } from '../services/exchangeRateService.js';
import { haciendaService } from '../services/haciendaService.js';
import { pricingService } from '../services/pricingService.js';
import { integrationRepository } from '../repositories/integrationRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { nhtsaClient } from '../integrations/nhtsaClient.js';
import { costaRicaRegistryClient } from '../integrations/costaRicaRegistryClient.js';
import {
  gmailClient,
  renderLoyaltyVoucherHtml,
  renderMotorHoursAlertHtml,
  renderOrderConfirmationHtml,
  renderPrivacyBackupHtml,
  renderQuoteEmailHtml,
} from '../integrations/gmailClient.js';
import { youtubeClient } from '../integrations/youtubeClient.js';
import { Order, User } from '../models/index.js';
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

export async function getBccrHistory(req, res, next) {
  try {
    const parsedLimit = Number.parseInt(req.query?.limit ?? '30', 10);
    const limit = Number.isNaN(parsedLimit) || parsedLimit <= 0 ? 30 : Math.min(parsedLimit, 180);
    const logs = await exchangeRateService.getRateHistory({ limit });
    return res.status(200).json({
      success: true,
      data: logs,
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

export async function lookupCivilRegistryByCedula(req, res, next) {
  try {
    const result = await costaRicaRegistryClient.lookupByCedula(req.params?.cedula);
    if (!result.valid) {
      throw new AppError(
        result.reason || 'Formato de cédula inválido.',
        400,
        'INVALID_CEDULA_FORMAT'
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        cedula: result.cedula,
        full_name: result.full_name,
        id_type: result.id_type,
        status: result.status,
        found: result.found,
      },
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

const gmailSendSchema = z.object({
  template_type: z
    .enum([
      'order_confirmation',
      'quote_summary',
      'privacy_arco_backup',
      'loyalty_voucher',
      'motor_hours_alert',
    ])
    .default('order_confirmation'),
  to: z.string().trim().email('Correo destino inválido.').optional(),
  order_id: z.coerce.number().int().positive().optional(),
  part_name: z.string().trim().max(180).optional(),
  oem_code: z.string().trim().max(80).optional(),
  workshop_name: z.string().trim().max(180).optional(),
  total_usd: z.coerce.number().nonnegative().optional(),
  total_crc: z.coerce.number().nonnegative().optional(),
  request_id: z.union([z.string(), z.number()]).optional(),
  voucher_code: z.string().trim().max(60).optional(),
  agreement_code: z.string().trim().max(60).optional(),
  motorcycle_label: z.string().trim().max(180).optional(),
  total_engine_hours: z.coerce.number().nonnegative().optional(),
  alert_title: z.string().trim().max(180).optional(),
  progress_pct: z.coerce.number().nonnegative().optional(),
  hours_remaining: z.coerce.number().nonnegative().optional(),
});

export async function sendGmailConfirmation(req, res, next) {
  try {
    const data = parseSchema(gmailSendSchema, req.body);
    let recipientEmail = data.to || null;
    let buyerName = 'Cliente APEX';

    if (!recipientEmail && req.user?.id) {
      const userRecord = await User.findByPk(req.user.id, {
        attributes: ['id', 'full_name', 'email'],
      });
      if (userRecord) {
        recipientEmail = userRecord.email;
        buyerName = userRecord.full_name;
      }
    }

    if (!recipientEmail) {
      throw new AppError(
        'Debes indicar un correo electrónico destino o iniciar sesión con una cuenta válida.',
        400,
        'MISSING_EMAIL_RECIPIENT'
      );
    }

    let subject = 'Comprobante Oficial APEX OEM CR';
    let html = '';

    if (data.template_type === 'order_confirmation') {
      let orderData = null;
      if (data.order_id) {
        orderData = await Order.findByPk(data.order_id, {
          attributes: [
            'id',
            'order_code',
            'acquisition_mode',
            'total_usd',
            'total_crc',
            'exchange_rate_used',
          ],
        });
      }
      const orderCode = orderData?.order_code || `APEX-${data.order_id || 'CONFIRM'}`;
      subject = `Confirmación de Orden ${orderCode} · APEX OEM CR`;
      html = renderOrderConfirmationHtml({
        orderCode,
        buyerName,
        partName: data.part_name || 'Repuesto OEM Verificado',
        oemCode: data.oem_code || 'OEM-CR',
        workshopName: data.workshop_name || 'Taller Autorizado APEX CR',
        acquisitionMode: orderData?.acquisition_mode || 'logistica_integral',
        totalUsd: orderData?.total_usd ?? data.total_usd ?? 0,
        totalCrc: orderData?.total_crc ?? data.total_crc ?? 0,
        exchangeRate: orderData?.exchange_rate_used ?? 512.8,
      });
    } else if (data.template_type === 'quote_summary') {
      const oemCode = data.oem_code || 'OEM-CR';
      subject = `Cotización OEM ${oemCode} · APEX OEM CR`;
      html = renderQuoteEmailHtml({
        buyerName,
        partName: data.part_name || 'Repuesto OEM Solicitado',
        oemCode,
        workshopName: data.workshop_name || 'Taller Autorizado CR',
        totalUsd: data.total_usd ?? 0,
        totalCrc: data.total_crc ?? 0,
      });
    } else if (data.template_type === 'loyalty_voucher') {
      const code = data.voucher_code || 'APEX-MANT-PREMIO';
      subject = `Cupón Mantenimiento Gratis ${code} · APEX OEM CR`;
      html = renderLoyaltyVoucherHtml({
        buyerName,
        voucherCode: code,
        workshopName: data.workshop_name || 'Taller en Convenio APEX CR',
        agreementCode: data.agreement_code || 'APEX-CONV',
      });
    } else if (data.template_type === 'motor_hours_alert') {
      const motoLabel = data.motorcycle_label || 'Motocicleta en tu Garaje';
      const alertTitle = data.alert_title || 'Servicio de Mantenimiento Preventivo';
      subject = `Alerta Horómetro: ${alertTitle} · ${motoLabel}`;
      html = renderMotorHoursAlertHtml({
        buyerName,
        motorcycleLabel: motoLabel,
        totalEngineHours: data.total_engine_hours ?? 0,
        alertTitle,
        progressPct: data.progress_pct ?? 90,
        hoursRemaining: data.hours_remaining ?? 0,
      });
    } else {
      subject = 'Respaldo de Privacidad Ley N.° 8968 · APEX OEM CR';
      html = renderPrivacyBackupHtml({
        fullName: buyerName,
        email: recipientEmail,
        requestId: data.request_id || `ARCO-${Date.now()}`,
      });
    }

    const sendResult = await gmailClient.sendEmail({
      to: recipientEmail,
      subject,
      html,
    });

    await integrationRepository
      .logExternalIntegration({
        actor_id: req.user?.id || null,
        actor_role: req.user?.role || 'system',
        provider: 'GMAIL',
        status: sendResult.ok ? 'exitoso' : 'error',
        latency_ms: sendResult.latency_ms || 0,
        entity_id: recipientEmail,
        summary: {
          template_type: data.template_type,
          provider_mode: sendResult.provider,
          simulated: Boolean(sendResult.simulated),
          subject,
        },
      })
      .catch(() => {});

    return res.status(200).json({
      success: true,
      data: sendResult,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getYoutubeTutorials(req, res, next) {
  try {
    const q = String(req.query?.q || 'Yamaha YZ450F maintenance').trim().slice(0, 120);
    const maxResults = Number.parseInt(req.query?.maxResults ?? '6', 10);
    const result = await youtubeClient.searchTutorials(q, {
      maxResults: Number.isNaN(maxResults) ? 6 : maxResults,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
