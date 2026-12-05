/**
 * Sample data generator.
 *   npm run seed         -> adds 60 sample students only if the table is empty
 *   npm run seed:reset   -> wipes the table and re-seeds
 */
import { pathToFileURL } from 'node:url';
import { DEPARTMENTS } from './constants.js';
import { initDb, pool } from './db.js';
import { EXTERNAL_MAX, INTERNAL_MAX, makeSubjects, recomputeCgpa } from './academics.js';
import { seedUsers } from './auth.js';

const FIRST_M = ['Arjun', 'Rahul', 'Karthik', 'Vikram', 'Aditya', 'Rohan', 'Siddharth', 'Pranav',
  'Harish', 'Naveen', 'Suresh', 'Manoj', 'Ashwin', 'Gokul', 'Dinesh', 'Varun', 'Ajay', 'Kiran',
  'Surya', 'Balaji'];
const FIRST_F = ['Priya', 'Ananya', 'Divya', 'Kavya', 'Sneha', 'Meera', 'Lakshmi', 'Pooja',
  'Nandhini', 'Deepika', 'Swathi', 'Harini', 'Keerthana', 'Aishwarya', 'Ishita', 'Revathi',
  'Sowmya', 'Janani', 'Rubaa', 'Shruthi'];
const LAST = ['Sharma', 'Kumar', 'Reddy', 'Iyer', 'Nair', 'Patel', 'Krishnan', 'Rao', 'Menon',
  'Gupta', 'Subramanian', 'Pillai', 'Verma', 'Raman', 'Natarajan', 'Joshi', 'Srinivasan', 'Bose',
  'Das', 'Chandran'];
const CITIES = [['Chennai', 'Tamil Nadu'], ['Coimbatore', 'Tamil Nadu'], ['Bengaluru', 'Karnataka'],
  ['Hyderabad', 'Telangana'], ['Kochi', 'Kerala'], ['Madurai', 'Tamil Nadu'],
  ['Pune', 'Maharashtra'], ['Mysuru', 'Karnataka'], ['Trichy', 'Tamil Nadu']];
const STREETS = ['MG Road', 'Anna Nagar', 'Gandhi Street', 'Lake View Road', 'Nehru Avenue',
  'Park Street', 'Temple Road', 'Main Bazaar', 'Station Road', 'College Road'];
const DEPT_CODES = {
  'Computer Science': 'CS', 'Information Technology': 'IT', 'Electronics & Communication': 'EC',
  'Electrical & Electronics': 'EE', Mechanical: 'ME', Civil: 'CE',
};

function rng(seed) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random: next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    weighted(arr, weights) {
      const total = weights.reduce((s, w) => s + w, 0);
      let r = next() * total;
      for (let i = 0; i < arr.length; i++) { r -= weights[i]; if (r < 0) return arr[i]; }
      return arr[arr.length - 1];
    },
    gauss: (mu, sigma) => mu + sigma * Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next()),
  };
}

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const round = (n, p) => Math.round(n * 10 ** p) / 10 ** p;

export function makeStudents(n = 60, seed = 42) {
  const r = rng(seed);
  const todayYear = 2026;
  const counters = {};
  const used = new Set();
  const out = [];
  for (let i = 0; i < n; i++) {
    const gender = r.random() > 0.03 ? r.pick(['Male', 'Female']) : 'Other';
    const first = r.pick(gender === 'Female' ? FIRST_F : FIRST_M);
    const last = r.pick(LAST);
    const dept = r.weighted(DEPARTMENTS, [28, 20, 16, 12, 14, 10]);
    const year = r.pick([1, 2, 3, 4]);
    const batch = todayYear - year + 1;
    let status = r.weighted(['Active', 'On Leave', 'Dropped'], [90, 6, 4]);
    if (year === 4 && r.random() < 0.2) status = 'Graduated';
    const code = DEPT_CODES[dept];
    const key = `${code}${batch}`;
    counters[key] = (counters[key] || 0) + 1;
    const roll = `${String(batch).slice(2)}${code}${String(counters[key]).padStart(3, '0')}`;

    const base = `${first}.${last}`.toLowerCase();
    let email = `${base}@college.edu`;
    for (let k = 2; used.has(email); k++) email = `${base}${k}@college.edu`;
    used.add(email);

    const [city, state] = r.pick(CITIES);
    out.push({
      roll_no: roll, first_name: first, last_name: last, email,
      phone: `+91 ${r.int(70000, 99999)} ${r.int(10000, 99999)}`,
      gender,
      dob: iso(addDays(new Date(Date.UTC(batch - 18, 0, 1)), r.int(0, 600))),
      department: dept, year,
      enrollment_date: iso(addDays(new Date(Date.UTC(batch, 6, 1)), r.int(0, 40))),
      cgpa: round(Math.min(10, Math.max(4.5, r.gauss(7.6, 1.0))), 2),
      attendance: round(Math.min(100, Math.max(55, r.gauss(84, 8))), 1),
      status,
      address: `${r.int(1, 250)}, ${r.pick(STREETS)}, ${city}, ${state}`,
    });
  }
  return out;
}

export async function seedStudents({ reset = false } = {}) {
  if (reset) await pool.query('DELETE FROM students');
  const [[{ c }]] = await pool.query('SELECT COUNT(*) AS c FROM students');
  if (c > 0) return false;
  const rows = makeStudents();
  const cols = Object.keys(rows[0]);
  await pool.query(
    `INSERT INTO students (${cols.join(',')}) VALUES ?`,
    [rows.map((s) => cols.map((k) => s[k]))],
  );
  return true;
}

/** Load the sample curriculum when the subjects table is empty. */
export async function seedSubjects() {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) AS c FROM subjects');
  if (c > 0) return false;
  const rows = makeSubjects();
  await pool.query(
    'INSERT INTO subjects (code, name, department, semester, credits) VALUES ?',
    [rows.map((r) => [r.code, r.name, r.department, r.semester, r.credits])],
  );
  return true;
}

/**
 * Generate sample marks for every completed semester (year * 2 - 1) when the
 * marks table is empty, aiming near each student's current CGPA, then recompute CGPA.
 */
export async function seedMarks() {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) AS c FROM marks');
  if (c > 0) return false;
  const [students] = await pool.query('SELECT id, department, year, cgpa FROM students');
  const [subjects] = await pool.query('SELECT id, department, semester FROM subjects');
  if (!students.length || !subjects.length) return false;
  const r = rng(7);
  const values = [];
  for (const st of students) {
    const done = st.year * 2 - 1;
    const target = Number(st.cgpa) || 7;
    for (const sub of subjects) {
      if (sub.department !== st.department || sub.semester > done) continue;
      const total = Math.min(100, Math.max(30, r.gauss(target * 10 - 4, 7)));
      const internal = round(Math.min(INTERNAL_MAX, Math.max(10, total * 0.4 + r.gauss(0, 2))), 0);
      const external = round(Math.min(EXTERNAL_MAX, Math.max(0, total - internal)), 0);
      values.push([st.id, sub.id, internal, external]);
    }
  }
  if (!values.length) return false;
  await pool.query('INSERT INTO marks (student_id, subject_id, internal, external) VALUES ?', [values]);
  for (const st of students) await recomputeCgpa(st.id);
  return true;
}

/** Everything needed for a ready-to-use demo database. */
export async function seedAll({ reset = false } = {}) {
  const out = { students: await seedStudents({ reset }) };
  out.subjects = await seedSubjects();
  out.marks = await seedMarks();
  out.users = await seedUsers();
  return out;
}

// Run as a script
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await initDb();
  const res = await seedAll({ reset: process.argv.includes('--reset') });
  const [[{ c }]] = await pool.query('SELECT COUNT(*) AS c FROM students');
  console.log('Loaded:', Object.entries(res).filter(([, v]) => v).map(([k]) => k).join(', ') || 'nothing (tables not empty - use seed:reset)');
  console.log('Total students:', c);
  await pool.end();
}
