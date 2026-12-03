import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const UserConsent = sequelize.define(
  'UserConsent',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    policy_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'legal_policies',
        key: 'id',
      },
    },
    accepted_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    purpose: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
  },
  {
    tableName: 'user_consents',
    indexes: [
      {
        unique: true,
        name: 'uq_user_consents_user_policy',
        fields: ['user_id', 'policy_id'],
      },
    ],
  }
);

export default UserConsent;
