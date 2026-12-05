const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER },
  action: { type: DataTypes.STRING, allowNull: false },
  details: { type: DataTypes.TEXT },
  ip_address: { type: DataTypes.STRING },
}, { tableName: 'audit_logs', timestamps: true });

module.exports = AuditLog;
