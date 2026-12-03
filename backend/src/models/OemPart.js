import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { PART_VERIFICATION_LEVELS } from '../config/constants.js';

export const OemPart = sequelize.define(
  'OemPart',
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
    model_3d_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'model_3d_assets',
        key: 'id',
      },
    },
    mesh_node_id: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    system_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    oem_code: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    superseded_by_code: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    verification_level: {
      type: DataTypes.ENUM(...Object.values(PART_VERIFICATION_LEVELS)),
      allowNull: false,
      defaultValue: PART_VERIFICATION_LEVELS.ORIENTATIVO,
    },
    reference_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },
    image_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
  },
  {
    tableName: 'oem_parts',
    indexes: [
      {
        unique: true,
        name: 'uq_oem_parts_moto_code',
        fields: ['motorcycle_id', 'oem_code'],
      },
      {
        name: 'idx_oem_parts_code',
        fields: ['oem_code'],
      },
      {
        name: 'idx_oem_parts_system',
        fields: ['system_name'],
      },
    ],
  }
);

export default OemPart;
