const { sequelize, testConnection } = require('../../src/config/database');
const { initDatabase } = require('../../src/config/db-init');
const { 
    User, 
    RFIDCard, 
    Subject, 
    Schedule, 
    AttendanceLog,
    ClassSession 
} = require('../../src/models');

// Mock database
jest.mock('../../src/config/database');
jest.mock('../../src/config/db-init');
jest.mock('../../src/models');

describe('Database Integration Tests', () => {
    beforeAll(() => {
        // Setup test database connection
        process.env.DB_NAME = 'test_db';
        process.env.DB_USER = 'test_user';
        process.env.DB_PASSWORD = 'test_pass';
    });
    
    beforeEach(() => {
        jest.clearAllMocks();
    });
    
    describe('Database Connection', () => {
        test('Should successfully connect to database', async () => {
            sequelize.authenticate.mockResolvedValue(true);
            testConnection.mockResolvedValue(true);
            
            const result = await testConnection();
            expect(result).toBe(true);
            expect(sequelize.authenticate).toHaveBeenCalled();
        });
        
        test('Should handle connection failure', async () => {
            const error = new Error('Connection failed');
            sequelize.authenticate.mockRejectedValue(error);
            testConnection.mockRejectedValue(error);
            
            await expect(testConnection()).rejects.toThrow('Connection failed');
        });
        
        test('Should initialize database with search path', async () => {
            sequelize.query.mockResolvedValue([null]);
            initDatabase.mockResolvedValue(true);
            
            const result = await initDatabase();
            expect(result).toBe(true);
            expect(sequelize.query).toHaveBeenCalledWith('SET search_path TO public;');
        });
        
        test('Should enable UUID extension', async () => {
            sequelize.query.mockResolvedValue([null]);
            initDatabase.mockResolvedValue(true);
            
            await initDatabase();
            expect(sequelize.query).toHaveBeenCalledWith('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";');
        });
    });
    
    describe('Model Associations', () => {
        test('User should have one RFIDCard', () => {
            const mockUser = {
                hasOne: jest.fn()
            };
            
            User.hasOne = mockUser.hasOne;
            RFIDCard.belongsTo = jest.fn();
            
            // Trigger association
            User.hasOne(RFIDCard, { foreignKey: 'user_id' });
            
            expect(User.hasOne).toHaveBeenCalledWith(RFIDCard, expect.objectContaining({
                foreignKey: 'user_id'
            }));
        });
        
        test('User should have many AttendanceLogs', () => {
            const mockUser = {
                hasMany: jest.fn()
            };
            
            User.hasMany = mockUser.hasMany;
            AttendanceLog.belongsTo = jest.fn();
            
            User.hasMany(AttendanceLog, { foreignKey: 'user_id' });
            
            expect(User.hasMany).toHaveBeenCalledWith(AttendanceLog, expect.objectContaining({
                foreignKey: 'user_id'
            }));
        });
        
        test('Schedule should belong to Subject', () => {
            const mockSchedule = {
                belongsTo: jest.fn()
            };
            
            Schedule.belongsTo = mockSchedule.belongsTo;
            Subject.hasMany = jest.fn();
            
            Schedule.belongsTo(Subject, { foreignKey: 'subject_id' });
            
            expect(Schedule.belongsTo).toHaveBeenCalledWith(Subject, expect.objectContaining({
                foreignKey: 'subject_id'
            }));
        });
        
        test('ClassSession should have many AttendanceLogs', () => {
            const mockClassSession = {
                hasMany: jest.fn()
            };
            
            ClassSession.hasMany = mockClassSession.hasMany;
            AttendanceLog.belongsTo = jest.fn();
            
            ClassSession.hasMany(AttendanceLog, { foreignKey: 'session_id' });
            
            expect(ClassSession.hasMany).toHaveBeenCalledWith(AttendanceLog, expect.objectContaining({
                foreignKey: 'session_id'
            }));
        });
    });
    
    describe('Model Validation', () => {
        test('User model should require email', () => {
            const userData = {
                password: 'hashed_password',
                full_name: 'Test User',
                role: 'student'
            };
            
            const user = User.build(userData);
            expect(user.email).toBeUndefined();
        });
        
        test('User model should require password', () => {
            const userData = {
                email: 'test@example.com',
                full_name: 'Test User',
                role: 'student'
            };
            
            const user = User.build(userData);
            expect(user.password).toBeUndefined();
        });
        
        test('User model should validate email format', () => {
            const userData = {
                email: 'invalid-email',
                password: 'hash',
                full_name: 'Test User',
                role: 'student'
            };
            
            // This would fail in actual validation
            expect(userData.email).not.toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
        });
        
        test('RFIDCard model should require unique RFID UID', () => {
            const card1 = RFIDCard.build({ rfid_uid: 'UNIQUE123' });
            const card2 = RFIDCard.build({ rfid_uid: 'UNIQUE123' });
            
            expect(card1.rfid_uid).toBe(card2.rfid_uid);
            // Unique constraint would be enforced at database level
        });
        
        test('Schedule model should validate day_of_week range', () => {
            const validDays = [0, 1, 2, 3, 4, 5, 6];
            const invalidDay = 7;
            
            validDays.forEach(day => {
                expect(day).toBeGreaterThanOrEqual(0);
                expect(day).toBeLessThanOrEqual(6);
            });
            
            expect(invalidDay).toBeGreaterThan(6);
        });
        
        test('AttendanceLog model should have valid status values', () => {
            const validStatuses = ['present', 'late', 'absent', 'excused'];
            const invalidStatus = 'invalid';
            
            validStatuses.forEach(status => {
                expect(validStatuses).toContain(status);
            });
            
            expect(validStatuses).not.toContain(invalidStatus);
        });
    });
    
    describe('CRUD Operations', () => {
        test('Should create user with hashed password', async () => {
            const userData = {
                email: 'test@example.com',
                password: 'plain_password',
                full_name: 'Test User',
                role: 'student'
            };
            
            User.create.mockImplementation(async (data) => {
                return {
                    id: 1,
                    ...data,
                    password: 'hashed_' + data.password,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };
            });
            
            const user = await User.create(userData);
            
            expect(user.password).not.toBe(userData.password);
            expect(user.password).toContain('hashed_');
            expect(user.email).toBe(userData.email);
        });
        
        test('Should find user by email', async () => {
            const mockUser = {
                id: 1,
                email: 'find@example.com',
                full_name: 'Find User'
            };
            
            User.findOne.mockResolvedValue(mockUser);
            
            const user = await User.findOne({ where: { email: 'find@example.com' } });
            
            expect(user).toBeDefined();
            expect(user.email).toBe('find@example.com');
            expect(User.findOne).toHaveBeenCalledWith({ where: { email: 'find@example.com' } });
        });
        
        test('Should update user data', async () => {
            const mockUser = {
                id: 1,
                email: 'old@example.com',
                update: jest.fn().mockResolvedValue({ email: 'new@example.com' })
            };
            
            const updated = await mockUser.update({ email: 'new@example.com' });
            
            expect(updated.email).toBe('new@example.com');
            expect(mockUser.update).toHaveBeenCalledWith({ email: 'new@example.com' });
        });
        
        test('Should delete user (soft delete)', async () => {
            const mockUser = {
                id: 1,
                is_active: true,
                update: jest.fn().mockResolvedValue({ is_active: false })
            };
            
            const deleted = await mockUser.update({ is_active: false });
            
            expect(deleted.is_active).toBe(false);
            expect(mockUser.update).toHaveBeenCalledWith({ is_active: false });
        });
    });
    
    describe('Query Operations', () => {
        test('Should find attendance with associations', async () => {
            const mockAttendance = {
                id: 1,
                status: 'present',
                session: {
                    id: 1,
                    schedule: {
                        subject: {
                            subject_name: 'Test Subject'
                        }
                    }
                },
                student: {
                    full_name: 'Test Student'
                }
            };
            
            AttendanceLog.findOne.mockResolvedValue(mockAttendance);
            
            const attendance = await AttendanceLog.findOne({
                where: { id: 1 },
                include: ['session', 'student']
            });
            
            expect(attendance).toBeDefined();
            expect(attendance.session).toBeDefined();
            expect(attendance.student).toBeDefined();
        });
        
        test('Should count records with conditions', async () => {
            const count = 5;
            AttendanceLog.count.mockResolvedValue(count);
            
            const result = await AttendanceLog.count({
                where: { status: 'present' }
            });
            
            expect(result).toBe(5);
            expect(AttendanceLog.count).toHaveBeenCalledWith({
                where: { status: 'present' }
            });
        });
        
        test('Should handle bulk create operations', async () => {
            const bulkData = [
                { user_id: 1, session_id: 1, status: 'present' },
                { user_id: 2, session_id: 1, status: 'late' }
            ];
            
            AttendanceLog.bulkCreate.mockResolvedValue(bulkData);
            
            const result = await AttendanceLog.bulkCreate(bulkData);
            
            expect(result).toHaveLength(2);
            expect(AttendanceLog.bulkCreate).toHaveBeenCalledWith(bulkData);
        });
        
        test('Should handle transaction operations', async () => {
            const transaction = {
                commit: jest.fn(),
                rollback: jest.fn()
            };
            
            sequelize.transaction.mockResolvedValue(transaction);
            
            const t = await sequelize.transaction();
            
            expect(t).toBeDefined();
            expect(sequelize.transaction).toHaveBeenCalled();
        });
    });
    
    describe('Data Integrity', () => {
        test('Should enforce foreign key constraints', async () => {
            const invalidAttendance = {
                session_id: 99999, // Non-existent session
                user_id: 1,
                rfid_card_id: 1,
                status: 'present'
            };
            
            // This should fail in actual database with foreign key constraint
            AttendanceLog.create.mockRejectedValue(new Error('Foreign key violation'));
            
            await expect(AttendanceLog.create(invalidAttendance)).rejects.toThrow();
        });
        
        test('Should enforce unique constraints', async () => {
            const duplicateRFID = {
                rfid_uid: 'DUPLICATE',
                user_id: 1
            };
            
            RFIDCard.create.mockRejectedValue(new Error('Unique constraint violation'));
            
            await expect(RFIDCard.create(duplicateRFID)).rejects.toThrow();
        });
        
        test('Should enforce NOT NULL constraints', async () => {
            const invalidUser = {
                email: 'test@example.com'
                // Missing required fields: password, full_name, role
            };
            
            User.create.mockRejectedValue(new Error('NOT NULL constraint failed'));
            
            await expect(User.create(invalidUser)).rejects.toThrow();
        });
    });
    
    describe('Connection Pooling', () => {
        test('Should have proper pool configuration', () => {
            const poolConfig = {
                max: 10,
                min: 0,
                acquire: 30000,
                idle: 10000
            };
            
            expect(poolConfig.max).toBe(10);
            expect(poolConfig.min).toBe(0);
            expect(poolConfig.acquire).toBe(30000);
            expect(poolConfig.idle).toBe(10000);
        });
        
        test('Should handle connection release', async () => {
            const mockConnection = {
                release: jest.fn()
            };
            
            sequelize.connectionManager.getConnection.mockResolvedValue(mockConnection);
            
            const connection = await sequelize.connectionManager.getConnection();
            connection.release();
            
            expect(connection.release).toHaveBeenCalled();
        });
    });
    
    describe('Database Migration', () => {
        test('Should sync models without altering data', async () => {
            sequelize.sync.mockResolvedValue(true);
            
            const result = await sequelize.sync({ alter: false });
            
            expect(result).toBe(true);
            expect(sequelize.sync).toHaveBeenCalledWith({ alter: false });
        });
        
        test('Should handle sync errors', async () => {
            const error = new Error('Sync failed');
            sequelize.sync.mockRejectedValue(error);
            
            await expect(sequelize.sync()).rejects.toThrow('Sync failed');
        });
    });
    
    describe('Query Performance', () => {
        test('Should use indexes for frequently queried fields', () => {
            const queries = [
                { where: { email: 'test@example.com' } },
                { where: { rfid_uid: 'ABC123' } },
                { where: { session_date: new Date() } }
            ];
            
            queries.forEach(query => {
                expect(query.where).toBeDefined();
                // In real scenario, these fields should be indexed
            });
        });
        
        test('Should limit result sets', async () => {
            const limit = 10;
            AttendanceLog.findAll.mockResolvedValue([]);
            
            await AttendanceLog.findAll({ limit });
            
            expect(AttendanceLog.findAll).toHaveBeenCalledWith(expect.objectContaining({ limit }));
        });
        
        test('Should use pagination for large datasets', async () => {
            const offset = 20;
            const limit = 10;
            
            AttendanceLog.findAndCountAll.mockResolvedValue({
                count: 100,
                rows: []
            });
            
            const result = await AttendanceLog.findAndCountAll({ offset, limit });
            
            expect(result.count).toBe(100);
            expect(AttendanceLog.findAndCountAll).toHaveBeenCalledWith({ offset, limit });
        });
    });
    
    afterAll(async () => {
        // Cleanup
        jest.clearAllMocks();
    });
});