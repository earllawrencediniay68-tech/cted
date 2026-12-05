const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const Enrollment = sequelize.define('Enrollment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER, allowNull: false },
  section_id: { type: DataTypes.INTEGER, allowNull: false },
  status: { type: DataTypes.STRING, defaultValue: 'active' },
}, { tableName: 'enrollments', timestamps: true });

module.exports = Enrollment;
