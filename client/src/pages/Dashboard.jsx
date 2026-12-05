import { AlertTriangle, Award, BookOpen, CalendarCheck, Trophy, UserCheck, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../api.js';
import ReportButton from '../components/ReportButton.jsx';
import { Avatar, ErrorState, StatCard } from '../components/ui.jsx';
import { useAsync } from '../hooks.js';
import { useAuth } from '../auth.jsx';
import { CHART_COLORS, STATUS_COLORS, attColor, cgpaColor, fullName } from '../utils.js';

const tooltipStyle = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow)' },
  labelStyle: { color: 'var(--text)', fontWeight: 600 },
  itemStyle: { color: 'var(--text-2)' },
  cursor: { fill: 'var(--brand-soft)' },
};
const axis = { tick: { fill: 'var(--text-2)', fontSize: 12 }, axisLine: false, tickLine: false };
const short = (d) => d.replace('Electronics & Communication', 'ECE').replace('Electrical & Electronics', 'EEE')
  .replace('Information Technology', 'IT').replace('Computer Science', 'CSE');

export default function Dashboard() {
  const { user, isAdmin } = useAuth();
  const { data, error, loading, reload } = useAsync(() => Promise.all([api.stats(), api.students()]), []);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <DashboardSkeleton />;
  const [stats, students] = data;

  const toppers = [...students].sort((a, b) => b.cgpa - a.cgpa).slice(0, 5);
  const lowAtt = students.filter((s) => s.attendance < 75).sort((a, b) => a.attendance - b.attendance).slice(0, 5);
  const statusData = stats.by_status.filter((s) => s.count > 0);

  return (
    <>
      <section className="hero">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1>Welcome back, {user.name.split(' ')[0]} 👋</h1>
          <p>
            You have <b>{stats.total}</b> students across <b>{stats.departments.length}</b> departments.
            Download a full PDF report of every record in the database with one click.
          </p>
        </div>
        <div className="actions">
          {isAdmin && <Link to="/students/new" className="btn btn-glass"><UserPlus size={16} /> Add Student</Link>}
          <ReportButton className="btn btn-light" label="Download Report" />
        </div>
      </section>

      <div className="stats-grid">
        <StatCard icon={Users} label="Total Students" value={stats.total} sub="in database" tone="brand" />
        <StatCard icon={UserCheck} label="Active Students" value={stats.active}
          sub={`${stats.total ? Math.round((stats.active / stats.total) * 100) : 0}% of total`} tone="green" />
        <StatCard icon={Award} label="Average CGPA" value={stats.avg_cgpa.toFixed(2)} sub={`${stats.toppers} students at 9.0+`} tone="violet" />
        <StatCard icon={CalendarCheck} label="Avg Attendance" value={`${stats.avg_attendance}%`}
          sub={`${stats.low_attendance} below 75%`} tone={stats.avg_attendance < 75 ? 'red' : 'blue'} />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head"><h3>Students by Department</h3><span>headcount & average CGPA</span></div>
          <div className="card-body chart-box">
            <ResponsiveContainer>
              <BarChart data={stats.departments.map((d) => ({ ...d, short: short(d.name) }))} margin={{ left: -18 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="short" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltipStyle} labelFormatter={(_, p) => p?.[0]?.payload.name}
                  formatter={(v, n, p) => [`${v} students (avg CGPA ${p.payload.avg_cgpa.toFixed(2)})`, 'Count']} />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {stats.departments.map((d, i) => <Cell key={d.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>Enrollment Status</h3><span>{stats.total} total</span></div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 300 }}>
            <div style={{ height: 230, position: 'relative' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={statusData} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={72} outerRadius={104} paddingAngle={3} stroke="none" isAnimationActive={false}>
                    {statusData.map((s) => <Cell key={s.name} fill={STATUS_COLORS[s.name]} />)}
                  </Pie>
                  <Tooltip {...tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center', pointerEvents: 'none' }}>
                <b style={{ fontSize: 28 }}>{stats.active}</b>
                <small style={{ color: 'var(--muted)' }}>active</small>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', justifyContent: 'center', marginTop: 8 }}>
              {stats.by_status.map((s) => (
                <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-2)' }}>
                  <i style={{ width: 10, height: 10, borderRadius: 3, background: STATUS_COLORS[s.name] }} />
                  {s.name} <b style={{ color: 'var(--text)' }}>{s.count}</b>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid-eq">
        <div className="card">
          <div className="card-head"><h3>CGPA Distribution</h3><span>number of students per band</span></div>
          <div className="card-body chart-box sm">
            <ResponsiveContainer>
              <BarChart data={stats.cgpa_bands} margin={{ left: -18 }}>
                <defs>
                  <linearGradient id="gCgpa" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7c3aed" /><stop offset="100%" stopColor="#4f46e5" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltipStyle} formatter={(v) => [v, 'Students']} />
                <Bar dataKey="count" fill="url(#gCgpa)" radius={[8, 8, 0, 0]} maxBarSize={52} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3>Students by Year</h3><span>year of study</span></div>
          <div className="card-body chart-box sm">
            <ResponsiveContainer>
              <BarChart data={stats.by_year} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" allowDecimals={false} {...axis} />
                <YAxis type="category" dataKey="name" width={60} {...axis} />
                <Tooltip {...tooltipStyle} formatter={(v) => [v, 'Students']} />
                <Bar dataKey="count" fill="#0ea5e9" radius={[0, 8, 8, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid-eq">
        <div className="card">
          <div className="card-head"><h3><Trophy size={16} style={{ verticalAlign: -2, color: 'var(--amber)' }} /> Top Performers</h3><Link to="/students?sort=cgpa&dir=desc" style={{ color: 'var(--brand)', fontWeight: 600, fontSize: 13 }}>View all</Link></div>
          <div className="card-body">
            {toppers.map((s, i) => (
              <Link to={`/students/${s.id}`} key={s.id} className="list-row">
                <span className="rank">{i + 1}</span>
                <Avatar student={s} />
                <div className="grow"><div className="name">{fullName(s)}</div><div className="sub">{s.roll_no} · {s.department}</div></div>
                <span className="pill tnum" style={{ color: cgpaColor(s.cgpa), background: 'var(--surface-2)' }}>{s.cgpa.toFixed(2)}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3><AlertTriangle size={16} style={{ verticalAlign: -2, color: 'var(--red)' }} /> Low Attendance (&lt; 75%)</h3><span>{stats.low_attendance} students</span></div>
          <div className="card-body">
            {lowAtt.length === 0 && <p style={{ color: 'var(--muted)', margin: 0 }}>Great — every student meets the attendance requirement.</p>}
            {lowAtt.map((s) => (
              <Link to={`/students/${s.id}`} key={s.id} className="list-row">
                <Avatar student={s} />
                <div className="grow"><div className="name">{fullName(s)}</div><div className="sub">{s.roll_no} · Year {s.year}</div></div>
                <span className="pill tnum tone-red" style={{ color: attColor(s.attendance) }}>{s.attendance.toFixed(1)}%</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="card toolbar-card">
        <div className="stat-icon tone-brand"><BookOpen size={22} /></div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <b>Need a filtered report?</b>
          <div style={{ color: 'var(--text-2)', fontSize: 13 }}>Export one department, year or status as PDF or Excel from the Reports page.</div>
        </div>
        <div className="actions"><Link to="/reports" className="btn btn-ghost">Open Reports</Link></div>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="skeleton" style={{ height: 130, marginBottom: 24, borderRadius: 18 }} />
      <div className="stats-grid">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 88 }} />)}</div>
      <div className="grid-2"><div className="skeleton" style={{ height: 340 }} /><div className="skeleton" style={{ height: 340 }} /></div>
    </>
  );
}
