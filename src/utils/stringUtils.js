function capitalize(str) {
    if (!str || typeof str !== 'string') return '';
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function capitalizeWords(str) {
    if (!str || typeof str !== 'string') return '';
    return str.split(' ').map(word => capitalize(word)).join(' ');
}

function truncate(str, length, suffix = '...') {
    if (!str || typeof str !== 'string') return '';
    if (str.length <= length) return str;
    return str.substring(0, length) + suffix;
}

function slugify(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function generateRandomString(length = 10, charset = 'alphanumeric') {
    let characters = '';
    
    if (charset === 'alphanumeric') {
        characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    } else if (charset === 'alpha') {
        characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    } else if (charset === 'numeric') {
        characters = '0123456789';
    } else if (charset === 'hex') {
        characters = '0123456789abcdef';
    } else {
        characters = charset;
    }
    
    let result = '';
    for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return result;
}

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

function isValidPhoneNumber(phone) {
    const phoneRegex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,5}[-\s\.]?[0-9]{1,5}$/;
    return phoneRegex.test(phone);
}

function extractInitials(fullName, maxInitials = 2) {
    if (!fullName || typeof fullName !== 'string') return '';
    const initials = fullName
        .split(' ')
        .map(word => word.charAt(0).toUpperCase())
        .join('');
    return initials.substring(0, maxInitials);
}

function removeExtraSpaces(str) {
    if (!str || typeof str !== 'string') return '';
    return str.trim().replace(/\s+/g, ' ');
}

function maskEmail(email) {
    if (!email || !isValidEmail(email)) return email;
    const [localPart, domain] = email.split('@');
    const maskedLocal = localPart.length > 2 
        ? localPart[0] + '*'.repeat(localPart.length - 2) + localPart[localPart.length - 1]
        : localPart[0] + '*';
    return `${maskedLocal}@${domain}`;
}

function maskPhoneNumber(phone) {
    if (!phone) return phone;
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length <= 4) return '***';
    const start = cleaned.substring(0, 2);
    const end = cleaned.substring(cleaned.length - 2);
    return `${start}****${end}`;
}

function maskRFID(uid) {
    if (!uid) return uid;
    if (uid.length <= 4) return '****';
    const start = uid.substring(0, 2);
    const end = uid.substring(uid.length - 2);
    return `${start}****${end}`;
}

function toCamelCase(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .toLowerCase()
        .replace(/[^a-zA-Z0-9]+(.)/g, (match, chr) => chr.toUpperCase());
}

function toSnakeCase(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .replace(/\s+/g, '_')
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toLowerCase();
}

function toKebabCase(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .replace(/\s+/g, '-')
        .replace(/([a-z])([A-Z])/g, '$1-$2')
        .toLowerCase();
}

function stripHtmlTags(html) {
    if (!html || typeof html !== 'string') return '';
    return html.replace(/<[^>]*>/g, '');
}

function escapeRegex(str) {
    if (!str || typeof str !== 'string') return '';
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isStrongPassword(password) {
    if (!password || password.length < 8) return false;
    
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    
    return hasUpperCase && hasLowerCase && hasNumbers && hasSpecialChar;
}

function generateRFIDUID() {
    // Generate 10-character hexadecimal UID
    return generateRandomString(10, 'hex').toUpperCase();
}

function generateEmployeeId(prefix = 'EMP', department = '') {
    const year = new Date().getFullYear();
    const random = generateRandomString(4, 'numeric');
    const deptCode = department.substring(0, 3).toUpperCase();
    return `${prefix}-${deptCode}-${year}-${random}`;
}

function generateStudentId(year = null, program = 'BSIT') {
    const currentYear = year || new Date().getFullYear();
    const random = generateRandomString(5, 'numeric');
    const programCode = program.substring(0, 3).toUpperCase();
    return `${currentYear}-${programCode}-${random}`;
}

function formatFullName(lastName, firstName, middleName = null, suffix = null) {
    let fullName = `${firstName} ${lastName}`;
    if (middleName) {
        fullName = `${firstName} ${middleName.charAt(0)}. ${lastName}`;
    }
    if (suffix) {
        fullName = `${fullName} ${suffix}`;
    }
    return fullName;
}

function normalizeString(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function containsWord(str, word) {
    if (!str || !word) return false;
    const normalizedStr = normalizeString(str);
    const normalizedWord = normalizeString(word);
    return normalizedStr.includes(normalizedWord);
}

function extractHashtags(str) {
    if (!str || typeof str !== 'string') return [];
    const hashtags = str.match(/#[a-zA-Z0-9_]+/g);
    return hashtags ? hashtags.map(tag => tag.substring(1)) : [];
}

function formatNumber(number, decimals = 2) {
    if (typeof number !== 'number') return number;
    return number.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function formatCurrency(amount, currency = 'PHP') {
    if (typeof amount !== 'number') return amount;
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: currency
    }).format(amount);
}

module.exports = {
    capitalize,
    capitalizeWords,
    truncate,
    slugify,
    generateRandomString,
    isValidEmail,
    isValidPhoneNumber,
    extractInitials,
    removeExtraSpaces,
    maskEmail,
    maskPhoneNumber,
    maskRFID,
    toCamelCase,
    toSnakeCase,
    toKebabCase,
    stripHtmlTags,
    escapeRegex,
    isStrongPassword,
    generateRFIDUID,
    generateEmployeeId,
    generateStudentId,
    formatFullName,
    normalizeString,
    containsWord,
    extractHashtags,
    formatNumber,
    formatCurrency
};