import { Op } from 'sequelize';
import { User } from '../models/index.js';
import { encryptPII, isEncryptedPII } from '../utils/cryptoVault.js';

export async function up({ queryInterface, Sequelize }) {
  const tableInfo = await queryInterface.describeTable('users').catch(() => null);
  const currentType = String(tableInfo?.national_id?.type || '').toUpperCase();
  if (tableInfo?.national_id && !currentType.includes('255')) {
    await queryInterface.changeColumn('users', 'national_id', {
      type: Sequelize.STRING(255),
      allowNull: true,
    });
  }

  // Re-cifra con AES-256-GCM cualquier cédula o dirección previa almacenada en texto plano
  const usersWithPii = await User.findAll({
    attributes: ['id', 'national_id', 'exact_address'],
    where: {
      [Op.or]: [
        { national_id: { [Op.ne]: null } },
        { exact_address: { [Op.ne]: null } },
      ],
    },
  });

  for (const user of usersWithPii) {
    const rawNationalId = user.getDataValue('national_id');
    const rawAddress = user.getDataValue('exact_address');
    const fieldsToUpdate = [];

    if (rawNationalId && !isEncryptedPII(rawNationalId)) {
      user.setDataValue('national_id', encryptPII(rawNationalId));
      user.changed('national_id', true);
      fieldsToUpdate.push('national_id');
    }
    if (rawAddress && !isEncryptedPII(rawAddress)) {
      user.setDataValue('exact_address', encryptPII(rawAddress));
      user.changed('exact_address', true);
      fieldsToUpdate.push('exact_address');
    }

    if (fieldsToUpdate.length > 0) {
      try {
        await user.save({ fields: fieldsToUpdate, hooks: false });
      } catch (err) {
        if (err?.parent?.code === 'ER_NEED_REPREPARE') {
          await user.save({ fields: fieldsToUpdate, hooks: false });
        } else {
          throw err;
        }
      }
    }
  }
}

export async function down({ queryInterface }) {
  // No se revierte al plano sin descifrado explícito para preservar seguridad PII en reposo
  const tableInfo = await queryInterface.describeTable('users').catch(() => null);
  if (tableInfo?.national_id) {
    return true;
  }
  return false;
}
