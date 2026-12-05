// src/controllers/rfidController.js
const { logger } = require('../utils/logger');
const { User, RFIDCard, RFIDReader, Schedule, ClassSession, AttendanceLog, Notification } = require('../models');

async function handleTap(req, res) {
    const { card_uid, reader_code } = req.body;
    const clientIp = req.ip || req.connection?.remoteAddress;
    
    logger.rfidTap(card_uid, reader_code, 'attempt', { ip: clientIp });
    
    if (!card_uid || !reader_code) {
        logger.warn('RFID tap missing parameters', { card_uid, reader_code, ip: clientIp });
        return res.status(400).json({
            success: false,
            message: 'card_uid and reader_code are required.'
        });
    }
    
    try {
        // 1. Validate RFID card
        const card = await RFIDCard.findOne({
            where: { card_uid, is_active: true },
            include: [{ model: User, where: { is_active: true }, required: true }]
        });
        
        if (!card) {
            logger.warn('Unknown RFID card tap', { card_uid, reader_code, ip: clientIp });
            return res.status(404).json({
                success: false,
                message: 'Unrecognized or inactive RFID card.'
            });
        }
        
        const user = card.User;
        logger.debug(`RFID card recognized: ${card_uid} for user ${user.student_id}`, { userId: user.user_id });
        
        // 2. Find reader
        const reader = await RFIDReader.findOne({
            where: { reader_code, is_active: true }
        });
        
        if (!reader) {
            logger.warn(`Unknown reader code: ${reader_code}`, { ip: clientIp });
            return res.status(404).json({
                success: false,
                message: 'Unknown reader code.'
            });
        }
        
        // 3-7. Processing logic...
        
        // 8. Record attendance
        const log = await AttendanceLog.create({
            session_id: session.session_id,
            user_id: user.user_id,
            card_uid: card_uid,
            tap_time: new Date(),
            status: attendanceStatus,
            recorded_by: 'rfid'
        });
        
        logger.attendanceRecorded(user.user_id, session.session_id, attendanceStatus, {
            card_uid,
            reader_code,
            schedule_id: schedule.schedule_id,
            subject_code: schedule.Subject.subject_code
        });
        
        logger.rfidTap(card_uid, reader_code, attendanceStatus, {
            userId: user.user_id,
            studentId: user.student_id,
            subject: schedule.Subject.subject_name
        });
        
        // 9. Create notification
        await Notification.create({
            user_id: user.user_id,
            title: notifTitle,
            message: notifMessage,
            type: attendanceStatus
        });
        
        return res.json({
            success: true,
            message: `${user.first_name} ${user.last_name} — ${attendanceStatus.toUpperCase()}`,
            data: { /* ... */ }
        });
        
    } catch (error) {
        logger.error('RFID tap processing error', error, {
            card_uid,
            reader_code,
            ip: clientIp
        });
        return res.status(500).json({
            success: false,
            message: 'Server error processing RFID tap.'
        });
    }
}

module.exports = { handleTap };