import { z } from 'zod';
import { AppError } from '../middlewares/errorHandler.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';

const CR_IVA_RATE = 0.13;
const DEFAULT_CUSTOMS_DUTY_RATE = 0.1;
const CUSTOMS_CLEARANCE_FEE_USD = 12.0;

const pricingInputSchema = z.object({
  part_price_usd: z
    .number({ message: 'El precio base OEM en USD es requerido.' })
    .positive('El precio base OEM en USD debe ser mayor a cero.'),
  local_workshop_price_crc: z.number().positive().optional(),
  weight_kg: z
    .number()
    .positive('El peso en kg debe ser mayor a cero.')
    .max(500, 'El peso excede el límite operativo de paquetería aérea.')
    .default(1.5),
  delivery_zone: z.enum(['gam', 'nacional']).default('gam'),
  customs_duty_rate: z.number().min(0).max(0.5).default(DEFAULT_CUSTOMS_DUTY_RATE),
});

/**
 * Tarifa escalonada determinista de flete aéreo internacional por peso (kg).
 */
export function calculateAirFreightUsd(weightKg) {
  if (weightKg <= 1) return 18.0;
  if (weightKg <= 3) return 28.0;
  if (weightKg <= 5) return 40.0;
  const extraKg = Math.ceil(weightKg - 5);
  return roundCurrency(40.0 + extraKg * 6.5);
}

/**
 * Tarifa determinista de entrega puerta a puerta en Costa Rica.
 */
export function calculateLocalDeliveryUsd(zone) {
  return zone === 'nacional' ? 14.0 : 8.0;
}

export function createPricingService({ rateService = exchangeRateService } = {}) {
  return {
    async calculateComparativePricing(payload) {
      const parsed = pricingInputSchema.safeParse(payload);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        }));
        throw new AppError(
          issues[0]?.message || 'Parámetros de cotización inválidos.',
          400,
          'VALIDATION_ERROR',
          issues
        );
      }

      const {
        part_price_usd,
        local_workshop_price_crc,
        weight_kg,
        delivery_zone,
        customs_duty_rate,
      } = parsed.data;

      const rate = await rateService.getCurrentRate();
      const sellRate = rate.sell_rate;

      // Modalidad A: Contacto Directo con taller local (0 cargos logísticos APEX)
      const modalityAPartUsd = roundCurrency(part_price_usd);
      const modalityATotalCrc = local_workshop_price_crc
        ? roundCurrency(local_workshop_price_crc)
        : roundCurrency(modalityAPartUsd * sellRate);
      const modalityATotalUsd = local_workshop_price_crc
        ? roundCurrency(modalityATotalCrc / sellRate)
        : modalityAPartUsd;

      const modalityA = {
        acquisition_mode: 'contacto_directo',
        part_price_usd: modalityATotalUsd,
        freight_usd: 0,
        customs_usd: 0,
        delivery_usd: 0,
        total_usd: modalityATotalUsd,
        total_crc: modalityATotalCrc,
      };

      // Modalidad B: Logística Integral Puerta a Puerta
      const freightUsd = calculateAirFreightUsd(weight_kg);
      const cifUsd = roundCurrency(modalityAPartUsd + freightUsd);
      const estimatedDutyUsd = roundCurrency(cifUsd * customs_duty_rate);
      const ivaCrUsd = roundCurrency((cifUsd + estimatedDutyUsd) * CR_IVA_RATE);
      const customsUsd = roundCurrency(
        estimatedDutyUsd + ivaCrUsd + CUSTOMS_CLEARANCE_FEE_USD
      );
      const deliveryUsd = calculateLocalDeliveryUsd(delivery_zone);

      const modalityBTotalUsd = roundCurrency(
        modalityAPartUsd + freightUsd + customsUsd + deliveryUsd
      );
      const modalityBTotalCrc = roundCurrency(modalityBTotalUsd * sellRate);

      const modalityB = {
        acquisition_mode: 'logistica_integral',
        part_price_usd: modalityAPartUsd,
        freight_usd: freightUsd,
        customs_breakdown: {
          cif_usd: cifUsd,
          duty_rate: customs_duty_rate,
          estimated_duty_usd: estimatedDutyUsd,
          iva_rate: CR_IVA_RATE,
          iva_cr_usd: ivaCrUsd,
          clearance_fee_usd: CUSTOMS_CLEARANCE_FEE_USD,
        },
        customs_usd: customsUsd,
        delivery_zone,
        delivery_usd: deliveryUsd,
        total_usd: modalityBTotalUsd,
        total_crc: modalityBTotalCrc,
      };

      return {
        exchange_rate_used: sellRate,
        exchange_rate_effective_date: rate.effective_date,
        exchange_rate_source: rate.source,
        is_fallback_rate: rate.is_fallback,
        warning: rate.warning,
        weight_kg,
        modality_a: modalityA,
        modality_b: modalityB,
        difference_usd: roundCurrency(modalityB.total_usd - modalityA.total_usd),
        difference_crc: roundCurrency(modalityB.total_crc - modalityA.total_crc),
      };
    },
  };
}

export const pricingService = createPricingService();
export const calculateComparativePricing = (...args) =>
  pricingService.calculateComparativePricing(...args);
