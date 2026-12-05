import { BarChart3, Eye, EyeOff, FileText, GraduationCap, LogIn, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Spinner } from '../components/ui.jsx';

const ROLE_LABEL = { admin: 'Admin', teacher: 'Teacher', student: 'Student' };

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hints, setHints] = useState([]);

  useEffect(() => { api.hints().then(setHints).catch(() => {}); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try { await login(username.trim(), password); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="login">
      <section className="login-art">
        <div className="brand-link" style={{ color: '#fff' }}>
          <div className="brand-logo"><GraduationCap size={22} color="#fff" /></div>
          <div><b>EduTrack</b><small>Student Management</small></div>
        </div>
        <div className="login-pitch">
          <h1>Every student record, in one place.</h1>
          <p>Manage students, marks and attendance, and export polished PDF and Excel reports straight from your database.</p>
          <ul>
            <li><BarChart3 size={18} /> Live dashboard & analytics</li>
            <li><FileText size={18} /> PDF report cards & mark sheets</li>
            <li><Upload size={18} /> Excel import & export</li>
            <li><ShieldCheck size={18} /> Role-based access</li>
          </ul>
        </div>
        <small style={{ color: '#a5b4fc' }}>© {new Date().getFullYear()} EduTrack</small>
      </section>

      <section className="login-form-wrap">
        <form className="login-card" onSubmit={submit}>
          <div className="login-mobile-brand">
            <div className="brand-logo"><GraduationCap size={22} color="#fff" /></div>
            <b>EduTrack</b>
          </div>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to continue to your dashboard.</p>

          {error && <div className="alert tone-red" role="alert">{error}</div>}

          <div className="field">
            <label htmlFor="username">Username</label>
            <input id="username" className="input" value={username} onChange={(e) => setUsername(e.target.value)}
              autoComplete="username" autoCapitalize="none" autoFocus required placeholder="admin, teacher or roll number" />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="input-icon-right">
              <input id="password" className="input" type={show ? 'text' : 'password'} value={password}
                onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? <Spinner /> : <LogIn size={18} />} Sign in
          </button>

          {hints.length > 0 && (
            <div className="demo-box">
              <div className="demo-title">Demo accounts <span className="muted">(tap to fill)</span></div>
              <div className="demo-list">
                {hints.map((h) => (
                  <button type="button" key={h.username} className="demo-item" onClick={() => { setUsername(h.username); setPassword(h.password); }}>
                    <b>{ROLE_LABEL[h.role]}</b>
                    <span>{h.username} / {h.password}</span>
                  </button>
                ))}
              </div>
              <small className="muted">These disappear once the default passwords are changed.</small>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
