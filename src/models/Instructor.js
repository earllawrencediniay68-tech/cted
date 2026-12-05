const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Instructor = sequelize.define('Instructor', {
  instructor_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    unique: true,
    references: { model: User, key: 'user_id' }
  },
  instructor_code: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true
  },
  full_name: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  department: {
    type: DataTypes.STRING(120),
    defaultValue: 'College of Teacher Education'
  },
  specialization: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  email: {
    type: DataTypes.STRING(120),
    unique: true,
    allowNull: true
  },
  contact_no: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  rfid_uid: {
    type: DataTypes.STRING(50),
    unique: true,
    allowNull: true
  },
  rfid_assigned_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'instructors',
  schema: 'attendance',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

Instructor.belongsTo(User, { foreignKey: 'user_id' });
User.hasOne(Instructor, { foreignKey: 'user_id' });

module.exports = Instructor;