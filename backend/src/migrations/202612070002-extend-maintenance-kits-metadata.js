async function addColumnIfMissing(queryInterface, tableName, columnName, definition) {
  const columns = await queryInterface.describeTable(tableName);
  if (!columns[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

async function removeColumnIfExists(queryInterface, tableName, columnName) {
  const columns = await queryInterface.describeTable(tableName);
  if (columns[columnName]) {
    await queryInterface.removeColumn(tableName, columnName);
  }
}

export async function up({ queryInterface, Sequelize }) {
  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'code', {
    type: Sequelize.STRING(40),
    allowNull: true,
    after: 'motorcycle_id',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'interval_hours', {
    type: Sequelize.INTEGER,
    allowNull: true,
    after: 'interval_label',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'compatible_brands', {
    type: Sequelize.JSON,
    allowNull: true,
    after: 'description',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'year_from', {
    type: Sequelize.INTEGER,
    allowNull: true,
    after: 'compatible_brands',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'year_to', {
    type: Sequelize.INTEGER,
    allowNull: true,
    after: 'year_from',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'discount_percent', {
    type: Sequelize.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 0,
    after: 'year_to',
  });

  await addColumnIfMissing(queryInterface, 'maintenance_kits', 'items_spec', {
    type: Sequelize.JSON,
    allowNull: true,
    after: 'oem_part_ids',
  });
}

export async function down({ queryInterface }) {
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'items_spec');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'discount_percent');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'year_to');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'year_from');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'compatible_brands');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'interval_hours');
  await removeColumnIfExists(queryInterface, 'maintenance_kits', 'code');
}
