// ============================================================
// facultyController.js — Faculty API
// Equivalent to PHP: faculty_api.php
// GET  ?action=classes
// GET  ?action=attendance&schedule_id=N
// POST ?action=manual_mark
// ============================================================

const { User, Schedule, Subject, Section, RFIDReader, ClassSession, AttendanceLog, Enrollment } = require('../models');
const { logger } = require('../utils/logger');
const { Op } = require('sequelize');

// Day ordering helper
const DAY_ORDER = {
    'Monday': 1, 'Tuesday': 2, 'Wednesday': 3,
    'Thursday': 4, 'Friday': 5, 'Saturday': 6, 'Sunday': 7
};

/**
 * Get faculty's assigned classes
 * GET /api/faculty/classes
 * Equivalent: faculty_api.php?action=classes
 */
async function getClasses(req, res) {
    const facultyId = req.user.user_id;
    
    try {
        // Get all active schedules for this faculty
        const schedules = await Schedule.findAll({
            where: {
                faculty_id: facultyId,
                is_active: true
            },
            include: [
                { model: Subject, required: true, attributes: ['subject_id', 'subject_code', 'subject_name'] },
                { model: Section, required: true, attributes: ['section_id', 'section_name'] },
                { model: RFIDReader, required: false, attributes: ['reader_code', 'location'] }
            ],
            order: [
                [Schedule.sequelize.literal(`
                    CASE day_of_week
                        WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2
                        WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4
                        WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6
                        WHEN 'Sunday' THEN 7
                    END
                `), 'ASC'],
                ['start_time', 'ASC']
            ]
        });
        
        const classes = [];
        
        for (const schedule of schedules) {
            // Get enrolled count
            const enrolledCount = await Enrollment.count({
                where: { section_id: schedule.section_id }
            });
            
            // Get today's attendance stats for this schedule
            const todayStats = await AttendanceLog.findAll({
                include: [{
                    model: ClassSession,
                    where: {
                        schedule_id: schedule.schedule_id,
                        session_date: new Date().toISOString().split('T')[0]
                    },
                    required: true
                }],
                attributes: [
                    [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='present' THEN 1 ELSE 0 END")), 'present_count'],
                    [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='late' THEN 1 ELSE 0 END")), 'late_count']
                ],
                raw: true
            });
            
            classes.push({
                schedule_id: schedule.schedule_id,
                subject_name: schedule.Subject.subject_name,
                subject_code: schedule.Subject.subject_code,
                section_name: schedule.Section.section_name,
                day_of_week: schedule.day_of_week,
                start_time: schedule.start_time,
                end_time: schedule.end_time,
                location: schedule.RFIDReader?.location || null,
                enrolled_count: enrolledCount,
                present_today: parseInt(todayStats[0]?.present_count) || 0,
                late_today: parseInt(todayStats[0]?.late_count) || 0
            });
        }
        
        // Get today's aggregate stats across all faculty's classes
        const todayStats = await AttendanceLog.findAll({
            include: [{
                model: ClassSession,
                required: true,
                include: [{
                    model: Schedule,
                    where: { faculty_id: facultyId },
                    required: true
                }],
                where: { session_date: new Date().toISOString().split('T')[0] }
            }],
            attributes: [
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='present' THEN 1 ELSE 0 END")), 'present_today'],
                [AttendanceLog.sequelize.fn('SUM', AttendanceLog.sequelize.literal("CASE WHEN status='late' THEN 1 ELSE 0 END")), 'late_today']
            ],
            raw: true
        });
        
        logger.info('Faculty classes retrieved', { facultyId, classCount: classes.length });
        
        res.json({
            success: true,
            classes: classes,
            today_stats: {
                present_today: parseInt(todayStats[0]?.present_today) || 0,
                late_today: parseInt(todayStats[0]?.late_today) || 0
            }
        });
    } catch (error) {
        logger.error('Error fetching faculty classes', error, { facultyId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving classes.'
        });
    }
}

/**
 * Get attendance for a specific schedule
 * GET /api/faculty/attendance?schedule_id=N
 * Equivalent: faculty_api.php?action=attendance&schedule_id=N
 */
async function getAttendance(req, res) {
    const facultyId = req.user.user_id;
    const scheduleId = parseInt(req.query.schedule_id);
    
    if (!scheduleId) {
        return res.status(400).json({
            success: false,
            message: 'schedule_id is required.'
        });
    }
    
    try {
        // Security check: ensure this faculty owns the schedule
        const schedule = await Schedule.findOne({
            where: { schedule_id: scheduleId, faculty_id: facultyId }
        });
        
        if (!schedule) {
            logger.warn('Unauthorized schedule access attempt', { facultyId, scheduleId });
            return res.status(403).json({
                success: false,
                message: 'Unauthorized schedule.'
            });
        }
        
        // Get attendance logs for this schedule
        const logs = await AttendanceLog.findAll({
            include: [{
                model: ClassSession,
                where: { schedule_id: scheduleId },
                required: true,
                attributes: ['session_id', 'session_date']
            }, {
                model: User,
                required: true,
                attributes: ['user_id', 'student_id', 'first_name', 'last_name']
            }],
            order: [['tap_time', 'DESC']]
        });
        
        const formattedLogs = logs.map(log => ({
            log_id: log.log_id,
            user_id: log.User.user_id,
            first_name: log.User.first_name,
            last_name: log.User.last_name,
            student_id: log.User.student_id,
            tap_time: log.tap_time,
            status: log.status,
            recorded_by: log.recorded_by,
            session_date: log.ClassSession.session_date
        }));
        
        // Get enrolled students for this section
        const enrolled = await User.findAll({
            attributes: ['user_id', 'student_id', 'first_name', 'last_name'],
            include: [{
                model: Enrollment,
                where: { section_id: schedule.section_id },
                required: true,
                attributes: []
            }, {
                model: RFIDCard,
                where: { is_active: true },
                required: false,
                attributes: ['card_uid']
            }],
            order: [['last_name', 'ASC'], ['first_name', 'ASC']]
        });
        
        const formattedEnrolled = enrolled.map(student => ({
            user_id: student.user_id,
            student_id: student.student_id,
            first_name: student.first_name,
            last_name: student.last_name,
            card_uid: student.RFIDCards?.[0]?.card_uid || null
        }));
        
        logger.info('Faculty attendance retrieved', { facultyId, scheduleId, logCount: formattedLogs.length });
        
        res.json({
            success: true,
            logs: formattedLogs,
            enrolled: formattedEnrolled
        });
    } catch (error) {
        logger.error('Error fetching faculty attendance', error, { facultyId, scheduleId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving attendance.'
        });
    }
}

/**
 * Manually mark attendance
 * POST /api/faculty/manual-mark
 * Equivalent: faculty_api.php?action=manual_mark
 */
async function manualMark(req, res) {
    const facultyId = req.user.user_id;
    const { student_id, schedule_id, status } = req.body;
    
    // Validate required fields
    if (!student_id || !schedule_id) {
        return res.status(400).json({
            success: false,
            message: 'Missing student_id or schedule_id.'
        });
    }
    
    // Validate status
    const validStatuses = ['present', 'late', 'absent'];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid status value. Must be present, late, or absent.'
        });
    }
    
    try {
        // Verify this faculty owns the schedule
        const schedule = await Schedule.findOne({
            where: { schedule_id: schedule_id, faculty_id: facultyId }
        });
        
        if (!schedule) {
            logger.warn('Unauthorized manual mark attempt', { facultyId, schedule_id, student_id });
            return res.status(403).json({
                success: false,
                message: 'Unauthorized schedule.'
            });
        }
        
        // Find or create today's class session
        const todayStr = new Date().toISOString().split('T')[0];
        let session = await ClassSession.findOne({
            where: {
                schedule_id: schedule_id,
                session_date: todayStr,
                status: 'open'
            }
        });
        
        if (!session) {
            session = await ClassSession.create({
                schedule_id: schedule_id,
                session_date: todayStr,
                opened_at: new Date(),
                status: 'open'
            });
        }
        
        // Upsert attendance log
        const [log, created] = await AttendanceLog.upsert({
            session_id: session.session_id,
            user_id: student_id,
            status: status,
            tap_time: new Date(),
            recorded_by: 'manual',
            card_uid: 'manual_override'
        }, {
            conflictFields: ['session_id', 'user_id'],
            returning: true
        });
        
        logger.manualAttendance(facultyId, student_id, schedule_id, status, {
            sessionId: session.session_id,
            created: created
        });
        
        res.json({
            success: true,
            message: 'Attendance updated manually.'
        });
    } catch (error) {
        logger.error('Error in manual attendance marking', error, {
            facultyId,
            student_id,
            schedule_id,
            status
        });
        res.status(500).json({
            success: false,
            message: 'Server error updating attendance.'
        });
    }
}

module.exports = {
    getClasses,
    getAttendance,
    manualMark
};