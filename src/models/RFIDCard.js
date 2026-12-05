const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const RFIDCard = sequelize.define('RFIDCard', {
  card_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  card_uid: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: 'user_id' }
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  issued_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'rfid_cards',
  schema: 'attendance',
  timestamps: false
});

RFIDCard.belongsTo(User, { foreignKey: 'user_id' });
User.hasMany(RFIDCard, { foreignKey: 'user_id' });

module.exports = RFIDCard;