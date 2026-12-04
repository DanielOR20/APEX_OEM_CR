import { Op } from 'sequelize';
import { User } from '../models/index.js';

async function addColumnIfMissing(queryInterface, tableName, columnName, definition) {
  const cols = await queryInterface.describeTable(tableName);
  if (!cols[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

async function addIndexIfMissing(queryInterface, tableName, fields, options) {
  const indexes = await queryInterface.showIndex(tableName);
  const exists = indexes.some((ix) => ix.name === options.name);
  if (!exists) {
    await queryInterface.addIndex(tableName, fields, options);
    return true;
  }
  return false;
}

export async function up({ queryInterface, Sequelize }) {
  // Normaliza teléfonos vacíos a NULL usando Sequelize ORM antes del índice único
  await User.update(
    { phone: null },
    { where: { phone: { [Op.or]: ['', ' '] } } }
  ).catch(() => {});

  // Extensiones de User
  await addColumnIfMissing(queryInterface, 'users', 'phone_verified', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
  await addColumnIfMissing(queryInterface, 'users', 'google_id', {
    type: Sequelize.STRING(120),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'avatar_url', {
    type: Sequelize.STRING(500),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'national_id', {
    type: Sequelize.STRING(40),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'province', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'canton', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'district', {
    type: Sequelize.STRING(80),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'exact_address', {
    type: Sequelize.TEXT,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'delivery_notes', {
    type: Sequelize.TEXT,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'users', 'completed_orders_count', {
    type: Sequelize.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await addColumnIfMissing(queryInterface, 'users', 'is_trusted_customer', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });

  await addIndexIfMissing(queryInterface, 'users', ['phone'], {
    name: 'uq_users_phone',
    unique: true,
  });
  await addIndexIfMissing(queryInterface, 'users', ['google_id'], {
    name: 'uq_users_google_id',
    unique: true,
  });

  // Extensiones de Workshop
  await addColumnIfMissing(queryInterface, 'workshops', 'agreement_status', {
    type: Sequelize.ENUM('active', 'pending', 'suspended'),
    allowNull: false,
    defaultValue: 'pending',
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'agreement_code', {
    type: Sequelize.STRING(60),
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'commission_rate', {
    type: Sequelize.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 8.0,
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'participates_in_loyalty', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'exact_address', {
    type: Sequelize.TEXT,
    allowNull: true,
  });
  await addColumnIfMissing(queryInterface, 'workshops', 'phone_whatsapp', {
    type: Sequelize.STRING(30),
    allowNull: true,
  });
}

export async function down({ queryInterface }) {
  const dropCols = async (table, cols) => {
    const existing = await queryInterface.describeTable(table);
    for (const c of cols) {
      if (existing[c]) await queryInterface.removeColumn(table, c);
    }
  };

  await dropCols('workshops', [
    'phone_whatsapp',
    'exact_address',
    'participates_in_loyalty',
    'commission_rate',
    'agreement_code',
    'agreement_status',
  ]);
  await dropCols('users', [
    'is_trusted_customer',
    'completed_orders_count',
    'delivery_notes',
    'exact_address',
    'district',
    'canton',
    'province',
    'national_id',
    'avatar_url',
    'google_id',
    'phone_verified',
  ]);
}
