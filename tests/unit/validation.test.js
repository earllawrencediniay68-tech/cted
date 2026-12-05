const { validateRequest, userValidationRules, rfidValidationRules } = require('../../src/middleware/validation');
const { body, validationResult } = require('express-validator');

// Mock express-validator
jest.mock('express-validator', () => {
    const actual = jest.requireActual('express-validator');
    return {
        ...actual,
        validationResult: jest.fn()
    };
});

describe('Validation Middleware Tests', () => {
    let req;
    let res;
    let next;
    
    beforeEach(() => {
        jest.clearAllMocks();
        
        req = {
            body: {},
            params: {},
            query: {}
        };
        
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        
        next = jest.fn();
    });
    
    describe('validateRequest', () => {
        test('should call next when no validation errors', () => {
            validationResult.mockReturnValue({
                isEmpty: () => true,
                array: () => []
            });
            
            validateRequest(req, res, next);
            
            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
        });
        
        test('should return 400 with errors when validation fails', () => {
            const mockErrors = [
                { param: 'email', msg: 'Valid email is required' },
                { param: 'password', msg: 'Password is required' }
            ];
            
            validationResult.mockReturnValue({
                isEmpty: () => false,
                array: () => mockErrors
            });
            
            validateRequest(req, res, next);
            
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                errors: expect.arrayContaining([
                    { field: 'email', message: 'Valid email is required' },
                    { field: 'password', message: 'Password is required' }
                ])
            });
            expect(next).not.toHaveBeenCalled();
        });
    });
    
    describe('userValidationRules', () => {
        describe('register validation', () => {
            test('should validate valid registration data', async () => {
                const validData = {
                    email: 'test@example.com',
                    password: 'password123',
                    full_name: 'Test User',
                    role: 'student'
                };
                
                const validations = userValidationRules.register;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: validData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.length).toBe(0);
            });
            
            test('should reject invalid email', async () => {
                const invalidData = {
                    email: 'invalid-email',
                    password: 'password123',
                    full_name: 'Test User',
                    role: 'student'
                };
                
                const validations = userValidationRules.register;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'email')).toBe(true);
            });
            
            test('should reject password less than 6 characters', async () => {
                const invalidData = {
                    email: 'test@example.com',
                    password: '123',
                    full_name: 'Test User',
                    role: 'student'
                };
                
                const validations = userValidationRules.register;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'password')).toBe(true);
            });
            
            test('should reject empty full name', async () => {
                const invalidData = {
                    email: 'test@example.com',
                    password: 'password123',
                    full_name: '',
                    role: 'student'
                };
                
                const validations = userValidationRules.register;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'full_name')).toBe(true);
            });
            
            test('should reject invalid role', async () => {
                const invalidData = {
                    email: 'test@example.com',
                    password: 'password123',
                    full_name: 'Test User',
                    role: 'invalid_role'
                };
                
                const validations = userValidationRules.register;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'role')).toBe(true);
            });
        });
        
        describe('login validation', () => {
            test('should validate valid login data', async () => {
                const validData = {
                    email: 'test@example.com',
                    password: 'password123'
                };
                
                const validations = userValidationRules.login;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: validData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.length).toBe(0);
            });
            
            test('should reject invalid email for login', async () => {
                const invalidData = {
                    email: 'invalid-email',
                    password: 'password123'
                };
                
                const validations = userValidationRules.login;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'email')).toBe(true);
            });
            
            test('should reject empty password', async () => {
                const invalidData = {
                    email: 'test@example.com',
                    password: ''
                };
                
                const validations = userValidationRules.login;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'password')).toBe(true);
            });
            
            test('should reject missing email', async () => {
                const invalidData = {
                    password: 'password123'
                };
                
                const validations = userValidationRules.login;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'email')).toBe(true);
            });
        });
    });
    
    describe('rfidValidationRules', () => {
        describe('tap validation', () => {
            test('should validate valid RFID tap data', async () => {
                const validData = {
                    rfid_uid: 'ABC123DEF456',
                    reader_serial: 'READER001'
                };
                
                const validations = rfidValidationRules.tap;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: validData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.length).toBe(0);
            });
            
            test('should reject missing RFID UID', async () => {
                const invalidData = {
                    reader_serial: 'READER001'
                };
                
                const validations = rfidValidationRules.tap;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'rfid_uid')).toBe(true);
            });
            
            test('should reject empty RFID UID', async () => {
                const invalidData = {
                    rfid_uid: '',
                    reader_serial: 'READER001'
                };
                
                const validations = rfidValidationRules.tap;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'rfid_uid')).toBe(true);
            });
            
            test('should reject missing reader serial', async () => {
                const invalidData = {
                    rfid_uid: 'ABC123DEF456'
                };
                
                const validations = rfidValidationRules.tap;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'reader_serial')).toBe(true);
            });
            
            test('should reject empty reader serial', async () => {
                const invalidData = {
                    rfid_uid: 'ABC123DEF456',
                    reader_serial: ''
                };
                
                const validations = rfidValidationRules.tap;
                const errors = [];
                
                for (const validation of validations) {
                    const result = await validation.run({ body: invalidData });
                    if (!result.isEmpty()) {
                        errors.push(...result.array());
                    }
                }
                
                expect(errors.some(e => e.param === 'reader_serial')).toBe(true);
            });
        });
    });
    
    describe('Error response formatting', () => {
        test('should format validation errors correctly', () => {
            const mockErrors = [
                { param: 'email', msg: 'Invalid email format', value: 'test' },
                { param: 'password', msg: 'Password too short', value: '123' }
            ];
            
            validationResult.mockReturnValue({
                isEmpty: () => false,
                array: () => mockErrors
            });
            
            validateRequest(req, res, next);
            
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                errors: [
                    { field: 'email', message: 'Invalid email format' },
                    { field: 'password', message: 'Password too short' }
                ]
            });
        });
        
        test('should handle multiple errors for same field', () => {
            const mockErrors = [
                { param: 'email', msg: 'Email is required', value: '' },
                { param: 'email', msg: 'Invalid email format', value: '' }
            ];
            
            validationResult.mockReturnValue({
                isEmpty: () => false,
                array: () => mockErrors
            });
            
            validateRequest(req, res, next);
            
            const response = res.json.mock.calls[0][0];
            expect(response.errors.length).toBe(2);
            expect(response.errors[0].field).toBe('email');
            expect(response.errors[1].field).toBe('email');
        });
    });
});