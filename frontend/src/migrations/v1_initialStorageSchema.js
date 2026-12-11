/**
 * Migración v1: purga claves heredadas de JWT (`apex_token`, `apex_oem_cr_token`)
 * del almacenamiento web (el JWT ya no se persiste en Web Storage; la sesión usa
 * cookie httpOnly y memoria RAM) y normaliza preferencias visuales (`apex_ui_prefs`).
 */
export const migrationId = 'v1_initialStorageSchema';
export const targetVersion = 1;

export const UI_PREFS_KEY = 'apex_ui_prefs';
export const CANONICAL_USER_KEY = 'apex_user';
export const LEGACY_USER_KEY = 'apex_oem_cr_user';
export const LEGACY_TOKEN_KEYS = ['apex_token', 'apex_oem_cr_token'];

export function purgeLegacyTokenStorage(storage = globalThis?.localStorage) {
  for (const target of [storage, globalThis?.sessionStorage]) {
    if (!target) continue;
    for (const key of LEGACY_TOKEN_KEYS) {
      try {
        target.removeItem(key);
      } catch {
        // Ignora bloqueos de almacenamiento del navegador
      }
    }
  }
}

export function up(storage = globalThis?.localStorage) {
  if (!storage) return { migrated: false, reason: 'storage_unavailable' };

  purgeLegacyTokenStorage(storage);

  const userRaw = storage.getItem(CANONICAL_USER_KEY) || storage.getItem(LEGACY_USER_KEY);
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

  return { migrated: true, version: targetVersion, hasSession: Boolean(userRaw) };
}
