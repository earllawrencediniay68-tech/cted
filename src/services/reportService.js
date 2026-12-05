const { sequelize } = require('../config/database');
const logger = require('../utils/logger');
const { formatDate, formatTime } = require('../utils/dateUtils');
const { User, Subject, AttendanceLog, ClassSession, Schedule, Enrollment, Section } = require('../models');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

// Ensure reports directory exists
const reportsDir = path.join(__dirname, '../../reports');
if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
}

class ReportService {
    
    // Generate attendance report for a subject
    static async generateAttendanceReport(options) {
        try {
            const {
                subject_id,
                instructor_id,
                section_id,
                start_date,
                end_date,
                format = 'json',
                includeDetails = true
            } = options;
            
            // Fetch subject details
            const subject = await Subject.findByPk(subject_id, {
                include: [
                    { model: require('../models/Instructor'), as: 'instructor' }
                ]
            });
            
            if (!subject) {
                throw new Error('Subject not found');
            }
            
            // Fetch schedules
            const scheduleWhere = { subject_id };
            if (instructor_id) scheduleWhere.instructor_id = instructor_id;
            if (section_id) scheduleWhere.section_id = section_id;
            
            const schedules = await Schedule.findAll({
                where: scheduleWhere,
                include: [{ model: Section, as: 'section' }]
            });
            
            // Fetch class sessions
            const sessionWhere = {
                schedule_id: schedules.map(s => s.id),
                session_date: {
                    [sequelize.Op.between]: [start_date || new Date(2000, 0, 1), end_date || new Date()]
                }
            };
            
            const sessions = await ClassSession.findAll({
                where: sessionWhere,
                include: [{ model: Schedule, as: 'schedule' }],
                order: [['session_date', 'ASC']]
            });
            
            // Fetch enrollments
            const enrollmentWhere = { subject_id };
            if (section_id) enrollmentWhere.section_id = section_id;
            
            const enrollments = await Enrollment.findAll({
                where: { ...enrollmentWhere, status: 'enrolled' },
                include: [{ model: User, as: 'student' }]
            });
            
            // Fetch attendance logs
            const attendanceLogs = await AttendanceLog.findAll({
                where: {
                    session_id: sessions.map(s => s.id),
                    user_id: enrollments.map(e => e.user_id)
                },
                include: [
                    { model: ClassSession, as: 'session' },
                    { model: User, as: 'student' }
                ]
            });
            
            // Prepare report data
            const reportData = {
                metadata: {
                    subject: {
                        code: subject.subject_code,
                        name: subject.subject_name,
                        units: subject.units
                    },
                    instructor: subject.instructor ? {
                        name: subject.instructor.user?.full_name,
                        employee_id: subject.instructor.employee_id
                    } : null,
                    period: {
                        start: formatDate(start_date),
                        end: formatDate(end_date)
                    },
                    generated_at: new Date().toISOString(),
                    total_sessions: sessions.length,
                    total_students: enrollments.length
                },
                sessions: sessions.map(session => ({
                    id: session.id,
                    date: formatDate(session.session_date),
                    start_time: formatTime(session.start_time),
                    end_time: formatTime(session.end_time),
                    section: session.schedule.section.section_name,
                    status: session.status
                })),
                students: enrollments.map(enrollment => {
                    const studentLogs = attendanceLogs.filter(log => log.user_id === enrollment.student.id);
                    const presentCount = studentLogs.filter(log => log.status === 'present').length;
                    const lateCount = studentLogs.filter(log => log.status === 'late').length;
                    const totalSessions = sessions.length;
                    const attendanceRate = totalSessions > 0 ? ((presentCount + lateCount) / totalSessions * 100).toFixed(2) : 0;
                    
                    return {
                        id: enrollment.student.id,
                        name: enrollment.student.full_name,
                        email: enrollment.student.email,
                        student_id: enrollment.student.id,
                        attendance: {
                            present: presentCount,
                            late: lateCount,
                            absent: totalSessions - (presentCount + lateCount),
                            total: totalSessions,
                            rate: attendanceRate,
                            details: includeDetails ? studentLogs.map(log => ({
                                date: formatDate(log.tap_time),
                                time: formatTime(log.tap_time),
                                status: log.status,
                                remarks: log.remarks
                            })) : null
                        }
                    };
                })
            };
            
            // Generate report in requested format
            switch (format.toLowerCase()) {
                case 'pdf':
                    return await this.generatePDFReport(reportData);
                case 'excel':
                    return await this.generateExcelReport(reportData);
                case 'csv':
                    return await this.generateCSVReport(reportData);
                default:
                    return reportData;
            }
        } catch (error) {
            logger.error('Generate attendance report error:', error);
            throw error;
        }
    }
    
    // Generate summary report for an instructor
    static async generateInstructorSummaryReport(instructorId, semester, year) {
        try {
            // Get instructor's subjects
            const subjects = await Subject.findAll({
                where: { instructor_id: instructorId, is_active: true },
                include: [
                    { model: require('../models/Instructor'), as: 'instructor' },
                    { model: Section, as: 'sections' }
                ]
            });
            
            const reportData = {
                instructor: {
                    id: instructorId,
                    name: subjects[0]?.instructor?.user?.full_name || 'N/A',
                    employee_id: subjects[0]?.instructor?.employee_id || 'N/A'
                },
                semester,
                year,
                subjects: [],
                summary: {
                    total_subjects: subjects.length,
                    total_students: 0,
                    total_sessions: 0,
                    total_attendance_records: 0,
                    average_attendance_rate: 0
                }
            };
            
            let totalAttendanceRate = 0;
            
            for (const subject of subjects) {
                // Get enrollments for this subject
                const enrollments = await Enrollment.findAll({
                    where: { subject_id: subject.id, status: 'enrolled' },
                    include: [{ model: User, as: 'student' }]
                });
                
                // Get schedules for this subject
                const schedules = await Schedule.findAll({
                    where: { subject_id: subject.id, is_active: true }
                });
                
                // Get class sessions
                const sessions = await ClassSession.findAll({
                    where: {
                        schedule_id: schedules.map(s => s.id),
                        session_date: {
                            [sequelize.Op.between]: this.getSemesterDateRange(semester, year)
                        }
                    }
                });
                
                // Get attendance records
                const attendanceRecords = await AttendanceLog.findAll({
                    where: {
                        session_id: sessions.map(s => s.id),
                        user_id: enrollments.map(e => e.user_id)
                    }
                });
                
                const totalPossibleAttendances = enrollments.length * sessions.length;
                const totalAttendances = attendanceRecords.length;
                const attendanceRate = totalPossibleAttendances > 0 ? (totalAttendances / totalPossibleAttendances * 100).toFixed(2) : 0;
                
                reportData.subjects.push({
                    id: subject.id,
                    code: subject.subject_code,
                    name: subject.subject_name,
                    units: subject.units,
                    students_enrolled: enrollments.length,
                    sessions_held: sessions.length,
                    attendance_records: totalAttendances,
                    attendance_rate: attendanceRate
                });
                
                reportData.summary.total_students += enrollments.length;
                reportData.summary.total_sessions += sessions.length;
                reportData.summary.total_attendance_records += totalAttendances;
                totalAttendanceRate += parseFloat(attendanceRate);
            }
            
            reportData.summary.average_attendance_rate = 
                (totalAttendanceRate / subjects.length).toFixed(2);
            
            return reportData;
        } catch (error) {
            logger.error('Generate instructor summary error:', error);
            throw error;
        }
    }
    
    // Generate student attendance report
    static async generateStudentReport(userId, semester, year) {
        try {
            // Get student enrollments
            const enrollments = await Enrollment.findAll({
                where: { user_id: userId, status: 'enrolled' },
                include: [{ model: Subject, as: 'subject' }]
            });
            
            const student = await User.findByPk(userId);
            
            const reportData = {
                student: {
                    id: student.id,
                    name: student.full_name,
                    email: student.email,
                    student_id: student.id
                },
                semester,
                year,
                subjects: [],
                summary: {
                    total_subjects: enrollments.length,
                    total_sessions: 0,
                    total_attendance_records: 0,
                    average_attendance_rate: 0
                }
            };
            
            let totalAttendanceRate = 0;
            
            for (const enrollment of enrollments) {
                // Get schedules for this subject
                const schedules = await Schedule.findAll({
                    where: { subject_id: enrollment.subject_id, is_active: true }
                });
                
                // Get class sessions
                const sessions = await ClassSession.findAll({
                    where: {
                        schedule_id: schedules.map(s => s.id),
                        session_date: {
                            [sequelize.Op.between]: this.getSemesterDateRange(semester, year)
                        }
                    }
                });
                
                // Get attendance records for this student
                const attendanceRecords = await AttendanceLog.findAll({
                    where: {
                        session_id: sessions.map(s => s.id),
                        user_id: userId
                    }
                });
                
                const presentCount = attendanceRecords.filter(r => r.status === 'present').length;
                const lateCount = attendanceRecords.filter(r => r.status === 'late').length;
                const totalSessions = sessions.length;
                const attendanceRate = totalSessions > 0 ? ((presentCount + lateCount) / totalSessions * 100).toFixed(2) : 0;
                
                reportData.subjects.push({
                    code: enrollment.subject.subject_code,
                    name: enrollment.subject.subject_name,
                    units: enrollment.subject.units,
                    sessions_held: totalSessions,
                    present: presentCount,
                    late: lateCount,
                    absent: totalSessions - (presentCount + lateCount),
                    attendance_rate: attendanceRate
                });
                
                reportData.summary.total_sessions += totalSessions;
                reportData.summary.total_attendance_records += attendanceRecords.length;
                totalAttendanceRate += parseFloat(attendanceRate);
            }
            
            reportData.summary.average_attendance_rate = 
                enrollments.length > 0 ? (totalAttendanceRate / enrollments.length).toFixed(2) : 0;
            
            return reportData;
        } catch (error) {
            logger.error('Generate student report error:', error);
            throw error;
        }
    }
    
    // Helper method to get semester date range
    static getSemesterDateRange(semester, year) {
        if (semester === 1) {
            return [new Date(year, 0, 1), new Date(year, 4, 31)];
        } else {
            return [new Date(year, 5, 1), new Date(year, 11, 31)];
        }
    }
    
    // Generate PDF report
    static async generatePDFReport(reportData) {
        try {
            const fileName = `report-${Date.now()}.pdf`;
            const filePath = path.join(reportsDir, fileName);
            
            const doc = new PDFDocument();
            const stream = fs.createWriteStream(filePath);
            
            doc.pipe(stream);
            doc.fontSize(20).text('Attendance Report', { align: 'center' });
            doc.fontSize(12).text(`Generated: ${new Date().toISOString()}`, { align: 'center' });
            
            return new Promise((resolve, reject) => {
                doc.end();
                stream.on('finish', () => {
                    resolve({ success: true, filePath, fileName });
                });
                stream.on('error', reject);
            });
        } catch (error) {
            logger.error('Generate PDF report error:', error);
            throw error;
        }
    }
    
    // Generate Excel report
    static async generateExcelReport(reportData) {
        try {
            const fileName = `report-${Date.now()}.xlsx`;
            const filePath = path.join(reportsDir, fileName);
            
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Attendance');
            
            worksheet.columns = [
                { header: 'Student Name', key: 'name', width: 20 },
                { header: 'Student ID', key: 'student_id', width: 15 },
                { header: 'Present', key: 'present', width: 10 },
                { header: 'Late', key: 'late', width: 10 },
                { header: 'Absent', key: 'absent', width: 10 },
                { header: 'Rate %', key: 'rate', width: 10 }
            ];
            
            reportData.students.forEach(student => {
                worksheet.addRow({
                    name: student.name,
                    student_id: student.student_id,
                    present: student.attendance.present,
                    late: student.attendance.late,
                    absent: student.attendance.absent,
                    rate: student.attendance.rate
                });
            });
            
            await workbook.xlsx.writeFile(filePath);
            return { success: true, filePath, fileName };
        } catch (error) {
            logger.error('Generate Excel report error:', error);
            throw error;
        }
    }
    
    // Generate CSV report
    static async generateCSVReport(reportData) {
        try {
            const fileName = `report-${Date.now()}.csv`;
            const filePath = path.join(reportsDir, fileName);
            
            let csvContent = 'Student Name,Student ID,Present,Late,Absent,Attendance Rate\n';
            
            reportData.students.forEach(student => {
                csvContent += `"${student.name}","${student.student_id}",${student.attendance.present},${student.attendance.late},${student.attendance.absent},${student.attendance.rate}\n`;
            });
            
            fs.writeFileSync(filePath, csvContent);
            return { success: true, filePath, fileName };
        } catch (error) {
            logger.error('Generate CSV report error:', error);
            throw error;
        }
    }
}

module.exports = ReportService;