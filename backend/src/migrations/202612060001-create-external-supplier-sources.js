export async function up({ queryInterface, Sequelize }) {
  const tables = await queryInterface.showAllTables();
  const normalized = new Set(
    (Array.isArray(tables) ? tables : []).map((t) =>
      typeof t === 'object' ? String(Object.values(t)[0]).toLowerCase() : String(t).toLowerCase()
    )
  );

  if (!normalized.has('external_supplier_sources')) {
    await queryInterface.createTable('external_supplier_sources', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      code: {
        type: Sequelize.STRING(60),
        allowNull: false,
        unique: true,
      },
      base_url: {
        type: Sequelize.STRING(500),
        allowNull: false,
      },
      api_type: {
        type: Sequelize.ENUM('json_rest', 'marketplace', 'b2b_feed'),
        allowNull: false,
        defaultValue: 'b2b_feed',
      },
      country_code: {
        type: Sequelize.STRING(8),
        allowNull: false,
        defaultValue: 'CR',
      },
      auth_header_name: {
        type: Sequelize.STRING(80),
        allowNull: true,
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      only_mx_enduro: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      timeout_ms: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 6000,
      },
      priority_order: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 10,
      },
      last_sync_at: {
        type: Sequelize.DATE,
        allowNull: true,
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
  }
}

export async function down({ queryInterface }) {
  await queryInterface.dropTable('external_supplier_sources');
}
