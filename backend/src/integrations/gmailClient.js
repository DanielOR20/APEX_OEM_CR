import tls from 'node:tls';
import { env } from '../config/env.js';

function escapeHtml(raw = '') {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUsd(val) {
  const num = Number(val);
  return Number.isFinite(num) ? `$${num.toFixed(2)}` : '$0.00';
}

function formatCrc(val) {
  const num = Number(val);
  return Number.isFinite(num) ? `₡${Math.round(num).toLocaleString('es-CR')}` : '₡0';
}

function wrapAppleEmailShell({ badge, title, subtitle, bodyHtml, footerNote }) {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#F5F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;color:#18181B;">
  <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:20px;overflow:hidden;">
    <div style="padding:24px 28px;border-bottom:1px solid #E5E7EB;background:#FFFFFF;">
      <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:#F3E8FF;color:#6D28D9;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
        ${escapeHtml(badge)}
      </div>
      <h1 style="margin:12px 0 4px;font-size:20px;font-weight:700;color:#09090B;">${escapeHtml(title)}</h1>
      <p style="margin:0;font-size:13px;color:#52525B;">${escapeHtml(subtitle)}</p>
    </div>
    <div style="padding:24px 28px;font-size:13px;line-height:1.6;color:#18181B;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 28px;background:#F5F5F7;border-top:1px solid #E5E7EB;font-size:11px;color:#52525B;">
      <strong>APEX OEM CR</strong> · Repuestos Originales de Motocicleta en Costa Rica<br/>
      ${escapeHtml(footerNote || 'Notificación transaccional automática verificada conforme a la Ley N.° 8968 y normativa BCCR.')}
    </div>
  </div>
</body>
</html>`;
}

export function renderOrderConfirmationHtml({
  orderCode = 'APEX-OEM',
  buyerName = 'Cliente APEX',
  partName = 'Repuesto OEM',
  oemCode = 'OEM',
  workshopName = 'Taller Autorizado CR',
  acquisitionMode = 'logistica_integral',
  totalUsd = 0,
  totalCrc = 0,
  exchangeRate = 512.8,
} = {}) {
  const modeLabel =
    acquisitionMode === 'contacto_directo'
      ? 'Contacto Directo en Taller CR'
      : 'Logística Integral Puerta a Puerta CR';

  const bodyHtml = `
    <p>Hola <strong>${escapeHtml(buyerName)}</strong>, tu orden ha sido registrada exitosamente.</p>
    <div style="background:#F5F5F7;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:8px;"><span style="color:#52525B;">Código de Orden:</span> <strong style="color:#6D28D9;">${escapeHtml(orderCode)}</strong></div>
      <div style="margin-bottom:8px;"><span style="color:#52525B;">Repuesto:</span> <strong>${escapeHtml(partName)}</strong> (${escapeHtml(oemCode)})</div>
      <div style="margin-bottom:8px;"><span style="color:#52525B;">Taller Asignado:</span> <strong>${escapeHtml(workshopName)}</strong></div>
      <div style="margin-bottom:8px;"><span style="color:#52525B;">Modalidad:</span> ${escapeHtml(modeLabel)}</div>
      <div style="border-top:1px solid #E5E7EB;margin-top:10px;padding-top:10px;">
        <span style="color:#52525B;">Total Oficial:</span>
        <strong style="font-size:16px;color:#09090B;">${escapeHtml(formatCrc(totalCrc))}</strong>
        <span style="color:#52525B;">(${escapeHtml(formatUsd(totalUsd))} · TC BCCR ₡${Number(exchangeRate || 512.8).toFixed(2)})</span>
      </div>
    </div>
    <p style="margin:0;color:#52525B;">Puedes seguir cada hito de entrega o descarga desde tu panel de órdenes en APEX OEM CR.</p>
  `;

  return wrapAppleEmailShell({
    badge: 'Confirmación de Orden OEM',
    title: `Orden ${orderCode} confirmada`,
    subtitle: 'Comprobante transaccional y trazabilidad oficial',
    bodyHtml,
  });
}

export function renderQuoteEmailHtml({
  buyerName = 'Cliente APEX',
  partName = 'Repuesto OEM',
  oemCode = 'OEM',
  workshopName = 'Taller Verificado',
  totalUsd = 0,
  totalCrc = 0,
  deliveryDays = 3,
} = {}) {
  const bodyHtml = `
    <p>Hola <strong>${escapeHtml(buyerName)}</strong>, tienes un resumen actualizado de cotización OEM:</p>
    <div style="background:#F5F5F7;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Pieza OEM:</span> <strong>${escapeHtml(partName)}</strong> (${escapeHtml(oemCode)})</div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Taller:</span> ${escapeHtml(workshopName)}</div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Tiempo estimado:</span> ${escapeHtml(String(deliveryDays))} día(s) hábiles</div>
      <div style="border-top:1px solid #E5E7EB;margin-top:10px;padding-top:10px;">
        <span style="color:#52525B;">Monto Referencial:</span>
        <strong style="color:#6D28D9;">${escapeHtml(formatCrc(totalCrc))}</strong>
        <span style="color:#52525B;">(${escapeHtml(formatUsd(totalUsd))})</span>
      </div>
    </div>
  `;

  return wrapAppleEmailShell({
    badge: 'Cotización OEM Verificada',
    title: `Cotización ${oemCode}`,
    subtitle: partName,
    bodyHtml,
  });
}

export function renderPrivacyBackupHtml({
  fullName = 'Titular de Datos',
  email = '',
  requestType = 'respaldo_arco',
  requestId = 'ARCO-CR',
} = {}) {
  const bodyHtml = `
    <p>Estimado/a <strong>${escapeHtml(fullName)}</strong>,</p>
    <p>Confirmamos el registro de tu solicitud de protección de datos personales al amparo de la <strong>Ley N.° 8968 de Costa Rica</strong>.</p>
    <div style="background:#F5F5F7;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Gestión:</span> <strong>${escapeHtml(requestType)}</strong></div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Referencia:</span> <strong style="color:#6D28D9;">${escapeHtml(String(requestId))}</strong></div>
      <div><span style="color:#52525B;">Correo titular:</span> ${escapeHtml(email)}</div>
    </div>
  `;

  return wrapAppleEmailShell({
    badge: 'Privacidad Ley N.° 8968',
    title: 'Respaldo de Privacidad y Derechos ARCO',
    subtitle: 'Comprobante de gobernanza y protección de datos personales',
    bodyHtml,
  });
}

export function renderLoyaltyVoucherHtml({
  buyerName = 'Piloto APEX',
  voucherCode = 'APEX-MANT-000000',
  workshopName = 'Taller en Convenio APEX CR',
  agreementCode = 'APEX-CONV',
} = {}) {
  const bodyHtml = `
    <p>Hola <strong>${escapeHtml(buyerName)}</strong>, has completado 4 mantenimientos verificados y desbloqueaste <strong>1 Mantenimiento / Cambio de Aceite Gratis</strong>.</p>
    <div style="background:#FAF5FF;border:1px solid #DDD6FE;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:8px;"><span style="color:#52525B;">Código de Cupón Único:</span> <strong style="font-size:16px;color:#6D28D9;letter-spacing:0.06em;">${escapeHtml(voucherCode)}</strong></div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Taller Seleccionado:</span> <strong>${escapeHtml(workshopName)}</strong></div>
      <div><span style="color:#52525B;">Código de Convenio:</span> ${escapeHtml(agreementCode)}</div>
    </div>
    <p style="margin:0;color:#52525B;">Presenta este código al llegar al taller colaborador para validar y liquidar tu beneficio APEX Pass.</p>
  `;

  return wrapAppleEmailShell({
    badge: 'APEX Pass · 4 = 1 Gratis',
    title: `Cupón Gratis ${voucherCode}`,
    subtitle: 'Canje único de mantenimiento preventivo en taller colaborador',
    bodyHtml,
  });
}

export function renderMotorHoursAlertHtml({
  buyerName = 'Piloto APEX',
  motorcycleLabel = 'Motocicleta OEM',
  totalEngineHours = 0,
  alertTitle = 'Mantenimiento Preventivo',
  progressPct = 90,
  hoursRemaining = 0,
} = {}) {
  const bodyHtml = `
    <p>Hola <strong>${escapeHtml(buyerName)}</strong>, el horómetro de tu <strong>${escapeHtml(motorcycleLabel)}</strong> reporta un aviso preventivo.</p>
    <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Lectura Verificada:</span> <strong style="color:#09090B;">${Number(totalEngineHours).toFixed(1)} h</strong></div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Servicio Sugerido:</span> <strong style="color:#B45309;">${escapeHtml(alertTitle)}</strong></div>
      <div><span style="color:#52525B;">Desgaste del Intervalo:</span> <strong>${Number(progressPct)}%</strong> (${Number(hoursRemaining).toFixed(1)} h restantes)</div>
    </div>
    <p style="margin:0;color:#52525B;">Ingresa a Mi Garaje en APEX OEM CR para consultar los repuestos OEM recomendados para este intervalo.</p>
  `;

  return wrapAppleEmailShell({
    badge: 'Alerta Preventiva de Horómetro',
    title: `${alertTitle} (${Number(progressPct)}%)`,
    subtitle: `${motorcycleLabel} · ${Number(totalEngineHours).toFixed(1)} h acumuladas`,
    bodyHtml,
  });
}

export function renderPasswordResetHtml({
  fullName = 'Usuario APEX',
  email = '',
  code = '000000',
  expiresMinutes = 15,
} = {}) {
  const bodyHtml = `
    <p>Hola <strong>${escapeHtml(fullName)}</strong>, recibimos una solicitud para restablecer la contraseña de tu cuenta (${escapeHtml(email)}).</p>
    <div style="background:#FAF5FF;border:1px solid #DDD6FE;border-radius:14px;padding:18px;margin:16px 0;text-align:center;">
      <div style="font-size:11px;color:#52525B;text-transform:uppercase;letter-spacing:0.06em;">Código OTP Temporal</div>
      <div style="margin-top:6px;font-size:28px;font-weight:800;letter-spacing:0.22em;color:#6D28D9;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
        ${escapeHtml(String(code))}
      </div>
      <div style="margin-top:8px;font-size:12px;color:#18181B;">
        Válido por <strong>${Number(expiresMinutes)} minutos</strong> (un único uso).
      </div>
    </div>
    <p style="margin:0;color:#52525B;">
      <strong>Advertencia de seguridad:</strong> Si tú no solicitaste este código, ignora este mensaje y verifica el estado de tu cuenta. Nunca compartas este OTP con terceros ni con soporte telefónico.
    </p>
  `;

  return wrapAppleEmailShell({
    badge: 'Recuperación de Acceso',
    title: 'Código temporal de recuperación',
    subtitle: 'Restablecimiento seguro de contraseña en APEX OEM CR',
    bodyHtml,
  });
}

export function renderAccountDeletionConfirmationHtml({
  fullName = 'Titular de Datos',
  email = '',
  status = 'procesado',
  anonymized = false,
  requestId = 'ARCO-CR',
  retentionSummary = null,
} = {}) {
  const statusLabel = anonymized
    ? 'Cuenta anonimizada conforme a la Ley N.° 8968'
    : 'Solicitud registrada en retención legal temporal (retenido_legal)';

  const bodyHtml = `
    <p>Estimado/a <strong>${escapeHtml(fullName)}</strong>,</p>
    <p>Confirmamos que hemos procesado tu solicitud formal de baja y ejercicio de derechos ARCO sobre la cuenta asociada a <strong>${escapeHtml(email)}</strong>.</p>
    <div style="background:#F5F5F7;border:1px solid #E5E7EB;border-radius:14px;padding:16px;margin:16px 0;">
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Expediente:</span> <strong style="color:#6D28D9;">#${escapeHtml(String(requestId))}</strong></div>
      <div style="margin-bottom:6px;"><span style="color:#52525B;">Estado:</span> <strong>${escapeHtml(String(status))}</strong></div>
      <div><span style="color:#52525B;">Dictamen:</span> ${escapeHtml(statusLabel)}</div>
      ${
        retentionSummary && !anonymized
          ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #E5E7EB;color:#52525B;">Órdenes activas en tránsito: <strong>${Number(
              retentionSummary.activeTransitOrdersCount || 0
            )}</strong> · Reclamos abiertos: <strong>${Number(
              retentionSummary.openWarrantyClaimsCount || 0
            )}</strong></div>`
          : ''
      }
    </div>
    <p style="margin:0;color:#52525B;">
      ${
        anonymized
          ? 'Tus datos personales identificables fueron eliminados/anonimizados manteniendo únicamente el respaldo contable obligatorio sin PII.'
          : 'Tus datos permanecerán resguardados temporalmente hasta concluir las órdenes en tránsito o garantías activas.'
      }
    </p>
  `;

  return wrapAppleEmailShell({
    badge: 'Privacidad Ley N.° 8968',
    title: 'Confirmación de Baja de Cuenta (ARCO)',
    subtitle: 'Notificación oficial de privacidad y protección de datos',
    bodyHtml,
  });
}

function buildMimeMessage({ from, to, subject, html }) {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html, 'utf8').toString('base64'),
  ].join('\r\n');
}

async function sendViaSmtpTls({ host, port, user, pass, fromEmail, to, mimeMessage, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host }, () => {});
    let buffer = '';
    let step = 0;

    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('Tiempo de espera agotado conectando por SMTP TLS con Gmail.'));
    }, timeoutMs);

    const finish = (err, info) => {
      clearTimeout(timer);
      socket.end();
      if (err) reject(err);
      else resolve(info);
    };

    const commands = [
      () => socket.write(`EHLO apex-oem-cr.local\r\n`),
      () => socket.write(`AUTH LOGIN\r\n`),
      () => socket.write(`${Buffer.from(user, 'utf8').toString('base64')}\r\n`),
      () => socket.write(`${Buffer.from(pass, 'utf8').toString('base64')}\r\n`),
      () => socket.write(`MAIL FROM:<${fromEmail}>\r\n`),
      () => socket.write(`RCPT TO:<${to}>\r\n`),
      () => socket.write(`DATA\r\n`),
      () => socket.write(`${mimeMessage}\r\n.\r\n`),
      () => socket.write(`QUIT\r\n`),
    ];

    socket.on('error', (err) => finish(err));
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line) continue;
        if (/^\d{3}-/.test(line)) continue; // línea multilínea EHLO
        const code = Number.parseInt(line.slice(0, 3), 10);
        if (code >= 400) {
          return finish(new Error(`Error SMTP Gmail (${code}): ${line}`));
        }
        if (step < commands.length) {
          commands[step]();
          step += 1;
        } else {
          return finish(null, { accepted: true, response: line });
        }
      }
    });
  });
}

export function createGmailClient({
  config = env.integrations.gmail,
  fetchFn = globalThis.fetch,
} = {}) {
  async function resolveOAuthAccessToken() {
    if (config.accessToken) return config.accessToken;
    if (!config.clientId || !config.clientSecret || !config.refreshToken) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs || 8000);
    try {
      const res = await fetchFn('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          refresh_token: config.refreshToken,
          grant_type: 'refresh_token',
        }).toString(),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.access_token || null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async sendEmail({ to, subject, html }) {
      const cleanTo = String(to || '').trim();
      const cleanSubject = String(subject || 'Notificación APEX OEM CR').trim();
      const fromEmail = config.user || 'notificaciones@apexcr.com';
      const fromHeader = `"${config.fromName || 'APEX OEM CR'}" <${fromEmail}>`;
      const mimeMessage = buildMimeMessage({
        from: fromHeader,
        to: cleanTo,
        subject: cleanSubject,
        html,
      });

      const startedAt = Date.now();
      const oauthToken = await resolveOAuthAccessToken().catch(() => null);

      if (oauthToken) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.timeoutMs || 8000);
        try {
          const encodedRaw = Buffer.from(mimeMessage, 'utf8')
            .toString('base64')
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

          const res = await fetchFn(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${oauthToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ raw: encodedRaw }),
              signal: controller.signal,
            }
          );
          const payload = await res.json().catch(() => ({}));
          if (!res.ok) {
            return {
              ok: false,
              simulated: false,
              provider: 'gmail_rest_api',
              latency_ms: Date.now() - startedAt,
              reason: payload?.error?.message || `Error HTTP ${res.status} en Gmail API.`,
            };
          }
          return {
            ok: true,
            simulated: false,
            provider: 'gmail_rest_api',
            latency_ms: Date.now() - startedAt,
            message_id: payload.id || null,
            to: cleanTo,
            subject: cleanSubject,
          };
        } finally {
          clearTimeout(timer);
        }
      }

      if (config.user && config.appPassword) {
        try {
          const smtpResult = await sendViaSmtpTls({
            host: 'smtp.gmail.com',
            port: 465,
            user: config.user,
            pass: config.appPassword,
            fromEmail,
            to: cleanTo,
            mimeMessage,
            timeoutMs: config.timeoutMs || 8000,
          });
          return {
            ok: true,
            simulated: false,
            provider: 'gmail_smtp_tls',
            latency_ms: Date.now() - startedAt,
            to: cleanTo,
            subject: cleanSubject,
            smtp_response: smtpResult?.response || '250 OK',
          };
        } catch (err) {
          return {
            ok: false,
            simulated: false,
            provider: 'gmail_smtp_tls',
            latency_ms: Date.now() - startedAt,
            reason: err?.message || 'Error enviando por Gmail SMTP.',
          };
        }
      }

      return {
        ok: true,
        simulated: true,
        provider: 'gmail_audit_fallback',
        latency_ms: Date.now() - startedAt,
        to: cleanTo,
        subject: cleanSubject,
        reason: 'Credenciales GMAIL_USER / OAuth2 no configuradas en .env (registrado en bitácora).',
      };
    },
  };
}

export const gmailClient = createGmailClient();
export default gmailClient;
