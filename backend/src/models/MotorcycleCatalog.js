import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const MotorcycleCatalog = sequelize.define(
  'MotorcycleCatalog',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    brand: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    model: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    year: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    version: {
      type: DataTypes.STRING(80),
      allowNull: false,
      defaultValue: 'Standard',
    },
    engine_cc: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    image_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
  },
  {
    tableName: 'motorcycle_catalog',
    indexes: [
      {
        unique: true,
        name: 'uq_motorcycle_catalog_spec',
        fields: ['brand', 'model', 'year', 'version'],
      },
    ],
  }
);

export default MotorcycleCatalog;
