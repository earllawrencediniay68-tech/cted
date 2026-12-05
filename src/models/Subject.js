const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Subject = sequelize.define('Subject', {
  subject_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  subject_code: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true
  },
  subject_name: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  units: {
    type: DataTypes.SMALLINT,
    defaultValue: 3
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'subjects',
  schema: 'attendance',
  timestamps: false
});

module.exports = Subject;