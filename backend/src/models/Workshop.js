import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { WORKSHOP_APPROVAL_STATUSES } from '../config/constants.js';

export const Workshop = sequelize.define(
  'Workshop',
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
    business_name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    legal_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    province: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    canton: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    address: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    authorized_brands: {
      type: DataTypes.JSON,
      allowNull: false,
    },
    hacienda_verified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    approval_status: {
      type: DataTypes.ENUM(...Object.values(WORKSHOP_APPROVAL_STATUSES)),
      allowNull: false,
      defaultValue: WORKSHOP_APPROVAL_STATUSES.PENDIENTE,
    },
    admin_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    rating: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
  },
  {
    tableName: 'workshops',
    indexes: [
      {
        unique: true,
        name: 'uq_workshops_legal_id',
        fields: ['legal_id'],
      },
      {
        name: 'idx_workshops_approval_status',
        fields: ['approval_status'],
      },
    ],
  }
);

export default Workshop;
