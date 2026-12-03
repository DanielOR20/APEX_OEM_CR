import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { PART_REQUEST_STATUSES, PART_REQUEST_URGENCIES } from '../config/constants.js';

export const PartRequest = sequelize.define(
  'PartRequest',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    buyer_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    requested_oem_code: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    part_name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    urgency: {
      type: DataTypes.ENUM(...Object.values(PART_REQUEST_URGENCIES)),
      allowNull: false,
      defaultValue: PART_REQUEST_URGENCIES.INMEDIATA,
    },
    evidence_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(PART_REQUEST_STATUSES)),
      allowNull: false,
      defaultValue: PART_REQUEST_STATUSES.ABIERTA,
    },
  },
  {
    tableName: 'part_requests',
    indexes: [
      {
        name: 'idx_part_requests_buyer_status',
        fields: ['buyer_id', 'status'],
      },
    ],
  }
);

export default PartRequest;
