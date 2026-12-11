import crypto from 'node:crypto';
import { env } from '../config/env.js';

const CIPHER_PREFIX = 'enc:v1:';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const AES_KEY_BYTES = 32;

function resolveEncryptionKey(explicitSecret = null) {
  const activeNodeEnv = process.env.NODE_ENV || env.nodeEnv;
  const rawKey =
    explicitSecret ??
    process.env.DATA_ENCRYPTION_KEY ??
    (activeNodeEnv === env.nodeEnv ? env.security?.dataEncryptionKey : '') ??
    '';

  const trimmed = String(rawKey || '').trim();
  if (activeNodeEnv === 'production' && (!trimmed || trimmed.length < AES_KEY_BYTES)) {
    const fatalMsg =
      '[SECURITY FATAL] DATA_ENCRYPTION_KEY obligatoria en producción (mínimo 32 caracteres).';
    console.error(fatalMsg);
    throw new Error(fatalMsg);
  }

  if (trimmed) {
    if (/^[0-9a-f]{64}$/i.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }

    try {
      const asBase64 = Buffer.from(trimmed, 'base64');
      if (
        asBase64.length === AES_KEY_BYTES &&
        asBase64.toString('base64').replace(/=+$/, '') === trimmed.replace(/=+$/, '')
      ) {
        return asBase64;
      }
    } catch {
      // Continúa con derivación HKDF determinista
    }

    return Buffer.from(
      crypto.hkdfSync(
        'sha256',
        Buffer.from(trimmed, 'utf8'),
        Buffer.from('apex-oem-cr-pii-vault-salt', 'utf8'),
        Buffer.from('aes-256-gcm-pii-v1', 'utf8'),
        AES_KEY_BYTES
      )
    );
  }

  const devFallbackSecret = process.env.JWT_SECRET || env.jwt?.secret;
  if (!devFallbackSecret) {
    throw new Error('No hay clave disponible para derivar cifrado PII.');
  }

  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(String(devFallbackSecret), 'utf8'),
      Buffer.from('apex-oem-cr-dev-jwt-pii-salt', 'utf8'),
      Buffer.from('aes-256-gcm-pii-v1', 'utf8'),
      AES_KEY_BYTES
    )
  );
}

export function isEncryptedPII(value) {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX);
}

/**
 * Cifra PII en reposo con AES-256-GCM (IV aleatorio de 96 bits + AuthTag de 128 bits).
 * Es idempotente si el valor ya tiene prefijo enc:v1:.
 */
export function encryptPII(plaintext, explicitSecret = null) {
  if (plaintext === null || plaintext === undefined) return plaintext;
  const text = String(plaintext);
  if (text.length === 0) return plaintext;
  if (isEncryptedPII(text)) return text;

  const key = resolveEncryptionKey(explicitSecret);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${CIPHER_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Descifra cadenas enc:v1: con verificación de etiqueta GCM.
 * Mantiene compatibilidad hacia atrás si la fila heredada está en texto plano.
 */
export function decryptPII(ciphertext, explicitSecret = null) {
  if (ciphertext === null || ciphertext === undefined) return ciphertext;
  if (typeof ciphertext !== 'string') return ciphertext;
  if (ciphertext.length === 0 || !isEncryptedPII(ciphertext)) {
    return ciphertext;
  }

  const body = ciphertext.slice(CIPHER_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) {
    throw new Error('Formato de dato PII cifrado inválido.');
  }

  const [ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(dataHex, 'hex');

  if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error('Metadatos criptográficos AES-256-GCM inválidos.');
  }

  const key = resolveEncryptionKey(explicitSecret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Enmascara PII para vistas de auditoría, bitácoras y soporte sin exponer el valor íntegro.
 */
export function maskPII(value, kind = 'generic') {
  if (value === null || value === undefined || value === '') return null;

  let plain = String(value);
  if (isEncryptedPII(plain)) {
    try {
      plain = decryptPII(plain);
    } catch {
      return '[PII_PROTEGIDO]';
    }
  }

  const normalized = plain.trim();
  if (!normalized) return null;

  if (kind === 'national_id' || kind === 'cedula') {
    if (normalized.length <= 4) return '****';
    return `${normalized.slice(0, 1)}${'*'.repeat(Math.max(4, normalized.length - 5))}${normalized.slice(-4)}`;
  }

  if (kind === 'exact_address' || kind === 'address') {
    if (normalized.length <= 12) return '***';
    return `${normalized.slice(0, 10)}*** [DIRECCIÓN PROTEGIDA]`;
  }

  if (kind === 'email') {
    const [localPart, domain] = normalized.split('@');
    if (!domain) return '***';
    return `${localPart.slice(0, 2)}***@${domain}`;
  }

  if (kind === 'phone') {
    const digits = normalized.replace(/\D/g, '');
    if (digits.length < 4) return '****';
    return `+*** ****-${digits.slice(-4)}`;
  }

  if (normalized.length <= 4) return '****';
  return `${normalized.slice(0, 2)}${'*'.repeat(Math.max(3, normalized.length - 4))}${normalized.slice(-2)}`;
}

export default {
  encryptPII,
  decryptPII,
  maskPII,
  isEncryptedPII,
};
