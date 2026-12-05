const request = require('supertest');
const app = require('../../src/app');
const { sequelize } = require('../../src/config/database');
const { User, RFIDCard, Schedule } = require('../../src/models');

// Mock database
jest.mock('../../src/config/database');
jest.mock('../../src/models');

describe('API Integration Tests', () => {
    let server;
    let authToken;
    
    beforeAll(async () => {
        server = app.listen(0); // Random port for testing
    });
    
    afterAll(async () => {
        await server.close();
    });
    
    beforeEach(() => {
        jest.clearAllMocks();
    });
    
    describe('Health Check Endpoint', () => {
        test('GET /health should return server status', async () => {
            const response = await request(app)
                .get('/health')
                .expect(200);
            
            expect(response.body).toHaveProperty('status', 'OK');
            expect(response.body).toHaveProperty('uptime');
            expect(response.body).toHaveProperty('timestamp');
        });
    });
    
    describe('Root Endpoint', () => {
        test('GET / should return API information', async () => {
            const response = await request(app)
                .get('/')
                .expect(200);
            
            expect(response.body).toHaveProperty('name', 'CTED RFID Attendance System');
            expect(response.body).toHaveProperty('version', '1.0.0');
            expect(response.body).toHaveProperty('status', 'Running');
            expect(response.body).toHaveProperty('endpoints');
        });
    });
    
    describe('Authentication Endpoints', () => {
        const testUser = {
            email: 'test@example.com',
            password: 'Test123!@#',
            full_name: 'Test User',
            role: 'student'
        };
        
        test('POST /api/auth/register should create new user', async () => {
            User.findOne.mockResolvedValue(null);
            User.create.mockResolvedValue({
                id: 1,
                ...testUser,
                is_active: true,
                validatePassword: jest.fn()
            });
            
            const response = await request(app)
                .post('/api/auth/register')
                .send(testUser)
                .expect(201);
            
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Registration successful');
            expect(response.body.data).toHaveProperty('user');
            expect(response.body.data).toHaveProperty('token');
        });
        
        test('POST /api/auth/register should reject duplicate email', async () => {
            User.findOne.mockResolvedValue({ id: 1, email: testUser.email });
            
            const response = await request(app)
                .post('/api/auth/register')
                .send(testUser)
                .expect(400);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Email already registered');
        });
        
        test('POST /api/auth/login should authenticate valid user', async () => {
            const mockUser = {
                id: 1,
                email: testUser.email,
                full_name: testUser.full_name,
                role: testUser.role,
                is_active: true,
                update: jest.fn().mockResolvedValue(true),
                validatePassword: jest.fn().mockResolvedValue(true)
            };
            
            User.findOne.mockResolvedValue(mockUser);
            
            const response = await request(app)
                .post('/api/auth/login')
                .send({ email: testUser.email, password: testUser.password })
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Login successful');
            expect(response.body.data).toHaveProperty('token');
            
            authToken = response.body.data.token;
        });
        
        test('POST /api/auth/login should reject invalid credentials', async () => {
            User.findOne.mockResolvedValue(null);
            
            const response = await request(app)
                .post('/api/auth/login')
                .send({ email: 'wrong@example.com', password: 'wrongpass' })
                .expect(401);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Invalid email or password');
        });
        
        test('POST /api/auth/logout should logout user', async () => {
            const response = await request(app)
                .post('/api/auth/logout')
                .set('Authorization', `Bearer ${authToken}`)
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe('Logout successful');
        });
    });
    
    describe('RFID Endpoints', () => {
        test('POST /api/rfid/tap with valid credentials', async () => {
            const mockRFIDCard = {
                id: 1,
                rfid_uid: 'ABC123',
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
                start_time: '09:00:00',
                end_time: '12:00:00',
                subject: { subject_name: 'Math 101' }
            };
            
            RFIDCard.findOne.mockResolvedValue(mockRFIDCard);
            RFIDReader.findOne.mockResolvedValue(mockReader);
            Schedule.findOne.mockResolvedValue(mockSchedule);
            
            const response = await request(app)
                .post('/api/rfid/tap')
                .send({
                    rfid_uid: 'ABC123',
                    reader_serial: 'READER001'
                })
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.message).toContain('Attendance recorded');
        });
        
        test('POST /api/rfid/tap should reject invalid RFID', async () => {
            RFIDCard.findOne.mockResolvedValue(null);
            
            const response = await request(app)
                .post('/api/rfid/tap')
                .send({
                    rfid_uid: 'INVALID',
                    reader_serial: 'READER001'
                })
                .expect(404);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Invalid RFID card');
        });
        
        test('POST /api/rfid/tap should require rfid_uid', async () => {
            const response = await request(app)
                .post('/api/rfid/tap')
                .send({ reader_serial: 'READER001' })
                .expect(400);
            
            expect(response.body.success).toBe(false);
            expect(response.body.errors).toBeDefined();
        });
        
        test('POST /api/rfid/tap should require reader_serial', async () => {
            const response = await request(app)
                .post('/api/rfid/tap')
                .send({ rfid_uid: 'ABC123' })
                .expect(400);
            
            expect(response.body.success).toBe(false);
            expect(response.body.errors).toBeDefined();
        });
    });
    
    describe('Student Endpoints', () => {
        let studentToken;
        
        beforeEach(async () => {
            const mockUser = {
                id: 1,
                email: 'student@example.com',
                full_name: 'Student User',
                role: 'student',
                is_active: true,
                update: jest.fn(),
                validatePassword: jest.fn().mockResolvedValue(true)
            };
            
            User.findOne.mockResolvedValue(mockUser);
            
            const loginResponse = await request(app)
                .post('/api/auth/login')
                .send({ email: 'student@example.com', password: 'password123' });
            
            studentToken = loginResponse.body.data.token;
        });
        
        test('GET /api/student/dashboard should return student dashboard', async () => {
            const response = await request(app)
                .get('/api/student/dashboard')
                .set('Authorization', `Bearer ${studentToken}`)
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('profile');
            expect(response.body.data).toHaveProperty('today_schedule');
        });
        
        test('GET /api/student/dashboard should reject without token', async () => {
            const response = await request(app)
                .get('/api/student/dashboard')
                .expect(401);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('No token provided');
        });
        
        test('GET /api/student/attendance should return attendance history', async () => {
            const response = await request(app)
                .get('/api/student/attendance')
                .set('Authorization', `Bearer ${studentToken}`)
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('records');
            expect(response.body.data).toHaveProperty('summary');
        });
        
        test('GET /api/student/notifications should return notifications', async () => {
            const response = await request(app)
                .get('/api/student/notifications')
                .set('Authorization', `Bearer ${studentToken}`)
                .expect(200);
            
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('notifications');
            expect(response.body.data).toHaveProperty('unread');
        });
    });
    
    describe('404 Handler', () => {
        test('GET /nonexistent should return 404', async () => {
            const response = await request(app)
                .get('/nonexistent')
                .expect(404);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Route not found');
        });
        
        test('POST /api/nonexistent should return 404', async () => {
            const response = await request(app)
                .post('/api/nonexistent')
                .expect(404);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Route not found');
        });
    });
    
    describe('Error Handling', () => {
        test('Should handle internal server errors', async () => {
            User.findOne.mockImplementation(() => {
                throw new Error('Database error');
            });
            
            const response = await request(app)
                .post('/api/auth/login')
                .send({ email: 'test@example.com', password: 'password' })
                .expect(500);
            
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Internal server error');
        });
    });
});