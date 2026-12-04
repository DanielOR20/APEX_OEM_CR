import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const OrderTrackingEvent = sequelize.define(
  'OrderTrackingEvent',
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
    milestone: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING(180),
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    location: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    event_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'order_tracking_events',
    indexes: [
      {
        name: 'idx_order_tracking_order_date',
        fields: ['order_id', 'event_date'],
      },
    ],
  }
);

export default OrderTrackingEvent;
