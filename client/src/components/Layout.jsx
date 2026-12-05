import {
  BookOpen, ChevronDown, FileText, GraduationCap, KeyRound, LayoutDashboard, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun,
  Upload, User, UserCog, UserPlus, Users, X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Modal, useToast } from './feedback.jsx';
import ReportButton from './ReportButton.jsx';
import { Spinner } from './ui.jsx';

function navFor(user) {
  if (user.role === 'student') {
    return [{ to: `/students/${user.student_id}`, label: 'My Profile', icon: User, end: true }];
  }
  const items = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/students', label: 'Students', icon: Users, end: true },
  ];
  if (user.role === 'admin') items.push({ to: '/students/new', label: 'Add Student', icon: UserPlus });
  items.push({ to: '/subjects', label: 'Subjects', icon: BookOpen });
  items.push({ to: '/reports', label: 'Reports', icon: FileText });
  if (user.role === 'admin') {
    items.push({ to: '/data', label: 'Import / Export', icon: Upload });
    items.push({ to: '/users', label: 'Users', icon: UserCog });
  }
  return items;
}

const TITLES = [
  [/^\/$/, 'Dashboard'], [/^\/students\/new$/, 'Add Student'], [/^\/students\/\d+\/edit$/, 'Edit Student'],
  [/^\/students\/\d+$/, 'Student Profile'], [/^\/students$/, 'Students'], [/^\/reports$/, 'Reports'],
  [/^\/subjects$/, 'Subjects'], [/^\/data$/, 'Import / Export'], [/^\/users$/, 'Users'],
];
const ROLE_LABEL = { admin: 'Administrator', teacher: 'Teacher', student: 'Student' };

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  // Desktop only: shrink the sidebar to an icon rail. Remembered between visits.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'collapsed');
  const [pwOpen, setPwOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const { pathname } = useLocation();
  const menuRef = useRef(null);
  const title = (TITLES.find(([re]) => re.test(pathname)) || [null, 'EduTrack'])[1];
  const nav = navFor(user);
  const staff = user.role !== 'student';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);
  useEffect(() => { localStorage.setItem('sidebar', collapsed ? 'collapsed' : 'open'); }, [collapsed]);
  useEffect(() => { setOpen(false); setMenu(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className={`app ${staff ? 'has-tabbar' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <Link to="/" className="brand-link">
            <div className="brand-logo"><GraduationCap size={22} color="#fff" /></div>
            <div className="brand-text"><b>EduTrack</b><small>Student Management</small></div>
          </Link>
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="nav-label">Menu</div>
        <nav className="nav">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} title={collapsed ? label : undefined}><Icon size={18} /> <span className="nav-text">{label}</span></NavLink>
          ))}
        </nav>
        {staff && (
          <div className="sidebar-card">
            <b>Quick report</b>
            <p>Export student records as a PDF or Excel file.</p>
            <ReportButton className="btn btn-light btn-sm btn-block" label="Download report" size={15} />
          </div>
        )}
        <div className="sidebar-user">
          <div className="avatar sm" style={{ background: 'linear-gradient(135deg,#818cf8,#c084fc)' }}>{initials}</div>
          <div className="grow"><b>{user.name}</b><small>{ROLE_LABEL[user.role]}</small></div>
          <button className="icon-btn ghost-dark" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>
      <div className={`backdrop ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
          <button className="icon-btn desktop-toggle" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <div className="topbar-title">{title}</div>
          <div className="topbar-actions">
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle dark mode" title="Dark mode">
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {staff && <ReportButton className="btn btn-success btn-sm hide-sm" label="Report" size={15} />}
            <div className="user-menu" ref={menuRef}>
              <button className="user-chip" onClick={() => setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu}>
                <span className="avatar xs" style={{ background: 'linear-gradient(135deg,#6366f1,#a855f7)' }}>{initials}</span>
                <span className="hide-sm">{user.name.split(' ')[0]}</span>
                <ChevronDown size={14} className="hide-sm" />
              </button>
              {menu && (
                <div className="dropdown" role="menu">
                  <div className="dropdown-head"><b>{user.name}</b><small>@{user.username} · {ROLE_LABEL[user.role]}</small></div>
                  <button role="menuitem" onClick={() => { setMenu(false); setPwOpen(true); }}><KeyRound size={16} /> Change password</button>
                  <button role="menuitem" className="danger" onClick={logout}><LogOut size={16} /> Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content"><Outlet /></main>
      </div>

      {staff && (
        <nav className="tabbar" aria-label="Quick navigation">
          <NavLink to="/" end><LayoutDashboard size={20} /><span>Home</span></NavLink>
          <NavLink to="/students" end><Users size={20} /><span>Students</span></NavLink>
          <NavLink to="/reports"><FileText size={20} /><span>Reports</span></NavLink>
          <button onClick={() => setOpen(true)}><Menu size={20} /><span>More</span></button>
        </nav>
      )}
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
}

function ChangePassword({ onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.confirm) { setErrors({ confirm: 'Passwords do not match.' }); return; }
    setBusy(true);
    try {
      await api.changePassword(f.current, f.next);
      toast('Password changed.', 'success');
      onClose();
    } catch (err) {
      setErrors(err.errors || {});
      if (!err.errors) toast(err.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <Modal title="Change password" onClose={onClose} busy={busy} width={420}
      icon={<span className="stat-icon tone-brand sm"><KeyRound size={18} /></span>}>
      <form onSubmit={submit} className="stack">
        {[['current', 'Current password'], ['next', 'New password (min 6 characters)'], ['confirm', 'Confirm new password']].map(([k, label]) => (
          <div className="field" key={k}>
            <label htmlFor={`pw-${k}`}>{label}</label>
            <input id={`pw-${k}`} type="password" className={`input ${errors[k] ? 'invalid' : ''}`} value={f[k]} onChange={set(k)}
              autoComplete={k === 'current' ? 'current-password' : 'new-password'} required />
            {errors[k] && <div className="err">{errors[k]}</div>}
          </div>
        ))}
        <div className="sheet-foot flush">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <KeyRound size={16} />} Update password</button>
        </div>
      </form>
    </Modal>
  );
}
