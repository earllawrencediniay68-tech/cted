const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../middleware/auth');
const { validateRequest, scheduleValidationRules } = require('../middleware/validation');
const { body, param, query } = require('express-validator');
const { sequelize } = require('../config/database');
const logger = require('../services/logger');
const { formatDate, formatTime } = require('../services/dateUtils');
const { sendEmailNotification } = require('../services/emailService');

// Import models
const {
    Schedule,
    Subject,
    Instructor,
    Section,
    User,
    ClassSession,
    AuditLog
} = require('../models');

// Apply authentication and admin middleware
router.use(authenticate);
router.use(isAdmin);

// ==================== SCHEDULE MANAGEMENT ====================
// Get all schedules with filtering
router.get('/', [
    query('subject_id').optional().isInt(),
    query('instructor_id').optional().isInt(),
    query('section_id').optional().isInt(),
    query('day_of_week').optional().isInt().min(0).max(6),
    query('is_active').optional().isBoolean()
], validateRequest, async (req, res) => {
    try {
        const { subject_id, instructor_id, section_id, day_of_week, is_active } = req.query;
        
        let whereClause = {};
        
        if (subject_id) whereClause.subject_id = subject_id;
        if (instructor_id) whereClause.instructor_id = instructor_id;
        if (section_id) whereClause.section_id = section_id;
        if (day_of_week !== undefined) whereClause.day_of_week = day_of_week;
        if (is_active !== undefined) whereClause.is_active = is_active === 'true';
        
        const schedules = await Schedule.findAll({
            where: whereClause,
            include: [
                { model: Subject, as: 'subject' },
                { 
                    model: Instructor, 
                    as: 'instructor',
                    include: [{ model: User, as: 'user' }]
                },
                { model: Section, as: 'section' }
            ],
            order: [['day_of_week', 'ASC'], ['start_time', 'ASC']]
        });
        
        res.json({
            success: true,
            data: schedules.map(s => ({
                id: s.id,
                subject: {
                    id: s.subject.id,
                    code: s.subject.subject_code,
                    name: s.subject.subject_name
                },
                instructor: {
                    id: s.instructor.id,
                    name: s.instructor.user.full_name,
                    employee_id: s.instructor.employee_id
                },
                section: {
                    id: s.section.id,
                    name: s.section.section_name,
                    code: s.section.section_code
                },
                day_of_week: s.day_of_week,
                day_name: getDayName(s.day_of_week),
                start_time: s.start_time,
                end_time: s.end_time,
                room: s.room,
                is_active: s.is_active
            }))
        });
    } catch (error) {
        logger.error('Get schedules error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch schedules',
            error: error.message
        });
    }
});

// Get single schedule
router.get('/:id', [
    param('id').isInt().withMessage('Invalid schedule ID')
], validateRequest, async (req, res) => {
    try {
        const { id } = req.params;
        
        const schedule = await Schedule.findByPk(id, {
            include: [
                { model: Subject, as: 'subject' },
                { 
                    model: Instructor, 
                    as: 'instructor',
                    include: [{ model: User, as: 'user' }]
                },
                { model: Section, as: 'section' }
            ]
        });
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found'
            });
        }
        
        res.json({
            success: true,
            data: {
                id: schedule.id,
                subject: {
                    id: schedule.subject.id,
                    code: schedule.subject.subject_code,
                    name: schedule.subject.subject_name,
                    units: schedule.subject.units
                },
                instructor: {
                    id: schedule.instructor.id,
                    name: schedule.instructor.user.full_name,
                    employee_id: schedule.instructor.employee_id,
                    department: schedule.instructor.department
                },
                section: {
                    id: schedule.section.id,
                    name: schedule.section.section_name,
                    code: schedule.section.section_code,
                    year_level: schedule.section.year_level,
                    semester: schedule.section.semester
                },
                day_of_week: schedule.day_of_week,
                day_name: getDayName(schedule.day_of_week),
                start_time: schedule.start_time,
                end_time: schedule.end_time,
                room: schedule.room,
                is_active: schedule.is_active,
                created_at: schedule.created_at,
                updated_at: schedule.updated_at
            }
        });
    } catch (error) {
        logger.error('Get schedule error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch schedule',
            error: error.message
        });
    }
});

// Create new schedule
router.post('/', scheduleValidationRules.create, validateRequest, async (req, res) => {
    try {
        const {
            subject_id,
            instructor_id,
            section_id,
            day_of_week,
            start_time,
            end_time,
            room
        } = req.body;
        
        // Check for schedule conflicts
        const conflict = await Schedule.findOne({
            where: {
                day_of_week,
                room,
                is_active: true,
                [sequelize.Op.or]: [
                    {
                        start_time: {
                            [sequelize.Op.between]: [start_time, end_time]
                        }
                    },
                    {
                        end_time: {
                            [sequelize.Op.between]: [start_time, end_time]
                        }
                    }
                ]
            }
        });
        
        if (conflict) {
            return res.status(409).json({
                success: false,
                message: 'Schedule conflict detected in the same room',
                data: {
                    conflicting_schedule: {
                        subject: conflict.subject_id,
                        time: `${conflict.start_time} - ${conflict.end_time}`
                    }
                }
            });
        }
        
        const schedule = await Schedule.create({
            subject_id,
            instructor_id,
            section_id,
            day_of_week,
            start_time,
            end_time,
            room,
            is_active: true
        });
        
        // Log audit
        await AuditLog.create({
            user_id: req.user.id,
            action: 'CREATE_SCHEDULE',
            entity_type: 'Schedule',
            entity_id: schedule.id,
            new_values: schedule.toJSON(),
            ip_address: req.ip,
            user_agent: req.headers['user-agent']
        });
        
        // Generate class sessions for the semester
        await generateClassSessions(schedule.id);
        
        logger.info(`Schedule created by admin ${req.user.id}: ${schedule.id}`);
        
        res.status(201).json({
            success: true,
            message: 'Schedule created successfully',
            data: schedule
        });
    } catch (error) {
        logger.error('Create schedule error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create schedule',
            error: error.message
        });
    }
});

// Update schedule
router.put('/:id', [
    param('id').isInt().withMessage('Invalid schedule ID'),
    ...scheduleValidationRules.create
], validateRequest, async (req, res) => {
    try {
        const { id } = req.params;
        const {
            subject_id,
            instructor_id,
            section_id,
            day_of_week,
            start_time,
            end_time,
            room,
            is_active
        } = req.body;
        
        const schedule = await Schedule.findByPk(id);
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found'
            });
        }
        
        const oldValues = { ...schedule.toJSON() };
        
        await schedule.update({
            subject_id: subject_id || schedule.subject_id,
            instructor_id: instructor_id || schedule.instructor_id,
            section_id: section_id || schedule.section_id,
            day_of_week: day_of_week !== undefined ? day_of_week : schedule.day_of_week,
            start_time: start_time || schedule.start_time,
            end_time: end_time || schedule.end_time,
            room: room || schedule.room,
            is_active: is_active !== undefined ? is_active : schedule.is_active
        });
        
        // Log audit
        await AuditLog.create({
            user_id: req.user.id,
            action: 'UPDATE_SCHEDULE',
            entity_type: 'Schedule',
            entity_id: schedule.id,
            old_values: oldValues,
            new_values: schedule.toJSON(),
            ip_address: req.ip,
            user_agent: req.headers['user-agent']
        });
        
        logger.info(`Schedule updated by admin ${req.user.id}: ${id}`);
        
        res.json({
            success: true,
            message: 'Schedule updated successfully',
            data: schedule
        });
    } catch (error) {
        logger.error('Update schedule error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update schedule',
            error: error.message
        });
    }
});

// Delete schedule (soft delete)
router.delete('/:id', [
    param('id').isInt().withMessage('Invalid schedule ID')
], validateRequest, async (req, res) => {
    try {
        const { id } = req.params;
        
        const schedule = await Schedule.findByPk(id);
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found'
            });
        }
        
        await schedule.update({ is_active: false });
        
        // Also deactivate related future class sessions
        await ClassSession.update(
            { status: 'cancelled' },
            {
                where: {
                    schedule_id: id,
                    session_date: {
                        [sequelize.Op.gte]: new Date()
                    }
                }
            }
        );
        
        // Log audit
        await AuditLog.create({
            user_id: req.user.id,
            action: 'DELETE_SCHEDULE',
            entity_type: 'Schedule',
            entity_id: schedule.id,
            old_values: schedule.toJSON(),
            ip_address: req.ip,
            user_agent: req.headers['user-agent']
        });
        
        logger.info(`Schedule deleted by admin ${req.user.id}: ${id}`);
        
        res.json({
            success: true,
            message: 'Schedule deactivated successfully'
        });
    } catch (error) {
        logger.error('Delete schedule error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete schedule',
            error: error.message
        });
    }
});

// ==================== BULK SCHEDULE OPERATIONS ====================
// Bulk create schedules
router.post('/bulk', [
    body('schedules').isArray().withMessage('Schedules must be an array'),
    body('schedules.*.subject_id').isInt(),
    body('schedules.*.instructor_id').isInt(),
    body('schedules.*.section_id').isInt(),
    body('schedules.*.day_of_week').isInt().min(0).max(6),
    body('schedules.*.start_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('schedules.*.end_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
], validateRequest, async (req, res) => {
    try {
        const { schedules } = req.body;
        const createdSchedules = [];
        
        for (const scheduleData of schedules) {
            const schedule = await Schedule.create({
                ...scheduleData,
                is_active: true
            });
            createdSchedules.push(schedule);
            
            // Generate class sessions for each schedule
            await generateClassSessions(schedule.id);
        }
        
        await AuditLog.create({
            user_id: req.user.id,
            action: 'BULK_CREATE_SCHEDULES',
            entity_type: 'Schedule',
            new_values: { count: createdSchedules.length },
            ip_address: req.ip,
            user_agent: req.headers['user-agent']
        });
        
        logger.info(`Bulk created ${createdSchedules.length} schedules by admin ${req.user.id}`);
        
        res.status(201).json({
            success: true,
            message: `${createdSchedules.length} schedules created successfully`,
            data: createdSchedules
        });
    } catch (error) {
        logger.error('Bulk create schedules error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create schedules',
            error: error.message
        });
    }
});

// ==================== CLASS SESSIONS MANAGEMENT ====================
// Generate class sessions for a schedule
router.post('/:scheduleId/generate-sessions', [
    param('scheduleId').isInt().withMessage('Invalid schedule ID')
], validateRequest, async (req, res) => {
    try {
        const { scheduleId } = req.params;
        
        const schedule = await Schedule.findByPk(scheduleId);
        
        if (!schedule) {
            return res.status(404).json({
                success: false,
                message: 'Schedule not found'
            });
        }
        
        const sessionsGenerated = await generateClassSessions(scheduleId);
        
        await AuditLog.create({
            user_id: req.user.id,
            action: 'GENERATE_SESSIONS',
            entity_type: 'Schedule',
            entity_id: scheduleId,
            new_values: { sessions_generated: sessionsGenerated },
            ip_address: req.ip,
            user_agent: req.headers['user-agent']
        });
        
        res.json({
            success: true,
            message: `${sessionsGenerated} class sessions generated`,
            data: { sessions_generated: sessionsGenerated }
        });
    } catch (error) {
        logger.error('Generate sessions error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to generate sessions',
            error: error.message
        });
    }
});

// Get class sessions for a schedule
router.get('/:scheduleId/sessions', [
    param('scheduleId').isInt().withMessage('Invalid schedule ID')
], validateRequest, async (req, res) => {
    try {
        const { scheduleId } = req.params;
        
        const sessions = await ClassSession.findAll({
            where: { schedule_id: scheduleId },
            order: [['session_date', 'ASC']]
        });
        
        res.json({
            success: true,
            data: sessions.map(s => ({
                id: s.id,
                date: formatDate(s.session_date),
                start_time: formatTime(s.start_time),
                end_time: formatTime(s.end_time),
                status: s.status
            }))
        });
    } catch (error) {
        logger.error('Get sessions error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sessions',
            error: error.message
        });
    }
});

// ==================== SCHEDULE CONFLICTS CHECKING ====================
router.post('/check-conflicts', [
    body('day_of_week').isInt().min(0).max(6),
    body('start_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('end_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('room').optional().trim(),
    body('instructor_id').optional().isInt(),
    body('section_id').optional().isInt(),
    body('exclude_schedule_id').optional().isInt()
], validateRequest, async (req, res) => {
    try {
        const { day_of_week, start_time, end_time, room, instructor_id, section_id, exclude_schedule_id } = req.body;
        
        let whereClause = {
            day_of_week,
            is_active: true,
            [sequelize.Op.or]: [
                {
                    start_time: {
                        [sequelize.Op.between]: [start_time, end_time]
                    }
                },
                {
                    end_time: {
                        [sequelize.Op.between]: [start_time, end_time]
                    }
                }
            ]
        };
        
        if (exclude_schedule_id) {
            whereClause.id = { [sequelize.Op.ne]: exclude_schedule_id };
        }
        
        const conflicts = [];
        
        if (room) {
            const roomConflicts = await Schedule.findAll({
                where: { ...whereClause, room },
                include: [
                    { model: Subject, as: 'subject' },
                    { model: Section, as: 'section' }
                ]
            });
            
            if (roomConflicts.length > 0) {
                conflicts.push({
                    type: 'room',
                    schedules: roomConflicts
                });
            }
        }
        
        if (instructor_id) {
            const instructorConflicts = await Schedule.findAll({
                where: { ...whereClause, instructor_id },
                include: [
                    { model: Subject, as: 'subject' },
                    { model: Instructor, as: 'instructor', include: [{ model: User, as: 'user' }] }
                ]
            });
            
            if (instructorConflicts.length > 0) {
                conflicts.push({
                    type: 'instructor',
                    schedules: instructorConflicts
                });
            }
        }
        
        if (section_id) {
            const sectionConflicts = await Schedule.findAll({
                where: { ...whereClause, section_id },
                include: [
                    { model: Subject, as: 'subject' },
                    { model: Section, as: 'section' }
                ]
            });
            
            if (sectionConflicts.length > 0) {
                conflicts.push({
                    type: 'section',
                    schedules: sectionConflicts
                });
            }
        }
        
        res.json({
            success: true,
            has_conflicts: conflicts.length > 0,
            conflicts
        });
    } catch (error) {
        logger.error('Check conflicts error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check conflicts',
            error: error.message
        });
    }
});

// Helper function to get day name
function getDayName(dayNumber) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber];
}

// Helper function to generate class sessions
async function generateClassSessions(scheduleId) {
    const schedule = await Schedule.findByPk(scheduleId);
    if (!schedule) return 0;
    
    // Get current semester dates (you can configure this)
    const startDate = new Date(); // Current date
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 4); // 4 months semester
    
    const sessions = [];
    let currentDate = new Date(startDate);
    
    while (currentDate <= endDate) {
        if (currentDate.getDay() === schedule.day_of_week) {
            sessions.push({
                schedule_id: scheduleId,
                session_date: currentDate,
                start_time: schedule.start_time,
                end_time: schedule.end_time,
                status: 'scheduled'
            });
        }
        currentDate.setDate(currentDate.getDate() + 1);
    }
    
    if (sessions.length > 0) {
        await ClassSession.bulkCreate(sessions);
    }
    
    return sessions.length;
}

module.exports = router;