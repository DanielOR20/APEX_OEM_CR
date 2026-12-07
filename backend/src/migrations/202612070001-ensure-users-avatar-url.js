export async function up({ queryInterface, Sequelize }) {
  const tableInfo = await queryInterface.describeTable('users').catch(() => null);
  if (!tableInfo) return;

  if (!tableInfo.avatar_url) {
    await queryInterface.addColumn('users', 'avatar_url', {
      type: Sequelize.STRING(512),
      allowNull: true,
    });
    return;
  }

  const currentType = String(tableInfo.avatar_url.type || '').toUpperCase();
  if (!currentType.includes('512')) {
    await queryInterface.changeColumn('users', 'avatar_url', {
      type: Sequelize.STRING(512),
      allowNull: true,
    });
  }
}

export async function down({ queryInterface }) {
  const tableInfo = await queryInterface.describeTable('users').catch(() => null);
  if (tableInfo?.avatar_url) {
    await queryInterface.removeColumn('users', 'avatar_url');
  }
}
