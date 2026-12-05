const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/database');

const RFIDCard = sequelize.define('RFIDCard', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER, allowNull: false },
  card_uid: { type: DataTypes.STRING, allowNull: false, unique: true },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'rfid_cards', timestamps: true });

module.exports = RFIDCard;