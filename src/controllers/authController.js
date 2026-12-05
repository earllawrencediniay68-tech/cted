// src/controllers/authController.js
const { logger } = require('../utils/logger');
const { User, AuditLog } = require('../models');
const { hashPassword, verifyPassword, generateToken } = require('../config/auth');

async function login(req, res) {
    const { student_id, password } = req.body;
    const clientIp = req.ip || req.connection?.remoteAddress;

    if (!student_id || !password) {
        return res.status(400).json({
            success: false,
            message: 'Student ID and password are required.'
        });
    }

    try {
        const user = await User.findOne({ where: { student_id } });

        if (!user || !verifyPassword(password, user.password_hash)) {
            return res.status(401).json({
                success: false,
                message: 'Invalid Student ID or password.'
            });
        }

        if (user.status === 'pending') {
            return res.status(403).json({
                success: false,
                message: 'Your account is pending approval.',
                status: 'pending'
            });
        }

        if (user.status === 'inactive' || !user.is_active) {
            return res.status(403).json({
                success: false,
                message: 'Your account has been deactivated. Contact an administrator.'
            });
        }

        const token = generateToken(user);

        await AuditLog.create({
            user_id: user.user_id,
            action: 'login',
            ip_address: clientIp
        });

        return res.json({
            success: true,
            message: 'Login successful.',
            token: token,
            user: {
                user_id: user.user_id,
                student_id: user.student_id,
                name: `${user.first_name} ${user.last_name}`,
                role: user.role
            }
        });
    } catch (error) {
        logger.error('Login error', error);
        return res.status(500).json({
            success: false,
            message: 'Server error during login.'
        });
    }
}

async function register(req, res) {
    const {
        student_id, first_name, last_name, password,
        email, gender, date_of_birth, address,
        guardian_name, contact_no, role
    } = req.body;

    const clientIp = req.ip || req.connection?.remoteAddress;

    if (!student_id || !first_name || !last_name || !password) {
        return res.status(400).json({
            success: false,
            message: 'Student ID, name, and password are required.'
        });
    }

    try {
        const existing = await User.findOne({ where: { student_id } });
        if (existing) {
            return res.status(409).json({
                success: false,
                message: 'Student ID already registered.'
            });
        }

        const password_hash = hashPassword(password);
        const dbRole = role || 'student';

        const newUser = await User.create({
            student_id, first_name, last_name, password_hash,
            email, gender, date_of_birth, address,
            guardian_name, contact_no, role: dbRole,
            status: 'pending', is_active: false
        });

        return res.status(201).json({
            success: true,
            message: 'Registration successful! Your account is pending admin approval.',
            user_id: newUser.user_id
        });
    } catch (error) {
        logger.error('Registration error', error);
        return res.status(500).json({
            success: false,
            message: 'Server error during registration.'
        });
    }
}

async function logout(req, res) {
    const clientIp = req.ip || req.connection?.remoteAddress;
    const userId = req.user?.user_id;

    try {
        await AuditLog.create({
            user_id: userId,
            action: 'logout',
            ip_address: clientIp
        });
    } catch (e) {}

    return res.json({
        success: true,
        message: 'Logged out successfully.'
    });
}

module.exports = { login, register, logout };