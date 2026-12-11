import { ROLE_DEFINITIONS } from '../models/Role.js';

/**
 * Migración idempotente que crea la tabla normalizada `roles`, siembra los 4 roles
 * oficiales del sistema y vincula `users.role_id` mediante clave foránea manteniendo
 * intacta la columna `users.role` por compatibilidad retroactiva.
 */
export async function up({ queryInterface, Sequelize }) {
  const tables = await queryInterface.showAllTables();
  const normalizedTables = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );

  if (!normalizedTables.has('roles')) {
    await queryInterface.createTable('roles', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      code: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      name: {
        type: Sequelize.STRING(100),
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      permissions_json: {
        type: Sequelize.JSON,
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('roles', ['code'], {
      unique: true,
      name: 'uq_roles_code',
    });
  }

  const { Role, User } = await import('../models/index.js');
  const roleIdByCode = new Map();
  for (const def of ROLE_DEFINITIONS) {
    const [roleRow] = await Role.findOrCreate({
      where: { code: def.code },
      defaults: def,
    });
    roleIdByCode.set(def.code, roleRow.id);
  }

  const usersDesc = await queryInterface.describeTable('users').catch(() => ({}));
  if (!usersDesc.role_id) {
    await queryInterface.addColumn('users', 'role_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'roles',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    await queryInterface.addIndex('users', ['role_id'], {
      name: 'idx_users_role_id',
    });
  }

  for (const [code, roleId] of roleIdByCode.entries()) {
    await User.update(
      { role_id: roleId },
      { where: { role: code, role_id: null } }
    );
  }
}

export async function down({ queryInterface }) {
  const usersDesc = await queryInterface.describeTable('users').catch(() => ({}));
  if (usersDesc.role_id) {
    await queryInterface.removeColumn('users', 'role_id');
  }
  const tables = await queryInterface.showAllTables();
  const normalizedTables = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );
  if (normalizedTables.has('roles')) {
    await queryInterface.dropTable('roles');
  }
}
