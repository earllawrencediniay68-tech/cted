const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Schedule = require('./Schedule');

const ClassSession = sequelize.define('ClassSession', {
  session_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  schedule_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: Schedule, key: 'schedule_id' }
  },
  session_date: {
    type: DataTypes.DATEONLY,
    defaultValue: DataTypes.NOW
  },
  opened_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  closed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('open', 'closed'),
    defaultValue: 'open'
  }
}, {
  tableName: 'class_sessions',
  schema: 'attendance',
  timestamps: false
});

ClassSession.belongsTo(Schedule, { foreignKey: 'schedule_id' });
Schedule.hasMany(ClassSession, { foreignKey: 'schedule_id' });

module.exports = ClassSession;