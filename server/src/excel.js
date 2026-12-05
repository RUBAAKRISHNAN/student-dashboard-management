import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { DEPARTMENTS, GENDERS, STATUSES } from './constants.js';
import { pool } from './db.js';
import { createStudent, updateStudent, validate } from './students.js';
import { recomputeCgpa } from './academics.js';

export const COLUMNS = [
  { key: 'roll_no', header: 'Roll No', width: 12 },
  { key: 'first_name', header: 'First Name', width: 16 },
  { key: 'last_name', header: 'Last Name', width: 16 },
  { key: 'email', header: 'Email', width: 32 },
  { key: 'phone', header: 'Phone', width: 18 },
  { key: 'gender', header: 'Gender', width: 10 },
  { key: 'dob', header: 'Date of Birth', width: 14 },
  { key: 'department', header: 'Department', width: 28 },
  { key: 'year', header: 'Year', width: 7 },
  { key: 'enrollment_date', header: 'Enrollment Date', width: 16 },
  { key: 'cgpa', header: 'CGPA', width: 8 },
  { key: 'attendance', header: 'Attendance', width: 12 },
  { key: 'status', header: 'Status', width: 12 },
  { key: 'address', header: 'Address', width: 40 },
];

const BRAND = 'FF4F46E5';
function styleHeader(ws) {
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
  row.alignment = { vertical: 'middle' };
  row.height = 22;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

/** Workbook with Students, Summary and Marks sheets. */
export async function buildWorkbook(students, stats) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'EduTrack Student Management System';
  wb.created = new Date();

  const ws = wb.addWorksheet('Students');
  ws.columns = COLUMNS.map((c) => ({ ...c }));
  for (const s of students) ws.addRow(Object.fromEntries(COLUMNS.map((c) => [c.key, s[c.key] ?? ''])));
  styleHeader(ws);
  ws.autoFilter = { from: 'A1', to: { row: 1, column: COLUMNS.length } };
  const attCol = COLUMNS.findIndex((c) => c.key === 'attendance') + 1;
  const cgpaCol = COLUMNS.findIndex((c) => c.key === 'cgpa') + 1;
  ws.eachRow((row, n) => {
    if (n === 1) return;
    if (Number(row.getCell(attCol).value) < 75) row.getCell(attCol).font = { color: { argb: 'FFDC2626' }, bold: true };
    const c = Number(row.getCell(cgpaCol).value);
    if (c >= 9) row.getCell(cgpaCol).font = { color: { argb: 'FF059669' }, bold: true };
    else if (c < 6) row.getCell(cgpaCol).font = { color: { argb: 'FFDC2626' }, bold: true };
  });

  const sum = wb.addWorksheet('Summary');
  sum.columns = [{ header: 'Metric', key: 'k', width: 30 }, { header: 'Value', key: 'v', width: 18 }];
  [
    ['Generated', new Date().toLocaleString('en-GB')],
    ['Total students', stats.total], ['Active', stats.active], ['Average CGPA', stats.avg_cgpa],
    ['Average attendance %', stats.avg_attendance], ['Attendance below 75%', stats.low_attendance],
    ['CGPA 9.0 and above', stats.toppers], [], ['Department', 'Students'],
    ...stats.departments.map((d) => [d.name, d.count]), [], ['Status', 'Students'],
    ...stats.by_status.map((s) => [s.name, s.count]),
  ].forEach((r) => sum.addRow(r));
  styleHeader(sum);

  if (students.length) {
    const [marks] = await pool.query(
      `SELECT st.roll_no, CONCAT(st.first_name,' ',st.last_name) name, sb.semester, sb.code, sb.name subject,
              sb.credits, m.internal, m.external, (m.internal + m.external) total
         FROM marks m JOIN students st ON st.id = m.student_id JOIN subjects sb ON sb.id = m.subject_id
        WHERE m.student_id IN (?) ORDER BY st.roll_no, sb.semester, sb.code`, [students.map((s) => s.id)]);
    const mk = wb.addWorksheet('Marks');
    mk.columns = [
      { header: 'Roll No', key: 'roll_no', width: 12 }, { header: 'Name', key: 'name', width: 24 },
      { header: 'Semester', key: 'semester', width: 10 }, { header: 'Code', key: 'code', width: 10 },
      { header: 'Subject', key: 'subject', width: 34 }, { header: 'Credits', key: 'credits', width: 9 },
      { header: 'Internal (/40)', key: 'internal', width: 14 }, { header: 'External (/60)', key: 'external', width: 14 },
      { header: 'Total', key: 'total', width: 9 },
    ];
    marks.forEach((m) => mk.addRow(m));
    styleHeader(mk);
    mk.autoFilter = { from: 'A1', to: { row: 1, column: 9 } };
  }
  return wb;
}

export async function templateWorkbook() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Students');
  ws.columns = COLUMNS.map((c) => ({ ...c }));
  ws.addRow({
    roll_no: '26CS101', first_name: 'Asha', last_name: 'Kumar', email: 'asha.kumar@college.edu',
    phone: '+91 98765 43210', gender: 'Female', dob: '2008-03-14', department: 'Computer Science', year: 1,
    enrollment_date: '2026-07-01', cgpa: 8.1, attendance: 92, status: 'Active', address: '12, MG Road, Chennai',
  });
  styleHeader(ws);
  const notes = wb.addWorksheet('Instructions');
  notes.columns = [{ header: 'Column', key: 'c', width: 18 }, { header: 'Allowed values', key: 'v', width: 80 }];
  [
    ['Required', 'Roll No, First Name, Last Name, Email, Gender, Department, Year, Status'],
    ['Gender', GENDERS.join(', ')], ['Department', DEPARTMENTS.join(', ')], ['Year', '1, 2, 3 or 4'],
    ['Status', STATUSES.join(', ')], ['Dates', 'YYYY-MM-DD (or an Excel date cell)'],
    ['CGPA', '0 - 10 (ignored when the student has marks; CGPA is then calculated)'], ['Attendance', '0 - 100'],
  ].forEach((r) => notes.addRow(r));
  styleHeader(notes);
  return wb;
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES = {
  rollno: 'roll_no', roll: 'roll_no', rollnumber: 'roll_no', registerno: 'roll_no', regno: 'roll_no',
  firstname: 'first_name', lastname: 'last_name', surname: 'last_name', name: '_name', fullname: '_name', studentname: '_name',
  email: 'email', emailid: 'email', mail: 'email', phone: 'phone', mobile: 'phone', phoneno: 'phone', contact: 'phone',
  gender: 'gender', sex: 'gender', dob: 'dob', dateofbirth: 'dob', birthdate: 'dob',
  department: 'department', dept: 'department', branch: 'department', year: 'year', yearofstudy: 'year',
  enrollmentdate: 'enrollment_date', enrolmentdate: 'enrollment_date', admissiondate: 'enrollment_date', joined: 'enrollment_date',
  cgpa: 'cgpa', gpa: 'cgpa', attendance: 'attendance', attendancepercent: 'attendance', status: 'status', address: 'address',
};
const DEPT_SHORT = { cse: 'Computer Science', cs: 'Computer Science', it: 'Information Technology', ece: 'Electronics & Communication', ec: 'Electronics & Communication', eee: 'Electrical & Electronics', ee: 'Electrical & Electronics', mech: 'Mechanical', me: 'Mechanical', civil: 'Civil', ce: 'Civil' };
const pickCanonical = (list, v) => list.find((x) => norm(x) === norm(v));

function cellText(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.text != null) return cellText(v.text);
    if (v.result != null) return cellText(v.result);
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if (v.hyperlink) return String(v.hyperlink).replace(/^mailto:/, '');
    return '';
  }
  return String(v).trim();
}

function toIsoDate(s) {
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // DD/MM/YYYY
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return s;
}

/** Parse an uploaded .xlsx or .csv buffer into plain student objects. */
export async function parseUpload(buffer) {
  const wb = new ExcelJS.Workbook();
  const isXlsx = buffer[0] === 0x50 && buffer[1] === 0x4b; // "PK" zip header
  if (isXlsx) await wb.xlsx.load(buffer);
  else await wb.csv.read(Readable.from(buffer.toString('utf8').replace(/^﻿/, '')));
  const ws = wb.worksheets.find((w) => w.rowCount > 0);
  if (!ws) throw Object.assign(new Error('The file has no data.'), { status: 400 });

  const header = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => { header[col] = ALIASES[norm(cellText(cell.value))]; });
  if (!header.includes('roll_no')) {
    throw Object.assign(new Error('Could not find a "Roll No" column in the first row. Download the template to see the expected format.'), { status: 400 });
  }
  const rows = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const obj = {};
    header.forEach((key, col) => { if (key) obj[key] = cellText(row.getCell(col).value); });
    if (Object.values(obj).every((v) => !v)) continue;
    if (obj._name && !obj.first_name) {
      const parts = obj._name.split(/\s+/);
      obj.last_name = obj.last_name || (parts.length > 1 ? parts.pop() : '');
      obj.first_name = parts.join(' ');
    }
    delete obj._name;
    obj.gender = pickCanonical(['Male', 'Female', 'Other'], obj.gender) || ({ m: 'Male', f: 'Female' }[norm(obj.gender)]) || obj.gender;
    obj.department = pickCanonical(DEPARTMENTS, obj.department) || DEPT_SHORT[norm(obj.department)] || obj.department;
    obj.status = pickCanonical(STATUSES, obj.status) || obj.status || 'Active';
    obj.year = String(obj.year || '').replace(/[^0-9]/g, '');
    obj.dob = toIsoDate(obj.dob);
    obj.enrollment_date = toIsoDate(obj.enrollment_date);
    if (obj.attendance) obj.attendance = String(obj.attendance).replace('%', '');
    rows.push({ row: r, data: obj });
  }
  if (rows.length > 5000) throw Object.assign(new Error('Too many rows (max 5000 per import).'), { status: 400 });
  return rows;
}

/** Validate and save parsed rows. update=true updates students whose roll number already exists. */
export async function importRows(rows, { update = false } = {}) {
  const result = { created: 0, updated: 0, skipped: 0, errors: [] };
  const seen = new Set();
  for (const { row, data } of rows) {
    const key = norm(data.roll_no);
    if (key && seen.has(key)) {
      result.skipped++;
      result.errors.push({ row, roll_no: data.roll_no, messages: ['Duplicate roll number in this file.'] });
      continue;
    }
    seen.add(key);
    const [[existing]] = data.roll_no ? await pool.query('SELECT id FROM students WHERE roll_no = ?', [data.roll_no]) : [[]];
    if (existing && !update) {
      result.skipped++;
      result.errors.push({ row, roll_no: data.roll_no, messages: ['Roll number already exists (enable "update existing" to overwrite).'] });
      continue;
    }
    const { data: clean, errors } = await validate(data, existing?.id ?? null);
    if (Object.keys(errors).length) {
      result.skipped++;
      result.errors.push({ row, roll_no: data.roll_no, messages: Object.entries(errors).map(([k, v]) => `${k.replace('_', ' ')}: ${v}`) });
      continue;
    }
    if (existing) { await updateStudent(existing.id, clean); await recomputeCgpa(existing.id); result.updated++; }
    else { await createStudent(clean); result.created++; }
  }
  return result;
}
