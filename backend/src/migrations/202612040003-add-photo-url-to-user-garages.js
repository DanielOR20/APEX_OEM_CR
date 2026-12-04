import { Op } from 'sequelize';
import { MotorcycleCatalog, UserGarage } from '../models/index.js';

export async function up({ queryInterface, Sequelize }) {
  const cols = await queryInterface.describeTable('user_garages').catch(() => null);
  if (cols && !cols.photo_url) {
    await queryInterface.addColumn('user_garages', 'photo_url', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
  }

  // Asigna la fotografía oficial de MotorcycleCatalog a entradas previas sin foto propia
  const entriesWithoutPhoto = await UserGarage.findAll({
    where: {
      [Op.or]: [{ photo_url: null }, { photo_url: '' }],
    },
    include: [
      {
        model: MotorcycleCatalog,
        as: 'motorcycle',
        attributes: ['id', 'image_url'],
      },
    ],
  }).catch(() => []);

  for (const entry of entriesWithoutPhoto) {
    const modelImg = entry.motorcycle?.image_url || null;
    if (modelImg) {
      await entry.update({ photo_url: modelImg });
    }
  }
}

export async function down({ queryInterface }) {
  const cols = await queryInterface.describeTable('user_garages').catch(() => null);
  if (cols?.photo_url) {
    await queryInterface.removeColumn('user_garages', 'photo_url');
  }
}
