import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const LoyaltyServiceLog = sequelize.define(
  'LoyaltyServiceLog',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    loyalty_account_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'loyalty_accounts',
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
    workshop_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'workshops',
        key: 'id',
      },
    },
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    order_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'orders',
        key: 'id',
      },
    },
    service_type: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    verified_by_workshop: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    voucher_earned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    voucher_redeemed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    voucher_code: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    voucher_status: {
      type: DataTypes.ENUM('issued', 'validated', 'settled', 'cancelled'),
      allowNull: true,
    },
    settled_by_admin_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    settled_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    settlement_amount_crc: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    service_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'loyalty_service_logs',
    indexes: [
      {
        name: 'idx_loyalty_logs_user_account',
        fields: ['user_id', 'loyalty_account_id'],
      },
      {
        unique: true,
        name: 'uq_loyalty_voucher_code',
        fields: ['voucher_code'],
      },
    ],
  }
);

export default LoyaltyServiceLog;
