const nodemailer = require('nodemailer');
const logger = require('./logger');
const { formatDate, formatTime } = require('./dateUtils');

// Email transporter configuration
let transporter = null;

function initializeTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT) || 587,
            secure: false, // true for 465, false for other ports
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
            tls: {
                rejectUnauthorized: false
            }
        });
        
        logger.info('Email transporter initialized');
    }
    return transporter;
}

// Send email with retry logic
async function sendEmail(options, retries = 3) {
    try {
        const transporter = initializeTransporter();
        
        const mailOptions = {
            from: process.env.EMAIL_FROM || 'noreply@cted-rfid.com',
            to: options.to,
            subject: options.subject,
            text: options.text || null,
            html: options.html || null,
            attachments: options.attachments || []
        };
        
        const info = await transporter.sendMail(mailOptions);
        logger.info(`Email sent to ${options.to}: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error(`Failed to send email to ${options.to}:`, error);
        
        if (retries > 0) {
            logger.info(`Retrying email send (${retries} attempts left)...`);
            await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
            return sendEmail(options, retries - 1);
        }
        
        return { success: false, error: error.message };
    }
}

// ==================== EMAIL TEMPLATES ====================

// Welcome email for new users
async function sendWelcomeEmail(user) {
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #4CAF50; color: white; padding: 20px; text-align: center; }
                .content { padding: 20px; background-color: #f9f9f9; }
                .footer { text-align: center; padding: 10px; font-size: 12px; color: #666; }
                .button { display: inline-block; padding: 10px 20px; background-color: #4CAF50; color: white; text-decoration: none; border-radius: 5px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Welcome to CTED RFID System!</h1>
                </div>
                <div class="content">
                    <p>Dear ${user.full_name},</p>
                    <p>Welcome to the CTED RFID Attendance System. Your account has been successfully created.</p>
                    <p><strong>Account Details:</strong></p>
                    <ul>
                        <li>Email: ${user.email}</li>
                        <li>Role: ${user.role}</li>
                    </ul>
                    <p>You can now log in to the system using your email and password.</p>
                    <p>
                        <a href="${process.env.APP_URL || 'http://localhost:3000'}/login" class="button">
                            Login to Your Account
                        </a>
                    </p>
                    <p>If you have any questions, please contact the system administrator.</p>
                </div>
                <div class="footer">
                    <p>&copy; ${new Date().getFullYear()} CTED RFID System. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: user.email,
        subject: 'Welcome to CTED RFID Attendance System',
        html
    });
}

// Attendance notification for students
async function sendAttendanceNotification(student, subject, status, date) {
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .status-present { color: #4CAF50; font-weight: bold; }
                .status-late { color: #FF9800; font-weight: bold; }
                .status-absent { color: #f44336; font-weight: bold; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>Attendance Recorded</h2>
                <p>Dear ${student.full_name},</p>
                <p>Your attendance has been recorded for the following class:</p>
                <ul>
                    <li><strong>Subject:</strong> ${subject}</li>
                    <li><strong>Date:</strong> ${formatDate(date)}</li>
                    <li><strong>Time:</strong> ${formatTime(date)}</li>
                    <li><strong>Status:</strong> <span class="status-${status}">${status.toUpperCase()}</span></li>
                </ul>
                <p>If you believe this is an error, please contact your instructor.</p>
                <hr>
                <p style="font-size: 12px; color: #666;">This is an automated message from CTED RFID System.</p>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: student.email,
        subject: `Attendance Recorded - ${subject}`,
        html
    });
}

// Class session reminder
async function sendClassReminder(student, subject, schedule, instructor) {
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .reminder-box { background-color: #e3f2fd; padding: 15px; border-radius: 5px; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>Class Reminder</h2>
                <div class="reminder-box">
                    <p><strong>Subject:</strong> ${subject}</p>
                    <p><strong>Instructor:</strong> ${instructor}</p>
                    <p><strong>Date:</strong> ${formatDate(schedule.session_date)}</p>
                    <p><strong>Time:</strong> ${formatTime(schedule.start_time)} - ${formatTime(schedule.end_time)}</p>
                    <p><strong>Room:</strong> ${schedule.room || 'TBA'}</p>
                </div>
                <p>Please don't forget to tap your RFID card for attendance.</p>
                <p>Have a great class!</p>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: student.email,
        subject: `Reminder: ${subject} Class Today`,
        html
    });
}

// Report generation notification
async function sendReportNotification(user, reportName, downloadLink) {
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .button { display: inline-block; padding: 10px 20px; background-color: #2196F3; color: white; text-decoration: none; border-radius: 5px; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>Report Ready for Download</h2>
                <p>Dear ${user.full_name},</p>
                <p>Your requested report "${reportName}" has been generated and is ready for download.</p>
                <p>
                    <a href="${downloadLink}" class="button">Download Report</a>
                </p>
                <p>This link will expire in 24 hours.</p>
                <p>Thank you for using CTED RFID System.</p>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: user.email,
        subject: `Report Ready: ${reportName}`,
        html
    });
}

// Password reset email
async function sendPasswordResetEmail(user, resetToken) {
    const resetLink = `${process.env.APP_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
    
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .warning { background-color: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 5px; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>Password Reset Request</h2>
                <p>Dear ${user.full_name},</p>
                <p>We received a request to reset your password for your CTED RFID System account.</p>
                <div class="warning">
                    <p>Click the link below to reset your password:</p>
                    <p><a href="${resetLink}">${resetLink}</a></p>
                    <p>This link will expire in 1 hour.</p>
                </div>
                <p>If you did not request this password reset, please ignore this email or contact support.</p>
                <hr>
                <p style="font-size: 12px; color: #666;">For security, never share this link with anyone.</p>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: user.email,
        subject: 'Password Reset Request - CTED RFID System',
        html
    });
}

// Low attendance warning
async function sendLowAttendanceWarning(student, subject, attendanceRate) {
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .warning { background-color: #ffebee; border-left: 4px solid #f44336; padding: 15px; }
            </style>
        </head>
        <body>
            <div class="container">
                <h2>Attendance Warning</h2>
                <div class="warning">
                    <p><strong>Subject:</strong> ${subject}</p>
                    <p><strong>Current Attendance Rate:</strong> ${attendanceRate}%</p>
                    <p><strong>Minimum Required:</strong> 80%</p>
                </div>
                <p>Dear ${student.full_name},</p>
                <p>Your attendance in ${subject} is below the required minimum. Please ensure regular attendance to avoid academic penalties.</p>
                <p>If you have legitimate reasons for your absences, please contact your instructor.</p>
                <p>Thank you for your attention to this matter.</p>
            </div>
        </body>
        </html>
    `;
    
    return await sendEmail({
        to: student.email,
        subject: `Low Attendance Warning - ${subject}`,
        html
    });
}

// Batch email sending
async function sendBatchEmails(recipients, subject, templateFunction, templateData) {
    const results = {
        total: recipients.length,
        successful: 0,
        failed: 0,
        errors: []
    };
    
    for (const recipient of recipients) {
        const html = templateFunction(recipient, templateData);
        const result = await sendEmail({
            to: recipient.email,
            subject,
            html
        });
        
        if (result.success) {
            results.successful++;
        } else {
            results.failed++;
            results.errors.push({
                email: recipient.email,
                error: result.error
            });
        }
        
        // Rate limiting - wait a bit between emails
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    return results;
}

module.exports = {
    sendEmail,
    sendWelcomeEmail,
    sendAttendanceNotification,
    sendClassReminder,
    sendReportNotification,
    sendPasswordResetEmail,
    sendLowAttendanceWarning,
    sendBatchEmails
};
        