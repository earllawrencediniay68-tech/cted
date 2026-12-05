const express = require('express');
const router = express.Router();
const {
    getProfile,
    getAttendance,
    getNotifications,
    getStats
} = require('../controllers/studentController');
const { authenticate, requireStudent } = require('../middleware/auth');
const { body } = require('express-validator');

// Apply authentication and role middleware to all routes
router.use(authenticate);
router.use(requireStudent);

// Dashboard and overview
router.get('/dashboard', getProfile);
router.get('/summary', getStats);

// Attendance management
router.get('/attendance', getAttendance);
router.get('/attendance/report', getAttendance);
router.get('/schedule', getProfile);

// Subject management
router.get('/subjects', getProfile);

// Profile management
router.get('/profile', getProfile);

// Notifications
router.get('/notifications', getNotifications);

module.exports = router;