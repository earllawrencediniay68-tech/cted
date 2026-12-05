// ============================================================
// studentController.js — Student API
// Equivalent to PHP: student_dashboard.php
// GET /api/student?action=profile|attendance|notifications|stats
// ============================================================

const { User, RFIDCard, AttendanceLog, ClassSession, Schedule, Subject, Section, Notification } = require('../models');
const { logger } = require('../utils/logger');
const { Op } = require('sequelize');

/**
 * Get student profile
 * GET /api/student/profile
 * Equivalent: student_dashboard.php?action=profile
 */
async function getProfile(req, res) {
    const userId = req.user.user_id;
    
    try {
        const user = await User.findByPk(userId, {
            attributes: { exclude: ['password_hash'] },
            include: [{
                model: RFIDCard,
                where: { is_active: true },
                required: false,
                attributes: ['card_uid']
            }]
        });
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }
        
        const profile = user.toJSON();
        profile.card_uid = user.RFIDCards?.[0]?.card_uid || null;
        
        logger.debug('Student profile retrieved', { userId, studentId: profile.student_id });
        
        res.json({
            success: true,
            profile: profile
        });
    } catch (error) {
        logger.error('Error fetching student profile', error, { userId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving profile.'
        });
    }
}

/**
 * Get student attendance statistics
 * GET /api/student/stats
 * Equivalent: student_dashboard.php?action=stats
 */
async function getStats(req, res) {
    const userId = req.user.user_id;
    
    try {
        // Get overall statistics
        const statsQuery = await AttendanceLog.findAll({
            where: { user_id: userId },
            attributes: [
                [AttendanceLog.sequelize.fn('COUNT', AttendanceLog.sequelize.col('log_id')), 'total_sessions'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='present' THEN 1 ELSE 0 END")), 'present_count'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='late' THEN 1 ELSE 0 END")), 'late_count'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='absent' THEN 1 ELSE 0 END")), 'absent_count']
            ],
            raw: true
        });
        
        const stats = statsQuery[0] || {};
        const totalSessions = parseInt(stats.total_sessions) || 0;
        const presentCount = parseInt(stats.present_count) || 0;
        const lateCount = parseInt(stats.late_count) || 0;
        
        let attendanceRate = 0;
        if (totalSessions > 0) {
            attendanceRate = Math.round(((presentCount + lateCount) / totalSessions) * 100 * 10) / 10;
        }
        
        // Get per-subject breakdown
        const bySubject = await AttendanceLog.findAll({
            where: { user_id: userId },
            include: [{
                model: ClassSession,
                required: true,
                include: [{
                    model: Schedule,
                    required: true,
                    include: [{
                        model: Subject,
                        required: true,
                        attributes: ['subject_id', 'subject_code', 'subject_name']
                    }]
                }]
            }],
            attributes: [
                [AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_id"'), 'subject_id'],
                [AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_code"'), 'subject_code'],
                [AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_name"'), 'subject_name'],
                [AttendanceLog.sequelize.fn('COUNT', AttendanceLog.sequelize.col('log_id')), 'total'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='present' THEN 1 ELSE 0 END")), 'present'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='late' THEN 1 ELSE 0 END")), 'late'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='absent' THEN 1 ELSE 0 END")), 'absent']
            ],
            group: [
                AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_id"'),
                AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_code"'),
                AttendanceLog.sequelize.literal('"ClassSession"."Schedule"."Subject"."subject_name"')
            ],
            raw: true
        });
        
        logger.debug('Student stats retrieved', { userId, totalSessions, attendanceRate });
        
        res.json({
            success: true,
            stats: {
                total_sessions: totalSessions,
                present_count: presentCount,
                late_count: lateCount,
                absent_count: parseInt(stats.absent_count) || 0,
                attendance_rate: attendanceRate
            },
            by_subject: bySubject
        });
    } catch (error) {
        logger.error('Error fetching student stats', error, { userId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving statistics.'
        });
    }
}

/**
 * Get student attendance history
 * GET /api/student/attendance?limit=30&offset=0
 * Equivalent: student_dashboard.php?action=attendance
 */
async function getAttendance(req, res) {
    const userId = req.user.user_id;
    const limit = parseInt(req.query.limit) || 30;
    const offset = parseInt(req.query.offset) || 0;
    
    try {
        const { count, rows } = await AttendanceLog.findAndCountAll({
            where: { user_id: userId },
            include: [{
                model: ClassSession,
                required: true,
                include: [{
                    model: Schedule,
                    required: true,
                    include: [
                        { model: Subject, required: true, attributes: ['subject_id', 'subject_code', 'subject_name'] },
                        { model: Section, required: true, attributes: ['section_id', 'section_name'] }
                    ],
                    attributes: ['schedule_id', 'start_time', 'end_time']
                }],
                attributes: ['session_id', 'session_date']
            }],
            order: [['tap_time', 'DESC']],
            limit: limit,
            offset: offset
        });
        
        const attendance = rows.map(log => ({
            log_id: log.log_id,
            tap_time: log.tap_time,
            status: log.status,
            recorded_by: log.recorded_by,
            subject_code: log.ClassSession?.Schedule?.Subject?.subject_code,
            subject_name: log.ClassSession?.Schedule?.Subject?.subject_name,
            section_name: log.ClassSession?.Schedule?.Section?.section_name,
            session_date: log.ClassSession?.session_date,
            start_time: log.ClassSession?.Schedule?.start_time,
            end_time: log.ClassSession?.Schedule?.end_time
        }));
        
        logger.debug('Student attendance history retrieved', { userId, count, limit, offset });
        
        res.json({
            success: true,
            attendance: attendance,
            total: count
        });
    } catch (error) {
        logger.error('Error fetching student attendance', error, { userId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving attendance history.'
        });
    }
}

/**
 * Get student notifications
 * GET /api/student/notifications
 * Equivalent: student_dashboard.php?action=notifications
 */
async function getNotifications(req, res) {
    const userId = req.user.user_id;
    
    try {
        // Get unread count BEFORE marking as read
        const unreadCount = await Notification.count({
            where: { user_id: userId, is_read: false }
        });
        
        // Get notifications
        const notifications = await Notification.findAll({
            where: { user_id: userId },
            order: [['created_at', 'DESC']],
            limit: 20
        });
        
        // Mark all as read
        await Notification.update(
            { is_read: true },
            { where: { user_id: userId, is_read: false } }
        );
        
        logger.debug('Student notifications retrieved', { userId, count: notifications.length, unread: unreadCount });
        
        res.json({
            success: true,
            notifications: notifications,
            unread: unreadCount
        });
    } catch (error) {
        logger.error('Error fetching student notifications', error, { userId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving notifications.'
        });
    }
}

module.exports = {
    getProfile,
    getStats,
    getAttendance,
    getNotifications
};