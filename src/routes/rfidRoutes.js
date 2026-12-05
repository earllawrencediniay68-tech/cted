const express = require('express');
const { handleTap } = require('../controllers/rfidController');
const handleCors = require('../middleware/cors');

const router = express.Router();

router.use(handleCors);

// POST /api/rfid/tap
router.post('/tap', handleTap);

module.exports = router;