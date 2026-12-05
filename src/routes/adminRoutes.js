// src/controllers/adminController.js
const { logger } = require('../services/logger');
const { User, RFIDCard, AuditLog } = require('../models');

async function assignUID(req, res) {
    const { user_id, card_uid } = req.body;
    const adminId = req.user?.user_id;
    const clientIp = req.ip || req.connection?.remoteAddress;
    
    logger.rfidAssignment(user_id, card_uid, adminId, { ip: clientIp });
    
    if (!user_id || !card_uid) {
        logger.warn('Missing parameters for RFID assignment', { user_id, card_uid, adminId });
        return res.status(400).json({
            success: false,
            message: 'user_id and card_uid are required.'
        });
    }
    
    try {
        // Check for duplicate UID
        const duplicate = await RFIDCard.findOne({
            where: { card_uid, is_active: true, user_id: { [Op.ne]: user_id } },
            include: [{ model: User, attributes: ['student_id'] }]
        });
        
        if (duplicate) {
            logger.warn(`Duplicate RFID assignment attempt: ${card_uid} already assigned to ${duplicate.User.student_id}`, {
                adminId,
                attemptedUserId: user_id
            });
            return res.status(409).json({
                success: false,
                message: `UID '${card_uid}' is already assigned to student ${duplicate.User.student_id}.`
            });
        }
        
        // Deactivate old cards
        await RFIDCard.update({ is_active: false }, { where: { user_id } });
        
        // Insert new card
        await RFIDCard.upsert({
            card_uid: card_uid.trim(),
            user_id: user_id,
            is_active: true,
            issued_at: new Date()
        });
        
        // Activate student account
        await User.update({
            status: 'active',
            is_active: true,
            updated_at: new Date()
        }, {
            where: { user_id, status: 'pending' }
        });
        
        logger.info(`RFID card assigned successfully`, {
            adminId,
            userId: user_id,
            cardUid: card_uid
        });
        
        // Audit log via database
        await AuditLog.create({
            user_id: adminId,
            action: 'assign_uid',
            table_name: 'rfid_cards',
            record_id: user_id,
            details: { card_uid: card_uid, activated_user_id: user_id },
            ip_address: clientIp
        });
        
        res.json({ success: true, message: 'RFID card assigned and student account activated.' });
        
    } catch (error) {
        logger.error('Error assigning RFID card', error, {
            adminId,
            userId: user_id,
            cardUid: card_uid
        });
        res.status(500).json({ success: false, message: error.message });
    }
}

module.exports = { assignUID, /* other methods */ };