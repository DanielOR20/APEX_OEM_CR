import * as v1 from './v1_initialStorageSchema.js';
import * as v2 from './v2_offlineMotorHoursQueue.js';
import * as v3 from './v3_cartAndDeliverySchema.js';

export const STORAGE_SCHEMA_VERSION_KEY = 'apex_storage_schema_version';

const MIGRATIONS = [v1, v2, v3];

let lastMigrationReport = {
  executed: [],
  skipped: [],
  currentVersion: 0,
  ranAt: null,
};

export function runStorageMigrations(storage = globalThis?.localStorage) {
  v1.purgeLegacyTokenStorage(storage);

  if (!storage) {
    lastMigrationReport = {
      executed: [],
      skipped: MIGRATIONS.map((m) => m.migrationId),
      currentVersion: 0,
      ranAt: new Date().toISOString(),
      warning: 'localStorage no disponible en este entorno.',
    };
    return lastMigrationReport;
  }

  let currentVersion = Number.parseInt(storage.getItem(STORAGE_SCHEMA_VERSION_KEY) || '0', 10) || 0;
  const executed = [];
  const skipped = [];

  for (const mig of MIGRATIONS) {
    if (currentVersion >= mig.targetVersion) {
      skipped.push(mig.migrationId);
      continue;
    }

    try {
      const result = mig.up(storage);
      currentVersion = mig.targetVersion;
      storage.setItem(STORAGE_SCHEMA_VERSION_KEY, String(currentVersion));
      executed.push({ id: mig.migrationId, version: currentVersion, result });
    } catch (error) {
      executed.push({
        id: mig.migrationId,
        version: mig.targetVersion,
        error: error?.message || 'Error migrando almacenamiento local.',
      });
    }
  }

  lastMigrationReport = {
    executed,
    skipped,
    currentVersion,
    ranAt: new Date().toISOString(),
  };

  return lastMigrationReport;
}

export function getStorageMigrationReport() {
  return lastMigrationReport;
}

export function syncSessionStorageAliases(_unusedToken, user, storage = globalThis?.localStorage) {
  v1.purgeLegacyTokenStorage(storage);
  if (!storage) return;
  if (user === null) {
    storage.removeItem(v1.LEGACY_USER_KEY);
    storage.removeItem(v1.CANONICAL_USER_KEY);
    return;
  }
  if (user) {
    let serialized;
    if (typeof user === 'string') {
      serialized = user;
    } else {
      const { token: _dropToken, accessToken: _dropAccessToken, ...safeUser } = user;
      serialized = JSON.stringify(safeUser);
    }
    storage.setItem(v1.LEGACY_USER_KEY, serialized);
    storage.setItem(v1.CANONICAL_USER_KEY, serialized);
  }
}
