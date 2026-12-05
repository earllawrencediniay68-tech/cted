const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const AuditLog = sequelize.define('AuditLog', {
  audit_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: User, key: 'user_id' }
  },
  action: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  table_name: {
    type: DataTypes.STRING(60),
    allowNull: true
  },
  record_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  details: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  }
}, {
  tableName: 'audit_logs',
  schema: 'attendance',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

AuditLog.belongsTo(User, { foreignKey: 'user_id' });

module.exports = AuditLog;