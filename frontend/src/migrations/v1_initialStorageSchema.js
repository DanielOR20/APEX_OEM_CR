/**
 * Migración v1: normaliza claves de sesión (`apex_token`, `apex_user`) manteniendo
 * compatibilidad con claves heredadas (`apex_oem_cr_token`, `apex_oem_cr_user`)
 * y preferencias visuales de la interfaz.
 */
export const migrationId = 'v1_initialStorageSchema';
export const targetVersion = 1;

export const UI_PREFS_KEY = 'apex_ui_prefs';
export const CANONICAL_TOKEN_KEY = 'apex_token';
export const CANONICAL_USER_KEY = 'apex_user';
export const LEGACY_TOKEN_KEY = 'apex_oem_cr_token';
export const LEGACY_USER_KEY = 'apex_oem_cr_user';

export function up(storage = globalThis?.localStorage) {
  if (!storage) return { migrated: false, reason: 'storage_unavailable' };

  const token = storage.getItem(CANONICAL_TOKEN_KEY) || storage.getItem(LEGACY_TOKEN_KEY);
  const userRaw = storage.getItem(CANONICAL_USER_KEY) || storage.getItem(LEGACY_USER_KEY);

  if (token) {
    storage.setItem(CANONICAL_TOKEN_KEY, token);
    storage.setItem(LEGACY_TOKEN_KEY, token);
  }
  if (userRaw) {
    storage.setItem(CANONICAL_USER_KEY, userRaw);
    storage.setItem(LEGACY_USER_KEY, userRaw);
  }

  let prefs = { theme: 'apple-ios-light', currencyPrimary: 'CRC', layoutFixed: true };
  try {
    const existing = JSON.parse(storage.getItem(UI_PREFS_KEY) || 'null');
    if (existing && typeof existing === 'object') {
      prefs = { ...prefs, ...existing };
    }
  } catch {
    // Reemplaza preferencias corruptas con defaults limpios
  }
  storage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));

  return { migrated: true, version: targetVersion, hasSession: Boolean(token && userRaw) };
}
