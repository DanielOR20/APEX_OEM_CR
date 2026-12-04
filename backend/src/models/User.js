import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { USER_ROLES, USER_STATUSES } from '../config/constants.js';

export const User = sequelize.define(
  'User',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    full_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    phone_verified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    google_id: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    avatar_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    national_id: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    province: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    canton: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    district: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    exact_address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    delivery_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    completed_orders_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    is_trusted_customer: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM(...Object.values(USER_ROLES)),
      allowNull: false,
      defaultValue: USER_ROLES.COMPRADOR,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(USER_STATUSES)),
      allowNull: false,
      defaultValue: USER_STATUSES.ACTIVO,
    },
  },
  {
    tableName: 'users',
    indexes: [
      {
        unique: true,
        name: 'uq_users_email',
        fields: ['email'],
      },
      {
        unique: true,
        name: 'uq_users_phone',
        fields: ['phone'],
      },
      {
        unique: true,
        name: 'uq_users_google_id',
        fields: ['google_id'],
      },
      {
        name: 'idx_users_role_status',
        fields: ['role', 'status'],
      },
    ],
  }
);

export default User;
