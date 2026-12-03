import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import { AI_EXECUTION_STATUSES } from '../config/constants.js';

export const AiExecutionLog = sequelize.define(
  'AiExecutionLog',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    agent_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    agent_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    user_role: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    sanitized_input: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    output_summary: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sources_cited: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    latency_ms: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...Object.values(AI_EXECUTION_STATUSES)),
      allowNull: false,
      defaultValue: AI_EXECUTION_STATUSES.EXITOSO,
    },
  },
  {
    tableName: 'ai_execution_logs',
    indexes: [
      {
        name: 'idx_ai_logs_agent_status',
        fields: ['agent_number', 'status'],
      },
    ],
  }
);

export default AiExecutionLog;
