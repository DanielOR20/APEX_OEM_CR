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
        name: 'idx_users_role_status',
        fields: ['role', 'status'],
      },
    ],
  }
);

export default User;
