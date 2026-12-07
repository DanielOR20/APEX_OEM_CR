import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const MaintenanceKit = sequelize.define(
  'MaintenanceKit',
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
    code: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    interval_label: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    interval_hours: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    compatible_brands: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    year_from: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    year_to: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    discount_percent: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    },
    oem_part_ids: {
      type: DataTypes.JSON,
      allowNull: false,
    },
    items_spec: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'maintenance_kits',
    indexes: [
      {
        name: 'idx_maintenance_kits_moto_active',
        fields: ['motorcycle_id', 'is_active'],
      },
    ],
  }
);

export default MaintenanceKit;
