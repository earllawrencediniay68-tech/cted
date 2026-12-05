const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const ClassSession = require('./ClassSession');
const User = require('./User');

const AttendanceLog = sequelize.define('AttendanceLog', {
  log_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  session_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: ClassSession, key: 'session_id' }
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: 'user_id' }
  },
  card_uid: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  tap_time: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  status: {
    type: DataTypes.ENUM('present', 'late', 'absent'),
    defaultValue: 'present'
  },
  recorded_by: {
    type: DataTypes.STRING(30),
    defaultValue: 'rfid'
  }
}, {
  tableName: 'attendance_logs',
  schema: 'attendance',
  timestamps: false
});

AttendanceLog.belongsTo(ClassSession, { foreignKey: 'session_id' });
AttendanceLog.belongsTo(User, { foreignKey: 'user_id' });
ClassSession.hasMany(AttendanceLog, { foreignKey: 'session_id' });
User.hasMany(AttendanceLog, { foreignKey: 'user_id' });

module.exports = AttendanceLog;