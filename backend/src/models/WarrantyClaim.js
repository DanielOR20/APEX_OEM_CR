import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { WARRANTY_STATUSES } from '../config/constants.js';

export const WarrantyClaim = sequelize.define(
  'WarrantyClaim',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    order_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'orders',
        key: 'id',
      },
    },
    buyer_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    workshop_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'workshops',
        key: 'id',
      },
    },
    reason: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    evidence_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(WARRANTY_STATUSES)),
      allowNull: false,
      defaultValue: WARRANTY_STATUSES.ABIERTO,
    },
    resolution_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'warranty_claims',
    indexes: [
      {
        name: 'idx_warranty_claims_order_status',
        fields: ['order_id', 'status'],
      },
    ],
  }
);

export default WarrantyClaim;
