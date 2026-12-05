// ============================================================
// scheduleAdminController.js — Schedule Admin API
// Equivalent to PHP: schedule_admin.php
// GET  ?action=list_schedules|schedule_detail|live_sessions|session_students|conflict_check|all_instructors|all_sections|all_subjects|all_readers|list_instructors|instructor_detail
// POST ?action=create_schedule|update_schedule|delete_schedule|boot_user|close_session|create_instructor|update_instructor|assign_instructor_rfid|deactivate_instructor
// ============================================================

const { User, Schedule, Subject, Section, RFIDReader, ClassSession, AttendanceLog, SessionBoot, Instructor, Enrollment, Notification, AuditLog } = require('../models');
const { logger } = require('../utils/logger');
const { Op } = require('sequelize');

// Day ordering helper
const DAY_ORDER = {
    'Monday': 1, 'Tuesday': 2, 'Wednesday': 3,
    'Thursday': 4, 'Friday': 5, 'Saturday': 6, 'Sunday': 7
};

// Helper: Convert boolean to PostgreSQL boolean string
function pgBool(value) {
    return value === true || value === 'true' || value === 1 || value === 't';
}

// Helper: Find schedule conflicts
async function findConflicts(db, readerId, day, startTime, endTime, excludeId) {
    // Normalize times to HH:MM
    const s = startTime.substring(0, 5);
    const e = endTime.substring(0, 5);
    
    const conflicts = await Schedule.findAll({
        where: {
            reader_id: readerId,
            day_of_week: day,
            is_active: true,
            schedule_id: { [Op.ne]: excludeId },
            [Op.or]: [
                {
                    start_time: { [Op.lte]: s },
                    end_time: { [Op.gt]: s }
                },
                {
                    start_time: { [Op.lt]: e },
                    end_time: { [Op.gte]: e }
                },
                {
                    start_time: { [Op.gte]: s },
                    end_time: { [Op.lte]: e }
                }
            ]
        },
        include: [
            { model: Subject, attributes: ['subject_name'] },
            { model: Section, attributes: ['section_name'] },
            { model: User, as: 'faculty', attributes: ['first_name', 'last_name'] }
        ]
    });
    
    return conflicts.map(c => ({
        schedule_id: c.schedule_id,
        day_of_week: c.day_of_week,
        start_time: c.start_time,
        end_time: c.end_time,
        subject_name: c.Subject.subject_name,
        section_name: c.Section.section_name,
        faculty_name: `${c.faculty.first_name} ${c.faculty.last_name}`
    }));
}

/**
 * List all schedules with filtering
 * GET /api/schedule-admin/list-schedules?search=&day=
 * Equivalent: schedule_admin.php?action=list_schedules
 */
async function listSchedules(req, res) {
    const search = req.query.search || '';
    const dayFilter = req.query.day || '';
    const like = `%${search}%`;
    
    try {
        let whereClause = {
            [Op.or]: [
                { '$Subject.subject_name$': { [Op.iLike]: like } },
                { '$Subject.subject_code$': { [Op.iLike]: like } },
                { '$Section.section_name$': { [Op.iLike]: like } },
                { '$faculty.last_name$': { [Op.iLike]: like } },
                { '$RFIDReader.reader_code$': { [Op.iLike]: like } }
            ]
        };
        
        if (dayFilter) {
            whereClause.day_of_week = dayFilter;
        }
        
        const schedules = await Schedule.findAll({
            where: whereClause,
            include: [
                { model: Subject, required: true, attributes: ['subject_id', 'subject_code', 'subject_name', 'units'] },
                { model: Section, required: true, attributes: ['section_id', 'section_name', 'year_level', 'course'] },
                { model: RFIDReader, required: true, attributes: ['reader_id', 'reader_code', 'location', 'weekend_restricted'] },
                { model: User, as: 'faculty', required: true, attributes: ['user_id', 'first_name', 'last_name'] },
                { model: Instructor, required: false, attributes: ['instructor_id', 'department', 'rfid_uid'] }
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
        
        const result = [];
        for (const s of schedules) {
            // Get enrolled count
            const enrolledCount = await Enrollment.count({
                where: { section_id: s.section_id }
            });
            
            // Get today's session status
            const todaySession = await ClassSession.findOne({
                where: {
                    schedule_id: s.schedule_id,
                    session_date: new Date().toISOString().split('T')[0]
                },
                attributes: ['status', 'session_id']
            });
            
            result.push({
                schedule_id: s.schedule_id,
                day_of_week: s.day_of_week,
                start_time: s.start_time,
                end_time: s.end_time,
                late_minutes: s.late_minutes,
                is_active: s.is_active,
                is_weekend_session: s.is_weekend_session,
                subject_id: s.Subject.subject_id,
                subject_code: s.Subject.subject_code,
                subject_name: s.Subject.subject_name,
                units: s.Subject.units,
                section_id: s.Section.section_id,
                section_name: s.Section.section_name,
                year_level: s.Section.year_level,
                course: s.Section.course,
                reader_id: s.RFIDReader.reader_id,
                reader_code: s.RFIDReader.reader_code,
                room_location: s.RFIDReader.location,
                weekend_restricted: s.RFIDReader.weekend_restricted,
                faculty_id: s.faculty.user_id,
                faculty_name: `${s.faculty.first_name} ${s.faculty.last_name}`,
                department: s.Instructor?.department || null,
                instructor_rfid_uid: s.Instructor?.rfid_uid || null,
                enrolled_count: enrolledCount,
                today_session_status: todaySession?.status || null,
                today_session_id: todaySession?.session_id || null
            });
        }
        
        logger.info('Schedules listed', { count: result.length, search, dayFilter });
        
        res.json({
            success: true,
            schedules: result
        });
    } catch (error) {
        logger.error('Error listing schedules', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving schedules.'
        });
    }
}

/**
 * Get single schedule detail with enrolled students
 * GET /api/schedule-admin/schedule-detail?schedule_id=N
 * Equivalent: schedule_admin.php?action=schedule_detail
 */
async function getScheduleDetail(req, res) {
    const scheduleId = parseInt(req.query.schedule_id);
    
    if (!scheduleId) {
        return res.status(400).json({
            success: false,
            message: 'schedule_id required.'
        });
    }
    
    try {
        const schedule = await Schedule.findOne({
            where: { schedule_id: scheduleId },
            include: [
                { model: Subject, required: true, attributes: ['subject_id', 'subject_code', 'subject_name'] },
                { model: Section, required: true, attributes: ['section_id', 'section_name', 'course', 'year_level'] },
                { model: RFIDReader, required: true, attributes: ['reader_id', 'reader_code', 'location', 'weekend_restricted'] },
                { model: User, as: 'faculty', required: true, attributes: ['user_id', 'first_name', 'last_name'] },
                { model: Instructor, required: false, attributes: ['instructor_id', 'department', 'rfid_uid'] }
            ]
        });
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found.'
            });
        }
        
        // Get enrolled students with today's attendance status
        const students = await User.findAll({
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
        
        const todayStr = new Date().toISOString().split('T')[0];
        const studentsWithStatus = [];
        
        for (const student of students) {
            const attendance = await AttendanceLog.findOne({
                include: [{
                    model: ClassSession,
                    where: {
                        schedule_id: scheduleId,
                        session_date: todayStr
                    },
                    required: true,
                    attributes: []
                }],
                where: { user_id: student.user_id },
                attributes: ['status', 'tap_time']
            });
            
            studentsWithStatus.push({
                user_id: student.user_id,
                student_id: student.student_id,
                first_name: student.first_name,
                last_name: student.last_name,
                card_uid: student.RFIDCards?.[0]?.card_uid || null,
                today_status: attendance?.status || null,
                tap_time: attendance?.tap_time || null
            });
        }
        
        res.json({
            success: true,
            schedule: {
                schedule_id: schedule.schedule_id,
                day_of_week: schedule.day_of_week,
                start_time: schedule.start_time,
                end_time: schedule.end_time,
                late_minutes: schedule.late_minutes,
                is_active: schedule.is_active,
                is_weekend_session: schedule.is_weekend_session,
                subject_id: schedule.Subject.subject_id,
                subject_code: schedule.Subject.subject_code,
                subject_name: schedule.Subject.subject_name,
                section_id: schedule.Section.section_id,
                section_name: schedule.Section.section_name,
                course: schedule.Section.course,
                year_level: schedule.Section.year_level,
                reader_id: schedule.RFIDReader.reader_id,
                reader_code: schedule.RFIDReader.reader_code,
                room_location: schedule.RFIDReader.location,
                weekend_restricted: schedule.RFIDReader.weekend_restricted,
                faculty_id: schedule.faculty.user_id,
                faculty_name: `${schedule.faculty.first_name} ${schedule.faculty.last_name}`,
                department: schedule.Instructor?.department || null,
                instructor_rfid_uid: schedule.Instructor?.rfid_uid || null
            },
            students: studentsWithStatus
        });
    } catch (error) {
        logger.error('Error fetching schedule detail', error, { scheduleId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving schedule detail.'
        });
    }
}

/**
 * Get live/open sessions for today
 * GET /api/schedule-admin/live-sessions
 * Equivalent: schedule_admin.php?action=live_sessions
 */
async function getLiveSessions(req, res) {
    try {
        const todayStr = new Date().toISOString().split('T')[0];
        
        const sessions = await ClassSession.findAll({
            where: {
                session_date: todayStr
            },
            include: [{
                model: Schedule,
                required: true,
                include: [
                    { model: Subject, attributes: ['subject_id', 'subject_code', 'subject_name'] },
                    { model: Section, attributes: ['section_id', 'section_name'] },
                    { model: RFIDReader, attributes: ['reader_id', 'reader_code', 'location'] },
                    { model: User, as: 'faculty', attributes: ['user_id', 'first_name', 'last_name'] }
                ]
            }],
            order: [['opened_at', 'DESC']]
        });
        
        const result = [];
        for (const session of sessions) {
            const tappedCount = await AttendanceLog.count({
                where: { session_id: session.session_id }
            });
            
            const enrolledCount = await Enrollment.count({
                where: { section_id: session.Schedule.section_id }
            });
            
            result.push({
                session_id: session.session_id,
                session_date: session.session_date,
                opened_at: session.opened_at,
                status: session.status,
                schedule_id: session.Schedule.schedule_id,
                day_of_week: session.Schedule.day_of_week,
                start_time: session.Schedule.start_time,
                end_time: session.Schedule.end_time,
                is_weekend_session: session.Schedule.is_weekend_session,
                subject_code: session.Schedule.Subject.subject_code,
                subject_name: session.Schedule.Subject.subject_name,
                section_name: session.Schedule.Section.section_name,
                reader_code: session.Schedule.RFIDReader.reader_code,
                room_location: session.Schedule.RFIDReader.location,
                faculty_name: `${session.Schedule.faculty.first_name} ${session.Schedule.faculty.last_name}`,
                tapped_count: tappedCount,
                enrolled_count: enrolledCount
            });
        }
        
        logger.info('Live sessions retrieved', { count: result.length });
        
        res.json({
            success: true,
            sessions: result
        });
    } catch (error) {
        logger.error('Error fetching live sessions', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving live sessions.'
        });
    }
}

/**
 * Get students in a session (for boot panel)
 * GET /api/schedule-admin/session-students?session_id=N
 * Equivalent: schedule_admin.php?action=session_students
 */
async function getSessionStudents(req, res) {
    const sessionId = parseInt(req.query.session_id);
    
    if (!sessionId) {
        return res.status(400).json({
            success: false,
            message: 'session_id required.'
        });
    }
    
    try {
        const students = await AttendanceLog.findAll({
            where: { session_id: sessionId },
            include: [{
                model: User,
                required: true,
                attributes: ['user_id', 'student_id', 'first_name', 'last_name']
            }],
            order: [['tap_time', 'ASC']]
        });
        
        const bootedUsers = await SessionBoot.findAll({
            where: { session_id: sessionId },
            attributes: ['user_id']
        });
        
        const bootedUserIds = new Set(bootedUsers.map(b => b.user_id));
        
        const result = students.map(s => ({
            log_id: s.log_id,
            status: s.status,
            tap_time: s.tap_time,
            recorded_by: s.recorded_by,
            user_id: s.User.user_id,
            student_id: s.User.student_id,
            full_name: `${s.User.first_name} ${s.User.last_name}`,
            is_booted: bootedUserIds.has(s.User.user_id)
        }));
        
        res.json({
            success: true,
            students: result
        });
    } catch (error) {
        logger.error('Error fetching session students', error, { sessionId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving session students.'
        });
    }
}

/**
 * Check for schedule conflicts
 * GET /api/schedule-admin/conflict-check?reader_id=N&day=&start_time=&end_time=&exclude_schedule_id=
 * Equivalent: schedule_admin.php?action=conflict_check
 */
async function checkConflicts(req, res) {
    const readerId = parseInt(req.query.reader_id);
    const day = req.query.day;
    const startTime = req.query.start_time;
    const endTime = req.query.end_time;
    const excludeId = parseInt(req.query.exclude_schedule_id) || 0;
    
    if (!readerId || !day || !startTime || !endTime) {
        return res.status(400).json({
            success: false,
            message: 'reader_id, day, start_time, end_time required.'
        });
    }
    
    try {
        const conflicts = await findConflicts(null, readerId, day, startTime, endTime, excludeId);
        
        res.json({
            success: true,
            has_conflict: conflicts.length > 0,
            conflicts: conflicts
        });
    } catch (error) {
        logger.error('Error checking conflicts', error);
        res.status(500).json({
            success: false,
            message: 'Server error checking conflicts.'
        });
    }
}

/**
 * Get all instructors (for dropdowns)
 * GET /api/schedule-admin/all-instructors
 * Equivalent: schedule_admin.php?action=all_instructors
 */
async function getAllInstructors(req, res) {
    try {
        const instructors = await User.findAll({
            where: { role: 'faculty', is_active: true },
            attributes: ['user_id', 'student_id', 'first_name', 'last_name'],
            include: [{
                model: Instructor,
                required: false,
                attributes: ['department']
            }],
            order: [['last_name', 'ASC']]
        });
        
        const result = instructors.map(i => ({
            user_id: i.user_id,
            student_id: i.student_id,
            name: `${i.first_name} ${i.last_name}`,
            department: i.Instructor?.department || 'CTE'
        }));
        
        res.json({
            success: true,
            instructors: result
        });
    } catch (error) {
        logger.error('Error fetching instructors', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving instructors.'
        });
    }
}

/**
 * Get all sections (for dropdowns)
 * GET /api/schedule-admin/all-sections
 * Equivalent: schedule_admin.php?action=all_sections
 */
async function getAllSections(req, res) {
    try {
        const sections = await Section.findAll({
            where: { is_active: true },
            attributes: ['section_id', 'section_name', 'course', 'year_level'],
            order: [['section_name', 'ASC']]
        });
        
        res.json({
            success: true,
            sections: sections
        });
    } catch (error) {
        logger.error('Error fetching sections', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving sections.'
        });
    }
}

/**
 * Get all subjects (for dropdowns)
 * GET /api/schedule-admin/all-subjects
 * Equivalent: schedule_admin.php?action=all_subjects
 */
async function getAllSubjects(req, res) {
    try {
        const subjects = await Subject.findAll({
            where: { is_active: true },
            attributes: ['subject_id', 'subject_code', 'subject_name'],
            order: [['subject_code', 'ASC']]
        });
        
        res.json({
            success: true,
            subjects: subjects
        });
    } catch (error) {
        logger.error('Error fetching subjects', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving subjects.'
        });
    }
}

/**
 * Get all RFID readers (for dropdowns)
 * GET /api/schedule-admin/all-readers
 * Equivalent: schedule_admin.php?action=all_readers
 */
async function getAllReaders(req, res) {
    try {
        const readers = await RFIDReader.findAll({
            where: { is_active: true },
            attributes: ['reader_id', 'reader_code', 'location', 'weekend_restricted'],
            order: [['reader_code', 'ASC']]
        });
        
        res.json({
            success: true,
            readers: readers
        });
    } catch (error) {
        logger.error('Error fetching readers', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving readers.'
        });
    }
}

/**
 * Create new schedule
 * POST /api/schedule-admin/create-schedule
 * Equivalent: schedule_admin.php?action=create_schedule
 */
async function createSchedule(req, res) {
    const adminId = req.user.user_id;
    const {
        subject_id, section_id, faculty_id, reader_id,
        day_of_week, start_time, end_time, late_minutes,
        force_override
    } = req.body;
    
    // Validate required fields
    const required = ['subject_id', 'section_id', 'faculty_id', 'reader_id', 'day_of_week', 'start_time', 'end_time'];
    for (const field of required) {
        if (!req.body[field]) {
            return res.status(400).json({
                success: false,
                message: `Field '${field}' is required.`
            });
        }
    }
    
    // Validate day of week
    const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    if (!validDays.includes(day_of_week)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid day_of_week. Must be Monday–Sunday.'
        });
    }
    
    const isWeekend = ['Saturday', 'Sunday'].includes(day_of_week);
    const normalizeTime = (t) => t.substring(0, 5);
    const createStart = normalizeTime(start_time);
    const createEnd = normalizeTime(end_time);
    
    try {
        // Check for conflicts unless force_override
        let conflicts = [];
        if (!force_override) {
            conflicts = await findConflicts(null, reader_id, day_of_week, createStart, createEnd, 0);
            if (conflicts.length > 0) {
                return res.status(409).json({
                    success: false,
                    conflict: true,
                    message: 'Schedule conflict detected. Use force_override=true to proceed.',
                    conflicts: conflicts
                });
            }
        }
        
        const newSchedule = await Schedule.create({
            subject_id: parseInt(subject_id),
            section_id: parseInt(section_id),
            faculty_id: parseInt(faculty_id),
            reader_id: parseInt(reader_id),
            day_of_week: day_of_week,
            start_time: createStart,
            end_time: createEnd,
            late_minutes: parseInt(late_minutes) || 15,
            is_weekend_session: isWeekend,
            is_active: true
        });
        
        // Audit log
        await AuditLog.create({
            user_id: adminId,
            action: 'create_schedule',
            table_name: 'schedules',
            record_id: newSchedule.schedule_id,
            details: {
                force_override: force_override || false,
                is_weekend: isWeekend,
                body: req.body
            },
            ip_address: req.ip
        });
        
        logger.scheduleOperation('create', newSchedule.schedule_id, adminId, req.body);
        
        res.json({
            success: true,
            message: 'Schedule created.',
            schedule_id: newSchedule.schedule_id
        });
    } catch (error) {
        logger.error('Error creating schedule', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating schedule.'
        });
    }
}

/**
 * Update existing schedule
 * POST /api/schedule-admin/update-schedule
 * Equivalent: schedule_admin.php?action=update_schedule
 */
async function updateSchedule(req, res) {
    const adminId = req.user.user_id;
    const {
        schedule_id, subject_id, section_id, faculty_id, reader_id,
        day_of_week, start_time, end_time, late_minutes, is_active,
        force_override
    } = req.body;
    
    if (!schedule_id) {
        return res.status(400).json({
            success: false,
            message: 'schedule_id required.'
        });
    }
    
    try {
        const schedule = await Schedule.findByPk(schedule_id);
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found.'
            });
        }
        
        const newReaderId = reader_id !== undefined ? parseInt(reader_id) : schedule.reader_id;
        const newDay = day_of_week !== undefined ? day_of_week : schedule.day_of_week;
        const newStart = start_time !== undefined ? start_time.substring(0, 5) : schedule.start_time;
        const newEnd = end_time !== undefined ? end_time.substring(0, 5) : schedule.end_time;
        
        const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        if (newDay && !validDays.includes(newDay)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid day_of_week.'
            });
        }
        
        // Check for conflicts unless force_override
        let conflicts = [];
        if (!force_override) {
            conflicts = await findConflicts(null, newReaderId, newDay, newStart, newEnd, schedule_id);
            if (conflicts.length > 0) {
                return res.status(409).json({
                    success: false,
                    conflict: true,
                    message: 'Schedule conflict detected. Set force_override=true to apply admin override.',
                    conflicts: conflicts
                });
            }
        }
        
        const isWeekend = ['Saturday', 'Sunday'].includes(newDay);
        
        await schedule.update({
            subject_id: subject_id !== undefined ? parseInt(subject_id) : schedule.subject_id,
            section_id: section_id !== undefined ? parseInt(section_id) : schedule.section_id,
            faculty_id: faculty_id !== undefined ? parseInt(faculty_id) : schedule.faculty_id,
            reader_id: newReaderId,
            day_of_week: newDay,
            start_time: newStart,
            end_time: newEnd,
            late_minutes: late_minutes !== undefined ? parseInt(late_minutes) : schedule.late_minutes,
            is_weekend_session: isWeekend,
            is_active: is_active !== undefined ? pgBool(is_active) : schedule.is_active
        });
        
        // Audit log
        await AuditLog.create({
            user_id: adminId,
            action: 'update_schedule',
            table_name: 'schedules',
            record_id: schedule_id,
            details: {
                force_override: force_override || false,
                conflict_warning: conflicts,
                is_weekend: isWeekend,
                changes: req.body
            },
            ip_address: req.ip
        });
        
        logger.scheduleOperation('update', schedule_id, adminId, { conflicts: conflicts.length });
        
        res.json({
            success: true,
            message: `Schedule updated${force_override && conflicts.length ? ' (override applied — conflict logged).' : '.'}`,
            conflict_warning: conflicts.length ? conflicts : null
        });
    } catch (error) {
        logger.error('Error updating schedule', error, { schedule_id });
        res.status(500).json({
            success: false,
            message: 'Server error updating schedule.'
        });
    }
}

/**
 * Delete (deactivate) schedule
 * POST /api/schedule-admin/delete-schedule
 * Equivalent: schedule_admin.php?action=delete_schedule
 */
async function deleteSchedule(req, res) {
    const adminId = req.user.user_id;
    const { schedule_id } = req.body;
    
    if (!schedule_id) {
        return res.status(400).json({
            success: false,
            message: 'schedule_id required.'
        });
    }
    
    try {
        await Schedule.update(
            { is_active: false },
            { where: { schedule_id: schedule_id } }
        );
        
        await AuditLog.create({
            user_id: adminId,
            action: 'delete_schedule',
            table_name: 'schedules',
            record_id: schedule_id,
            details: {},
            ip_address: req.ip
        });
        
        logger.scheduleOperation('delete', schedule_id, adminId, {});
        
        res.json({
            success: true,
            message: 'Schedule deactivated.'
        });
    } catch (error) {
        logger.error('Error deleting schedule', error, { schedule_id });
        res.status(500).json({
            success: false,
            message: 'Server error deleting schedule.'
        });
    }
}

/**
 * Boot user from session
 * POST /api/schedule-admin/boot-user
 * Equivalent: schedule_admin.php?action=boot_user
 */
async function bootUser(req, res) {
    const adminId = req.user.user_id;
    const { session_id, user_id, reason } = req.body;
    
    if (!session_id || !user_id) {
        return res.status(400).json({
            success: false,
            message: 'session_id and user_id are required.'
        });
    }
    
    const bootReason = (reason || 'Removed by administrator').trim();
    
    try {
        // Get the attendance log before deleting
        const log = await AttendanceLog.findOne({
            where: { session_id: session_id, user_id: user_id }
        });
        
        // Delete attendance log
        await AttendanceLog.destroy({
            where: { session_id: session_id, user_id: user_id }
        });
        
        // Create boot record
        await SessionBoot.upsert({
            session_id: session_id,
            user_id: user_id,
            booted_by: adminId,
            reason: bootReason,
            booted_at: new Date()
        });
        
        // Create notification
        await Notification.create({
            user_id: user_id,
            title: '🚫 Removed from Session',
            message: `An administrator has removed you from the current class session. Reason: ${bootReason}`,
            type: 'absent'
        });
        
        // Audit log
        await AuditLog.create({
            user_id: adminId,
            action: 'boot_user',
            table_name: 'attendance_logs',
            record_id: log?.log_id || 0,
            details: {
                session_id: session_id,
                user_id: user_id,
                reason: bootReason
            },
            ip_address: req.ip
        });
        
        logger.userBooted(session_id, user_id, adminId, bootReason);
        
        res.json({
            success: true,
            message: 'User has been booted from the session.'
        });
    } catch (error) {
        logger.error('Error booting user', error, { session_id, user_id, adminId });
        res.status(500).json({
            success: false,
            message: 'Server error booting user.'
        });
    }
}

/**
 * Close entire session
 * POST /api/schedule-admin/close-session
 * Equivalent: schedule_admin.php?action=close_session
 */
async function closeSession(req, res) {
    const adminId = req.user.user_id;
    const { session_id } = req.body;
    
    if (!session_id) {
        return res.status(400).json({
            success: false,
            message: 'session_id required.'
        });
    }
    
    try {
        await ClassSession.update(
            { status: 'closed', closed_at: new Date() },
            { where: { session_id: session_id } }
        );
        
        await AuditLog.create({
            user_id: adminId,
            action: 'close_session',
            table_name: 'class_sessions',
            record_id: session_id,
            details: {},
            ip_address: req.ip
        });
        
        logger.sessionClosed(session_id, adminId);
        
        res.json({
            success: true,
            message: 'Session closed.'
        });
    } catch (error) {
        logger.error('Error closing session', error, { session_id, adminId });
        res.status(500).json({
            success: false,
            message: 'Server error closing session.'
        });
    }
}

// ============================================================
// INSTRUCTOR MANAGEMENT ENDPOINTS
// ============================================================

/**
 * List all instructors
 * GET /api/schedule-admin/list-instructors?search=
 * Equivalent: schedule_admin.php?action=list_instructors
 */
async function listInstructors(req, res) {
    const search = req.query.search || '';
    const like = `%${search}%`;
    
    try {
        const instructors = await Instructor.findAll({
            where: {
                [Op.or]: [
                    { full_name: { [Op.iLike]: like } },
                    { instructor_code: { [Op.iLike]: like } },
                    { department: { [Op.iLike]: like } },
                    { email: { [Op.iLike]: like } }
                ]
            },
            include: [{
                model: User,
                required: false,
                attributes: ['user_id', 'student_id', 'is_active']
            }],
            order: [['full_name', 'ASC']]
        });
        
        const totalActive = await Instructor.count({
            where: { is_active: true }
        });
        
        const result = [];
        for (const instructor of instructors) {
            const activeSchedules = await Schedule.count({
                where: {
                    faculty_id: instructor.user_id,
                    is_active: true
                }
            });
            
            result.push({
                instructor_id: instructor.instructor_id,
                instructor_code: instructor.instructor_code,
                full_name: instructor.full_name,
                department: instructor.department,
                specialization: instructor.specialization,
                email: instructor.email,
                contact_no: instructor.contact_no,
                rfid_uid: instructor.rfid_uid,
                rfid_assigned_at: instructor.rfid_assigned_at,
                is_active: instructor.is_active,
                created_at: instructor.created_at,
                updated_at: instructor.updated_at,
                user_id: instructor.User?.user_id || null,
                faculty_login_id: instructor.User?.student_id || null,
                account_active: instructor.User?.is_active || false,
                active_schedules: activeSchedules
            });
        }
        
        res.json({
            success: true,
            instructors: result,
            total: totalActive
        });
    } catch (error) {
        logger.error('Error listing instructors', error);
        res.status(500).json({
            success: false,
            message: 'Server error retrieving instructors.'
        });
    }
}

/**
 * Get instructor detail with schedules
 * GET /api/schedule-admin/instructor-detail?instructor_id=N
 * Equivalent: schedule_admin.php?action=instructor_detail
 */
async function getInstructorDetail(req, res) {
    const instructorId = parseInt(req.query.instructor_id);
    
    if (!instructorId) {
        return res.status(400).json({
            success: false,
            message: 'instructor_id required.'
        });
    }
    
    try {
        const instructor = await Instructor.findByPk(instructorId, {
            include: [{
                model: User,
                required: false,
                attributes: ['user_id', 'student_id', 'is_active']
            }]
        });
        
        if (!instructor) {
            return res.status(404).json({
                success: false,
                message: 'Instructor not found.'
            });
        }
        
        // Get their schedules
        const schedules = await Schedule.findAll({
            where: {
                faculty_id: instructor.user_id,
                is_active: true
            },
            include: [
                { model: Subject, attributes: ['subject_id', 'subject_code', 'subject_name'] },
                { model: Section, attributes: ['section_id', 'section_name'] },
                { model: RFIDReader, attributes: ['reader_id', 'reader_code'] }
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
        
        const schedulesData = schedules.map(s => ({
            schedule_id: s.schedule_id,
            day_of_week: s.day_of_week,
            start_time: s.start_time,
            end_time: s.end_time,
            is_weekend_session: s.is_weekend_session,
            is_active: s.is_active,
            subject_code: s.Subject.subject_code,
            subject_name: s.Subject.subject_name,
            section_name: s.Section.section_name,
            reader_code: s.RFIDReader.reader_code
        }));
        
        res.json({
            success: true,
            instructor: {
                instructor_id: instructor.instructor_id,
                instructor_code: instructor.instructor_code,
                full_name: instructor.full_name,
                department: instructor.department,
                specialization: instructor.specialization,
                email: instructor.email,
                contact_no: instructor.contact_no,
                rfid_uid: instructor.rfid_uid,
                rfid_assigned_at: instructor.rfid_assigned_at,
                is_active: instructor.is_active,
                created_at: instructor.created_at,
                updated_at: instructor.updated_at,
                user_id: instructor.User?.user_id || null,
                faculty_login_id: instructor.User?.student_id || null,
                account_active: instructor.User?.is_active || false
            },
            schedules: schedulesData
        });
    } catch (error) {
        logger.error('Error fetching instructor detail', error, { instructorId });
        res.status(500).json({
            success: false,
            message: 'Server error retrieving instructor detail.'
        });
    }
}

/**
 * Create new instructor
 * POST /api/schedule-admin/create-instructor
 * Equivalent: schedule_admin.php?action=create_instructor
 */
async function createInstructor(req, res) {
    const adminId = req.user.user_id;
    const { full_name, department, specialization, email, contact_no, rfid_uid, user_id } = req.body;
    
    if (!full_name || !department) {
        return res.status(400).json({
            success: false,
            message: 'Field full_name and department are required.'
        });
    }
    
    try {
        // Auto-generate instructor_code
        const lastInstructor = await Instructor.findOne({
            order: [['instructor_id', 'DESC']]
        });
        let lastCode = lastInstructor ? lastInstructor.instructor_code : null;
        let nextNum = lastCode ? (parseInt(lastCode.slice(-4)) + 1) : 1;
        const code = `FAC-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;
        
        // Check email uniqueness
        if (email && email.trim()) {
            const existingEmail = await Instructor.findOne({
                where: { email: email.trim() }
            });
            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: 'Email already in use by another instructor.'
                });
            }
        }
        
        // Check RFID uniqueness
        const rfidValue = rfid_uid && rfid_uid.trim() ? rfid_uid.trim() : null;
        if (rfidValue) {
            const existingRfid = await Instructor.findOne({
                where: { rfid_uid: rfidValue }
            });
            if (existingRfid) {
                return res.status(409).json({
                    success: false,
                    message: 'RFID UID already assigned to another instructor.'
                });
            }
        }
        
        const newInstructor = await Instructor.create({
            user_id: user_id || null,
            instructor_code: code,
            full_name: full_name.trim(),
            department: department.trim(),
            specialization: specialization?.trim() || null,
            email: email?.trim() || null,
            contact_no: contact_no?.trim() || null,
            rfid_uid: rfidValue,
            rfid_assigned_at: rfidValue ? new Date() : null,
            is_active: true
        });
        
        await AuditLog.create({
            user_id: adminId,
            action: 'create_instructor',
            table_name: 'instructors',
            record_id: newInstructor.instructor_id,
            details: {
                full_name: full_name,
                rfid_uid: rfidValue,
                department: department
            },
            ip_address: req.ip
        });
        
        res.status(201).json({
            success: true,
            message: 'Instructor created.',
            instructor_id: newInstructor.instructor_id,
            instructor_code: code
        });
    } catch (error) {
        logger.error('Error creating instructor', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating instructor.'
        });
    }
}

/**
 * Update instructor
 * POST /api/schedule-admin/update-instructor
 * Equivalent: schedule_admin.php?action=update_instructor
 */
async function updateInstructor(req, res) {
    const adminId = req.user.user_id;
    const { instructor_id, full_name, department, specialization, email, contact_no, user_id } = req.body;
    
    if (!instructor_id) {
        return res.status(400).json({
            success: false,
            message: 'instructor_id required.'
        });
    }
    
    try {
        const instructor = await Instructor.findByPk(instructor_id);
        if (!instructor) {
            return res.status(404).json({
                success: false,
                message: 'Instructor not found.'
            });
        }
        
        // Check email uniqueness
        const newEmail = email !== undefined ? (email.trim() || null) : instructor.email;
        if (newEmail && newEmail !== instructor.email) {
            const existingEmail = await Instructor.findOne({
                where: { email: newEmail, instructor_id: { [Op.ne]: instructor_id } }
            });
            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: 'Email already in use.'
                });
            }
        }
        
        await instructor.update({
            full_name: full_name !== undefined ? full_name.trim() : instructor.full_name,
            department: department !== undefined ? department.trim() : instructor.department,
            specialization: specialization !== undefined ? (specialization.trim() || null) : instructor.specialization,
            email: newEmail,
            contact_no: contact_no !== undefined ? (contact_no.trim() || null) : instructor.contact_no,
            user_id: user_id !== undefined ? (user_id || null) : instructor.user_id
        });
        
        await AuditLog.create({
            user_id: adminId,
            action: 'update_instructor',
            table_name: 'instructors',
            record_id: instructor_id,
            details: req.body,
            ip_address: req.ip
        });
        
        res.json({
            success: true,
            message: 'Instructor updated.'
        });
    } catch (error) {
        logger.error('Error updating instructor', error, { instructor_id });
        res.status(500).json({
            success: false,
            message: 'Server error updating instructor.'
        });
    }
}

/**
 * Assign RFID to instructor
 * POST /api/schedule-admin/assign-instructor-rfid
 * Equivalent: schedule_admin.php?action=assign_instructor_rfid
 */
async function assignInstructorRFID(req, res) {
    const adminId = req.user.user_id;
    const { instructor_id, rfid_uid } = req.body;
    
    if (!instructor_id || !rfid_uid) {
        return res.status(400).json({
            success: false,
            message: 'instructor_id and rfid_uid are required.'
        });
    }
    
    try {
        // Check UID not in use by another instructor
        const duplicate = await Instructor.findOne({
            where: {
                rfid_uid: rfid_uid.trim(),
                instructor_id: { [Op.ne]: instructor_id }
            }
        });
        
        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: `RFID UID '${rfid_uid}' is already assigned to ${duplicate.full_name}.`
            });
        }
        
        await Instructor.update({
            rfid_uid: rfid_uid.trim(),
            rfid_assigned_at: new Date()
        }, {
            where: { instructor_id: instructor_id }
        });
        
        await AuditLog.create({
            user_id: adminId,
            action: 'assign_instructor_rfid',
            table_name: 'instructors',
            record_id: instructor_id,
            details: { rfid_uid: rfid_uid },
            ip_address: req.ip
        });
        
        res.json({
            success: true,
            message: 'RFID UID assigned to instructor.'
        });
    } catch (error) {
        logger.error('Error assigning instructor RFID', error, { instructor_id, rfid_uid });
        res.status(500).json({
            success: false,
            message: 'Server error assigning RFID.'
        });
    }
}

/**
 * Deactivate instructor
 * POST /api/schedule-admin/deactivate-instructor
 * Equivalent: schedule_admin.php?action=deactivate_instructor
 */
async function deactivateInstructor(req, res) {
    const adminId = req.user.user_id;
    const { instructor_id } = req.body;
    
    if (!instructor_id) {
        return res.status(400).json({
            success: false,
            message: 'instructor_id required.'
        });
    }
    
    try {
        await Instructor.update(
            { is_active: false },
            { where: { instructor_id: instructor_id } }
        );
        
        await AuditLog.create({
            user_id: adminId,
            action: 'deactivate_instructor',
            table_name: 'instructors',
            record_id: instructor_id,
            details: {},
            ip_address: req.ip
        });
        
        res.json({
            success: true,
            message: 'Instructor deactivated.'
        });
    } catch (error) {
        logger.error('Error deactivating instructor', error, { instructor_id });
        res.status(500).json({
            success: false,
            message: 'Server error deactivating instructor.'
        });
    }
}

module.exports = {
    // Schedule Management
    listSchedules,
    getScheduleDetail,
    getLiveSessions,
    getSessionStudents,
    checkConflicts,
    getAllInstructors,
    getAllSections,
    getAllSubjects,
    getAllReaders,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    bootUser,
    closeSession,
    // Instructor Management
    listInstructors,
    getInstructorDetail,
    createInstructor,
    updateInstructor,
    assignInstructorRFID,
    deactivateInstructor
};