import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ExchangeRateLog = sequelize.define(
  'ExchangeRateLog',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    currency: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'USD',
    },
    buy_rate: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
    },
    sell_rate: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
    },
    effective_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    source: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'BCCR',
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'vigente',
    },
  },
  {
    tableName: 'exchange_rate_logs',
    indexes: [
      {
        unique: true,
        name: 'uq_exchange_rate_currency_date_source',
        fields: ['currency', 'effective_date', 'source'],
      },
    ],
  }
);

export default ExchangeRateLog;
