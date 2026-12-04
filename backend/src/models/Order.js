import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { ACQUISITION_MODES, ORDER_STATUSES } from '../config/constants.js';

export const Order = sequelize.define(
  'Order',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    order_code: {
      type: DataTypes.STRING(40),
      allowNull: false,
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
    oem_part_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'oem_parts',
        key: 'id',
      },
    },
    quote_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'workshop_quotes',
        key: 'id',
      },
    },
    acquisition_mode: {
      type: DataTypes.ENUM(...Object.values(ACQUISITION_MODES)),
      allowNull: false,
    },
    part_price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    freight_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    customs_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    delivery_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    total_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    total_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    exchange_rate_used: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(ORDER_STATUSES)),
      allowNull: false,
      defaultValue: ORDER_STATUSES.CONFIRMADA,
    },
    payment_method: {
      type: DataTypes.ENUM('card', 'paypal', 'cash_on_delivery'),
      allowNull: true,
    },
    payment_status: {
      type: DataTypes.ENUM('pending', 'authorized', 'paid', 'failed', 'refunded'),
      allowNull: true,
    },
    tracking_number: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    carrier_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    delivered_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    delivery_confirmed_by_buyer: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    delivery_address_snapshot: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'orders',
    indexes: [
      {
        unique: true,
        name: 'uq_orders_code',
        fields: ['order_code'],
      },
      {
        name: 'idx_orders_buyer_status',
        fields: ['buyer_id', 'status'],
      },
    ],
  }
);

export default Order;
