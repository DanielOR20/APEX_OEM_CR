import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const CompatibleHardwareItem = sequelize.define(
  'CompatibleHardwareItem',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    brand: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    manufacturer: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    protocol: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    supported_os: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    certification_level: {
      type: DataTypes.ENUM(
        'Certificado en Laboratorio',
        'Protocolo Abierto',
        'Requiere Adaptador'
      ),
      allowNull: false,
      defaultValue: 'Certificado en Laboratorio',
    },
    test_report: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sku: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    price_crc: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    compatible_brands: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    specs: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    image_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'compatible_hardware_items',
    indexes: [
      {
        unique: true,
        name: 'uq_hardware_sku',
        fields: ['sku'],
      },
      {
        name: 'idx_hardware_category_active',
        fields: ['category', 'is_active'],
      },
    ],
  }
);

export default CompatibleHardwareItem;
