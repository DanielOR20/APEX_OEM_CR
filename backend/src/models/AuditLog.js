import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    actor_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    actor_role: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    entity_type: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    entity_id: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    details: {
      type: DataTypes.JSON,
      allowNull: true,
    },
  },
  {
    tableName: 'audit_logs',
    indexes: [
      {
        name: 'idx_audit_logs_entity',
        fields: ['entity_type', 'entity_id'],
      },
      {
        name: 'idx_audit_logs_actor',
        fields: ['actor_id'],
      },
    ],
  }
);

export default AuditLog;
