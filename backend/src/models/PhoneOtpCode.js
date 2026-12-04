import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const PhoneOtpCode = sequelize.define(
  'PhoneOtpCode',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    code_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    max_attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3,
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
    tableName: 'phone_otp_codes',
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
        name: 'idx_phone_otp_lookup',
        fields: ['phone', 'used', 'expires_at'],
      },
    ],
  }
);

export default PhoneOtpCode;
