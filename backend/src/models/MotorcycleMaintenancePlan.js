import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const MotorcycleMaintenancePlan = sequelize.define(
  'MotorcycleMaintenancePlan',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    service_key: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    interval_hours: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
    },
    last_service_hours: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    last_service_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    warning_threshold_pct: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 85,
    },
    task_title: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    system_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    recommended_oem_codes: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    priority: {
      type: DataTypes.ENUM('alta', 'media', 'preventiva'),
      allowNull: false,
      defaultValue: 'preventiva',
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'motorcycle_maintenance_plans',
    indexes: [
      {
        name: 'idx_maint_plan_moto_hours',
        fields: ['motorcycle_id', 'interval_hours'],
      },
    ],
  }
);

export default MotorcycleMaintenancePlan;
