import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { AVAILABILITY_TYPES, MODERATION_STATUSES } from '../config/constants.js';

export const WorkshopInventory = sequelize.define(
  'WorkshopInventory',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    workshop_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'workshops',
        key: 'id',
      },
    },
    oem_part_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'oem_parts',
        key: 'id',
      },
    },
    price_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    stock_qty: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    availability_type: {
      type: DataTypes.ENUM(...Object.values(AVAILABILITY_TYPES)),
      allowNull: false,
      defaultValue: AVAILABILITY_TYPES.INMEDIATO_CR,
    },
    delivery_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    warranty_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 30,
    },
    evidence_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    moderation_status: {
      type: DataTypes.ENUM(...Object.values(MODERATION_STATUSES)),
      allowNull: false,
      defaultValue: MODERATION_STATUSES.PENDIENTE_APROBACION,
    },
    moderation_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'workshop_inventories',
    indexes: [
      {
        name: 'idx_inventory_workshop_part',
        fields: ['workshop_id', 'oem_part_id'],
      },
      {
        name: 'idx_inventory_moderation_status',
        fields: ['moderation_status'],
      },
    ],
  }
);

export default WorkshopInventory;
