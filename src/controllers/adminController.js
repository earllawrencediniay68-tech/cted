const { DataTypes } = require('sequelize');  // Fixed: destructure DataTypes
const sequelize = require('../config/database');  // Fixed: correct path (../)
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
    hosted_hw: {
        type: DataTypes.STRING,  // ✅ Added proper type
        allowNull: true          // ✅ Optional field
    }
});

module.exports = SessionBoot;  // Don't forget to export