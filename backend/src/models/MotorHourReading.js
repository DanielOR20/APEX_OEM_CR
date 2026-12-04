import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const MotorHourReading = sequelize.define(
  'MotorHourReading',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    device_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'hour_meter_devices',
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
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    device_serial: {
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
    hours_recorded: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
    },
    raw_reading_hours: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
    },
    hours_offset_applied: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    capture_method: {
      type: DataTypes.ENUM('automatic_ble', 'adapter_esp32', 'manual'),
      allowNull: false,
      defaultValue: 'manual',
    },
    connection_type: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'manual_entry',
    },
    idempotency_key: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('verified', 'flagged_anomaly', 'corrected'),
      allowNull: false,
      defaultValue: 'verified',
    },
    anomaly_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    evidence_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    source: {
      type: DataTypes.ENUM('manual', 'bluetooth_sync', 'workshop_scan'),
      allowNull: false,
      defaultValue: 'manual',
    },
    recorded_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'motor_hour_readings',
    indexes: [
      {
        name: 'idx_motor_readings_device_date',
        fields: ['device_id', 'recorded_at'],
      },
      {
        unique: true,
        name: 'uq_motor_reading_idempotency',
        fields: ['idempotency_key'],
      },
    ],
  }
);

export default MotorHourReading;
