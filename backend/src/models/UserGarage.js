import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const UserGarage = sequelize.define(
  'UserGarage',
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
    motorcycle_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'motorcycle_catalog',
        key: 'id',
      },
    },
    nickname: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    vin_optional: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    photo_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    total_engine_hours: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    hours_offset: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
  },
  {
    tableName: 'user_garages',
    indexes: [
      {
        name: 'idx_user_garages_user_moto',
        fields: ['user_id', 'motorcycle_id'],
      },
    ],
  }
);

export default UserGarage;
