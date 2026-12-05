import { KeyRound, Plus, Save, ShieldCheck, Trash2, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ConfirmDialog, Modal, useToast } from '../components/feedback.jsx';
import { ErrorState, Loading, Spinner } from '../components/ui.jsx';
import { useAsync } from '../hooks.js';

const ROLE_TONE = { admin: 'violet', teacher: 'blue', student: 'green' };
const ROLE_TEXT = {
  admin: 'Full access: students, marks, subjects, import, users.',
  teacher: 'View all students, enter marks, download reports.',
  student: 'Sees only their own profile, results and report card.',
};

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const list = useAsync(() => api.users(), []);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [deleting, setDeleting] = useState(null);

  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Loading />;

  const remove = async () => {
    try {
      await api.deleteUser(deleting.id);
      toast(`${deleting.username} removed.`, 'success');
      setDeleting(null);
      list.reload();
    } catch (e) { toast(e.message, 'error'); setDeleting(null); }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Users</h1><p>Who can sign in, and what they can do.</p></div>
        <div className="actions"><button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Add user</button></div>
      </div>

      <div className="grid-3 roles-info">
        {Object.entries(ROLE_TEXT).map(([r, t]) => (
          <div key={r} className="card role-card">
            <span className={`stat-icon tone-${ROLE_TONE[r]} sm`}><ShieldCheck size={16} /></span>
            <div><b style={{ textTransform: 'capitalize' }}>{r}</b><div className="muted" style={{ fontSize: 13 }}>{t}</div></div>
          </div>
        ))}
      </div>

      <div className="card">
        <ul className="user-list">
          {list.data.map((u) => (
            <li key={u.id}>
              <span className={`avatar sm tone-solid-${ROLE_TONE[u.role]}`}>{u.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
              <div className="min0 grow">
                <b className="truncate">{u.name} {u.id === me.id && <span className="muted">(you)</span>}</b>
                <small className="muted truncate">@{u.username}{u.roll_no && <> · <Link className="link" to={`/students/${u.student_id}`}>{u.roll_no}</Link></>}</small>
              </div>
              <span className={`badge tone-${ROLE_TONE[u.role]}`} style={{ textTransform: 'capitalize' }}>{u.role}</span>
              <div className="row-actions">
                <button className="icon-btn" title="Reset password" aria-label={`Reset password for ${u.username}`} onClick={() => setResetting(u)}><KeyRound size={15} /></button>
                {u.id !== me.id && <button className="icon-btn danger" title="Delete" aria-label={`Delete ${u.username}`} onClick={() => setDeleting(u)}><Trash2 size={15} /></button>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {creating && <CreateUser onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} />}
      {deleting && <ConfirmDialog title="Delete user?" onCancel={() => setDeleting(null)} onConfirm={remove}
        message={<><b>@{deleting.username}</b> will no longer be able to sign in. Student records are not affected.</>} />}
    </>
  );
}

function CreateUser({ onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ role: 'teacher', username: '', name: '', roll_no: '', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };
  const isStudent = f.role === 'student';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await api.createUser(f);
      toast(`Login @${u.username} created.`, 'success');
      onSaved();
    } catch (err) {
      setErrors(err.errors || {});
      if (!err.errors) toast(err.message, 'error');
    } finally { setBusy(false); }
  };
  const field = (k, label, input, hint) => (
    <div className="field">
      <label htmlFor={`uf-${k}`}>{label}</label>
      {input}
      {errors[k] ? <div className="err">{errors[k]}</div> : hint && <small className="muted">{hint}</small>}
    </div>
  );

  return (
    <Modal title="Add user" onClose={onClose} busy={busy} width={480} icon={<span className="stat-icon tone-brand sm"><UserCog size={18} /></span>}>
      <form onSubmit={submit} className="stack">
        {field('role', 'Role', (
          <select id="uf-role" className="select" value={f.role} onChange={set('role')}>
            <option value="admin">Admin</option><option value="teacher">Teacher</option><option value="student">Student</option>
          </select>
        ), ROLE_TEXT[f.role])}
        {isStudent && field('roll_no', 'Student roll number', <input id="uf-roll_no" className={`input ${errors.roll_no ? 'invalid' : ''}`} value={f.roll_no} onChange={set('roll_no')} placeholder="e.g. 24CS001" required />, 'Username and name default to the roll number and student name.')}
        {field('username', isStudent ? 'Username (optional)' : 'Username', <input id="uf-username" className={`input ${errors.username ? 'invalid' : ''}`} value={f.username} onChange={set('username')} autoCapitalize="none" required={!isStudent} />)}
        {field('name', isStudent ? 'Display name (optional)' : 'Full name', <input id="uf-name" className={`input ${errors.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} required={!isStudent} />)}
        {field('password', 'Password (min 6 characters)', <input id="uf-password" type="password" autoComplete="new-password" className={`input ${errors.password ? 'invalid' : ''}`} value={f.password} onChange={set('password')} required />)}
        <div className="sheet-foot flush">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Save size={16} />} Create login</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPassword({ user, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.resetPassword(user.id, pw);
      toast(`Password for @${user.username} updated.`, 'success');
      onClose();
    } catch (e2) { setErr(e2.errors?.password || e2.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Reset password · @${user.username}`} onClose={onClose} busy={busy} width={420} icon={<span className="stat-icon tone-amber sm"><KeyRound size={18} /></span>}>
      <form onSubmit={submit} className="stack">
        <div className="field">
          <label htmlFor="rp">New password (min 6 characters)</label>
          <input id="rp" type="password" autoComplete="new-password" className={`input ${err ? 'invalid' : ''}`} value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} required autoFocus />
          {err && <div className="err">{err}</div>}
        </div>
        <div className="sheet-foot flush">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <KeyRound size={16} />} Set password</button>
        </div>
      </form>
    </Modal>
  );
}
