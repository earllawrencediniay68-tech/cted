const express = require('express');
const { login, register, logout } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const handleCors = require('../middleware/cors');

const router = express.Router();

router.use(handleCors);

// POST /api/auth/login
router.post('/login', login);

// POST /api/auth/register
router.post('/register', register);

// POST /api/auth/logout
router.post('/logout', authenticate, logout);

module.exports = router;