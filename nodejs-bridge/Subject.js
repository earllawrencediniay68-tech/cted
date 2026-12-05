const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const Subject = sequelize.define('Subject', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  code: { type: DataTypes.STRING, allowNull: false, unique: true },
  name: { type: DataTypes.STRING, allowNull: false },
  units: { type: DataTypes.INTEGER, defaultValue: 3 },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'subjects', timestamps: true });

module.exports = Subject;
