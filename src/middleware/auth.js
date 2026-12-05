const jwt = require('jsonwebtoken');
const { verifyToken } = require('../config/auth');
const { AuditLog, User } = require('../models');

// Equivalent to session_start() + role guard in PHP
function authenticate(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
  
  req.user = decoded;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: `${roles[0]} access required.` });
    }
    
    next();
  };
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  next();
}

function requireFaculty(req, res, next) {
  if (!req.user || req.user.role !== 'faculty') {
    return res.status(403).json({ success: false, message: 'Faculty access required.' });
  }
  next();
}

function requireStudent(req, res, next) {
  if (!req.user || req.user.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Student access required.' });
  }
  next();
}

// Equivalent of auditLog() in PHP
async function auditLog(userId, action, tableName, recordId, details, ipAddress) {
  try {
    await AuditLog.create({
      user_id: userId || null,
      action: action,
      table_name: tableName || null,
      record_id: recordId || null,
      details: details || null,
      ip_address: ipAddress || null
    });
  } catch (error) {
    console.error('Audit log error:', error);
  }
}

function handleAudit(req, res, next) {
  // Store for use after response
  req.auditInfo = {
    userId: req.user?.user_id || null,
    ipAddress: req.ip || req.connection.remoteAddress
  };
  next();
}

module.exports = {
  authenticate,
  requireRole,
  requireAdmin,
  requireFaculty,
  requireStudent,
  auditLog,
  handleAudit
};