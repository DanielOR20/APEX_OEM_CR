import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const OrderItem = sequelize.define(
  'OrderItem',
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
    oem_part_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'oem_parts',
        key: 'id',
      },
    },
    inventory_item_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'workshop_inventories',
        key: 'id',
      },
    },
    part_name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    oem_code: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    unit_price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    unit_price_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    subtotal_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    subtotal_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
  },
  {
    tableName: 'order_items',
    indexes: [
      {
        name: 'idx_order_items_order',
        fields: ['order_id'],
      },
      {
        name: 'idx_order_items_part',
        fields: ['oem_part_id'],
      },
    ],
  }
);

export default OrderItem;
