const { processRFIDTap } = require('../../src/controllers/rfidController');
const { RFIDCard, User, ClassSession, Schedule, RFIDReader, AuditLog } = require('../../src/models');
const { getCurrentDateTime, isWithinTimeRange } = require('../../src/utils/dateUtils');

// Mock dependencies
jest.mock('../../src/models');
jest.mock('../../src/utils/dateUtils');

describe('RFID Controller Unit Tests', () => {
    let req;
    let res;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        req = {
            body: {},
            ip: '127.0.0.1',
            headers: { 'user-agent': 'jest-test' }
        };
        
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        
        // Mock date utilities
        getCurrentDateTime.mockReturnValue({
            day: () => 1, // Monday
            format: jest.fn().mockReturnValue('14:30:00'),
            clone: jest.fn().mockReturnThis(),
            set: jest.fn().mockReturnThis(),
            isAfter: jest.fn().mockReturnValue(false)
        });
        
        isWithinTimeRange.mockReturnValue(true);
    });
    
    describe('processRFIDTap', () => {
        test('should process valid RFID tap successfully', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                rfid_uid: 'ABC123DEF456',
                user: {
                    id: 1,
                    full_name: 'John Doe',
                    is_active: true
                }
            };
            
            const mockReader = {
                id: 1,
                reader_serial: 'READER001',
                status: 'online'
            };
            
            const mockSchedule = {
                id: 1,
                day_of_week: 1,
                start_time: '13:00:00',
                end_time: '16:00:00',
                subject: {
                    subject_name: 'Computer Science 101'
                }
            };
            
            const mockClassSession = {
                id: 1,
                schedule_id: 1,
                update: jest.fn()
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(mockReader);
            Schedule.findOne.mockResolvedValue(mockSchedule);
            ClassSession.findOne.mockResolvedValue(null);
            ClassSession.create.mockResolvedValue(mockClassSession);
            AuditLog.create.mockResolvedValue({});
            
            await processRFIDTap(req, res);
            
            expect(RFIDCard.findOne).toHaveBeenCalledWith({
                where: { rfid_uid: 'ABC123DEF456', is_active: true },
                include: [{ model: User, as: 'user' }]
            });
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Attendance recorded successfully - PRESENT',
                data: expect.objectContaining({
                    student_name: 'John Doe',
                    subject: 'Computer Science 101',
                    status: 'present'
                })
            });
        });
        
        test('should reject invalid RFID card', async () => {
            req.body = {
                rfid_uid: 'INVALID_UID',
                reader_serial: 'READER001'
            };
            
            RFIDCard.findOne.mockResolvedValue(null);
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Invalid RFID card'
            });
        });
        
        test('should reject inactive user account', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                rfid_uid: 'ABC123DEF456',
                user: {
                    id: 1,
                    full_name: 'John Doe',
                    is_active: false
                }
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'User account is inactive'
            });
        });
        
        test('should reject offline RFID reader', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                user: {
                    id: 1,
                    is_active: true
                }
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(null);
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'RFID reader not found or offline'
            });
        });
        
        test('should reject tap outside class hours', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                user: {
                    id: 1,
                    is_active: true
                }
            };
            
            const mockReader = {
                id: 1,
                reader_serial: 'READER001',
                status: 'online'
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(mockReader);
            isWithinTimeRange.mockReturnValue(false);
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Attendance recording is only allowed during class hours',
                data: expect.any(Object)
            });
        });
        
        test('should prevent duplicate attendance', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                user: {
                    id: 1,
                    is_active: true
                }
            };
            
            const mockReader = {
                id: 1,
                reader_serial: 'READER001',
                status: 'online'
            };
            
            const mockSchedule = {
                id: 1,
                day_of_week: 1,
                start_time: '13:00:00',
                end_time: '16:00:00'
            };
            
            const mockClassSession = {
                id: 1,
                schedule_id: 1
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(mockReader);
            Schedule.findOne.mockResolvedValue(mockSchedule);
            ClassSession.findOne.mockResolvedValue(mockClassSession);
            
            // Mock existing attendance
            const { AttendanceLog } = require('../../src/models');
            AttendanceLog.findOne.mockResolvedValue({ id: 1 });
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Attendance already recorded for this session'
            });
        });
        
        test('should mark late attendance after grace period', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            const mockRFIDCard = {
                id: 1,
                user: {
                    id: 1,
                    full_name: 'John Doe',
                    is_active: true
                }
            };
            
            const mockReader = {
                id: 1,
                reader_serial: 'READER001',
                status: 'online'
            };
            
            const mockSchedule = {
                id: 1,
                day_of_week: 1,
                start_time: '13:00:00',
                end_time: '16:00:00',
                subject: {
                    subject_name: 'Computer Science 101'
                }
            };
            
            const mockClassSession = {
                id: 1,
                schedule_id: 1,
                update: jest.fn()
            };
            
            const mockCurrentDateTime = {
                day: () => 1,
                format: jest.fn().mockReturnValue('14:30:00'),
                clone: jest.fn().mockReturnThis(),
                set: jest.fn().mockReturnThis(),
                isAfter: jest.fn().mockReturnValue(true) // Mark as late
            };
            
            getCurrentDateTime.mockReturnValue(mockCurrentDateTime);
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(mockReader);
            Schedule.findOne.mockResolvedValue(mockSchedule);
            ClassSession.findOne.mockResolvedValue(null);
            ClassSession.create.mockResolvedValue(mockClassSession);
            AuditLog.create.mockResolvedValue({});
            
            await processRFIDTap(req, res);
            
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Attendance recorded successfully - LATE',
                data: expect.objectContaining({
                    status: 'late'
                })
            });
        });
        
        test('should handle database errors gracefully', async () => {
            req.body = {
                rfid_uid: 'ABC123DEF456',
                reader_serial: 'READER001'
            };
            
            RFIDCard.findOne.mockRejectedValue(new Error('Database connection failed'));
            
            await processRFIDTap(req, res);
            
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Failed to process RFID tap',
                error: 'Database connection failed'
            });
        });
    });
});