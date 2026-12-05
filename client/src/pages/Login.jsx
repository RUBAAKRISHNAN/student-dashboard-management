import { ArrowLeft, BarChart3, Eye, EyeOff, FileText, GraduationCap, LogIn, ShieldCheck, Upload, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Spinner } from '../components/ui.jsx';

const ROLE_LABEL = { admin: 'Admin', teacher: 'Teacher', student: 'Student' };

export default function Login() {
  const { login } = useAuth();
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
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
        {mode === 'signup' ? <SignUp onBack={() => setMode('signin')} /> : (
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

          <div className="login-switch">
            <span className="muted">Student without an account?</span>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => setMode('signup')}>
              <UserPlus size={17} /> Create student account
            </button>
          </div>
        </form>
        )}
      </section>
    </div>
  );
}

/** Student sign-up: claims an existing student record using roll number, email and date of birth. */
function SignUp({ onBack }) {
  const { register } = useAuth();
  const [f, setF] = useState({ roll_no: '', email: '', dob: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (f.password !== f.confirm) { setErrors({ confirm: 'Passwords do not match.' }); return; }
    setErrors({});
    setBusy(true);
    try {
      await register({ roll_no: f.roll_no.trim(), email: f.email.trim(), dob: f.dob, password: f.password });
    } catch (err) {
      setErrors(err.errors || {});
      if (!err.errors) setError(err.message);
    } finally { setBusy(false); }
  };

  const field = (k, label, props = {}) => (
    <div className="field">
      <label htmlFor={`su-${k}`}>{label}</label>
      <input id={`su-${k}`} className={`input ${errors[k] ? 'invalid' : ''}`} value={f[k]} onChange={set(k)} required {...props} />
      {errors[k] && <div className="err">{errors[k]}</div>}
    </div>
  );

  return (
    <form className="login-card" onSubmit={submit}>
      <div className="login-mobile-brand">
        <div className="brand-logo"><GraduationCap size={22} color="#fff" /></div>
        <b>EduTrack</b>
      </div>
      <button type="button" className="link-back" onClick={onBack}><ArrowLeft size={16} /> Back to sign in</button>
      <h2>Create student account</h2>
      <p className="muted">Use the details the college has on record. Your roll number will be your username.</p>

      {error && <div className="alert tone-red" role="alert">{error}</div>}

      {field('roll_no', 'Roll number', { autoCapitalize: 'characters', autoComplete: 'username', placeholder: 'e.g. 23CS001', autoFocus: true })}
      {field('email', 'College email', { type: 'email', autoComplete: 'email', placeholder: 'name@college.edu' })}
      {field('dob', 'Date of birth', { type: 'date', required: false })}
      <div className="field">
        <label htmlFor="su-password">Password (min 6 characters)</label>
        <div className="input-icon-right">
          <input id="su-password" className={`input ${errors.password ? 'invalid' : ''}`} type={show ? 'text' : 'password'}
            value={f.password} onChange={set('password')} autoComplete="new-password" minLength={6} required />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        {errors.password && <div className="err">{errors.password}</div>}
      </div>
      {field('confirm', 'Confirm password', { type: show ? 'text' : 'password', autoComplete: 'new-password' })}

      <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
        {busy ? <Spinner /> : <UserPlus size={18} />} Create account
      </button>
      <small className="muted center">Teachers and admins: ask the administrator for an account.</small>
    </form>
  );
}
