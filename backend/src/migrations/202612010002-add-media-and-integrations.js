async function addColumnIfMissing(queryInterface, tableName, columnName, definition) {
  const cols = await queryInterface.describeTable(tableName);
  if (!cols[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
    return true;
  }
  return false;
}

async function removeColumnIfExists(queryInterface, tableName, columnName) {
  const cols = await queryInterface.describeTable(tableName);
  if (cols[columnName]) {
    await queryInterface.removeColumn(tableName, columnName);
    return true;
  }
  return false;
}

export async function up({ queryInterface, Sequelize }) {
  await addColumnIfMissing(queryInterface, 'motorcycle_catalog', 'image_url', {
    type: Sequelize.STRING(500),
    allowNull: true,
    after: 'category',
  });

  await addColumnIfMissing(queryInterface, 'oem_parts', 'image_url', {
    type: Sequelize.STRING(500),
    allowNull: true,
    after: 'reference_usd',
  });
}

export async function down({ queryInterface }) {
  await removeColumnIfExists(queryInterface, 'oem_parts', 'image_url');
  await removeColumnIfExists(queryInterface, 'motorcycle_catalog', 'image_url');
}
