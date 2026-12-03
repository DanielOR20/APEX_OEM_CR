import {
  WishlistAlert,
  OemPart,
  MotorcycleCatalog,
  WorkshopInventory,
  Workshop,
} from '../models/index.js';
import {
  MODERATION_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';

export const wishlistRepository = {
  async listByUser(userId) {
    return WishlistAlert.findAll({
      where: { user_id: userId },
      include: [
        {
          model: OemPart,
          as: 'oemPart',
          include: [
            {
              model: MotorcycleCatalog,
              as: 'motorcycle',
              attributes: ['id', 'brand', 'model', 'year', 'image_url'],
            },
            {
              model: WorkshopInventory,
              as: 'workshopOffers',
              where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
              required: false,
              include: [
                {
                  model: Workshop,
                  as: 'workshop',
                  where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
                  attributes: ['id', 'business_name', 'province', 'canton'],
                  required: false,
                },
              ],
            },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
    });
  },

  async saveAlert({
    user_id,
    oem_part_id,
    target_price_usd = null,
    notify_local_stock = true,
  }) {
    const existing = await WishlistAlert.findOne({
      where: { user_id, oem_part_id },
    });

    if (existing) {
      return existing.update({
        target_price_usd,
        notify_local_stock,
      });
    }

    return WishlistAlert.create({
      user_id,
      oem_part_id,
      target_price_usd,
      notify_local_stock,
    });
  },

  async removeByOwner(alertId, userId) {
    const alert = await WishlistAlert.findByPk(alertId);
    if (!alert) {
      return { found: false, forbidden: false, deleted: false };
    }
    if (alert.user_id !== userId) {
      return { found: true, forbidden: true, deleted: false };
    }
    await alert.destroy();
    return { found: true, forbidden: false, deleted: true };
  },
};

export default wishlistRepository;
