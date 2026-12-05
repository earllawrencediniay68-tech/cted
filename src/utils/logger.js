const winston = require('winston');
const path = require('path');
const fs = require('fs');

const logDir = process.env.LOG_DIR || 'logs';
const logLevel = process.env.LOG_LEVEL || 'info';
const environment = process.env.NODE_ENV || 'development';

// Create log directory if it doesn't exist
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}

// Define custom log levels
const customLevels = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    verbose: 4,
    debug: 5,
    silly: 6
};

// Define colors for levels
const levelColors = {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    verbose: 'cyan',
    debug: 'blue',
    silly: 'gray'
};

// Custom log format for files
const fileLogFormat = winston.format.combine(
    winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
);

// Custom log format for console
const consoleLogFormat = winston.format.combine(
    winston.format.colorize({ colors: levelColors }),
    winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
        let log = `${timestamp} [${level}]: ${message}`;
        
        if (Object.keys(meta).length > 0 && meta[Symbol.for('splat')] !== true) {
            log += ` ${JSON.stringify(meta)}`;
        }
        
        if (stack) {
            log += `\n${stack}`;
        }
        
        return log;
    })
);

// Create transports
const transports = [];

// File transports
transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'error.log'),
        level: 'error',
        maxsize: 10485760, // 10MB
        maxFiles: 5,
        tailable: true,
        format: fileLogFormat
    })
);

transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'warn.log'),
        level: 'warn',
        maxsize: 10485760,
        maxFiles: 5,
        tailable: true,
        format: fileLogFormat
    })
);

transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'combined.log'),
        maxsize: 10485760,
        maxFiles: 10,
        tailable: true,
        format: fileLogFormat
    })
);

transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'app.log'),
        level: 'info',
        maxsize: 5242880, // 5MB
        maxFiles: 10,
        tailable: true,
        format: fileLogFormat
    })
);

transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'access.log'),
        level: 'http',
        maxsize: 10485760,
        maxFiles: 7,
        tailable: true,
        format: fileLogFormat
    })
);

transports.push(
    new winston.transports.File({
        filename: path.join(logDir, 'database.log'),
        level: 'verbose',
        maxsize: 10485760,
        maxFiles: 5,
        tailable: true,
        format: fileLogFormat
    })
);

// Console transport for non-production environments
if (environment !== 'production') {
    transports.push(
        new winston.transports.Console({
            level: 'debug',
            format: consoleLogFormat
        })
    );
}

// Create the logger
const winstonLogger = winston.createLogger({
    levels: customLevels,
    level: logLevel,
    transports,
    exitOnError: false
});

// Stream for Morgan HTTP logger
const stream = {
    write: (message) => {
        winstonLogger.log('http', message.trim());
    }
};

// Enhanced logger class with additional methods
class Logger {
    static info(message, meta = {}) {
        winstonLogger.info(message, meta);
    }
    
    static error(message, error = null, meta = {}) {
        const errorMeta = { ...meta };
        if (error) {
            errorMeta.errorMessage = error.message;
            errorMeta.errorStack = error.stack;
        }
        winstonLogger.error(message, errorMeta);
    }
    
    static warn(message, meta = {}) {
        winstonLogger.warn(message, meta);
    }
    
    static debug(message, meta = {}) {
        winstonLogger.debug(message, meta);
    }
    
    static http(message, meta = {}) {
        winstonLogger.log('http', message, meta);
    }
    
    static verbose(message, meta = {}) {
        winstonLogger.verbose(message, meta);
    }
    
    static silly(message, meta = {}) {
        winstonLogger.silly(message, meta);
    }
    
    static database(query, duration, meta = {}) {
        winstonLogger.verbose('Database Query', {
            query: query.substring(0, 500), // Truncate long queries
            duration: `${duration}ms`,
            ...meta
        });
    }
    
    static apiAccess(req, res, duration) {
        const meta = {
            method: req.method,
            url: req.url,
            status: res.statusCode,
            duration: `${duration}ms`,
            ip: req.ip,
            userAgent: req.headers['user-agent'],
            userId: req.user?.id || null
        };
        
        if (res.statusCode >= 400) {
            winstonLogger.warn('API Access', meta);
        } else {
            winstonLogger.log('http', 'API Access', meta);
        }
    }
    
    static rfidTap(rfidUid, readerSerial, status, meta = {}) {
        const logMeta = {
            rfidUid: rfidUid ? rfidUid.substring(0, 4) + '****' : null,
            readerSerial,
            status,
            ...meta
        };
        
        winstonLogger.info('RFID Tap Event', logMeta);
    }
    
    static attendanceRecorded(userId, sessionId, status, meta = {}) {
        winstonLogger.info('Attendance Recorded', {
            userId,
            sessionId,
            status,
            ...meta
        });
    }
    
    static securityEvent(eventType, userId, details, meta = {}) {
        winstonLogger.warn('Security Event', {
            eventType,
            userId,
            details,
            ...meta
        });
    }
    
    static emailSent(to, subject, status, meta = {}) {
        const logMeta = {
            to: to ? to.substring(0, 3) + '***' : null,
            subject,
            status,
            ...meta
        };
        
        if (status === 'success') {
            winstonLogger.info('Email Sent', logMeta);
        } else {
            winstonLogger.error('Email Failed', logMeta);
        }
    }
    
    static scheduleChange(action, scheduleId, changes, meta = {}) {
        winstonLogger.info('Schedule Change', {
            action,
            scheduleId,
            changes,
            ...meta
        });
    }
    
    static userActivity(userId, action, entityType, entityId, meta = {}) {
        winstonLogger.info('User Activity', {
            userId,
            action,
            entityType,
            entityId,
            ...meta
        });
    }
    
    static performanceMetric(operation, duration, meta = {}) {
        if (duration > 1000) { // More than 1 second is slow
            winstonLogger.warn('Slow Operation', {
                operation,
                duration: `${duration}ms`,
                ...meta
            });
        } else {
            winstonLogger.debug('Performance Metric', {
                operation,
                duration: `${duration}ms`,
                ...meta
            });
        }
    }
}

// Log rotation function
function rotateLogs() {
    const logFiles = ['app.log', 'error.log', 'combined.log', 'access.log', 'warn.log', 'database.log'];
    
    logFiles.forEach(logFile => {
        const logPath = path.join(logDir, logFile);
        if (fs.existsSync(logPath)) {
            const stats = fs.statSync(logPath);
            const fileSizeInMB = stats.size / (1024 * 1024);
            
            // Rotate if file is larger than 10MB
            if (fileSizeInMB > 10) {
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const rotatedPath = path.join(logDir, `${logFile}.${timestamp}.backup`);
                fs.renameSync(logPath, rotatedPath);
                Logger.info(`Rotated log file: ${logFile} -> ${path.basename(rotatedPath)}`);
                
                // Delete old backups (keep only last 5)
                const backups = fs.readdirSync(logDir)
                    .filter(f => f.startsWith(logFile) && f.endsWith('.backup'))
                    .sort()
                    .reverse();
                
                backups.slice(5).forEach(backup => {
                    fs.unlinkSync(path.join(logDir, backup));
                    Logger.info(`Deleted old backup: ${backup}`);
                });
            }
        }
    });
}

// Auto-rotate logs every hour in production
if (environment === 'production') {
    setInterval(rotateLogs, 60 * 60 * 1000); // Every hour
}

// Graceful shutdown to close log streams
process.on('beforeExit', () => {
    winstonLogger.close();
});

module.exports = {
    logger: Logger,
    winstonLogger,
    stream,
    rotateLogs
};