import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { DATA_DELETION_STATUSES } from '../config/constants.js';

export const DataDeletionRequest = sequelize.define(
  'DataDeletionRequest',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(DATA_DELETION_STATUSES)),
      allowNull: false,
      defaultValue: DATA_DELETION_STATUSES.PENDIENTE,
    },
    processed_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    resolution_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    processed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'data_deletion_requests',
    indexes: [
      {
        name: 'idx_data_deletion_user_status',
        fields: ['user_id', 'status'],
      },
    ],
  }
);

export default DataDeletionRequest;
