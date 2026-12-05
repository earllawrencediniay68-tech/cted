const moment = require('moment-timezone');

const TIMEZONE = process.env.TIMEZONE || 'Asia/Manila';
const DATE_FORMAT = process.env.DATE_FORMAT || 'YYYY-MM-DD';
const TIME_FORMAT = process.env.TIME_FORMAT || 'HH:mm:ss';
const DATETIME_FORMAT = `${DATE_FORMAT} ${TIME_FORMAT}`;

function getCurrentDateTime() {
    return moment().tz(TIMEZONE);
}

function getCurrentDate() {
    return getCurrentDateTime().format(DATE_FORMAT);
}

function getCurrentTime() {
    return getCurrentDateTime().format(TIME_FORMAT);
}

function formatDate(date, format = DATE_FORMAT) {
    if (!date) return null;
    return moment(date).tz(TIMEZONE).format(format);
}

function formatTime(date, format = TIME_FORMAT) {
    if (!date) return null;
    return moment(date).tz(TIMEZONE).format(format);
}

function formatDateTime(date, format = DATETIME_FORMAT) {
    if (!date) return null;
    return moment(date).tz(TIMEZONE).format(format);
}

function parseDate(dateString, format = DATE_FORMAT) {
    if (!dateString) return null;
    return moment.tz(dateString, format, TIMEZONE);
}

function parseDateTime(dateTimeString, format = DATETIME_FORMAT) {
    if (!dateTimeString) return null;
    return moment.tz(dateTimeString, format, TIMEZONE);
}

function isSameDay(date1, date2) {
    if (!date1 || !date2) return false;
    return moment(date1).tz(TIMEZONE).format(DATE_FORMAT) === 
           moment(date2).tz(TIMEZONE).format(DATE_FORMAT);
}

function isSameWeek(date1, date2) {
    if (!date1 || !date2) return false;
    return moment(date1).tz(TIMEZONE).week() === moment(date2).tz(TIMEZONE).week();
}

function isSameMonth(date1, date2) {
    if (!date1 || !date2) return false;
    return moment(date1).tz(TIMEZONE).format('YYYY-MM') === 
           moment(date2).tz(TIMEZONE).format('YYYY-MM');
}

function calculateDuration(startTime, endTime) {
    if (!startTime || !endTime) return 0;
    const start = moment(startTime, TIME_FORMAT);
    const end = moment(endTime, TIME_FORMAT);
    return end.diff(start, 'minutes');
}

function getDayOfWeek(date = null) {
    const d = date ? moment(date).tz(TIMEZONE) : getCurrentDateTime();
    return d.day(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
}

function getDayName(dayNumber) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber];
}

function getShortDayName(dayNumber) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[dayNumber];
}

function isWithinTimeRange(currentTime, startTime, endTime) {
    if (!currentTime || !startTime || !endTime) return false;
    const current = moment(currentTime, TIME_FORMAT);
    const start = moment(startTime, TIME_FORMAT);
    const end = moment(endTime, TIME_FORMAT);
    
    return current.isBetween(start, end, undefined, '[)');
}

function isTimeBetween(time, startTime, endTime) {
    return isWithinTimeRange(time, startTime, endTime);
}

function addMinutesToTime(time, minutes) {
    if (!time) return null;
    return moment(time, TIME_FORMAT).add(minutes, 'minutes').format(TIME_FORMAT);
}

function subtractMinutesFromTime(time, minutes) {
    if (!time) return null;
    return moment(time, TIME_FORMAT).subtract(minutes, 'minutes').format(TIME_FORMAT);
}

function getWeekRange(date = null) {
    const currentDate = date ? moment(date).tz(TIMEZONE) : getCurrentDateTime();
    const startOfWeek = currentDate.clone().startOf('week');
    const endOfWeek = currentDate.clone().endOf('week');
    
    return {
        start: startOfWeek.format(DATE_FORMAT),
        end: endOfWeek.format(DATE_FORMAT),
        start_date: startOfWeek.toDate(),
        end_date: endOfWeek.toDate()
    };
}

function getMonthRange(date = null) {
    const currentDate = date ? moment(date).tz(TIMEZONE) : getCurrentDateTime();
    const startOfMonth = currentDate.clone().startOf('month');
    const endOfMonth = currentDate.clone().endOf('month');
    
    return {
        start: startOfMonth.format(DATE_FORMAT),
        end: endOfMonth.format(DATE_FORMAT),
        start_date: startOfMonth.toDate(),
        end_date: endOfMonth.toDate(),
        month: currentDate.month() + 1,
        year: currentDate.year()
    };
}

function getSemesterRange(semester, year) {
    let startMonth, endMonth;
    
    if (semester === 1) {
        startMonth = 7; // August
        endMonth = 11;  // December
    } else if (semester === 2) {
        startMonth = 0; // January
        endMonth = 4;   // May
    } else {
        return null;
    }
    
    const startDate = moment.tz([year, startMonth, 1], TIMEZONE);
    const endDate = moment.tz([year, endMonth, 30], TIMEZONE);
    
    return {
        start: startDate.format(DATE_FORMAT),
        end: endDate.format(DATE_FORMAT),
        start_date: startDate.toDate(),
        end_date: endDate.toDate()
    };
}

function getAcademicYearRange(academicYear) {
    const [startYear, endYear] = academicYear.split('-').map(Number);
    const startDate = moment.tz([startYear, 7, 1], TIMEZONE); // August 1
    const endDate = moment.tz([endYear, 4, 30], TIMEZONE);    // May 30
    
    return {
        start: startDate.format(DATE_FORMAT),
        end: endDate.format(DATE_FORMAT),
        start_date: startDate.toDate(),
        end_date: endDate.toDate()
    };
}

function isExpired(expiryDate) {
    if (!expiryDate) return false;
    return moment(expiryDate).tz(TIMEZONE).isBefore(getCurrentDateTime());
}

function daysBetween(date1, date2) {
    if (!date1 || !date2) return 0;
    return moment(date1).tz(TIMEZONE).diff(moment(date2).tz(TIMEZONE), 'days');
}

function getAge(birthdate) {
    if (!birthdate) return null;
    return moment().tz(TIMEZONE).diff(moment(birthdate).tz(TIMEZONE), 'years');
}

function isLate(currentTime, expectedTime, graceMinutes = 15) {
    if (!currentTime || !expectedTime) return false;
    const current = moment(currentTime, TIME_FORMAT);
    const expected = moment(expectedTime, TIME_FORMAT);
    const lateThreshold = expected.add(graceMinutes, 'minutes');
    return current.isAfter(lateThreshold);
}

function getLateMinutes(currentTime, expectedTime) {
    if (!currentTime || !expectedTime) return 0;
    const current = moment(currentTime, TIME_FORMAT);
    const expected = moment(expectedTime, TIME_FORMAT);
    
    if (current.isBefore(expected)) return 0;
    return current.diff(expected, 'minutes');
}

function formatTimeRemaining(targetDate) {
    if (!targetDate) return null;
    const now = getCurrentDateTime();
    const target = moment(targetDate).tz(TIMEZONE);
    const diff = target.diff(now);
    
    if (diff <= 0) return 'Expired';
    
    const duration = moment.duration(diff);
    const days = Math.floor(duration.asDays());
    const hours = duration.hours();
    const minutes = duration.minutes();
    
    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
}

module.exports = {
    TIMEZONE,
    DATE_FORMAT,
    TIME_FORMAT,
    DATETIME_FORMAT,
    getCurrentDateTime,
    getCurrentDate,
    getCurrentTime,
    formatDate,
    formatTime,
    formatDateTime,
    parseDate,
    parseDateTime,
    isSameDay,
    isSameWeek,
    isSameMonth,
    calculateDuration,
    getDayOfWeek,
    getDayName,
    getShortDayName,
    isWithinTimeRange,
    isTimeBetween,
    addMinutesToTime,
    subtractMinutesFromTime,
    getWeekRange,
    getMonthRange,
    getSemesterRange,
    getAcademicYearRange,
    isExpired,
    daysBetween,
    getAge,
    isLate,
    getLateMinutes,
    formatTimeRemaining
};