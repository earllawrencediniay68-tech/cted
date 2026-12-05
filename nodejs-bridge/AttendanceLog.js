const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const AttendanceLog = sequelize.define('AttendanceLog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  session_id: { type: DataTypes.INTEGER, allowNull: false },
  user_id: { type: DataTypes.INTEGER, allowNull: false },
  time_in: { type: DataTypes.DATE },
  time_out: { type: DataTypes.DATE },
  status: { type: DataTypes.STRING, defaultValue: 'present' },
}, { tableName: 'attendance_logs', timestamps: true });

module.exports = AttendanceLog;
