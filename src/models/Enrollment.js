const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Section = require('./Section');

const Enrollment = sequelize.define('Enrollment', {
  enrollment_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: 'user_id' }
  },
  section_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: Section, key: 'section_id' }
  },
  school_year: {
    type: DataTypes.STRING(20),
    defaultValue: '2025-2026'
  }
}, {
  tableName: 'enrollments',
  schema: 'attendance',
  timestamps: false
});

Enrollment.belongsTo(User, { foreignKey: 'user_id' });
Enrollment.belongsTo(Section, { foreignKey: 'section_id' });
User.hasMany(Enrollment, { foreignKey: 'user_id' });
Section.hasMany(Enrollment, { foreignKey: 'section_id' });

module.exports = Enrollment;