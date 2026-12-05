const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Subject = require('./Subject');
const Section = require('./Section');
const RFIDReader = require('./RFIDReader');

const Schedule = sequelize.define('Schedule', {
  schedule_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  subject_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'subjects', key: 'subject_id' }
  },
  section_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'sections', key: 'section_id' }
  },
  faculty_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: 'user_id' }
  },
  reader_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'rfid_readers', key: 'reader_id' }
  },
  day_of_week: {
    type: DataTypes.STRING(15),
    allowNull: false,
    validate: {
      isIn: [['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']]
    }
  },
  start_time: {
    type: DataTypes.TIME,
    allowNull: false
  },
  end_time: {
    type: DataTypes.TIME,
    allowNull: false
  },
  late_minutes: {
    type: DataTypes.SMALLINT,
    defaultValue: 15
  },
  is_weekend_session: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'schedules',
  schema: 'attendance',
  timestamps: false
});

Schedule.belongsTo(User, { foreignKey: 'faculty_id', as: 'faculty' });
Schedule.belongsTo(Subject, { foreignKey: 'subject_id' });
Schedule.belongsTo(Section, { foreignKey: 'section_id' });
Schedule.belongsTo(RFIDReader, { foreignKey: 'reader_id' });

module.exports = Schedule;