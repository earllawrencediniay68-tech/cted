const User = require('./User');
const RFIDCard = require('../../nodejs-bridge/RFIDCard');
const Instructor = require('./Instructor');
const Subject = require('../../nodejs-bridge/Subject');
const Section = require('../../nodejs-bridge/Section');
const RFIDReader = require('../../nodejs-bridge/RFIDReader');
const Schedule = require('./Schedule');
const ClassSession = require('../../nodejs-bridge/ClassSession');
const AttendanceLog = require('../../nodejs-bridge/AttendanceLog');
const Notification = require('../../nodejs-bridge/Notification');
const AuditLog = require('../../nodejs-bridge/AuditLog');
const SessionBoot = require('../../nodejs-bridge/SessionBoot');
const Enrollment = require('../../nodejs-bridge/Enrollment');

// Define all associations only if not already defined
if (!User.associations.Instructor) {
  User.hasOne(Instructor, { foreignKey: 'user_id' });
  Instructor.belongsTo(User, { foreignKey: 'user_id' });
}
if (!User.associations.RFIDCards) {
  User.hasMany(RFIDCard, { foreignKey: 'user_id' });
  RFIDCard.belongsTo(User, { foreignKey: 'user_id' });
}
if (!Schedule.associations.faculty) {
  Schedule.belongsTo(User, { foreignKey: 'faculty_id', as: 'faculty' });
  Schedule.belongsTo(Subject, { foreignKey: 'subject_id' });
  Schedule.belongsTo(Section, { foreignKey: 'section_id' });
  Schedule.belongsTo(RFIDReader, { foreignKey: 'reader_id' });
  ClassSession.belongsTo(Schedule, { foreignKey: 'schedule_id' });
  Schedule.hasMany(ClassSession, { foreignKey: 'schedule_id' });
  AttendanceLog.belongsTo(ClassSession, { foreignKey: 'session_id' });
  AttendanceLog.belongsTo(User, { foreignKey: 'user_id' });
  Notification.belongsTo(User, { foreignKey: 'user_id' });
  AuditLog.belongsTo(User, { foreignKey: 'user_id' });
  Enrollment.belongsTo(User, { foreignKey: 'user_id' });
  Enrollment.belongsTo(Section, { foreignKey: 'section_id' });
}

module.exports = {
  User, RFIDCard, Instructor, Subject, Section,
  RFIDReader, Schedule, ClassSession, AttendanceLog,
  Notification, AuditLog, SessionBoot, Enrollment
};