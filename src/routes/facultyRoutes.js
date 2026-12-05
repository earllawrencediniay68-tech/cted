const express = require('express');
const router = express.Router();
const { authenticate, requireFaculty } = require('../middleware/auth');
const { body, param, query } = require('express-validator');

const {
    User, Instructor, Subject, Schedule,
    ClassSession, AttendanceLog, Section, Enrollment, RFIDReader, Notification
} = require('../models');

// Apply authentication and role middleware
router.use(authenticate);
router.use(requireFaculty);

// Dashboard
router.get('/dashboard', async (req, res) => {
    try {
        const userId = req.user.user_id;
        const instructor = await Instructor.findOne({ where: { user_id: userId } });
        if (!instructor) return res.status(404).json({ success: false, message: 'Instructor profile not found' });

        res.json({ success: true, data: { instructor } });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to load dashboard', error: error.message });
    }
});

// Get sessions
router.get('/sessions', async (req, res) => {
    try {
        const sessions = await ClassSession.findAll({ order: [['session_date', 'DESC']] });
        res.json({ success: true, data: sessions });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch sessions', error: error.message });
    }
});

// Get session details
router.get('/sessions/:sessionId', async (req, res) => {
    try {
        const session = await ClassSession.findByPk(req.params.sessionId);
        if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
        res.json({ success: true, data: session });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch session', error: error.message });
    }
});

// Start session
router.post('/sessions/:sessionId/start', async (req, res) => {
    try {
        const session = await ClassSession.findByPk(req.params.sessionId);
        if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
        await session.update({ status: 'ongoing' });
        res.json({ success: true, message: 'Session started', data: session });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to start session', error: error.message });
    }
});

// End session
router.post('/sessions/:sessionId/end', async (req, res) => {
    try {
        const session = await ClassSession.findByPk(req.params.sessionId);
        if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
        await session.update({ status: 'completed' });
        res.json({ success: true, message: 'Session ended', data: session });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to end session', error: error.message });
    }
});

// Update attendance
router.put('/attendance/:attendanceId', async (req, res) => {
    try {
        const { status, remarks } = req.body;
        const attendance = await AttendanceLog.findByPk(req.params.attendanceId);
        if (!attendance) return res.status(404).json({ success: false, message: 'Attendance record not found' });
        await attendance.update({ status, remarks });
        res.json({ success: true, message: 'Attendance updated', data: attendance });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to update attendance', error: error.message });
    }
});

// Manual attendance
router.post('/attendance/manual', async (req, res) => {
    try {
        const { session_id, student_id, status, remarks } = req.body;
        const existing = await AttendanceLog.findOne({ where: { session_id, user_id: student_id } });
        if (existing) {
            await existing.update({ status, remarks });
        } else {
            await AttendanceLog.create({ session_id, user_id: student_id, status, remarks, tap_time: new Date() });
        }
        res.json({ success: true, message: 'Attendance marked successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to mark attendance', error: error.message });
    }
});

// Reports
router.get('/reports/attendance', async (req, res) => {
    try {
        const logs = await AttendanceLog.findAll();
        res.json({ success: true, data: logs });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to generate report', error: error.message });
    }
});

// Subjects
router.get('/subjects', async (req, res) => {
    try {
        const subjects = await Subject.findAll({ where: { is_active: true } });
        res.json({ success: true, data: subjects });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch subjects', error: error.message });
    }
});

// Profile
router.get('/profile', async (req, res) => {
    try {
        const userId = req.user.user_id;
        const instructor = await Instructor.findOne({ where: { user_id: userId } });
        if (!instructor) return res.status(404).json({ success: false, message: 'Instructor not found' });
        res.json({ success: true, data: instructor });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch profile', error: error.message });
    }
});

router.put('/profile', async (req, res) => {
    try {
        const userId = req.user.user_id;
        const instructor = await Instructor.findOne({ where: { user_id: userId } });
        if (!instructor) return res.status(404).json({ success: false, message: 'Instructor not found' });
        await instructor.update(req.body);
        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to update profile', error: error.message });
    }
});

module.exports = router;