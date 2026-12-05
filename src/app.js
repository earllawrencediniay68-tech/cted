// src/app.js
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const initDatabase = require('./config/db-init');
const handleCors = require('./middleware/cors');
const { logger, stream } = require('./services/logger');

// Import routes
const authRoutes = require('./routes/authRoutes');
const rfidRoutes = require('./routes/rfidRoutes');
const adminRoutes = require('./routes/adminRoutes');
const studentRoutes = require('./routes/studentRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const scheduleAdminRoutes = require('./routes/scheduleAdminRoutes');

const app = express();

// Log system initialization
logger.systemInit('Express Application', {
    environment: process.env.NODE_ENV || 'development',
    port: process.env.PORT || 3000
});

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Morgan HTTP logger with custom stream
app.use(morgan('combined', { stream }));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: { success: false, message: 'Too many requests, please try again later.' },
    handler: (req, res) => {
        logger.securityEvent('rate_limit_exceeded', null, `IP ${req.ip} exceeded rate limit`, {
            ip: req.ip,
            method: req.method,
            url: req.url
        });
        res.status(429).json({ success: false, message: 'Too many requests, please try again later.' });
    }
});
app.use('/api/', limiter);

// CORS handling
app.use(handleCors);
app.use(cors());

// Compression
app.use(compression());

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.apiAccess(req, res, duration);
    });
    next();
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/rfid', rfidRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/faculty', facultyRoutes);
app.use('/api/schedule-admin', scheduleAdminRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
    logger.debug('Health check requested', { ip: req.ip });
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use('*', (req, res) => {
    logger.warn(`404 Not Found: ${req.method} ${req.url}`, { ip: req.ip });
    res.status(404).json({ success: false, message: `Cannot ${req.method} ${req.originalUrl}` });
});

// Error handler
app.use((err, req, res, next) => {
    logger.error('Unhandled error', err, {
        url: req.url,
        method: req.method,
        ip: req.ip,
        userId: req.user?.user_id
    });
    res.status(500).json({ success: false, message: 'Internal server error.' });
});

// Start server
const PORT = process.env.PORT || 3000;

async function startServer() {
    try {
        await initDatabase();
        logger.dbConnection(true, { host: process.env.DB_HOST, database: process.env.DB_NAME });
        
        app.listen(PORT, () => {
            logger.systemInit('HTTP Server', { port: PORT, url: `http://localhost:${PORT}` });
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        logger.dbConnection(false, { error: error.message });
        logger.error('Failed to start server', error);
        process.exit(1);
    }
}

startServer();

module.exports = app;