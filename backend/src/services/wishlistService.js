import { z } from 'zod';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { wishlistRepository } from '../repositories/wishlistRepository.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';

const saveWishlistSchema = z.object({
  oem_part_id: z.coerce.number().int().positive('Debes especificar el repuesto OEM.'),
  target_price_usd: z.coerce.number().positive().optional().nullable(),
  notify_local_stock: z.boolean().default(true),
});

function toPlain(record) {
  return typeof record?.toJSON === 'function' ? record.toJSON() : { ...record };
}

export function createWishlistService({
  wishlistRepo = wishlistRepository,
  catalogRepo = catalogRepository,
  rateService = exchangeRateService,
} = {}) {
  return {
    async getUserWishlist(userId) {
      const [alerts, rate] = await Promise.all([
        wishlistRepo.listByUser(userId),
        rateService.getCurrentRate(),
      ]);

      return alerts.map((raw) => {
        const alert = toPlain(raw);
        const part = alert.oemPart || {};
        const approvedOffers = (part.workshopOffers || []).filter(
          (o) =>
            o.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION &&
            o.workshop !== null
        );

        const sortedPrices = approvedOffers
          .map((o) => Number(o.price_usd))
          .filter((p) => Number.isFinite(p) && p > 0)
          .sort((a, b) => a - b);

        const lowestPriceUsd =
          sortedPrices.length > 0
            ? sortedPrices[0]
            : part.reference_usd
            ? Number(part.reference_usd)
            : null;

        const hasLocalStock = approvedOffers.some(
          (o) =>
            o.availability_type === AVAILABILITY_TYPES.INMEDIATO_CR &&
            Number(o.stock_qty) > 0
        );

        const targetUsd =
          alert.target_price_usd !== null && alert.target_price_usd !== undefined
            ? Number(alert.target_price_usd)
            : null;

        const priceAlertMet =
          targetUsd !== null && lowestPriceUsd !== null && lowestPriceUsd <= targetUsd;

        return {
          ...alert,
          target_price_usd: targetUsd,
          current_best_usd: lowestPriceUsd,
          current_best_crc:
            lowestPriceUsd !== null ? roundCurrency(lowestPriceUsd * rate.sell_rate) : null,
          has_local_stock: hasLocalStock,
          price_alert_met: priceAlertMet,
          approved_offers_count: approvedOffers.length,
        };
      });
    },

    async saveWishlistAlert(userId, payload) {
      const data = parseSchema(saveWishlistSchema, payload);
      const part = await catalogRepo.findOemPartById(data.oem_part_id);
      if (!part) {
        throw new AppError('Repuesto OEM no encontrado.', 404, 'PART_NOT_FOUND');
      }

      return wishlistRepo.saveAlert({
        user_id: userId,
        oem_part_id: data.oem_part_id,
        target_price_usd: data.target_price_usd ?? null,
        notify_local_stock: data.notify_local_stock,
      });
    },

    async deleteWishlistAlert(userId, rawAlertId) {
      const alertId = parsePositiveId(rawAlertId, 'alerta de lista de deseos');
      const result = await wishlistRepo.removeByOwner(alertId, userId);
      if (!result.found) {
        throw new AppError('Elemento de lista de deseos no encontrado.', 404, 'WISHLIST_NOT_FOUND');
      }
      if (result.forbidden) {
        throw new AppError(
          'Acceso denegado: no puedes eliminar elementos de la lista de deseos de otro usuario.',
          403,
          'FORBIDDEN'
        );
      }
      return { deleted: true, id: alertId };
    },
  };
}

export const wishlistService = createWishlistService();
export const getUserWishlist = (...args) => wishlistService.getUserWishlist(...args);
export const saveWishlistAlert = (...args) => wishlistService.saveWishlistAlert(...args);
export const deleteWishlistAlert = (...args) => wishlistService.deleteWishlistAlert(...args);
