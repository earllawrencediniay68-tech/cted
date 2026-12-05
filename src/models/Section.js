const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Section = sequelize.define('Section', {
  section_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  section_name: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  year_level: {
    type: DataTypes.SMALLINT,
    allowNull: true
  },
  course: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  school_year: {
    type: DataTypes.STRING(20),
    defaultValue: '2025-2026'
  },
  adviser_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'user_id' }
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'sections',
  schema: 'attendance',
  timestamps: false
});

module.exports = Section;