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
    name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    interval_label: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    oem_part_ids: {
      type: DataTypes.JSON,
      allowNull: false,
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
