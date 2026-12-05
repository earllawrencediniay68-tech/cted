const { register, login, logout } = require('../../src/controllers/authController');
const { User, AuditLog } = require('../../src/models');
const { generateToken } = require('../../src/config/auth');

// Mock dependencies
jest.mock('../../src/models');
jest.mock('../../src/config/auth');

describe('Authentication Unit Tests', () => {
    let req;
    let res;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        req = {
            body: {},
            ip: '127.0.0.1',
            headers: { 'user-agent': 'jest-test' },
            user: null
        };
        
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
    });
    
    describe('register', () => {
        test('should register a new user successfully', async () => {
            const userData = {
                email: 'john.doe@example.com',
                password: 'Password123!',
                full_name: 'John Doe',
                role: 'student'
            };
            
            req.body = userData;
            
            const mockUser = {
                id: 1,
                ...userData,
                is_active: true,
                update: jest.fn()
            };
            
            User.findOne.mockResolvedValue(null);
            User.create.mockResolvedValue(mockUser);
            generateToken.mockReturnValue('mock-token');
            AuditLog.create.mockResolvedValue({});
            
            await register(req, res);
            
            expect(User.findOne).toHaveBeenCalledWith({ where: { email: userData.email } });
            expect(User.create).toHaveBeenCalled();
            expect(generateToken).toHaveBeenCalledWith(mockUser);
            expect(res.status).toHaveBeenCalledWith(201);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Registration successful',
                data: expect.objectContaining({
                    user: expect.objectContaining({
                        email: userData.email,
                        full_name: userData.full_name
                    }),
                    token: 'mock-token'
                })
            });
        });
        
        test('should not register user with existing email', async () => {
            req.body = {
                email: 'existing@example.com',
                password: 'Password123!',
                full_name: 'Existing User',
                role: 'student'
            };
            
            User.findOne.mockResolvedValue({ id: 1, email: 'existing@example.com' });
            
            await register(req, res);
            
            expect(User.create).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Email already registered'
            });
        });
        
        test('should handle registration errors', async () => {
            req.body = {
                email: 'test@example.com',
                password: 'Password123!',
                full_name: 'Test User',
                role: 'student'
            };
            
            User.findOne.mockRejectedValue(new Error('Database error'));
            
            await register(req, res);
            
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Registration failed',
                error: 'Database error'
            });
        });
    });
    
    describe('login', () => {
        test('should login successfully with valid credentials', async () => {
            req.body = {
                email: 'john.doe@example.com',
                password: 'Password123!'
            };
            
            const mockUser = {
                id: 1,
                email: 'john.doe@example.com',
                full_name: 'John Doe',
                role: 'student',
                is_active: true,
                update: jest.fn().mockResolvedValue(true),
                validatePassword: jest.fn().mockResolvedValue(true)
            };
            
            User.findOne.mockResolvedValue(mockUser);
            generateToken.mockReturnValue('mock-token');
            AuditLog.create.mockResolvedValue({});
            
            await login(req, res);
            
            expect(mockUser.validatePassword).toHaveBeenCalledWith('Password123!');
            expect(mockUser.update).toHaveBeenCalledWith({ last_login: expect.any(Date) });
            expect(generateToken).toHaveBeenCalledWith(mockUser);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Login successful',
                data: expect.objectContaining({
                    user: expect.objectContaining({
                        email: mockUser.email,
                        full_name: mockUser.full_name
                    }),
                    token: 'mock-token'
                })
            });
        });
        
        test('should not login with non-existent email', async () => {
            req.body = {
                email: 'nonexistent@example.com',
                password: 'Password123!'
            };
            
            User.findOne.mockResolvedValue(null);
            
            await login(req, res);
            
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Invalid email or password'
            });
        });
        
        test('should not login with inactive account', async () => {
            req.body = {
                email: 'inactive@example.com',
                password: 'Password123!'
            };
            
            const mockUser = {
                id: 2,
                email: 'inactive@example.com',
                is_active: false,
                validatePassword: jest.fn()
            };
            
            User.findOne.mockResolvedValue(mockUser);
            
            await login(req, res);
            
            expect(mockUser.validatePassword).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Account is deactivated'
            });
        });
        
        test('should not login with incorrect password', async () => {
            req.body = {
                email: 'john@example.com',
                password: 'WrongPassword'
            };
            
            const mockUser = {
                id: 1,
                email: 'john@example.com',
                is_active: true,
                validatePassword: jest.fn().mockResolvedValue(false)
            };
            
            User.findOne.mockResolvedValue(mockUser);
            
            await login(req, res);
            
            expect(mockUser.validatePassword).toHaveBeenCalledWith('WrongPassword');
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Invalid email or password'
            });
        });
    });
    
    describe('logout', () => {
        test('should logout successfully', async () => {
            req.user = { id: 1, email: 'test@example.com' };
            AuditLog.create.mockResolvedValue({});
            
            await logout(req, res);
            
            expect(AuditLog.create).toHaveBeenCalledWith({
                user_id: 1,
                action: 'LOGOUT',
                entity_type: 'User',
                entity_id: 1,
                ip_address: req.ip,
                user_agent: req.headers['user-agent']
            });
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Logout successful'
            });
        });
        
        test('should handle logout without user', async () => {
            req.user = null;
            AuditLog.create.mockResolvedValue({});
            
            await logout(req, res);
            
            expect(AuditLog.create).not.toHaveBeenCalled();
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Logout successful'
            });
        });
        
        test('should handle logout errors', async () => {
            req.user = { id: 1 };
            AuditLog.create.mockRejectedValue(new Error('Database error'));
            
            await logout(req, res);
            
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                message: 'Logout failed'
            });
        });
    });
});