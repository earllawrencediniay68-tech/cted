// Input validation helpers
function validateStudentId(studentId) {
  const pattern = /^[A-Za-z0-9\-]{3,20}$/;
  return pattern.test(studentId);
}

function validateDate(dateStr) {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  return pattern.test(dateStr);
}

function validateTime(timeStr) {
  // HH:MM format validation
  const pattern = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
  return pattern.test(timeStr);
}

function validateStatus(status) {
  const valid = ['present', 'late', 'absent'];
  return valid.includes(status);
}

function validateDayOfWeek(day) {
  const valid = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return valid.includes(day);
}

module.exports = {
  validateStudentId,
  validateDate,
  validateTime,
  validateStatus,
  validateDayOfWeek
};