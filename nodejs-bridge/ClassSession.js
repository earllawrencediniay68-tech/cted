const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const ClassSession = sequelize.define('ClassSession', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  schedule_id: { type: DataTypes.INTEGER, allowNull: false },
  session_date: { type: DataTypes.DATEONLY, allowNull: false },
  start_time: { type: DataTypes.TIME },
  end_time: { type: DataTypes.TIME },
  status: { type: DataTypes.STRING, defaultValue: 'active' },
}, { tableName: 'class_sessions', timestamps: true });

module.exports = ClassSession;
