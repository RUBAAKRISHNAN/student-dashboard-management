import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXTERNAL_MAX, GRADE_SCALE, INTERNAL_MAX, createSubject, deleteSubject, getResults, listSubjects, recomputeCgpa, saveMarks,
  updateSubject, validateSubject,
} from './academics.js';
import {
  ROLES, canSeeStudent, clearFailures, clearSession, defaultLoginHints, hashPassword, loadUser, publicUser,
  recordFailure, requireAuth, requireRole, seedUsers, setSession, tooManyAttempts, verifyPassword,
} from './auth.js';
import { DEPARTMENTS, GENDERS, STATUSES, YEARS } from './constants.js';
import { initDb, pool } from './db.js';
import { buildWorkbook, importRows, parseUpload, templateWorkbook } from './excel.js';
import { buildFullReport, buildStudentReport } from './report.js';
import { seedAll } from './seed.js';
import {
  createStudent, deleteStudent, getStats, getStudent, listStudents, updateStudent, validate,
} from './students.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Vercel / reverse proxies: lets secure cookies work over HTTPS
app.use(express.json({ limit: '1mb' }));

/** Connect to MySQL, create tables and load sample data once per process. */
let ready;
export function startup() {
  if (!ready) {
    ready = (async () => {
      await initDb();
      if ((process.env.AUTO_SEED ?? '1') === '1') {
        const done = Object.entries(await seedAll()).filter(([, v]) => v).map(([k]) => k);
        if (done.length) console.log(`Loaded sample data: ${done.join(', ')}`);
      } else if (await seedUsers()) {
        console.log('Created default admin account.');
      }
    })().catch((err) => { ready = null; throw err; });
  }
  return ready;
}

const api = express.Router();
api.use(async (_req, res, next) => {
  try { await startup(); next(); } catch (err) {
    console.error('Database start-up failed:', err.message);
    res.status(503).json({ error: 'Database is not reachable. Check the DB_* settings.' });
  }
});
api.use(loadUser);

const STAFF = ['admin', 'teacher'];
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const idOf = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const hasErrors = (e) => Object.keys(e).length > 0;

/** Send a PDF either as a download (default) or inline for previewing in the browser. */
function sendPdf(req, res, doc, filename) {
  res.setHeader('Content-Type', 'application/pdf');
  const mode = req.query.disposition === 'inline' ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${mode}; filename="${filename}"`);
  doc.pipe(res);
}

async function sendWorkbook(res, wb, filename) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}

// ---- Public -----------------------------------------------------------------
api.get('/health', (_req, res) => res.json({ ok: true }));

api.get('/auth/hints', async (_req, res) => res.json(await defaultLoginHints()));

api.post('/auth/login', async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const key = `${req.ip}|${username.toLowerCase()}`;
  if (!username || !password) return res.status(400).json({ error: 'Enter your username and password.' });
  if (tooManyAttempts(key)) return res.status(429).json({ error: 'Too many failed attempts. Try again in a few minutes.' });
  const [[user]] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    recordFailure(key);
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }
  clearFailures(key);
  setSession(req, res, user);
  res.json(publicUser(user));
});

/**
 * Student self sign-up. A student can only claim a record the college already has:
 * the roll number, the registered email and (when on record) the date of birth must all match.
 * The roll number becomes the username.
 */
api.post('/auth/register', async (req, res) => {
  const b = req.body || {};
  const rollNo = String(b.roll_no || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const dob = String(b.dob || '').trim();
  const password = String(b.password || '');
  const errors = {};
  if (!rollNo) errors.roll_no = 'Enter your roll number.';
  if (!email) errors.email = 'Enter the email registered with the college.';
  if (password.length < 6) errors.password = 'Use at least 6 characters.';
  if (hasErrors(errors)) return res.status(422).json({ errors });

  const key = `register|${req.ip}`;
  if (tooManyAttempts(key)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const [[s]] = await pool.query('SELECT id, roll_no, first_name, last_name, email, dob FROM students WHERE roll_no = ?', [rollNo]);
  const matches = s && s.email.toLowerCase() === email && (!s.dob || s.dob === dob);
  if (!matches) {
    recordFailure(key);
    return res.status(422).json({ error: 'These details do not match any student record. Check them, or ask the admin to add you.' });
  }
  const [[taken]] = await pool.query('SELECT id FROM users WHERE student_id = ? OR username = ?', [s.id, s.roll_no]);
  if (taken) return res.status(409).json({ error: 'An account already exists for this roll number. Sign in instead, or ask the admin to reset your password.' });

  clearFailures(key);
  const user = { username: s.roll_no, name: `${s.first_name} ${s.last_name}`, role: 'student', password_hash: hashPassword(password), student_id: s.id };
  const [r] = await pool.query('INSERT INTO users (username, name, role, password_hash, student_id) VALUES (?,?,?,?,?)',
    [user.username, user.name, user.role, user.password_hash, user.student_id]);
  user.id = r.insertId;
  setSession(req, res, user);
  res.status(201).json(publicUser(user));
});

api.post('/auth/logout', (_req, res) => { clearSession(res); res.status(204).end(); });

// ---- Everything below needs a login ---------------------------------------------
api.use(requireAuth);

api.get('/auth/me', (req, res) => res.json(publicUser(req.user)));

api.post('/auth/password', async (req, res) => {
  const { current = '', next = '' } = req.body || {};
  if (!verifyPassword(current, req.user.password_hash)) return res.status(422).json({ errors: { current: 'Current password is incorrect.' } });
  if (String(next).length < 6) return res.status(422).json({ errors: { next: 'Use at least 6 characters.' } });
  const hash = hashPassword(String(next));
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
  setSession(req, res, { ...req.user, password_hash: hash }); // keep this session, end others
  res.status(204).end();
});

api.get('/meta', (_req, res) => res.json({
  departments: DEPARTMENTS, statuses: STATUSES, genders: GENDERS, years: YEARS, roles: ROLES,
  grade_scale: GRADE_SCALE, internal_max: INTERNAL_MAX, external_max: EXTERNAL_MAX,
}));

// ---- Students ------------------------------------------------------------------
api.get('/stats', requireRole(...STAFF), async (req, res) => res.json(await getStats(req.query)));
api.get('/students', requireRole(...STAFF), async (req, res) => res.json(await listStudents(req.query)));

api.get('/students/:id', async (req, res) => {
  const id = idOf(req);
  if (!id || !canSeeStudent(req.user, id)) return res.status(404).json({ error: 'Student not found' });
  const s = await getStudent(id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  res.json(s);
});

api.post('/students', requireRole('admin'), async (req, res) => {
  const { data, errors } = await validate(req.body);
  if (hasErrors(errors)) return res.status(422).json({ errors });
  res.status(201).json(await createStudent(data));
});

api.put('/students/:id', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  if (!id || !(await getStudent(id))) return res.status(404).json({ error: 'Student not found' });
  const { data, errors } = await validate(req.body, id);
  if (hasErrors(errors)) return res.status(422).json({ errors });
  await updateStudent(id, data);
  await recomputeCgpa(id); // CGPA always follows the marks when there are any
  res.json(await getStudent(id));
});

api.delete('/students/:id', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  if (!id || !(await deleteStudent(id))) return res.status(404).json({ error: 'Student not found' });
  res.status(204).end();
});

// ---- Marks ---------------------------------------------------------------------
api.get('/students/:id/results', async (req, res) => {
  const id = idOf(req);
  if (!id || !canSeeStudent(req.user, id)) return res.status(404).json({ error: 'Student not found' });
  res.json(await getResults(id));
});

api.put('/students/:id/marks', requireRole(...STAFF), async (req, res) => {
  const id = idOf(req);
  if (!id || !(await getStudent(id))) return res.status(404).json({ error: 'Student not found' });
  const out = await saveMarks(id, req.body?.marks);
  if (out.errors) return res.status(422).json({ errors: out.errors });
  res.json(out.results);
});

// ---- Subjects --------------------------------------------------------------------
api.get('/subjects', async (req, res) => res.json(await listSubjects(req.query)));

api.post('/subjects', requireRole('admin'), async (req, res) => {
  const { data, errors } = await validateSubject(req.body);
  if (hasErrors(errors)) return res.status(422).json({ errors });
  res.status(201).json(await createSubject(data));
});

api.put('/subjects/:id', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  const [[exists]] = await pool.query('SELECT id FROM subjects WHERE id = ?', [id]);
  if (!exists) return res.status(404).json({ error: 'Subject not found' });
  const { data, errors } = await validateSubject(req.body, id);
  if (hasErrors(errors)) return res.status(422).json({ errors });
  res.json(await updateSubject(id, data));
});

api.delete('/subjects/:id', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  if (!id || !(await deleteSubject(id))) return res.status(404).json({ error: 'Subject not found' });
  res.status(204).end();
});

// ---- Users (admin) -------------------------------------------------------------------
api.get('/users', requireRole('admin'), async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.username, u.name, u.role, u.student_id, u.created_at, s.roll_no
       FROM users u LEFT JOIN students s ON s.id = u.student_id ORDER BY FIELD(u.role,'admin','teacher','student'), u.username`);
  res.json(rows);
});

api.post('/users', requireRole('admin'), async (req, res) => {
  const b = req.body || {};
  const errors = {};
  const role = String(b.role || '');
  let username = String(b.username || '').trim();
  let name = String(b.name || '').trim();
  let studentId = null;
  if (!ROLES.includes(role)) errors.role = 'Choose a role.';
  if (role === 'student') {
    const [[s]] = await pool.query('SELECT id, roll_no, first_name, last_name FROM students WHERE roll_no = ?', [String(b.roll_no || '').trim()]);
    if (!s) errors.roll_no = 'No student with this roll number.';
    else {
      const [[taken]] = await pool.query('SELECT id FROM users WHERE student_id = ?', [s.id]);
      if (taken) errors.roll_no = 'This student already has a login.';
      studentId = s.id;
      username = username || s.roll_no;
      name = name || `${s.first_name} ${s.last_name}`;
    }
  }
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) errors.username = '3-40 letters, numbers, dot, dash or underscore.';
  if (!name) errors.name = 'Name is required.';
  if (String(b.password || '').length < 6) errors.password = 'Use at least 6 characters.';
  if (!errors.username) {
    const [[dup]] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
    if (dup) errors.username = 'This username is taken.';
  }
  if (hasErrors(errors)) return res.status(422).json({ errors });
  const [r] = await pool.query('INSERT INTO users (username, name, role, password_hash, student_id) VALUES (?,?,?,?,?)',
    [username, name, role, hashPassword(String(b.password)), studentId]);
  res.status(201).json({ id: r.insertId, username, name, role, student_id: studentId });
});

api.put('/users/:id/password', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  const pw = String(req.body?.password || '');
  if (pw.length < 6) return res.status(422).json({ errors: { password: 'Use at least 6 characters.' } });
  const [r] = await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(pw), id]);
  if (!r.affectedRows) return res.status(404).json({ error: 'User not found' });
  res.status(204).end();
});

api.delete('/users/:id', requireRole('admin'), async (req, res) => {
  const id = idOf(req);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account.' });
  const [[u]] = await pool.query('SELECT role FROM users WHERE id = ?', [id]);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.role === 'admin') {
    const [[{ c }]] = await pool.query("SELECT COUNT(*) c FROM users WHERE role = 'admin'");
    if (c <= 1) return res.status(400).json({ error: 'At least one admin account must remain.' });
  }
  await pool.query('DELETE FROM users WHERE id = ?', [id]);
  res.status(204).end();
});

// ---- Reports & data ----------------------------------------------------------------
api.get('/report', requireRole(...STAFF), async (req, res) => {
  const students = await listStudents(req.query, 'department ASC, roll_no ASC');
  sendPdf(req, res, buildFullReport(students, await getStats(req.query), req.query), `student_report_${stamp()}.pdf`);
});

api.get('/students/:id/report', async (req, res) => {
  const id = idOf(req);
  if (!id || !canSeeStudent(req.user, id)) return res.status(404).json({ error: 'Student not found' });
  const s = await getStudent(id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  sendPdf(req, res, buildStudentReport(s, await getResults(id)), `student_${s.roll_no}_report.pdf`);
});

api.get('/export', requireRole(...STAFF), async (req, res) => {
  const students = await listStudents(req.query, 'department ASC, roll_no ASC');
  await sendWorkbook(res, await buildWorkbook(students, await getStats(req.query)), `students_${stamp()}.xlsx`);
});

api.get('/import/template', requireRole('admin'), async (_req, res) => {
  await sendWorkbook(res, await templateWorkbook(), 'student_import_template.xlsx');
});

api.post('/import', requireRole('admin'), express.raw({ type: () => true, limit: '5mb' }), async (req, res) => {
  if (!req.body?.length) return res.status(400).json({ error: 'Choose an .xlsx or .csv file to import.' });
  let rows;
  try {
    rows = await parseUpload(req.body);
  } catch (e) {
    return res.status(e.status || 400).json({ error: e.status ? e.message : 'Could not read the file. Use .xlsx or .csv.' });
  }
  if (!rows.length) return res.status(400).json({ error: 'No student rows found in the file.' });
  res.json(await importRows(rows, { update: req.query.update === '1' }));
});

app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// ---- Serve the built React app in production -------------------------------
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (!process.env.VERCEL && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ---- Errors -----------------------------------------------------------------
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'File is too large (max 5 MB).' });
  console.error(err);
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Duplicate roll number or email.' });
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

export default app;

// Run as a normal server locally (on Vercel the app is imported by api/index.js instead)
if (!process.env.VERCEL) {
  const PORT = Number(process.env.PORT || 5000);
  try {
    await startup();
    app.listen(PORT, () => console.log(`API ready on http://localhost:${PORT}`));
  } catch (err) {
    console.error('\nCould not connect to MySQL. Check DB_HOST / DB_PORT / DB_USER / DB_PASSWORD in server/.env\n');
    console.error(err.message);
    process.exit(1);
  }
}
