import crypto from 'node:crypto';
import { pool } from './db.js';

export const ROLES = ['admin', 'teacher', 'student'];
const COOKIE = 'sms_session';
const TTL_SECONDS = 60 * 60 * 12; // 12 hours

let SECRET = process.env.AUTH_SECRET;
if (!SECRET || SECRET.startsWith('change-me')) {
  SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('AUTH_SECRET is not set in server/.env - using a temporary one (logins reset on restart).');
}

// ---- Passwords (scrypt) ------------------------------------------------------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// ---- Signed session tokens ---------------------------------------------------
const hmac = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
// A fingerprint of the password hash: changing the password invalidates old sessions.
const pwTag = (hash) => crypto.createHash('sha256').update(hash).digest('base64url').slice(0, 12);

function signToken(user) {
  const body = Buffer.from(JSON.stringify({
    uid: user.id, pv: pwTag(user.password_hash), exp: Math.floor(Date.now() / 1000) + TTL_SECONDS,
  })).toString('base64url');
  return `${body}.${hmac(body)}`;
}

function readToken(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(hmac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() / 1000 ? p : null;
  } catch { return null; }
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function setSession(req, res, user) {
  res.cookie(COOKIE, signToken(user), {
    httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: TTL_SECONDS * 1000, path: '/',
  });
}
export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export const publicUser = (u) => u && ({
  id: u.id, username: u.username, name: u.name, role: u.role, student_id: u.student_id,
});

// ---- Middleware ----------------------------------------------------------------
/** Attach req.user when a valid session cookie is present. */
export async function loadUser(req, _res, next) {
  const p = readToken(readCookie(req, COOKIE));
  if (p) {
    const [[u]] = await pool.query('SELECT * FROM users WHERE id = ?', [p.uid]);
    if (u && pwTag(u.password_hash) === p.pv) req.user = u;
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have permission to do that.' });
  next();
};

/** Staff can see every student; a student can only see their own record. */
export function canSeeStudent(user, studentId) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'teacher') return true;
  return user.role === 'student' && Number(user.student_id) === Number(studentId);
}

// ---- Login rate limiting (in memory) -----------------------------------------
const attempts = new Map();
export function tooManyAttempts(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 5 * 60 * 1000);
  attempts.set(key, list);
  return list.length >= 8;
}
export function recordFailure(key) {
  attempts.set(key, [...(attempts.get(key) || []), Date.now()]);
}
export function clearFailures(key) {
  attempts.delete(key);
}

// ---- Default accounts ------------------------------------------------------------
export const DEFAULT_ACCOUNTS = [
  { username: 'admin', name: 'Administrator', role: 'admin', password: 'admin123' },
  { username: 'teacher', name: 'Demo Teacher', role: 'teacher', password: 'teacher123' },
];
export const DEFAULT_STUDENT_PASSWORD = 'student123';

/** Demo logins are shown/created locally by default, but on Vercel only when SHOW_DEMO_LOGINS=true. */
export function demoLoginsEnabled() {
  const v = process.env.SHOW_DEMO_LOGINS;
  if (v != null && v !== '') return v === 'true';
  return !process.env.VERCEL;
}

/** Create the default admin/teacher (and one demo student login) when there are no users. */
export async function seedUsers() {
  const [[{ c }]] = await pool.query('SELECT COUNT(*) c FROM users');
  if (c > 0) return false;
  // On a public deployment the admin password comes from ADMIN_PASSWORD, and the
  // teacher / student demo logins are only created when SHOW_DEMO_LOGINS=true.
  for (const a of DEFAULT_ACCOUNTS) {
    if (a.role !== 'admin' && !demoLoginsEnabled()) continue;
    const pw = a.role === 'admin' && process.env.ADMIN_PASSWORD ? process.env.ADMIN_PASSWORD : a.password;
    await pool.query('INSERT INTO users (username, name, role, password_hash) VALUES (?,?,?,?)',
      [a.username, a.name, a.role, hashPassword(pw)]);
  }
  const [[s]] = await pool.query('SELECT id, roll_no, first_name, last_name FROM students ORDER BY roll_no LIMIT 1');
  if (s && demoLoginsEnabled()) {
    await pool.query('INSERT INTO users (username, name, role, password_hash, student_id) VALUES (?,?,?,?,?)',
      [s.roll_no, `${s.first_name} ${s.last_name}`, 'student', hashPassword(DEFAULT_STUDENT_PASSWORD), s.id]);
  }
  return true;
}

/** Which demo accounts still use their default password (shown as a hint on the login page). */
export async function defaultLoginHints() {
  if (!demoLoginsEnabled()) return [];
  const [rows] = await pool.query('SELECT username, role, password_hash FROM users ORDER BY id LIMIT 50');
  const hints = [];
  for (const a of DEFAULT_ACCOUNTS) {
    const u = rows.find((r) => r.username === a.username);
    if (u && verifyPassword(a.password, u.password_hash)) hints.push({ role: a.role, username: a.username, password: a.password });
  }
  const st = rows.find((r) => r.role === 'student' && verifyPassword(DEFAULT_STUDENT_PASSWORD, r.password_hash));
  if (st) hints.push({ role: 'student', username: st.username, password: DEFAULT_STUDENT_PASSWORD });
  return hints;
}
