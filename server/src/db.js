import mysql from 'mysql2/promise';
import 'dotenv/config';

// Hosted MySQL services that always require encrypted (TLS) connections.
const TLS_HOSTS = /\.(tidbcloud\.com|aivencloud\.com|psdb\.cloud|rds\.amazonaws\.com|azure\.com)$/i;

/**
 * Connection settings: either DATABASE_URL (mysql://user:pass@host:port/db) or separate DB_* values.
 * TLS is switched on by DB_SSL=true, by an ssl / ssl-mode / sslaccept option in the URL,
 * or automatically for known cloud hosts such as TiDB Cloud.
 */
function readConfig() {
  const url = process.env.DATABASE_URL;
  let c;
  let wantsTls = false;
  if (url && url.startsWith('mysql://')) {
    const u = new URL(url);
    c = {
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'student_db',
    };
    for (const key of ['ssl', 'ssl-mode', 'sslmode', 'sslaccept']) {
      const v = (u.searchParams.get(key) || '').toLowerCase();
      if (v && !['false', 'disabled', 'disable', '0'].includes(v)) wantsTls = true;
    }
  } else {
    c = {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'student_db',
    };
  }
  const flag = String(process.env.DB_SSL || '').toLowerCase();
  if (flag === 'true') wantsTls = true;
  else if (flag === 'false') wantsTls = false;
  else if (TLS_HOSTS.test(c.host)) wantsTls = true;
  return { c, wantsTls };
}
const { c: cfg, wantsTls } = readConfig();
if (wantsTls) {
  cfg.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' };
  // Optional CA certificate (Aiven): paste it into DB_SSL_CA, newlines may be written as \n
  if (process.env.DB_SSL_CA) cfg.ssl.ca = process.env.DB_SSL_CA.replace(/\\n/g, '\n');
}
// MySQL 8 'caching_sha2_password' needs the server RSA key on non-TLS connections.
// Fetching it is only safe on the local machine, so allow it for localhost only.
if (['localhost', '127.0.0.1', '::1'].includes(cfg.host)) cfg.allowPublicKeyRetrieval = true;

export let pool;

const CREATE_TABLE = `
CREATE TABLE IF NOT EXISTS students (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  roll_no         VARCHAR(20)  NOT NULL UNIQUE,
  first_name      VARCHAR(60)  NOT NULL,
  last_name       VARCHAR(60)  NOT NULL,
  email           VARCHAR(120) NOT NULL UNIQUE,
  phone           VARCHAR(20),
  gender          VARCHAR(10)  NOT NULL,
  dob             DATE,
  department      VARCHAR(60)  NOT NULL,
  year            INT          NOT NULL,
  enrollment_date DATE,
  cgpa            DECIMAL(4,2) DEFAULT 0,
  attendance      DECIMAL(5,2) DEFAULT 0,
  status          VARCHAR(20)  NOT NULL DEFAULT 'Active',
  address         VARCHAR(255),
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX ix_students_department (department),
  INDEX ix_students_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const CREATE_SUBJECTS = `
CREATE TABLE IF NOT EXISTS subjects (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(20)  NOT NULL UNIQUE,
  name        VARCHAR(120) NOT NULL,
  department  VARCHAR(60)  NOT NULL,
  semester    TINYINT      NOT NULL,
  credits     TINYINT      NOT NULL DEFAULT 3,
  INDEX ix_subjects_dept_sem (department, semester)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const CREATE_MARKS = `
CREATE TABLE IF NOT EXISTS marks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  student_id  INT NOT NULL,
  subject_id  INT NOT NULL,
  internal    DECIMAL(5,2) NOT NULL DEFAULT 0,
  external    DECIMAL(5,2) NOT NULL DEFAULT 0,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_marks_student_subject (student_id, subject_id),
  CONSTRAINT fk_marks_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_marks_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const CREATE_USERS = `
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  name          VARCHAR(120) NOT NULL,
  role          VARCHAR(10)  NOT NULL,
  password_hash VARCHAR(200) NOT NULL,
  student_id    INT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

/** Create the database + table if missing, then open the pool. */
export async function initDb() {
  const { database, ...server } = cfg;
  // Create the database if allowed (hosted databases often already exist and forbid this).
  try {
    const conn = await mysql.createConnection(server);
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await conn.end();
  } catch (err) {
    if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ER_ACCESS_DENIED_ERROR'].includes(err.code)) throw err;
    console.warn('Could not create the database (it may already exist):', err.message);
  }

  pool = mysql.createPool({
    ...cfg,
    waitForConnections: true,
    connectionLimit: process.env.VERCEL ? 3 : 10, // serverless: few connections per instance
    dateStrings: true, // keep DATE columns as 'YYYY-MM-DD' strings
    decimalNumbers: true, // DECIMAL -> JS number
  });
  await pool.query(CREATE_TABLE);
  await pool.query(CREATE_SUBJECTS);
  await pool.query(CREATE_MARKS);
  await pool.query(CREATE_USERS);
  return pool;
}
