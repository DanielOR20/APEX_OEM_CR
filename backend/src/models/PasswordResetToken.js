import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const PasswordResetToken = sequelize.define(
  'PasswordResetToken',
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
    code_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    used: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: 'password_reset_tokens',
    defaultScope: {
      attributes: {
        exclude: ['code_hash'],
      },
    },
    scopes: {
      withSecrets: {
        attributes: {},
      },
    },
    indexes: [
      {
        name: 'idx_password_reset_user_used',
        fields: ['user_id', 'used', 'expires_at'],
      },
    ],
  }
);

export default PasswordResetToken;
