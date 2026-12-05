import { DEPARTMENTS } from './constants.js';
import { pool } from './db.js';

export const INTERNAL_MAX = 40;
export const EXTERNAL_MAX = 60;
export const PASS_MARK = 45;

/** 10-point grading scale on the total out of 100. */
export const GRADE_SCALE = [
  { min: 90, grade: 'O', gp: 10 },
  { min: 80, grade: 'A+', gp: 9 },
  { min: 70, grade: 'A', gp: 8 },
  { min: 60, grade: 'B+', gp: 7 },
  { min: 50, grade: 'B', gp: 6 },
  { min: PASS_MARK, grade: 'C', gp: 5 },
  { min: 0, grade: 'RA', gp: 0 }, // re-appear (arrear)
];
export const gradeFor = (total) => GRADE_SCALE.find((g) => total >= g.min);

const r2 = (n) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------
export async function listSubjects({ department, semester } = {}) {
  const where = [];
  const args = [];
  if (department) { where.push('department = ?'); args.push(department); }
  if (semester) { where.push('semester = ?'); args.push(Number(semester)); }
  const [rows] = await pool.query(
    `SELECT s.*, (SELECT COUNT(*) FROM marks m WHERE m.subject_id = s.id) AS marks_count
       FROM subjects s ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY department, semester, code`, args);
  return rows;
}

export async function validateSubject(body = {}, id = null) {
  const errors = {};
  const data = {
    code: String(body.code ?? '').trim().toUpperCase(),
    name: String(body.name ?? '').trim(),
    department: String(body.department ?? '').trim(),
    semester: Number(body.semester),
    credits: Number(body.credits),
  };
  if (!data.code) errors.code = 'Code is required.';
  else if (data.code.length > 20) errors.code = 'Max 20 characters.';
  if (!data.name) errors.name = 'Name is required.';
  if (!DEPARTMENTS.includes(data.department)) errors.department = 'Choose a valid department.';
  if (!Number.isInteger(data.semester) || data.semester < 1 || data.semester > 8) errors.semester = 'Semester must be 1 to 8.';
  if (!Number.isInteger(data.credits) || data.credits < 1 || data.credits > 6) errors.credits = 'Credits must be 1 to 6.';
  if (data.code && !errors.code) {
    const [rows] = await pool.query('SELECT id FROM subjects WHERE code = ? AND id <> ?', [data.code, id ?? 0]);
    if (rows.length) errors.code = 'This subject code already exists.';
  }
  return { data, errors };
}

export async function createSubject(data) {
  const [res] = await pool.query('INSERT INTO subjects SET ?', [data]);
  const [[row]] = await pool.query('SELECT * FROM subjects WHERE id = ?', [res.insertId]);
  return row;
}

export async function updateSubject(id, data) {
  await pool.query('UPDATE subjects SET ? WHERE id = ?', [data, id]);
  await recomputeForSubject(id); // credits may have changed
  const [[row]] = await pool.query('SELECT * FROM subjects WHERE id = ?', [id]);
  return row;
}

export async function deleteSubject(id) {
  const [studs] = await pool.query('SELECT DISTINCT student_id FROM marks WHERE subject_id = ?', [id]);
  const [res] = await pool.query('DELETE FROM subjects WHERE id = ?', [id]);
  for (const s of studs) await recomputeCgpa(s.student_id);
  return res.affectedRows > 0;
}

async function recomputeForSubject(subjectId) {
  const [studs] = await pool.query('SELECT DISTINCT student_id FROM marks WHERE subject_id = ?', [subjectId]);
  for (const s of studs) await recomputeCgpa(s.student_id);
}

// ---------------------------------------------------------------------------
// Marks & results
// ---------------------------------------------------------------------------
/** Semester-wise results for one student, with SGPA / CGPA / arrears. */
export async function getResults(studentId) {
  const [rows] = await pool.query(
    `SELECT m.subject_id, m.internal, m.external, s.code, s.name, s.semester, s.credits
       FROM marks m JOIN subjects s ON s.id = m.subject_id
      WHERE m.student_id = ? ORDER BY s.semester, s.code`, [studentId]);

  const sems = new Map();
  let pts = 0;
  let earned = 0;
  let arrears = 0;
  for (const r of rows) {
    const total = r2(Number(r.internal) + Number(r.external));
    const g = gradeFor(total);
    const item = { ...r, total, grade: g.grade, gp: g.gp, passed: g.gp > 0 };
    if (!sems.has(r.semester)) sems.set(r.semester, { semester: r.semester, subjects: [], credits: 0, earned: 0, points: 0, arrears: 0 });
    const s = sems.get(r.semester);
    s.subjects.push(item);
    s.credits += r.credits;
    if (item.passed) { s.earned += r.credits; s.points += g.gp * r.credits; pts += g.gp * r.credits; earned += r.credits; }
    else { s.arrears++; arrears++; }
  }
  const semesters = [...sems.values()].map(({ points, ...s }) => ({ ...s, sgpa: s.earned ? r2(points / s.earned) : 0 }));
  return {
    semesters,
    cgpa: earned ? r2(pts / earned) : null,
    credits_earned: earned,
    arrears,
    has_marks: rows.length > 0,
  };
}

/** CGPA = credit-weighted grade points of passed subjects. Only overwrites when marks exist. */
export async function recomputeCgpa(studentId) {
  const res = await getResults(studentId);
  if (res.cgpa != null) await pool.query('UPDATE students SET cgpa = ? WHERE id = ?', [res.cgpa, studentId]);
  return res;
}

/**
 * Save marks. entries: [{ subject_id, internal, external }]
 * internal and external both empty -> that mark is removed.
 */
export async function saveMarks(studentId, entries = []) {
  const errors = {};
  const clean = [];
  if (!Array.isArray(entries) || !entries.length) return { errors: { _: 'No marks to save.' } };
  const ids = entries.map((e) => Number(e.subject_id)).filter(Number.isInteger);
  const [subs] = ids.length ? await pool.query('SELECT id FROM subjects WHERE id IN (?)', [ids]) : [[]];
  const valid = new Set(subs.map((s) => s.id));

  for (const e of entries) {
    const sid = Number(e.subject_id);
    if (!valid.has(sid)) { errors[sid] = 'Unknown subject.'; continue; }
    const blank = (v) => v === '' || v == null;
    if (blank(e.internal) && blank(e.external)) { clean.push({ sid, remove: true }); continue; }
    const internal = Number(e.internal || 0);
    const external = Number(e.external || 0);
    if (Number.isNaN(internal) || internal < 0 || internal > INTERNAL_MAX) errors[sid] = `Internal must be 0-${INTERNAL_MAX}.`;
    else if (Number.isNaN(external) || external < 0 || external > EXTERNAL_MAX) errors[sid] = `External must be 0-${EXTERNAL_MAX}.`;
    else clean.push({ sid, internal, external });
  }
  if (Object.keys(errors).length) return { errors };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const c of clean) {
      if (c.remove) await conn.query('DELETE FROM marks WHERE student_id = ? AND subject_id = ?', [studentId, c.sid]);
      else {
        await conn.query(
          `INSERT INTO marks (student_id, subject_id, internal, external) VALUES (?,?,?,?)
           ON DUPLICATE KEY UPDATE internal = VALUES(internal), external = VALUES(external)`,
          [studentId, c.sid, c.internal, c.external]);
      }
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  return { results: await recomputeCgpa(studentId) };
}

/** Arrear counts for many students at once: { student_id: count } */
export async function arrearCounts() {
  const [rows] = await pool.query(
    `SELECT student_id, SUM(internal + external < ?) AS arrears FROM marks GROUP BY student_id`, [PASS_MARK]);
  return Object.fromEntries(rows.map((r) => [r.student_id, Number(r.arrears)]));
}

// ---------------------------------------------------------------------------
// Sample curriculum
// ---------------------------------------------------------------------------
const COMMON = {
  1: [['Engineering Mathematics I', 4], ['Engineering Physics', 3], ['Engineering Chemistry', 3], ['Programming in C', 3]],
  2: [['Engineering Mathematics II', 4], ['Communicative English', 3], ['Engineering Graphics', 3], ['Basic Electrical Engineering', 3]],
};
const DEPT_SUBJECTS = {
  'Computer Science': ['Data Structures', 'Digital Logic Design', 'Discrete Mathematics', 'Design & Analysis of Algorithms', 'Operating Systems', 'Database Management Systems', 'Computer Networks', 'Theory of Computation', 'Software Engineering', 'Compiler Design', 'Artificial Intelligence', 'Web Technologies', 'Machine Learning', 'Cloud Computing', 'Cryptography & Network Security', 'Big Data Analytics', 'Internet of Things', 'Project Work'],
  'Information Technology': ['Data Structures', 'Object Oriented Programming', 'Discrete Mathematics', 'Database Systems', 'Operating Systems', 'Computer Architecture', 'Computer Networks', 'Web Programming', 'Software Engineering', 'Information Security', 'Mobile App Development', 'Data Mining', 'Cloud Computing', 'DevOps Practices', 'Machine Learning', 'Distributed Systems', 'Human Computer Interaction', 'Project Work'],
  'Electronics & Communication': ['Electronic Devices', 'Circuit Analysis', 'Signals & Systems', 'Analog Circuits', 'Digital Electronics', 'Electromagnetic Fields', 'Microprocessors & Microcontrollers', 'Communication Theory', 'Linear Integrated Circuits', 'Digital Signal Processing', 'VLSI Design', 'Transmission Lines & Antennas', 'Embedded Systems', 'Wireless Communication', 'Optical Communication', 'Satellite Communication', 'Internet of Things', 'Project Work'],
  'Electrical & Electronics': ['Electric Circuit Analysis', 'Electronic Devices', 'Electrical Machines I', 'Electromagnetic Theory', 'Electrical Machines II', 'Measurements & Instrumentation', 'Power Systems I', 'Control Systems', 'Power Electronics', 'Power Systems II', 'Digital Signal Processing', 'Microcontrollers', 'Electric Drives', 'Renewable Energy Systems', 'High Voltage Engineering', 'Smart Grid', 'Protection & Switchgear', 'Project Work'],
  Mechanical: ['Engineering Mechanics', 'Thermodynamics', 'Manufacturing Technology I', 'Strength of Materials', 'Fluid Mechanics', 'Manufacturing Technology II', 'Kinematics of Machinery', 'Thermal Engineering', 'Metrology', 'Dynamics of Machinery', 'Heat & Mass Transfer', 'Design of Machine Elements', 'CAD / CAM', 'Automobile Engineering', 'Finite Element Analysis', 'Robotics', 'Industrial Engineering', 'Project Work'],
  Civil: ['Engineering Mechanics', 'Surveying I', 'Construction Materials', 'Strength of Materials', 'Fluid Mechanics', 'Surveying II', 'Structural Analysis I', 'Soil Mechanics', 'Concrete Technology', 'Structural Analysis II', 'Foundation Engineering', 'Design of RC Elements', 'Highway Engineering', 'Environmental Engineering', 'Design of Steel Structures', 'Irrigation Engineering', 'Estimation & Costing', 'Project Work'],
};
const CODES = {
  'Computer Science': 'CS', 'Information Technology': 'IT', 'Electronics & Communication': 'EC',
  'Electrical & Electronics': 'EE', Mechanical: 'ME', Civil: 'CE',
};

export function makeSubjects() {
  const out = [];
  for (const dept of DEPARTMENTS) {
    const code = CODES[dept];
    for (const sem of [1, 2]) {
      COMMON[sem].forEach(([name, credits], i) => out.push({ code: `${code}${sem}0${i + 1}`, name, department: dept, semester: sem, credits }));
    }
    DEPT_SUBJECTS[dept].forEach((name, i) => {
      const sem = 3 + Math.floor(i / 3);
      const n = (i % 3) + 1;
      out.push({ code: `${code}${sem}0${n}`, name, department: dept, semester: sem, credits: name === 'Project Work' ? 6 : n === 1 ? 4 : 3 });
    });
  }
  return out;
}
