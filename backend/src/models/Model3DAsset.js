import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Model3DAsset = sequelize.define(
  'Model3DAsset',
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
    system_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    glb_url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    version: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: '1.0.0',
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'model_3d_assets',
    indexes: [
      {
        name: 'idx_model_3d_moto_system',
        fields: ['motorcycle_id', 'system_name'],
      },
    ],
  }
);

export default Model3DAsset;
