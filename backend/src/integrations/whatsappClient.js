import { env } from '../config/env.js';
import { timingSafeEqualStr } from '../middlewares/webhookAuthMiddleware.js';

export function buildWhatsAppDirectLink({
  phone = env.integrations.whatsapp.businessNumber || '50680002739',
  message = 'Hola APEX OEM CR, necesito consultar disponibilidad de un repuesto OEM.',
} = {}) {
  const digits = String(phone || '50680002739').replace(/\D/g, '') || '50680002739';
  return `https://wa.me/${digits}?text=${encodeURIComponent(String(message || '').trim())}`;
}

export function extractIncomingWhatsAppPayload(body = {}) {
  // Formato Meta WhatsApp Cloud API webhook
  const metaValue = body?.entry?.[0]?.changes?.[0]?.value;
  if (metaValue) {
    if (Array.isArray(metaValue.statuses) && (!metaValue.messages || metaValue.messages.length === 0)) {
      return { kind: 'status_update', statuses: metaValue.statuses };
    }
    const msg = metaValue.messages?.[0];
    const contact = metaValue.contacts?.[0];
    if (msg) {
      const text =
        msg.text?.body ||
        msg.button?.text ||
        msg.interactive?.button_reply?.title ||
        msg.interactive?.list_reply?.title ||
        '';
      return {
        kind: 'message',
        channel: 'meta_cloud_api',
        phone: String(msg.from || '').trim(),
        sender_name: String(contact?.profile?.name || 'Cliente WhatsApp').trim(),
        message_id: msg.id || null,
        message: String(text).trim(),
      };
    }
  }

  // Formato directo n8n / simulador interactivo web
  const phone = String(body.phone || body.from || '50680000000').trim();
  const message = String(body.message || body.text || body.query || '').trim();
  return {
    kind: 'message',
    channel: body.channel || 'web_or_n8n',
    phone,
    sender_name: String(body.sender_name || body.name || 'Cliente APEX').trim(),
    message_id: body.message_id || null,
    message,
    oem_code: body.oem_code ? String(body.oem_code).trim() : null,
    part_id: body.part_id || null,
    motorcycle: body.motorcycle ? String(body.motorcycle).trim() : null,
  };
}

export function createWhatsAppClient({
  config = env.integrations.whatsapp,
  fetchFn = globalThis.fetch,
} = {}) {
  return {
    verifyWebhookSubscription(query = {}) {
      const mode = query['hub.mode'];
      const token = query['hub.verify_token'];
      const challenge = query['hub.challenge'];

      if (mode !== 'subscribe' || !challenge) {
        return {
          ok: false,
          statusCode: 400,
          reason: 'Parámetros hub.mode o hub.challenge inválidos.',
        };
      }

      if (!timingSafeEqualStr(token, config.verifyToken)) {
        return {
          ok: false,
          statusCode: 403,
          reason: 'Token hub.verify_token no coincide.',
        };
      }

      return {
        ok: true,
        statusCode: 200,
        challenge: String(challenge),
      };
    },

    async sendTextMessage({ to, text }) {
      const cleanTo = String(to || '').replace(/\D/g, '');
      const cleanText = String(text || '').trim();

      if (!cleanText) {
        return { ok: false, reason: 'El mensaje de salida está vacío.' };
      }

      if (!config.accessToken || !config.phoneNumberId) {
        return {
          ok: true,
          simulated: true,
          provider: 'whatsapp_cloud_simulator',
          to: cleanTo || config.businessNumber,
          message_preview: cleanText,
          reason: 'WHATSAPP_ACCESS_TOKEN o WHATSAPP_PHONE_NUMBER_ID no configurados en .env.',
        };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs || 6000);
      const startedAt = Date.now();

      try {
        const endpoint = `https://graph.facebook.com/${config.apiVersion || 'v20.0'}/${config.phoneNumberId}/messages`;
        const response = await fetchFn(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanTo,
            type: 'text',
            text: {
              preview_url: false,
              body: cleanText.slice(0, 4096),
            },
          }),
          signal: controller.signal,
        });

        const payload = await response.json().catch(() => ({}));
        const latency_ms = Date.now() - startedAt;

        if (!response.ok) {
          return {
            ok: false,
            simulated: false,
            provider: 'meta_whatsapp_cloud_api',
            statusCode: response.status,
            latency_ms,
            reason: payload?.error?.message || `Error HTTP ${response.status} en Meta WhatsApp API.`,
          };
        }

        return {
          ok: true,
          simulated: false,
          provider: 'meta_whatsapp_cloud_api',
          latency_ms,
          to: cleanTo,
          whatsapp_message_id: payload?.messages?.[0]?.id || null,
        };
      } catch (error) {
        return {
          ok: false,
          simulated: false,
          provider: 'meta_whatsapp_cloud_api',
          latency_ms: Date.now() - startedAt,
          reason: error?.name === 'AbortError'
            ? 'Tiempo de espera agotado conectando con Meta WhatsApp Cloud API.'
            : error?.message || 'Fallo de red hacia WhatsApp Cloud API.',
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const whatsappClient = createWhatsAppClient();
export default whatsappClient;
