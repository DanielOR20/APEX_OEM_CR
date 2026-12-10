import { Op } from 'sequelize';
import { z } from 'zod';
import {
  AVAILABILITY_TYPES,
  MODERATION_STATUSES,
  ORDER_STATUSES,
  WORKSHOP_APPROVAL_STATUSES,
} from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { parsePositiveId, parseSchema } from '../middlewares/validateMiddleware.js';
import {
  MotorcycleCatalog,
  OemPart,
  Order,
  OrderItem,
  UserGarage,
  WishlistAlert,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { wishlistRepository } from '../repositories/wishlistRepository.js';
import { exchangeRateService, roundCurrency } from './exchangeRateService.js';

const saveWishlistSchema = z.object({
  oem_part_id: z.coerce.number().int().positive('Debes especificar el repuesto OEM.'),
  target_price_usd: z.coerce.number().positive().optional().nullable(),
  notify_local_stock: z.boolean().default(true),
});

const FREQUENT_BUYER_DISCOUNT_MIN_ORDERS = 3;
const FREQUENT_BUYER_DISCOUNT_PERCENT = 12;

const COMPLEMENTARY_SYSTEM_RULES = Object.freeze([
  {
    trigger: /cilindro|pist[oó]n|anillo|culata|camisa/i,
    complements: ['empaque', 'junta', 'válvula', 'filtro', 'bujía', 'o-ring', 'retén'],
    label: 'sellado de culata, válvulas y filtración',
  },
  {
    trigger: /freno|disco|rotor/i,
    complements: ['caliper', 'pastilla', 'mordaza', 'bomba', 'latiguillo'],
    label: 'conjunto de frenado (caliper y pastillas)',
  },
  {
    trigger: /caliper|pastilla|mordaza/i,
    complements: ['disco', 'rotor', 'freno', 'bomba'],
    label: 'discos OEM y componente hidráulico',
  },
  {
    trigger: /transmisi[oó]n|cadena|pi[nñ][oó]n|corona/i,
    complements: ['embrague', 'fricción', 'canasta', 'retén', 'aceite'],
    label: 'embrague y retenes de eje secundario',
  },
  {
    trigger: /embrague|canasta|fricci[oó]n/i,
    complements: ['cadena', 'piñón', 'corona', 'aceite', 'filtro', 'empaque'],
    label: 'transmisión secundaria y lubricación OEM',
  },
  {
    trigger: /horquilla|suspensi[oó]n|amortiguador|monoshock/i,
    complements: ['retén', 'o-ring', 'bieleta', 'rodamiento', 'tija'],
    label: 'sellos de suspensión, rodamientos y bieletas',
  },
  {
    trigger: /admisi[oó]n|inyector|tps|carburador|combustible/i,
    complements: ['filtro de aire', 'bujía', 'bomba', 'o-ring', 'sensor'],
    label: 'admisión limpia e ignición',
  },
  {
    trigger: /estator|encendido|buj[ií]a|cdi|ecu|bobina/i,
    complements: ['bujía', 'regulador', 'cableado', 'empaque', 'batería'],
    label: 'sistema eléctrico y carga OEM',
  },
  {
    trigger: /radiador|refrigeraci[oó]n|bomba de agua/i,
    complements: ['manguera', 'termostato', 'retén', 'empaque', 'o-ring'],
    label: 'sellado térmico y refrigeración',
  },
]);

function toPlain(record) {
  return typeof record?.toJSON === 'function' ? record.toJSON() : { ...record };
}

function collectComplementaryTargets(seedParts) {
  const targets = [];
  for (const seed of seedParts) {
    const combined = `${seed.system_name || ''} ${seed.name || ''}`.trim();
    const matchedRule = COMPLEMENTARY_SYSTEM_RULES.find((rule) => rule.trigger.test(combined));
    if (matchedRule) {
      targets.push({
        seedName: seed.name,
        seedSource: seed.source,
        keywords: matchedRule.complements,
        relationLabel: matchedRule.label,
      });
    }
  }
  return targets;
}

function formatPartRecommendation(rawPart, { sellRate, discountEligible, totalOrders, reason, complementaryTo }) {
  const part = toPlain(rawPart);
  const approvedOffers = (part.workshopOffers || []).filter(
    (o) =>
      o.moderation_status === MODERATION_STATUSES.APROBADO_PRODUCCION &&
      o.workshop !== null
  );

  const sortedPrices = approvedOffers
    .map((o) => Number(o.price_usd))
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  const baseUsd =
    sortedPrices.length > 0
      ? sortedPrices[0]
      : Number(part.reference_usd || 0) > 0
        ? Number(part.reference_usd)
        : 25.0;

  const referenceUsd = roundCurrency(baseUsd);
  const referenceCrc = roundCurrency(referenceUsd * sellRate);
  const discountFactor = discountEligible ? 1 - FREQUENT_BUYER_DISCOUNT_PERCENT / 100 : 1;
  const discountedUsd = discountEligible ? roundCurrency(referenceUsd * discountFactor) : referenceUsd;
  const discountedCrc = discountEligible ? roundCurrency(discountedUsd * sellRate) : referenceCrc;
  const savingsUsd = roundCurrency(Math.max(0, referenceUsd - discountedUsd));
  const savingsCrc = roundCurrency(Math.max(0, referenceCrc - discountedCrc));
  const hasLocalStock = approvedOffers.some(
    (o) => o.availability_type === AVAILABILITY_TYPES.INMEDIATO_CR && Number(o.stock_qty) > 0
  );

  return {
    id: part.id,
    oem_part_id: part.id,
    oem_code: part.oem_code,
    name: part.name,
    system_name: part.system_name,
    image_url: part.image_url || null,
    motorcycle_id: part.motorcycle_id,
    motorcycle: part.motorcycle || null,
    approved_offers_count: approvedOffers.length,
    has_local_stock: hasLocalStock,
    reference_usd: referenceUsd,
    reference_crc: referenceCrc,
    discounted_usd: discountedUsd,
    discounted_crc: discountedCrc,
    savings_usd: savingsUsd,
    savings_crc: savingsCrc,
    discount_eligible: discountEligible,
    discount_percent: discountEligible ? FREQUENT_BUYER_DISCOUNT_PERCENT : 0,
    total_orders_evaluated: totalOrders,
    complementary_to: complementaryTo || null,
    reason,
  };
}

export function createWishlistService({
  wishlistRepo = wishlistRepository,
  catalogRepo = catalogRepository,
  rateService = exchangeRateService,
  models = {
    Order,
    OrderItem,
    WishlistAlert,
    UserGarage,
    OemPart,
    WorkshopInventory,
    MotorcycleCatalog,
    Workshop,
  },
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

    async getComplementaryRecommendations(rawUserId, { limit = 6 } = {}) {
      const userId = Number(rawUserId);
      if (!userId || userId <= 0) {
        throw new AppError('Usuario requerido para recomendaciones OEM.', 400, 'VALIDATION_ERROR');
      }

      const [ordersRaw, wishlistAlerts, garageRaw, rate] = await Promise.all([
        models.Order.findAll({
          where: {
            buyer_id: userId,
            status: { [Op.ne]: ORDER_STATUSES.CANCELADA },
          },
          include: [
            {
              model: models.OrderItem,
              as: 'items',
              required: false,
              include: [{ model: models.OemPart, as: 'oemPart', required: false }],
            },
            {
              model: models.OemPart,
              as: 'oemPart',
              required: false,
            },
          ],
          order: [['created_at', 'DESC']],
        }),
        wishlistRepo.listByUser(userId),
        models.UserGarage.findAll({
          where: { user_id: userId },
          include: [{ model: models.MotorcycleCatalog, as: 'motorcycle', required: false }],
        }),
        rateService.getCurrentRate(),
      ]);

      const sellRate = Number(rate?.sell_rate || 512.8);
      const orders = (ordersRaw || []).map(toPlain);
      const totalOrders = orders.length;
      const discountEligible = totalOrders >= FREQUENT_BUYER_DISCOUNT_MIN_ORDERS;
      const discountPercent = discountEligible ? FREQUENT_BUYER_DISCOUNT_PERCENT : 0;
      const ordersRemainingForDiscount = Math.max(0, FREQUENT_BUYER_DISCOUNT_MIN_ORDERS - totalOrders);
      const progressMessage = discountEligible
        ? `Descuento automático por cliente frecuente (3+ pedidos) del 12% desbloqueado por tus ${totalOrders} pedidos en APEX OEM CR.`
        : `Completa ${ordersRemainingForDiscount} pedido(s) más para desbloquear 12% de descuento automático por cliente frecuente`;

      const ownedOrWishedPartIds = new Set();
      const seedParts = [];
      const fallbackMotoIds = new Set();

      for (const order of orders) {
        if (order.oem_part_id) ownedOrWishedPartIds.add(Number(order.oem_part_id));
        if (order.oemPart) {
          seedParts.push({ ...order.oemPart, source: 'compra' });
          if (order.oemPart.motorcycle_id) fallbackMotoIds.add(Number(order.oemPart.motorcycle_id));
        }
        for (const item of order.items || []) {
          if (item.oem_part_id) ownedOrWishedPartIds.add(Number(item.oem_part_id));
          if (item.oemPart) {
            seedParts.push({ ...item.oemPart, source: 'compra' });
            if (item.oemPart.motorcycle_id) fallbackMotoIds.add(Number(item.oemPart.motorcycle_id));
          }
        }
      }

      const wishListPlain = (wishlistAlerts || []).map(toPlain);
      for (const wish of wishListPlain) {
        if (wish.oem_part_id) ownedOrWishedPartIds.add(Number(wish.oem_part_id));
        if (wish.oemPart) {
          seedParts.push({ ...wish.oemPart, source: 'deseos' });
          if (wish.oemPart.motorcycle_id) fallbackMotoIds.add(Number(wish.oemPart.motorcycle_id));
        }
      }

      const garageEntries = (garageRaw || []).map(toPlain);
      const garageMotoIds = [
        ...new Set([
          ...garageEntries.map((g) => Number(g.motorcycle_id)).filter((id) => id > 0),
          ...fallbackMotoIds,
        ]),
      ];

      const complementaryTargets = collectComplementaryTargets(seedParts);
      const keywordConditions = [];
      const uniqueKeywords = [
        ...new Set(complementaryTargets.flatMap((t) => t.keywords)),
      ].slice(0, 8);

      for (const kw of uniqueKeywords) {
        keywordConditions.push({ name: { [Op.like]: `%${kw}%` } });
        keywordConditions.push({ system_name: { [Op.like]: `%${kw}%` } });
      }

      const partInclude = [
        {
          model: models.MotorcycleCatalog,
          as: 'motorcycle',
          attributes: ['id', 'brand', 'model', 'year', 'image_url'],
          required: false,
        },
        {
          model: models.WorkshopInventory,
          as: 'workshopOffers',
          where: { moderation_status: MODERATION_STATUSES.APROBADO_PRODUCCION },
          required: false,
          include: [
            {
              model: models.Workshop,
              as: 'workshop',
              where: { approval_status: WORKSHOP_APPROVAL_STATUSES.APROBADO },
              attributes: ['id', 'business_name', 'province', 'canton'],
              required: false,
            },
          ],
        },
      ];

      const safeLimit = Math.min(Math.max(Number(limit) || 6, 1), 12);
      const excludeIds = [...ownedOrWishedPartIds];
      const baseNotInWhere = excludeIds.length > 0 ? { id: { [Op.notIn]: excludeIds } } : {};

      let candidateRows = [];
      if (keywordConditions.length > 0 || garageMotoIds.length > 0) {
        const primaryWhere = {
          ...baseNotInWhere,
          ...(garageMotoIds.length > 0 ? { motorcycle_id: { [Op.in]: garageMotoIds } } : {}),
          ...(keywordConditions.length > 0 ? { [Op.or]: keywordConditions } : {}),
        };
        candidateRows = await models.OemPart.findAll({
          where: primaryWhere,
          include: partInclude,
          limit: safeLimit,
          order: [['id', 'ASC']],
        });
      }

      if (candidateRows.length < safeLimit) {
        const alreadyPickedIds = new Set([
          ...excludeIds,
          ...candidateRows.map((c) => Number(c.id)),
        ]);
        const secondaryWhere = {
          ...(alreadyPickedIds.size > 0 ? { id: { [Op.notIn]: [...alreadyPickedIds] } } : {}),
          ...(garageMotoIds.length > 0 ? { motorcycle_id: { [Op.in]: garageMotoIds } } : {}),
        };
        const extraRows = await models.OemPart.findAll({
          where: secondaryWhere,
          include: partInclude,
          limit: safeLimit - candidateRows.length,
          order: [['id', 'ASC']],
        });
        candidateRows = [...candidateRows, ...extraRows];
      }

      if (candidateRows.length < safeLimit) {
        const alreadyPickedIds = new Set([
          ...excludeIds,
          ...candidateRows.map((c) => Number(c.id)),
        ]);
        const globalFallback = await models.OemPart.findAll({
          where: alreadyPickedIds.size > 0 ? { id: { [Op.notIn]: [...alreadyPickedIds] } } : {},
          include: partInclude,
          limit: safeLimit - candidateRows.length,
          order: [['id', 'ASC']],
        });
        candidateRows = [...candidateRows, ...globalFallback];
      }

      const recommendations = candidateRows.slice(0, safeLimit).map((rawPart) => {
        const plainPart = toPlain(rawPart);
        const text = `${plainPart.system_name || ''} ${plainPart.name || ''}`.toLowerCase();
        const matchedTarget = complementaryTargets.find((t) =>
          t.keywords.some((kw) => text.includes(kw.toLowerCase()))
        );
        const motoLabel = plainPart.motorcycle
          ? `${plainPart.motorcycle.brand} ${plainPart.motorcycle.model} (${plainPart.motorcycle.year})`
          : 'tu motocicleta MX/Enduro';

        const reason = discountEligible
          ? matchedTarget
            ? `Porque completaste ${totalOrders} pedidos y complementa tu historial/lista de deseos (${matchedTarget.seedName})`
            : `Porque completaste ${totalOrders} pedidos y complementa el mantenimiento de ${motoLabel}`
          : matchedTarget
            ? `Complementa tu ${matchedTarget.seedSource === 'compra' ? 'compra' : 'lista de deseos'} (${matchedTarget.seedName}) en ${matchedTarget.relationLabel}.`
            : `Recomendado para ${motoLabel} · ${progressMessage}.`;

        return formatPartRecommendation(plainPart, {
          sellRate,
          discountEligible,
          totalOrders,
          reason,
          complementaryTo: matchedTarget?.seedName || motoLabel,
        });
      });

      return {
        user_id: userId,
        totalOrders,
        discountEligible,
        discountPercent,
        ordersRemainingForDiscount,
        progressMessage,
        exchange_rate_used: sellRate,
        recommendations,
        sources_cited: [
          'orders',
          'order_items',
          'wishlist_alerts',
          'user_garages',
          'oem_parts',
          'exchange_rates',
        ],
      };
    },
  };
}

export const wishlistService = createWishlistService();
export const getUserWishlist = (...args) => wishlistService.getUserWishlist(...args);
export const saveWishlistAlert = (...args) => wishlistService.saveWishlistAlert(...args);
export const deleteWishlistAlert = (...args) => wishlistService.deleteWishlistAlert(...args);
export const getComplementaryRecommendations = (...args) =>
  wishlistService.getComplementaryRecommendations(...args);
