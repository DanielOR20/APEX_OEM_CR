import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const PaymentTransaction = sequelize.define(
  'PaymentTransaction',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    order_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'orders',
        key: 'id',
      },
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    method: {
      type: DataTypes.ENUM('card', 'paypal', 'cash_on_delivery'),
      allowNull: false,
    },
    provider_reference: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    amount_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    amount_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    exchange_rate_bccr: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'authorized', 'paid', 'failed', 'refunded'),
      allowNull: false,
      defaultValue: 'pending',
    },
    idempotency_key: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    raw_summary: {
      type: DataTypes.JSON,
      allowNull: true,
    },
  },
  {
    tableName: 'payment_transactions',
    indexes: [
      {
        unique: true,
        name: 'uq_payment_idempotency_key',
        fields: ['idempotency_key'],
      },
      {
        name: 'idx_payment_order_user',
        fields: ['order_id', 'user_id', 'status'],
      },
    ],
  }
);

export default PaymentTransaction;
