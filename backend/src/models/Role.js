import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { USER_ROLES } from '../config/constants.js';

export const ROLE_DEFINITIONS = Object.freeze([
  {
    code: USER_ROLES.COMPRADOR,
    name: 'Comprador / Piloto MX-Enduro',
    description: 'Acceso a garaje personal, catálogo OEM 3D, solicitudes, deseos, órdenes y derechos ARCO.',
    permissions_json: ['catalog:read', 'garage:manage', 'orders:create', 'wishlist:manage', 'privacy:arco'],
  },
  {
    code: USER_ROLES.COLABORADOR,
    name: 'Taller Colaborador Autorizado',
    description: 'Gestión de inventario OEM local/importación, cotizaciones, entregas y canje 4=1.',
    permissions_json: ['workshop:inventory', 'workshop:quotes', 'workshop:orders', 'loyalty:validate'],
  },
  {
    code: USER_ROLES.ADMIN,
    name: 'Administrador Plataforma',
    description: 'Moderación editorial, aprobación de talleres, gestión usuarios/roles, CRM, 3D y políticas.',
    permissions_json: ['admin:moderation', 'admin:users', 'admin:crm', 'admin:models3d', 'admin:policies'],
  },
  {
    code: USER_ROLES.AUDITOR,
    name: 'Auditor Legal y Cumplimiento',
    description: 'Supervisión solo lectura de bitácoras AuditLog, AiExecutionLog, ARCO y trazabilidad BCCR.',
    permissions_json: ['audit:read', 'audit:export', 'privacy:review', 'ai:logs'],
  },
]);

export const Role = sequelize.define(
  'Role',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING(40),
      allowNull: false,
      validate: {
        isIn: [Object.values(USER_ROLES)],
      },
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    permissions_json: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
    },
  },
  {
    tableName: 'roles',
    indexes: [
      {
        unique: true,
        name: 'uq_roles_code',
        fields: ['code'],
      },
    ],
  }
);

export default Role;
