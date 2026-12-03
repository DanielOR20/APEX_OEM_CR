import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { LEGAL_POLICY_TYPES } from '../config/constants.js';

export const LegalPolicy = sequelize.define(
  'LegalPolicy',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    policy_type: {
      type: DataTypes.ENUM(...Object.values(LEGAL_POLICY_TYPES)),
      allowNull: false,
    },
    version: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT('long'),
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'legal_policies',
    indexes: [
      {
        unique: true,
        name: 'uq_legal_policies_type_version',
        fields: ['policy_type', 'version'],
      },
    ],
  }
);

export default LegalPolicy;
