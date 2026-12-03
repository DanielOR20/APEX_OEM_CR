import net from 'node:net';
import { AppError } from '../middlewares/errorHandler.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
]);

function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map((octet) => Number.parseInt(octet, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT

  return false;
}

function isPrivateOrReservedIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fe80:')) return true; // link-local
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local

  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice(7);
    if (net.isIPv4(mappedV4)) {
      return isPrivateOrReservedIpv4(mappedV4);
    }
  }

  return false;
}

/**
 * Valida que una URL externa opcional utilice exclusivamente HTTPS y no apunte
 * a redes internas, loopback ni metadatos cloud (prevención SSRF OWASP A10).
 */
export function validateSafeExternalUrl(urlString) {
  if (!urlString || typeof urlString !== 'string') {
    return { safe: false, reason: 'URL externa vacía o inválida.' };
  }

  let parsed;
  try {
    parsed = new URL(urlString.trim());
  } catch {
    return { safe: false, reason: 'Formato de URL externa inválido.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      safe: false,
      reason: `Protocolo no permitido (${parsed.protocol}). Solo se permite HTTPS en URLs externas.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      safe: false,
      reason: 'No se permiten credenciales incrustadas en la URL externa.',
    };
  }

  const rawHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !rawHost ||
    BLOCKED_HOSTNAMES.has(rawHost) ||
    rawHost.endsWith('.localhost') ||
    rawHost.endsWith('.local') ||
    rawHost.endsWith('.internal')
  ) {
    return {
      safe: false,
      reason: `Host interno o reservado bloqueado por política anti-SSRF (${rawHost}).`,
    };
  }

  const ipVersion = net.isIP(rawHost);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(rawHost)) {
    return {
      safe: false,
      reason: `Dirección IPv4 privada o reservada bloqueada por política anti-SSRF (${rawHost}).`,
    };
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(rawHost)) {
    return {
      safe: false,
      reason: `Dirección IPv6 privada o reservada bloqueada por política anti-SSRF (${rawHost}).`,
    };
  }

  return {
    safe: true,
    normalizedUrl: parsed.toString(),
    hostname: rawHost,
  };
}

/**
 * Valida una URL de evidencia opcional: permite rutas relativas locales '/uploads/...'
 * o URLs externas verificadas con validateSafeExternalUrl.
 */
export function assertSafeEvidenceOrExternalUrl(urlString) {
  if (urlString === null || urlString === undefined || String(urlString).trim() === '') {
    return null;
  }

  const trimmed = String(urlString).trim();
  if (trimmed.startsWith('/uploads/')) {
    return trimmed;
  }

  const check = validateSafeExternalUrl(trimmed);
  if (!check.safe) {
    throw new AppError(check.reason, 400, 'UNSAFE_EXTERNAL_URL');
  }

  return check.normalizedUrl;
}
