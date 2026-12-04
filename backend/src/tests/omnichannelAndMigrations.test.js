import crypto from 'node:crypto';
import {
  buildWhatsAppDirectLink,
  createWhatsAppClient,
  extractIncomingWhatsAppPayload,
} from '../integrations/whatsappClient.js';
import {
  createGmailClient,
  renderLoyaltyVoucherHtml,
  renderMotorHoursAlertHtml,
  renderOrderConfirmationHtml,
  renderPrivacyBackupHtml,
  renderQuoteEmailHtml,
} from '../integrations/gmailClient.js';
import { createYouTubeClient } from '../integrations/youtubeClient.js';
import { createWebhookController } from '../controllers/webhookController.js';
import { requestSanitizer } from '../middlewares/requestSanitizer.js';
import { createCorsOriginValidator } from '../app.js';
import { resolveDatabaseSslOptions } from '../config/database.js';
import { createLoyaltyService } from '../services/loyaltyService.js';
import { createMotorHoursValidationService } from '../services/motorHours/motorHoursValidationService.js';
import * as migrationCore from '../migrations/202612010001-create-core-schema.js';
import * as migrationMedia from '../migrations/202612010002-add-media-and-integrations.js';

describe('Omnichannel Integrations (WhatsApp, Gmail, YouTube) & Security Middlewares', () => {
  test('WhatsApp client verifies Meta subscription challenge and parses both Meta Cloud API and simulator payloads', async () => {
    const waClient = createWhatsAppClient({
      config: {
        verifyToken: 'my_verify_token_123',
        accessToken: 'meta_token_abc',
        phoneNumberId: '100998877',
        businessNumber: '50680002739',
        apiVersion: 'v20.0',
        timeoutMs: 2000,
      },
      fetchFn: async () => ({
        ok: true,
        status: 200,
        async json() {
          return { messages: [{ id: 'wamid.HBgLMjAyNg==' }] };
        },
      }),
    });

    const okVerify = waClient.verifyWebhookSubscription({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'my_verify_token_123',
      'hub.challenge': '9918273645',
    });
    expect(okVerify).toEqual({ ok: true, statusCode: 200, challenge: '9918273645' });

    const badVerify = waClient.verifyWebhookSubscription({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'wrong_token',
      'hub.challenge': '9918273645',
    });
    expect(badVerify.ok).toBe(false);
    expect(badVerify.statusCode).toBe(403);

    const parsedMeta = extractIncomingWhatsAppPayload({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: 'Carlos Moto' } }],
                messages: [{ from: '50688112233', id: 'wamid.1', text: { body: 'B2W-15100-00-00' } }],
              },
            },
          ],
        },
      ],
    });
    expect(parsedMeta).toMatchObject({
      kind: 'message',
      phone: '50688112233',
      sender_name: 'Carlos Moto',
      message: 'B2W-15100-00-00',
    });

    const sent = await waClient.sendTextMessage({ to: '50688112233', text: 'Disponible en San José' });
    expect(sent.ok).toBe(true);
    expect(sent.simulated).toBe(false);
    expect(sent.whatsapp_message_id).toBe('wamid.HBgLMjAyNg==');
    expect(buildWhatsAppDirectLink({ message: 'Hola APEX' })).toContain('https://wa.me/50680002739?text=');
  });

  test('Webhook controller queries OEM parts + BCCR rate and replies cleanly', async () => {
    const controller = createWebhookController({
      waClient: {
        verifyWebhookSubscription: () => ({ ok: true, statusCode: 200, challenge: 'ok' }),
        async sendTextMessage({ to, text }) {
          return { ok: true, simulated: true, to, message_preview: text };
        },
      },
      rateService: {
        async getCurrentRate() {
          return { sell_rate: 515.0, source: 'BCCR' };
        },
      },
      partModel: {
        async findAll() {
          return [
            {
              id: 10,
              oem_code: 'B2W-11631-00-00',
              name: 'Kit de Pistón Forjado OEM',
              reference_usd: 145,
              motorcycle: { brand: 'Yamaha', model: 'YZ450F', year: 2024 },
              workshopOffers: [
                {
                  stock_qty: 4,
                  price_usd: 150,
                  price_crc: 77250,
                  workshop: { business_name: 'Moto Pro Escazú', province: 'San José', canton: 'Escazú' },
                },
              ],
            },
          ];
        },
      },
      auditModel: null,
    });

    let statusCode = 0;
    let jsonPayload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        jsonPayload = body;
        return this;
      },
    };

    await controller.receiveWhatsAppMessage(
      {
        body: { phone: '50688887777', sender_name: 'Ana', message: 'Pistón YZ450F' },
        webhookChannel: 'web_simulator',
      },
      res,
      (err) => {
        throw err;
      }
    );

    expect(statusCode).toBe(200);
    expect(jsonPayload.success).toBe(true);
    expect(jsonPayload.data.matched_parts).toHaveLength(1);
    expect(jsonPayload.data.reply_text).toContain('Kit de Pistón Forjado OEM');
    expect(jsonPayload.data.reply_text).toContain('Moto Pro Escazú');
    expect(jsonPayload.data.exchange_rate_used).toBe(515);
  });

  test('Gmail client renders escaped HTML templates and supports OAuth REST & fallback mode', async () => {
    const htmlOrder = renderOrderConfirmationHtml({
      orderCode: 'APEX-2026-001',
      buyerName: 'Luis <script>alert(1)</script>',
      partName: 'Horquilla KYB',
      oemCode: 'B2W-23102-00-00',
      workshopName: 'Taller Central',
      totalUsd: 120,
      totalCrc: 61536,
      exchangeRate: 512.8,
    });
    expect(htmlOrder).toContain('APEX-2026-001');
    expect(htmlOrder).not.toContain('<script>');
    expect(htmlOrder).toContain('&lt;script&gt;');

    expect(renderQuoteEmailHtml({ oemCode: 'CRF-450' })).toContain('CRF-450');
    expect(renderPrivacyBackupHtml({ email: 'u@test.cr', requestId: 'ARCO-99' })).toContain('Ley N.° 8968');

    const fallbackClient = createGmailClient({ config: { user: '', appPassword: '', accessToken: '' } });
    const fbRes = await fallbackClient.sendEmail({
      to: 'comprador@apex.cr',
      subject: 'Prueba',
      html: htmlOrder,
    });
    expect(fbRes.ok).toBe(true);
    expect(fbRes.simulated).toBe(true);

    const restClient = createGmailClient({
      config: { accessToken: 'oauth_acc_123', user: 'noreply@apex.cr', fromName: 'APEX OEM CR' },
      fetchFn: async () => ({
        ok: true,
        status: 200,
        async json() {
          return { id: 'gmail_msg_42' };
        },
      }),
    });
    const sent = await restClient.sendEmail({
      to: 'comprador@apex.cr',
      subject: 'Confirmación',
      html: htmlOrder,
    });
    expect(sent.ok).toBe(true);
    expect(sent.simulated).toBe(false);
    expect(sent.message_id).toBe('gmail_msg_42');
  });

  test('YouTube client uses Data API v3 when key provided and falls back to curated guides otherwise', async () => {
    const curatedClient = createYouTubeClient({ config: { apiKey: '' } });
    const fb = await curatedClient.searchTutorials('Yamaha YZ450F válvula culata', { maxResults: 3 });
    expect(fb.ok).toBe(true);
    expect(fb.source).toBe('CURATED_TECHNICAL_GUIDES');
    expect(fb.videos.length).toBe(3);
    expect(fb.videos[0].embedUrl).toContain('https://www.youtube.com/embed/');

    const apiClient = createYouTubeClient({
      config: { apiKey: 'AIzaTestKey', timeoutMs: 2000 },
      fetchFn: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            items: [
              {
                id: { videoId: 'QXDykLfA9rA' },
                snippet: {
                  title: 'YZ450F Valve Service',
                  channelTitle: 'Rocky Mountain ATV MC',
                  description: 'Tutorial técnico',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/QXDykLfA9rA/hqdefault.jpg' } },
                },
              },
            ],
          };
        },
      }),
    });
    const live = await apiClient.searchTutorials('YZ450F valves');
    expect(live.source).toBe('YOUTUBE_DATA_API_V3');
    expect(live.videos[0].videoId).toBe('QXDykLfA9rA');
  });

  test('Request sanitizer, multi-origin CORS validator, and Sequelize migrations are valid', () => {
    const req = {
      body: { msg: 'Hola <script>evil()</script>', password: '<keepSecret>' },
      params: { code: 'javascript:alert(1)B2W' },
      query: { q: 'pistón' },
    };
    requestSanitizer(req, {}, () => {});
    expect(req.body.msg).not.toContain('<script>');
    expect(req.body.password).toBe('<keepSecret>');
    expect(req.params.code).not.toContain('javascript:');

    const validator = createCorsOriginValidator([
      'https://apex-oem.vercel.app',
      'https://*.preview-apex.vercel.app',
    ]);
    validator('https://apex-oem.vercel.app', (err, allow) => {
      expect(err).toBeNull();
      expect(allow).toBe(true);
    });
    validator('https://pr12.preview-apex.vercel.app', (err, allow) => {
      expect(err).toBeNull();
      expect(allow).toBe(true);
    });
    validator('https://evil.com', (err) => {
      expect(err).toBeTruthy();
      expect(err.statusCode).toBe(403);
    });

    expect(typeof migrationCore.up).toBe('function');
    expect(typeof migrationCore.down).toBe('function');
    expect(typeof migrationMedia.up).toBe('function');
    expect(typeof migrationMedia.down).toBe('function');
    expect(crypto.createHash('sha256').update('ok').digest('hex')).toHaveLength(64);
  });

  test('Cloud MySQL SSL config activates in production/DB_SSL=true and Gmail hooks fire for vouchers and hour meter alerts', async () => {
    expect(resolveDatabaseSslOptions({ ssl: false, sslRejectUnauthorized: false }, 'development')).toEqual({});
    expect(resolveDatabaseSslOptions({ ssl: true, sslRejectUnauthorized: false }, 'development')).toEqual({
      ssl: { require: true, rejectUnauthorized: false },
    });
    expect(resolveDatabaseSslOptions({ ssl: false, sslRejectUnauthorized: false }, 'production')).toEqual({
      ssl: { require: true, rejectUnauthorized: false },
    });

    const voucherHtml = renderLoyaltyVoucherHtml({
      buyerName: 'Ana <script>x()</script>',
      voucherCode: 'APEX-MANT-12AB34',
      workshopName: 'MotoASAP Performance CR',
      agreementCode: 'APEX-CONV-001-SJ',
    });
    expect(voucherHtml).toContain('APEX-MANT-12AB34');
    expect(voucherHtml).not.toContain('<script>');

    const alertHtml = renderMotorHoursAlertHtml({
      buyerName: 'Daniel',
      motorcycleLabel: 'Yamaha YZ450F 2024',
      totalEngineHours: 29.5,
      alertTitle: 'Refrescamiento Válvulas',
      progressPct: 98,
      hoursRemaining: 0.5,
    });
    expect(alertHtml).toContain('29.5 h');
    expect(alertHtml).toContain('98%');

    const sentEmails = [];
    const mockEmailClient = {
      async sendEmail(msg) {
        sentEmails.push(msg);
        return { ok: true, simulated: true };
      },
    };

    const loyaltyWithHook = createLoyaltyService({
      accountModel: {
        async findAll() {
          return [
            {
              id: 1,
              user_id: 5,
              motorcycle_id: 1,
              oil_change_count: 4,
              free_vouchers_available: 1,
              free_vouchers_redeemed: 0,
              async update(patch) {
                Object.assign(this, patch);
                return this;
              },
            },
          ];
        },
      },
      logModel: { async create(d) { return { id: 9, ...d }; } },
      workshopModel: {
        async findByPk() {
          return {
            id: 2,
            business_name: 'MotoASAP',
            province: 'San José',
            canton: 'Curridabat',
            approval_status: 'aprobado',
            agreement_status: 'active',
            participates_in_loyalty: true,
            agreement_code: 'APEX-CONV-001-SJ',
            loyalty_reimbursement_crc: 28000,
          };
        },
      },
      userModel: { async findByPk() { return { id: 5, email: 'rider@apex.cr', full_name: 'Rider' }; } },
      auditModel: null,
      emailClient: mockEmailClient,
      runInTransaction: async (cb) => cb({ id: 'tx' }),
    });

    await loyaltyWithHook.redeemVoucher(5, { workshop_id: 2 });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe('rider@apex.cr');
    expect(sentEmails[0].html).toContain('APEX-MANT-');

    const garageRec = {
      id: 3,
      user_id: 5,
      motorcycle_id: 1,
      total_engine_hours: 20,
      hours_offset: 0,
      motorcycle: { brand: 'Yamaha', model: 'YZ450F', year: 2024 },
      async update(p) { Object.assign(this, p); return this; },
    };
    const hoursWithHook = createMotorHoursValidationService({
      garageModel: { async findOne() { return garageRec; } },
      motoModel: {},
      deviceModel: { async findOne() { return null; }, async create(d) { return { id: 1, ...d }; } },
      readingModel: {
        async findOne() { return null; },
        async findAll() { return []; },
        async create(d) { return { id: 1, ...d }; },
      },
      planModel: {
        async findAll() {
          return [
            {
              id: 7,
              motorcycle_id: 1,
              user_id: 5,
              task_title: 'Cambio de Aceite Motor',
              system_name: 'Motor',
              interval_hours: 30,
              last_service_hours: 0,
              warning_threshold_pct: 80,
            },
          ];
        },
      },
      hardwareModel: {},
      auditModel: null,
      userModel: { async findByPk() { return { id: 5, email: 'rider@apex.cr', full_name: 'Rider' }; } },
      emailClient: mockEmailClient,
      runInTransaction: async (cb) => cb({ id: 'tx-mh' }),
    });

    await hoursWithHook.syncReading(5, {
      motorcycle_id: 1,
      capture_method: 'manual',
      reading_hours: 28.5,
      idempotency_key: 'hook-alert-28-5',
    });
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[1].subject).toContain('Alerta Horómetro');
  });
});
