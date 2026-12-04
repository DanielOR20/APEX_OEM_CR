import mysql from 'mysql2/promise';
import { Sequelize } from 'sequelize';
import { env } from './env.js';

const DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;

/**
 * Formatea errores de conexión MySQL sin exponer credenciales sensibles.
 */
function formatDatabaseError(error) {
  const code = error?.code || error?.original?.code || 'DB_ERROR';
  if (code === 'ECONNREFUSED') {
    return `No se pudo conectar a MySQL en ${env.db.host}:${env.db.port} (ECONNREFUSED). Verifica que el servicio MySQL esté iniciado.`;
  }
  if (code === 'EACCES') {
    return `Conexión de red bloqueada hacia MySQL en ${env.db.host}:${env.db.port} (EACCES).`;
  }
  if (code === 'ER_ACCESS_DENIED_ERROR') {
    return `Acceso denegado para el usuario '${env.db.user}' en MySQL (${env.db.host}:${env.db.port}). Revisa DB_USER y DB_PASSWORD en .env.`;
  }
  return `${error?.message || 'Error desconocido al conectar con MySQL'} (${code})`;
}

export function resolveDatabaseSslOptions(dbConfig = env.db, nodeEnv = env.nodeEnv) {
  const useSsl = Boolean(dbConfig?.ssl) || String(nodeEnv || '').toLowerCase() === 'production';
  if (!useSsl) return {};
  return {
    ssl: {
      require: true,
      rejectUnauthorized: Boolean(dbConfig?.sslRejectUnauthorized),
    },
  };
}

export const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'mysql',
  dialectOptions: {
    allowPublicKeyRetrieval: true,
    ...resolveDatabaseSslOptions(),
  },
  logging: env.db.logging ? (msg) => console.debug(`[Sequelize] ${msg}`) : false,
  timezone: '-06:00',
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  },
});

/**
 * Crea la base de datos objetivo si no existe utilizando mysql2/promise
 * antes de inicializar y autenticar Sequelize.
 */
export async function ensureDatabaseExists() {
  if (!DB_NAME_PATTERN.test(env.db.name)) {
    throw new Error(`Nombre de base de datos inválido: "${env.db.name}". Solo se permiten caracteres alfanuméricos y guion bajo.`);
  }

  let connection;
  try {
    connection = await mysql.createConnection({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      allowPublicKeyRetrieval: true,
      ...resolveDatabaseSslOptions(),
    });

    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.db.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

/**
 * Inicializa la conexión Sequelize asegurando primero que la base de datos exista,
 * ejecutando authenticate() y sincronizando modelos si sync=true.
 */
export async function connectDatabase({ sync = env.db.sync } = {}) {
  try {
    await ensureDatabaseExists();
    await sequelize.authenticate();

    if (sync) {
      await sequelize.sync({ alter: true });
    }

    return {
      connected: true,
      database: env.db.name,
      host: env.db.host,
      port: env.db.port,
      synced: Boolean(sync),
    };
  } catch (error) {
    const friendlyMessage = formatDatabaseError(error);
    const wrappedError = new Error(friendlyMessage);
    wrappedError.code = error?.code || error?.original?.code || 'DB_CONNECTION_FAILED';
    wrappedError.cause = error;
    throw wrappedError;
  }
}

/**
 * Verifica el estado actual de conexión con MySQL para el endpoint /health.
 */
export async function checkDatabaseHealth() {
  try {
    await sequelize.authenticate();
    return {
      connected: true,
      status: 'up',
      database: env.db.name,
      dialect: sequelize.getDialect(),
    };
  } catch (error) {
    return {
      connected: false,
      status: 'down',
      database: env.db.name,
      dialect: sequelize.getDialect(),
      error: formatDatabaseError(error),
    };
  }
}

export default sequelize;
