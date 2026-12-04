import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const LoyaltyAccount = sequelize.define(
  'LoyaltyAccount',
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
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    oil_change_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    total_services_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    free_vouchers_available: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    free_vouchers_redeemed: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: 'loyalty_accounts',
    indexes: [
      {
        name: 'idx_loyalty_user_moto',
        fields: ['user_id', 'motorcycle_id'],
      },
    ],
  }
);

export default LoyaltyAccount;
