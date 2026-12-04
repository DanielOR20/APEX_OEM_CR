import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const HourMeterDevice = sequelize.define(
  'HourMeterDevice',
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
      allowNull: false,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    serial_number: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    device_type: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'wireless_vibration',
    },
    brand: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    manufacturer: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    model: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    connection_type: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'ble_gatt',
    },
    current_hours: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    hours_offset: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'hour_meter_devices',
    indexes: [
      {
        unique: true,
        name: 'uq_hour_meter_serial',
        fields: ['serial_number'],
      },
      {
        name: 'idx_hour_meter_user_moto',
        fields: ['user_id', 'motorcycle_id'],
      },
    ],
  }
);

export default HourMeterDevice;
