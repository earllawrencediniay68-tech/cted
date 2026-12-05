const { DataTypes } = require('sequelize');
const sequelize = require('./config/database');

const RFIDReader = sequelize.define('RFIDReader', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  device_id: { type: DataTypes.STRING, allowNull: false, unique: true },
  location: { type: DataTypes.STRING },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'rfid_readers', timestamps: true });

module.exports = RFIDReader;
