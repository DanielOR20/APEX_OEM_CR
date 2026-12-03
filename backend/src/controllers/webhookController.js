import { Op } from 'sequelize';
import { z } from 'zod';
import {
  AuditLog,
  MotorcycleCatalog,
  OemPart,
  Workshop,
  WorkshopInventory,
} from '../models/index.js';
import { MODERATION_STATUSES } from '../config/constants.js';
import { AppError } from '../middlewares/errorHandler.js';
import { exchangeRateService } from '../services/exchangeRateService.js';
import {
  buildWhatsAppDirectLink,
  extractIncomingWhatsAppPayload,
  whatsappClient,
} from '../integrations/whatsappClient.js';

const simulatorMessageSchema = z.object({
  message: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(1000),
});

const STOP_WORDS = new Set([
  'hola',
  'buenos',
  'dias',
  'buenas',
  'tardes',
  'noches',
  'necesito',
  'busco',
  'quiero',
  'precio',
  'stock',
  'disponibilidad',
  'repuesto',
  'para',
  'moto',
  'cotizar',
  'cuanto',
  'cuesta',
  'tienen',
  'hay',
  'oem',
  'apex',
]);

function extractSearchKeywords(text = '', explicitCode = null) {
  const tokens = [];
  if (explicitCode) tokens.push(explicitCode);

  const oemMatch = String(text).match(/[A-Z0-9]{2,5}-[A-Z0-9]{3,6}(?:-[A-Z0-9]{2})?/gi);
  if (oemMatch) tokens.push(...oemMatch);

  const words = String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  for (const w of words) {
    if (!tokens.includes(w)) tokens.push(w);
  }
  return tokens.slice(0, 6);
}

export function createWebhookController({
  waClient = whatsappClient,
  rateService = exchangeRateService,
  partModel = OemPart,
  auditModel = AuditLog,
} = {}) {
  return {
    verifyWhatsAppWebhook(req, res, next) {
      const result = waClient.verifyWebhookSubscription(req.query);
      if (!result.ok) {
        return next(new AppError(result.reason, result.statusCode || 403, 'WHATSAPP_VERIFY_FAILED'));
      }
      return res.status(200).type('text/plain').send(result.challenge);
    },

    async receiveWhatsAppMessage(req, res, next) {
      try {
        const incoming = extractIncomingWhatsAppPayload(req.body);

        if (incoming.kind === 'status_update') {
          return res.status(200).json({
            success: true,
            data: { received: true, kind: 'status_update' },
          });
        }

        if (!incoming.message && !incoming.oem_code && !incoming.part_id) {
          simulatorMessageSchema.parse({ message: incoming.message || '' });
        }

        const rateInfo = await rateService.getCurrentRate().catch(() => ({
          sell_rate: 512.8,
          source: 'BCCR_FALLBACK',
        }));
        const sellRate = Number(rateInfo?.sell_rate || 512.8);

        const keywords = extractSearchKeywords(incoming.message, incoming.oem_code);
        const whereClauses = [];

        if (incoming.part_id) {
          whereClauses.push({ id: Number(incoming.part_id) });
        }
        if (incoming.oem_code) {
          whereClauses.push({ oem_code: { [Op.like]: `%${incoming.oem_code}%` } });
        }
        for (const kw of keywords) {
          whereClauses.push({ oem_code: { [Op.like]: `%${kw}%` } });
          whereClauses.push({ name: { [Op.like]: `%${kw}%` } });
          whereClauses.push({ system_name: { [Op.like]: `%${kw}%` } });
        }

        let matchedParts = [];
        if (partModel && typeof partModel.findAll === 'function') {
          matchedParts = await partModel.findAll({
            where: whereClauses.length > 0 ? { [Op.or]: whereClauses } : {},
            include: [
              {
                model: MotorcycleCatalog,
                as: 'motorcycle',
                attributes: ['id', 'brand', 'model', 'year'],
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
                    attributes: ['id', 'business_name', 'province', 'canton'],
                  },
                ],
              },
            ],
            limit: 3,
          });
        }

        const formattedMatches = matchedParts.map((part) => {
          const plain = typeof part.toJSON === 'function' ? part.toJSON() : part;
          const approvedOffers = Array.isArray(plain.workshopOffers) ? plain.workshopOffers : [];
          const bestOffer = approvedOffers.find((o) => Number(o.stock_qty) > 0) || approvedOffers[0];
          const usd = Number(bestOffer?.price_usd || plain.reference_usd || 65);
          const crc = bestOffer?.price_crc
            ? Math.round(Number(bestOffer.price_crc))
            : Math.round(usd * sellRate);

          return {
            id: plain.id,
            oem_code: plain.oem_code,
            name: plain.name,
            motorcycle: plain.motorcycle
              ? `${plain.motorcycle.brand} ${plain.motorcycle.model} ${plain.motorcycle.year}`
              : 'Catálogo OEM CR',
            price_usd: usd,
            price_crc: crc,
            stock_qty: Number(bestOffer?.stock_qty ?? 0),
            workshop_name: bestOffer?.workshop?.business_name || 'Importación Directa APEX CR',
            location: bestOffer?.workshop
              ? `${bestOffer.workshop.canton}, ${bestOffer.workshop.province}`
              : 'San José / Envío Nacional CR',
          };
        });

        let replyText = '';
        if (formattedMatches.length > 0) {
          const lines = formattedMatches.map(
            (m, idx) =>
              `${idx + 1}. *${m.name}* (${m.oem_code})\n` +
              `   Moto: ${m.motorcycle}\n` +
              `   Precio: ₡${m.price_crc.toLocaleString('es-CR')} ($${m.price_usd.toFixed(2)} USD)\n` +
              `   Disponibilidad: ${m.stock_qty > 0 ? `${m.stock_qty} und. en ${m.workshop_name} (${m.location})` : `Bajo pedido OEM (${m.workshop_name})`}`
          );
          replyText =
            `Hola ${incoming.sender_name}, aquí tienes las opciones OEM verificadas (TC BCCR ₡${sellRate.toFixed(2)}):\n\n` +
            lines.join('\n\n') +
            `\n\nResponde con el código OEM para reservar o cotizar envío puerta a puerta en Costa Rica.`;
        } else {
          replyText =
            `Hola ${incoming.sender_name}, soy el asistente de WhatsApp de *APEX OEM CR*. ` +
            `No encontré una coincidencia exacta para "${incoming.message || 'tu consulta'}". ` +
            `Indícame el código OEM (ej. B2W-15100-00-00) o el nombre del repuesto y tu moto (ej. Yamaha YZ450F pistón, Honda CRF450R horquilla) y te cotizo en USD y colones (TC BCCR ₡${sellRate.toFixed(2)}).`;
        }

        const deliveryStatus = await waClient.sendTextMessage({
          to: incoming.phone,
          text: replyText,
        });

        if (auditModel && typeof auditModel.create === 'function') {
          await auditModel
            .create({
              actor_id: req.user?.id || null,
              actor_role: req.user?.role || req.webhookChannel || 'whatsapp_bot',
              action: 'WHATSAPP_BOT_REPLY',
              entity_type: 'ExternalIntegration',
              entity_id: incoming.phone || 'whatsapp',
              details: {
                channel: req.webhookChannel || incoming.channel,
                query: incoming.message,
                matches_count: formattedMatches.length,
                simulated: Boolean(deliveryStatus.simulated),
              },
            })
            .catch(() => {});
        }

        return res.status(200).json({
          success: true,
          data: {
            channel: req.webhookChannel || incoming.channel,
            exchange_rate_used: sellRate,
            reply_text: replyText,
            matched_parts: formattedMatches,
            delivery_status: deliveryStatus,
            whatsapp_link: buildWhatsAppDirectLink({
              message: `Hola APEX OEM CR, consulta desde portal: ${incoming.message || incoming.oem_code || ''}`,
            }),
          },
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}

export const webhookController = createWebhookController();
export const verifyWhatsAppWebhook = (...args) => webhookController.verifyWhatsAppWebhook(...args);
export const receiveWhatsAppMessage = (...args) => webhookController.receiveWhatsAppMessage(...args);
export default webhookController;
