import { env, validateProductionSecrets } from './config/env.js';
import { API_PREFIX } from './config/constants.js';
import { connectDatabase, sequelize } from './config/database.js';
import './models/index.js';
import { runPendingMigrations } from './migrations/runMigrations.js';
import { ensureInitialCatalogSeeded } from './seeders/initialSeed.js';
import { generateAndSyncCatalogImages } from './seeders/fetchPartImages.js';
import { app } from './app.js';

let server;

async function startServer() {
  validateProductionSecrets();
  let dbStatus;
  try {
    dbStatus = await connectDatabase({ sync: env.db.sync });
    console.log(
      `[DB] Conectado a MySQL (${dbStatus.database} en ${dbStatus.host}:${dbStatus.port}) | sync=${dbStatus.synced}`
    );
    const migResult = await runPendingMigrations();
    if (migResult.executed?.length > 0) {
      console.log(`[Migrations] Aplicadas automáticamente: ${migResult.executed.join(', ')}`);
    }
    const seedResult = await ensureInitialCatalogSeeded({
      seedPasswords: {
        admin: process.env.SEED_ADMIN_PASSWORD,
        auditor: process.env.SEED_AUDITOR_PASSWORD,
        workshop: process.env.SEED_WORKSHOP_PASSWORD,
        buyer: process.env.SEED_BUYER_PASSWORD,
      },
    });
    if (seedResult.seeded) {
      console.log(
        `[Seed] Catálogo OEM enriquecido automáticamente al iniciar (${seedResult.partsCount} repuestos OEM disponibles).`
      );
    }
    const imageSyncResult = await generateAndSyncCatalogImages({
      skipRemote: true,
      syncDb: true,
    });
    if (imageSyncResult.updatedMotos > 0 || imageSyncResult.updatedParts > 0) {
      console.log(
        `[Images] Imágenes OEM sincronizadas en BD (${imageSyncResult.updatedMotos} motos, ${imageSyncResult.updatedParts} repuestos).`
      );
    }
  } catch (error) {
    console.error(`[DB] Advertencia de arranque: ${error.message}`);
    console.error(
      '[DB] El servidor HTTP iniciará igualmente para diagnóstico. Verifica MySQL y consulta GET /api/v1/health.'
    );
  }

  server = app.listen(env.port, () => {
    console.log(
      `[API] APEX OEM CR escuchando en http://localhost:${env.port}${API_PREFIX}/health (entorno: ${env.nodeEnv})`
    );
  });
}

async function gracefulShutdown(signal) {
  console.log(`\n[Server] Señal ${signal} recibida. Cerrando recursos...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await sequelize.close();
  process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

startServer();
