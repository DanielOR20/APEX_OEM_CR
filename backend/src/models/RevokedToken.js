import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const RevokedToken = sequelize.define(
  'RevokedToken',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    token_jti: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    revoked_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'revoked_tokens',
    indexes: [
      {
        unique: true,
        name: 'uq_revoked_tokens_jti',
        fields: ['token_jti'],
      },
      {
        name: 'idx_revoked_tokens_user_expires',
        fields: ['user_id', 'expires_at'],
      },
    ],
  }
);

export default RevokedToken;
