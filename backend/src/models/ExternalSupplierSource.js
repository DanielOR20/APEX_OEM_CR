import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ExternalSupplierSource = sequelize.define(
  'ExternalSupplierSource',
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
    code: {
      type: DataTypes.STRING(60),
      allowNull: false,
    },
    base_url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    api_type: {
      type: DataTypes.ENUM('json_rest', 'marketplace', 'b2b_feed'),
      allowNull: false,
      defaultValue: 'b2b_feed',
    },
    country_code: {
      type: DataTypes.STRING(8),
      allowNull: false,
      defaultValue: 'CR',
    },
    auth_header_name: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    only_mx_enduro: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    timeout_ms: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 6000,
    },
    priority_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 10,
    },
    last_sync_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'external_supplier_sources',
    indexes: [
      {
        unique: true,
        name: 'uq_external_supplier_code',
        fields: ['code'],
      },
      {
        name: 'idx_external_supplier_active_priority',
        fields: ['is_active', 'priority_order'],
      },
    ],
  }
);

export default ExternalSupplierSource;
