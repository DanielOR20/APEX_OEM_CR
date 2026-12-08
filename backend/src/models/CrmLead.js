import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const CRM_CUSTOMER_TYPES = Object.freeze(['rider', 'workshop']);

export const CRM_PIPELINE_STAGES = Object.freeze([
  'nuevo',
  'cotizado',
  'seguimiento_whatsapp',
  'cerrado_ganado',
  'postventa_horometro',
]);

export const CRM_PRIORITIES = Object.freeze(['alta', 'media', 'baja']);

export const CrmLead = sequelize.define(
  'CrmLead',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    contact_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    contact_email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    contact_phone: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    customer_type: {
      type: DataTypes.ENUM(...CRM_CUSTOMER_TYPES),
      allowNull: false,
      defaultValue: 'rider',
    },
    motorcycle_summary: {
      type: DataTypes.STRING(220),
      allowNull: false,
    },
    pipeline_stage: {
      type: DataTypes.ENUM(...CRM_PIPELINE_STAGES),
      allowNull: false,
      defaultValue: 'nuevo',
    },
    priority: {
      type: DataTypes.ENUM(...CRM_PRIORITIES),
      allowNull: false,
      defaultValue: 'media',
    },
    estimated_value_usd: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    next_action: {
      type: DataTypes.STRING(240),
      allowNull: false,
    },
    next_contact_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'crm_leads',
    indexes: [
      {
        name: 'idx_crm_leads_stage',
        fields: ['pipeline_stage'],
      },
      {
        name: 'idx_crm_leads_user_id',
        fields: ['user_id'],
      },
      {
        name: 'idx_crm_leads_priority',
        fields: ['priority'],
      },
    ],
  }
);

export default CrmLead;
