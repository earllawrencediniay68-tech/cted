const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RFIDReader = sequelize.define('RFIDReader', {
  reader_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  reader_code: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  location: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  weekend_restricted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
}, {
  tableName: 'rfid_readers',
  schema: 'attendance',
  timestamps: false
});

module.exports = RFIDReader;