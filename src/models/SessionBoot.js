const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const ClassSession = require('./ClassSession');
const User = require('./User');

const SessionBoot = sequelize.define('SessionBoot', {
  boot_id: {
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
  booted_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: 'user_id' }
  },
  reason: {
    type: DataTypes.TEXT,
    defaultValue: 'Removed by administrator'
  },
  booted_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'session_boots',
  schema: 'attendance',
  timestamps: false
});

SessionBoot.belongsTo(ClassSession, { foreignKey: 'session_id' });
SessionBoot.belongsTo(User, { foreignKey: 'user_id' });
SessionBoot.belongsTo(User, { foreignKey: 'booted_by', as: 'bootedBy' });

module.exports = SessionBoot;