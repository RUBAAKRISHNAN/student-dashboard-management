import { DEPARTMENTS, FIELDS, GENDERS, STATUSES } from './constants.js';
import { pool } from './db.js';

const SORTABLE = new Set(['roll_no', 'first_name', 'department', 'year', 'cgpa', 'attendance', 'status']);

/** Build a WHERE clause from query filters (search, department, status, year, gender). */
export function buildFilter(q = {}) {
  const where = [];
  const args = [];
  if (q.search) {
    const like = `%${String(q.search).trim()}%`;
    where.push(`(roll_no LIKE ? OR first_name LIKE ? OR last_name LIKE ?
      OR CONCAT(first_name,' ',last_name) LIKE ? OR email LIKE ?)`);
    args.push(like, like, like, like, like);
  }
  for (const key of ['department', 'status', 'gender']) {
    if (q[key]) { where.push(`${key} = ?`); args.push(String(q[key])); }
  }
  if (q.year) { where.push('year = ?'); args.push(Number(q.year)); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
}

export async function listStudents(q = {}, defaultOrder = 'roll_no ASC') {
  const { sql, args } = buildFilter(q);
  let order = defaultOrder;
  if (q.sort && SORTABLE.has(q.sort)) order = `${q.sort} ${q.dir === 'desc' ? 'DESC' : 'ASC'}, roll_no ASC`;
  const [rows] = await pool.query(
    `SELECT students.*,
            (SELECT COALESCE(SUM(m.internal + m.external < 45), 0) FROM marks m WHERE m.student_id = students.id) AS arrears
       FROM students ${sql} ORDER BY ${order}`, args);
  return rows;
}

export async function getStudent(id) {
  const [rows] = await pool.query(
    `SELECT s.*, (SELECT COUNT(*) FROM marks m WHERE m.student_id = s.id) AS marks_count,
            (SELECT u.username FROM users u WHERE u.student_id = s.id LIMIT 1) AS login_username
       FROM students s WHERE s.id = ?`, [id]);
  return rows[0] || null;
}

export async function getStats(q = {}) {
  const { sql, args } = buildFilter(q);
  const [[t]] = await pool.query(
    `SELECT COUNT(*) total,
            SUM(status='Active') active,
            COALESCE(AVG(cgpa),0) avg_cgpa,
            COALESCE(AVG(attendance),0) avg_att,
            SUM(attendance < 75) low_att,
            SUM(cgpa >= 9) toppers
       FROM students ${sql}`, args);
  const [dept] = await pool.query(
    `SELECT department, COUNT(*) n, AVG(cgpa) cgpa, AVG(attendance) att
       FROM students ${sql} GROUP BY department`, args);
  const [status] = await pool.query(`SELECT status, COUNT(*) n FROM students ${sql} GROUP BY status`, args);
  const [year] = await pool.query(`SELECT year, COUNT(*) n FROM students ${sql} GROUP BY year ORDER BY year`, args);
  const [gender] = await pool.query(`SELECT gender, COUNT(*) n FROM students ${sql} GROUP BY gender`, args);
  const [bands] = await pool.query(
    `SELECT CASE WHEN cgpa < 6 THEN '< 6.0' WHEN cgpa < 7 THEN '6.0-6.9'
                 WHEN cgpa < 8 THEN '7.0-7.9' WHEN cgpa < 9 THEN '8.0-8.9' ELSE '9.0+' END band,
            COUNT(*) n
       FROM students ${sql} GROUP BY band`, args);

  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const deptMap = Object.fromEntries(dept.map((d) => [d.department, d]));
  const bandMap = Object.fromEntries(bands.map((b) => [b.band, b.n]));
  return {
    total: Number(t.total),
    active: Number(t.active || 0),
    avg_cgpa: r2(t.avg_cgpa),
    avg_attendance: Math.round(Number(t.avg_att) * 10) / 10,
    low_attendance: Number(t.low_att || 0),
    toppers: Number(t.toppers || 0),
    departments: DEPARTMENTS.filter((d) => deptMap[d]).map((d) => ({
      name: d, count: deptMap[d].n, avg_cgpa: r2(deptMap[d].cgpa), avg_attendance: r2(deptMap[d].att),
    })),
    by_status: STATUSES.map((s) => ({ name: s, count: status.find((x) => x.status === s)?.n || 0 })),
    by_year: year.map((y) => ({ name: `Year ${y.year}`, count: y.n })),
    by_gender: gender.map((g) => ({ name: g.gender, count: g.n })),
    cgpa_bands: ['< 6.0', '6.0-6.9', '7.0-7.9', '8.0-8.9', '9.0+'].map((b) => ({ name: b, count: bandMap[b] || 0 })),
  };
}

/** Validate a payload. Returns { data, errors }. */
export async function validate(body = {}, id = null) {
  const errors = {};
  const data = {};
  for (const f of FIELDS) data[f] = body[f] == null ? '' : String(body[f]).trim();

  for (const f of ['roll_no', 'first_name', 'last_name', 'email', 'gender', 'department', 'year', 'status']) {
    if (!data[f]) errors[f] = 'This field is required.';
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'Enter a valid email address.';
  if (data.phone && !/^[+\d][\d\s-]{5,18}$/.test(data.phone)) errors.phone = 'Phone may contain digits, spaces, + and - only.';
  if (data.gender && !GENDERS.includes(data.gender)) errors.gender = 'Choose a valid gender.';
  if (data.department && !DEPARTMENTS.includes(data.department)) errors.department = 'Choose a valid department.';
  if (data.status && !STATUSES.includes(data.status)) errors.status = 'Choose a valid status.';
  if (data.roll_no.length > 20) errors.roll_no = 'Max 20 characters.';

  if (data.year) {
    data.year = Number(data.year);
    if (!Number.isInteger(data.year) || data.year < 1 || data.year > 4) errors.year = 'Year must be between 1 and 4.';
  }
  for (const [f, hi, label] of [['cgpa', 10, 'CGPA'], ['attendance', 100, 'Attendance']]) {
    const n = data[f] === '' ? 0 : Number(data[f]);
    if (Number.isNaN(n) || n < 0 || n > hi) errors[f] = `${label} must be between 0 and ${hi}.`;
    data[f] = n;
  }
  for (const f of ['dob', 'enrollment_date']) {
    if (!data[f]) { data[f] = null; continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data[f]) || Number.isNaN(Date.parse(data[f]))) errors[f] = 'Enter a valid date.';
  }
  if (data.dob && !errors.dob && data.dob >= new Date().toISOString().slice(0, 10)) {
    errors.dob = 'Date of birth must be in the past.';
  }
  for (const f of ['phone', 'address']) if (!data[f]) data[f] = null;

  // uniqueness
  for (const [f, msg] of [['roll_no', 'This roll number already exists.'], ['email', 'This email is already registered.']]) {
    if (data[f] && !errors[f]) {
      const [rows] = await pool.query(`SELECT id FROM students WHERE ${f} = ? AND id <> ?`, [data[f], id ?? 0]);
      if (rows.length) errors[f] = msg;
    }
  }
  return { data, errors };
}

export async function createStudent(data) {
  const [res] = await pool.query('INSERT INTO students SET ?', [data]);
  return getStudent(res.insertId);
}

export async function updateStudent(id, data) {
  await pool.query('UPDATE students SET ? WHERE id = ?', [data, id]);
  return getStudent(id);
}

export async function deleteStudent(id) {
  const [res] = await pool.query('DELETE FROM students WHERE id = ?', [id]);
  return res.affectedRows > 0;
}
