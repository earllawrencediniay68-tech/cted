const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const SessionBoot = sequelize.define('SessionBoot', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  boot_time: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  status: { type: DataTypes.STRING, defaultValue: 'active' },
}, { tableName: 'session_boots', timestamps: true });

module.exports = SessionBoot;
