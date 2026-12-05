# EduTrack – Student Management System

A full-stack student management system built with **React**, **Node.js / Express** and **MySQL**.
It has login with roles, subjects and marks with automatic CGPA, Excel import/export, and PDF reports.
It works on desktop and phones.

## Features

- **Login with roles**
  - **Admin** has full access.
  - **Teacher** can view everything, enter marks and download reports.
  - **Student** sees only their own profile, results and report card.
- **Student sign-up:** students create their own account from the login page (**Create student account**).
  They must enter the roll number, college email and date of birth that are already on record, so only real students can sign up. Their roll number becomes their username.
  Teacher and admin accounts are created by the admin on the **Users** page.
- **Dashboard:** KPI cards, charts, top performers, low-attendance alerts
- **Students:** search, filters, sorting, pagination. Shows a table on desktop and cards on phones.
- **Subjects and marks**
  - Curriculum for each department and semester.
  - Internal marks out of 40 plus external marks out of 60.
  - Grades: O, A+, A, B+, B, C, and RA for an arrear.
  - SGPA and **CGPA are calculated automatically** from the marks.
- **Reports:** every Report button opens a dialog where you:
  1. Choose which students to include (department, year, status, gender).
  2. Choose **PDF** or **Excel (.xlsx)**.
  3. **Preview** the PDF in the browser or **Download** it.
- **Student report card (PDF):** profile, attendance, CGPA and a semester-wise mark sheet
- **Excel import:** upload .xlsx or .csv. Short forms like CSE and dates like 14/02/2006 are understood, and bad rows are reported by row number. A template is provided.
- **User management:** create logins, reset passwords, link student logins to roll numbers
- **Collapsible sidebar:** on desktop, the button at the top left shrinks the sidebar to icons, and the choice is remembered.
- Light and dark mode. On phones, the menu slides in, there is a bottom tab bar, and dialogs open as bottom sheets.

## Default logins

The first start creates these demo accounts. They are listed on the login page until their passwords are changed.

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Teacher | `teacher` | `teacher123` |
| Student | first roll number, e.g. `23CE001` | `student123` |

**Change these passwords** (user menu → Change password) before anyone else uses the app.

## Setup

**Requirements:** Node.js 18+ and MySQL 8 (running).

1. Edit `server/.env`:
   ```
   DB_HOST=localhost
   DB_PORT=3307          # the port of YOUR MySQL server (3306 is the usual default)
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=student_db
   AUTH_SECRET=any-long-random-string
   ```
2. Install the packages:
   ```bash
   npm run install:all
   ```
3. Start the app:
   ```bash
   npm run dev
   ```
4. Open **http://localhost:5173**.

On Windows you can also double-click **`run.bat`**.

On first start the API creates the `student_db` database and the `students`, `subjects`, `marks` and `users` tables. If the tables are empty, it loads sample data. To turn that off, set `AUTO_SEED=0`.

| Command | What it does |
|---|---|
| `npm run dev` | Run API + React together (development) |
| `npm start` | Build React and serve everything from http://localhost:5000 |
| `npm run seed` | Load sample data into empty tables |
| `npm run seed:reset` | Delete all students (and their marks) and reload samples |

## Deploy to Vercel (with a cloud MySQL)

Vercel runs the React app as static files and the Express API as a serverless function (`api/index.js`, `vercel.json`).
Vercel cannot reach a MySQL on your own PC, so the site needs a cloud database.
**TiDB Cloud Serverless** is MySQL-compatible, has a free plan that does not expire, and does not shut down when idle.

1. **Create the database:** [tidbcloud.com](https://tidbcloud.com) → sign up → **Create Cluster** → **Serverless** (free).
   Then open the cluster → **Connect**:
   - set *Connect With* to **General**
   - click **Generate Password** (copy it, it is shown once)
   - copy the host, port (`4000`) and user (looks like `xxxxxxxx.root`)

   Build the connection string from those values, with `student_db` as the database name:
   ```
   mysql://xxxxxxxx.root:PASSWORD@gateway01.xx-xxxx-1.prod.aws.tidbcloud.com:4000/student_db
   ```
   The app creates `student_db` and its tables on first start. Encryption (TLS) turns on automatically for TiDB hosts, and no CA file is needed.
2. **Import the repo:** [vercel.com](https://vercel.com) → Add New → Project → import this repo from GitHub.
   Keep the framework preset as **Other**; `vercel.json` sets the build.
3. **Set these Environment Variables, then Deploy:**

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the TiDB connection string from step 1 |
   | `DB_SSL` | `true` |
   | `AUTH_SECRET` | a long random string |
   | `ADMIN_PASSWORD` | the password for the `admin` login on the live site |
   | `SHOW_DEMO_LOGINS` | `true` only if you want the demo teacher/student logins (and their hints) on the public site |

The first request creates the tables and loads the sample data.
Every `git push` to `main` redeploys the site automatically.

## Project structure

```
client/src/
  pages/        Login, Dashboard, Students, StudentDetail (+ results & marks editor),
                StudentForm, Subjects, Reports, DataPage (import/export), Users
  components/   Layout (sidebar, tab bar, user menu), ReportDialog, ReportButton, Modal, toasts
  auth.jsx      login state
  api.js        API calls, downloads, PDF preview
server/src/
  index.js      routes + role checks
  auth.js       scrypt passwords, signed httpOnly session cookie, rate-limited login
  students.js   student queries & validation
  academics.js  subjects, marks, grades, SGPA/CGPA
  excel.js      Excel/CSV import & export
  report.js     PDF layouts
  seed.js       sample students, curriculum, marks, logins
schema.sql      optional manual schema
```

## REST API (all routes except login need a session)

| Method | Endpoint | Who |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout`, `/api/auth/password` | everyone |
| POST | `/api/auth/register` (roll_no, email, dob, password) | students signing up |
| GET | `/api/students`, `/api/stats` (filters: search, department, year, status, gender, sort, dir) | admin, teacher |
| GET | `/api/students/:id`, `/api/students/:id/results`, `/api/students/:id/report` | staff, or the student themself |
| POST / PUT / DELETE | `/api/students[/:id]` | admin |
| PUT | `/api/students/:id/marks` | admin, teacher |
| GET / POST / PUT / DELETE | `/api/subjects[/:id]` | read: all, write: admin |
| GET | `/api/report?…&disposition=inline` (PDF), `/api/export?…` (Excel) | admin, teacher |
| POST | `/api/import[?update=1]`, GET `/api/import/template` | admin |
| GET / POST / PUT / DELETE | `/api/users…` | admin |
