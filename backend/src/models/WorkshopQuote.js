import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { QUOTE_STATUSES } from '../config/constants.js';

export const WorkshopQuote = sequelize.define(
  'WorkshopQuote',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    request_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'part_requests',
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
    price_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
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
    originality_declared: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(QUOTE_STATUSES)),
      allowNull: false,
      defaultValue: QUOTE_STATUSES.ENVIADA,
    },
  },
  {
    tableName: 'workshop_quotes',
    indexes: [
      {
        name: 'idx_workshop_quotes_request_workshop',
        fields: ['request_id', 'workshop_id'],
      },
    ],
  }
);

export default WorkshopQuote;
