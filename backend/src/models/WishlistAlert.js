import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const WishlistAlert = sequelize.define(
  'WishlistAlert',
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
    oem_part_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'oem_parts',
        key: 'id',
      },
    },
    target_price_usd: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },
    notify_local_stock: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    is_triggered: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    last_notified_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'wishlist_alerts',
    indexes: [
      {
        unique: true,
        name: 'uq_wishlist_user_part',
        fields: ['user_id', 'oem_part_id'],
      },
    ],
  }
);

export default WishlistAlert;
