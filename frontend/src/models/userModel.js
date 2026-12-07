export const ROLE_ALIASES = Object.freeze({
  taller: 'colaborador',
});

export function normalizeRoleName(role = '') {
  const clean = String(role || '').trim().toLowerCase();
  return ROLE_ALIASES[clean] || clean;
}

export function getDashboardRouteByRole(role) {
  switch (normalizeRoleName(role)) {
    case 'comprador':
      return '/comprador/catalogo';
    case 'colaborador':
      return '/taller';
    case 'admin':
      return '/admin';
    case 'auditor':
      return '/auditor';
    default:
      return '/';
  }
}

export function getRoleDisplayName(role) {
  switch (normalizeRoleName(role)) {
    case 'comprador':
      return 'Comprador';
    case 'colaborador':
      return 'Taller Colaborador';
    case 'admin':
      return 'Administrador';
    case 'auditor':
      return 'Auditor';
    default:
      return 'Visitante';
  }
}

export function hasCompleteCostaRicaDeliveryProfile(user) {
  if (!user || typeof user !== 'object') return false;
  const phoneDigits = String(user.phone || '').replace(/\D/g, '');
  return Boolean(
    String(user.full_name || '').trim().length >= 3 &&
      String(user.national_id || '').trim().length >= 9 &&
      phoneDigits.length >= 8 &&
      String(user.province || '').trim() &&
      String(user.canton || '').trim().length >= 2 &&
      String(user.district || '').trim().length >= 2 &&
      String(user.exact_address || '').trim().length >= 8
  );
}

export function getUserInitials(fullName = '') {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveAvatarUrl(rawUrl, apiBaseUrl = '') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (/^(https?:|blob:|data:)/i.test(clean)) return clean;
  if (clean.startsWith('/uploads/') && apiBaseUrl) {
    const origin = String(apiBaseUrl).replace(/\/api\/v1\/?$/, '');
    return `${origin}${clean}`;
  }
  return clean;
}

export function normalizeUser(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    id: Number(raw.id),
    full_name: String(raw.full_name || raw.name || 'Usuario APEX').trim(),
    email: String(raw.email || '').trim(),
    phone: String(raw.phone || '').trim(),
    phone_verified: Boolean(raw.phone_verified),
    google_id: raw.google_id || null,
    avatar_url: raw.avatar_url || null,
    national_id: String(raw.national_id || '').trim(),
    province: String(raw.province || '').trim(),
    canton: String(raw.canton || '').trim(),
    district: String(raw.district || '').trim(),
    exact_address: String(raw.exact_address || '').trim(),
    delivery_notes: raw.delivery_notes ? String(raw.delivery_notes) : '',
    completed_orders_count: Number(raw.completed_orders_count || 0),
    is_trusted_customer: Boolean(raw.is_trusted_customer),
    role: normalizeRoleName(raw.role || 'comprador'),
    status: raw.status || 'activo',
    delivery_complete: hasCompleteCostaRicaDeliveryProfile(raw),
  };
}
