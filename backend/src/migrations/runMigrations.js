import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DataTypes, Sequelize } from 'sequelize';
import { ensureDatabaseExists, sequelize } from '../config/database.js';
import '../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SequelizeMeta = sequelize.define(
  'SequelizeMeta',
  {
    name: {
      type: DataTypes.STRING(190),
      primaryKey: true,
      allowNull: false,
    },
  },
  {
    tableName: 'SequelizeMeta',
    timestamps: false,
  }
);

export async function runPendingMigrations({ migrationsDir = __dirname } = {}) {
  await ensureDatabaseExists();
  await sequelize.authenticate();
  await SequelizeMeta.sync();

  const queryInterface = sequelize.getQueryInterface();
  const appliedRows = await SequelizeMeta.findAll({
    order: [['name', 'ASC']],
    raw: true,
  });
  const appliedSet = new Set(appliedRows.map((row) => row.name));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => /^\d{12}-.*\.js$/i.test(f))
    .sort();

  const executed = [];
  const skipped = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }

    const migrationUrl = pathToFileURL(path.join(migrationsDir, file)).href;
    const mod = await import(migrationUrl);
    if (typeof mod.up === 'function') {
      await mod.up({ queryInterface, Sequelize });
    }
    await SequelizeMeta.create({ name: file });
    executed.push(file);
  }

  return { executed, skipped };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runPendingMigrations()
    .then(async (summary) => {
      console.log(
        '[Migrations] Sequelize ejecutado correctamente:',
        JSON.stringify(summary, null, 2)
      );
      await sequelize.close();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[Migrations] Error ejecutando migraciones Sequelize:', error.message);
      try {
        await sequelize.close();
      } catch {
        // Ignorar
      }
      process.exit(1);
    });
}
