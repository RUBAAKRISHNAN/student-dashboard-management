import {
  ArrowLeft, Award, BookOpen, Building2, Cake, Calendar, CircleAlert, ClipboardList, Hash, KeyRound, Layers, Mail,
  MapPin, Pencil, Phone, Save, Trash2, User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import ReportButton from '../components/ReportButton.jsx';
import { ConfirmDelete, Modal, useToast } from '../components/feedback.jsx';
import { Avatar, Empty, ErrorState, Loading, Spinner, StatCard, StatusBadge } from '../components/ui.jsx';
import { useAsync } from '../hooks.js';
import { age, attColor, cgpaColor, fmtDate, fullName } from '../utils.js';

function Ring({ value, max, color, label, suffix = '' }) {
  const r = 58;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / max);
  return (
    <div className="ring-item">
      <div className="ring">
        <svg viewBox="0 0 140 140">
          <circle cx="70" cy="70" r={r} fill="none" stroke="var(--border)" strokeWidth="12" />
          <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 70 70)" style={{ transition: 'stroke-dashoffset .8s ease' }} />
        </svg>
        <div className="ring-text"><b className="tnum" style={{ color }}>{value.toFixed(suffix ? 1 : 2)}{suffix}</b><small>of {max}{suffix}</small></div>
      </div>
      <div style={{ fontWeight: 600, marginTop: 6 }}>{label}</div>
    </div>
  );
}

const Detail = ({ icon: Icon, label, value, tone = 'brand', wide }) => (
  <div className={`detail ${wide ? 'wide' : ''}`}>
    <div className={`stat-icon tone-${tone} sm`}><Icon size={17} /></div>
    <div className="min0"><small>{label}</small><b>{value || '—'}</b></div>
  </div>
);

export default function StudentDetail() {
  const { id } = useParams();
  const { isAdmin, isStaff, isStudent } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [confirm, setConfirm] = useState(false);
  const { data: s, error, loading, reload } = useAsync(() => api.student(id), [id]);
  const results = useAsync(() => api.results(id), [id]);

  if (error?.status === 404) {
    return (
      <div className="card"><div className="center-state">
        <div className="stat-icon tone-amber"><CircleAlert size={28} /></div>
        <h3>Student not found</h3><p style={{ margin: 0 }}>This record may have been deleted.</p>
        {isStaff && <Link to="/students" className="btn btn-primary">Back to students</Link>}
      </div></div>
    );
  }
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !s) return <Loading />;

  const onDelete = async () => {
    try {
      await api.remove(s.id);
      toast(`${fullName(s)} was deleted.`, 'success');
      navigate('/students');
    } catch (e) { toast(e.message, 'error'); }
  };
  const a = age(s.dob);
  const r = results.data;
  const refresh = () => { reload(); results.reload(); };

  return (
    <>
      {isStaff && <Link to="/students" className="btn btn-ghost btn-sm back-link"><ArrowLeft size={15} /> All students</Link>}

      <div className="card profile-card">
        <div className="profile-cover" />
        <div className="profile-head">
          <Avatar student={s} size="lg" />
          <div className="profile-id">
            <div className="profile-name"><h2>{fullName(s)}</h2><StatusBadge status={s.status} /></div>
            <div className="meta">
              <span><Hash size={14} /> {s.roll_no}</span>
              <span><Building2 size={14} /> {s.department}</span>
              <span><BookOpen size={14} /> Year {s.year}</span>
            </div>
          </div>
          <div className="actions">
            <ReportButton student={{ id: s.id, roll_no: s.roll_no, name: fullName(s) }} label={isStudent ? 'My report card' : 'Report card'} />
            {isAdmin && <Link to={`/students/${s.id}/edit`} className="btn btn-primary"><Pencil size={16} /> Edit</Link>}
            {isAdmin && <button className="btn btn-danger-ghost" onClick={() => setConfirm(true)} aria-label="Delete student"><Trash2 size={16} /><span className="hide-xs">Delete</span></button>}
          </div>
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'overview'} className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}><User size={16} /> Overview</button>
          <button role="tab" aria-selected={tab === 'results'} className={tab === 'results' ? 'on' : ''} onClick={() => setTab('results')}>
            <ClipboardList size={16} /> Results {r?.arrears > 0 && <span className="mini-badge tone-red">{r.arrears}</span>}
          </button>
        </div>
      </div>

      {tab === 'overview' ? (
        <div className="grid-2">
          <div className="card">
            <div className="card-head"><h3>Personal & Contact Details</h3></div>
            <div className="card-body detail-grid">
              <Detail icon={Mail} label="Email" value={<a href={`mailto:${s.email}`} className="link">{s.email}</a>} />
              <Detail icon={Phone} label="Phone" value={s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="link">{s.phone}</a>} tone="green" />
              <Detail icon={User} label="Gender" value={s.gender} tone="violet" />
              <Detail icon={Cake} label="Date of Birth" value={s.dob ? `${fmtDate(s.dob)}${a != null ? ` (${a} yrs)` : ''}` : null} tone="amber" />
              <Detail icon={Calendar} label="Enrolled On" value={fmtDate(s.enrollment_date)} tone="blue" />
              <Detail icon={Building2} label="Department" value={s.department} />
              <Detail icon={MapPin} label="Address" value={s.address} tone="red" wide />
              {isAdmin && <Detail icon={KeyRound} label="Login" value={s.login_username ? `@${s.login_username}` : 'No login yet (create one in Users)'} tone="violet" wide />}
            </div>
          </div>
          <div className="card">
            <div className="card-head"><h3>Academic Performance</h3></div>
            <div className="card-body">
              <div className="ring-wrap">
                <Ring value={s.cgpa} max={10} color={cgpaColor(s.cgpa)} label="CGPA" />
                <Ring value={s.attendance} max={100} color={attColor(s.attendance)} label="Attendance" suffix="%" />
              </div>
              {s.attendance < 75 && <div className="alert tone-red" style={{ marginTop: 14 }}><CircleAlert size={18} /> Attendance is below the 75% minimum requirement.</div>}
              {r?.arrears > 0 && <div className="alert tone-amber" style={{ marginTop: 10 }}><CircleAlert size={18} /> {r.arrears} subject{r.arrears > 1 ? 's' : ''} to re-appear (arrear).</div>}
              {s.cgpa >= 9 && <div className="alert tone-green" style={{ marginTop: 10 }}><Award size={18} /> Outstanding performer — CGPA of 9.0 or above.</div>}
              {r?.has_marks && <p className="muted" style={{ fontSize: 12, margin: '14px 0 0' }}>CGPA is calculated automatically from {r.credits_earned} earned credits.</p>}
            </div>
          </div>
        </div>
      ) : (
        <Results student={s} results={results} canEdit={isStaff} onSaved={refresh} />
      )}
      {confirm && <ConfirmDelete student={s} onCancel={() => setConfirm(false)} onConfirm={onDelete} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Results tab
// ---------------------------------------------------------------------------
function Results({ student, results, canEdit, onSaved }) {
  const [editSem, setEditSem] = useState(null);
  if (results.error) return <ErrorState error={results.error} onRetry={results.reload} />;
  if (results.loading && !results.data) return <Loading />;
  const r = results.data;
  const nextSem = Math.min(8, (r.semesters.at(-1)?.semester || 0) + 1);

  return (
    <>
      <div className="stats-grid">
        <StatCard icon={Award} label="CGPA" value={r.cgpa != null ? r.cgpa.toFixed(2) : '—'} tone="violet" />
        <StatCard icon={Layers} label="Credits earned" value={r.credits_earned} tone="blue" />
        <StatCard icon={BookOpen} label="Semesters" value={r.semesters.length} tone="green" />
        <StatCard icon={CircleAlert} label="Arrears" value={r.arrears} tone={r.arrears ? 'red' : 'green'} />
      </div>

      {canEdit && (
        <div className="card toolbar-card">
          <div className="min0">
            <b>Enter or update marks</b>
            <div className="muted" style={{ fontSize: 13 }}>Internal out of 40 + external out of 60. CGPA updates automatically.</div>
          </div>
          <div className="actions">
            <select className="select" value="" onChange={(e) => e.target.value && setEditSem(Number(e.target.value))} aria-label="Choose semester to edit">
              <option value="">Choose semester…</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Semester {n}</option>)}
            </select>
            <button className="btn btn-primary" onClick={() => setEditSem(nextSem)}><Pencil size={16} /> Semester {nextSem}</button>
          </div>
        </div>
      )}

      {r.semesters.length === 0 ? (
        <div className="card"><Empty title="No marks yet" text={canEdit ? 'Choose a semester above to enter marks.' : 'Marks will appear here once they are published.'} /></div>
      ) : r.semesters.map((sem) => (
        <div className="card sem-card" key={sem.semester}>
          <div className="card-head">
            <h3>Semester {sem.semester}</h3>
            <div className="sem-meta">
              <span className="pill tone-brand">SGPA {sem.sgpa.toFixed(2)}</span>
              <span className="muted">{sem.earned}/{sem.credits} credits</span>
              {sem.arrears > 0 && <span className="pill tone-red">{sem.arrears} arrear{sem.arrears > 1 ? 's' : ''}</span>}
              {canEdit && <button className="icon-btn" onClick={() => setEditSem(sem.semester)} aria-label={`Edit semester ${sem.semester}`} title="Edit marks"><Pencil size={15} /></button>}
            </div>
          </div>
          <div className="card-body flush">
            <div className="table-wrap">
              <table className="marks-table">
                <thead><tr><th>Subject</th><th className="c">Credits</th><th className="c">Int.</th><th className="c">Ext.</th><th className="c">Total</th><th className="c">Grade</th></tr></thead>
                <tbody>
                  {sem.subjects.map((m) => (
                    <tr key={m.subject_id} className="static">
                      <td><b className="code">{m.code}</b> {m.name}</td>
                      <td className="c tnum">{m.credits}</td>
                      <td className="c tnum">{Number(m.internal).toFixed(0)}</td>
                      <td className="c tnum">{Number(m.external).toFixed(0)}</td>
                      <td className="c tnum"><b>{Number(m.total).toFixed(0)}</b></td>
                      <td className="c"><span className={`grade g-${m.grade.replace('+', 'p')}`}>{m.grade}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ))}
      {editSem && <MarksEditor student={student} semester={editSem} results={r} onClose={() => setEditSem(null)} onSaved={() => { setEditSem(null); onSaved(); }} />}
    </>
  );
}

function MarksEditor({ student, semester, results, onClose, onSaved }) {
  const toast = useToast();
  const subjects = useAsync(() => api.subjects({ department: student.department, semester }), [semester]);
  const [vals, setVals] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const existing = Object.fromEntries((results.semesters.find((s) => s.semester === semester)?.subjects || [])
      .map((m) => [m.subject_id, { internal: String(Number(m.internal)), external: String(Number(m.external)) }]));
    setVals(existing);
  }, [semester, results]);

  const set = (sid, k, v) => { setVals((x) => ({ ...x, [sid]: { ...x[sid], [k]: v } })); setErrors((e) => ({ ...e, [sid]: undefined })); };
  const total = (v) => (v && (v.internal !== '' || v.external !== '') ? Number(v.internal || 0) + Number(v.external || 0) : null);
  const grade = (t) => (t == null ? '' : t >= 90 ? 'O' : t >= 80 ? 'A+' : t >= 70 ? 'A' : t >= 60 ? 'B+' : t >= 50 ? 'B' : t >= 45 ? 'C' : 'RA');

  const save = async () => {
    const list = subjects.data.map((sub) => ({ subject_id: sub.id, internal: vals[sub.id]?.internal ?? '', external: vals[sub.id]?.external ?? '' }));
    setBusy(true);
    try {
      await api.saveMarks(student.id, list);
      toast(`Semester ${semester} marks saved.`, 'success');
      onSaved();
    } catch (e) {
      if (e.errors) setErrors(e.errors);
      toast(e.errors ? 'Please fix the highlighted marks.' : e.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <Modal title={`Semester ${semester} marks`} onClose={onClose} busy={busy} width={680}
      icon={<span className="stat-icon tone-violet sm"><ClipboardList size={18} /></span>}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy || !subjects.data?.length}>{busy ? <Spinner /> : <Save size={16} />} Save marks</button>
      </>}>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>
        {fullName(student)} · {student.department}. Leave both boxes empty to remove a mark.
      </p>
      {subjects.loading ? <Loading /> : !subjects.data?.length ? (
        <Empty title="No subjects for this semester" text="Add subjects for this department and semester on the Subjects page." />
      ) : (
        <div className="marks-edit">
          <div className="marks-edit-head"><span>Subject</span><span>Internal /40</span><span>External /60</span><span>Total</span></div>
          {subjects.data.map((sub) => {
            const v = vals[sub.id] || {};
            const t = total(v);
            const g = grade(t);
            return (
              <div key={sub.id} className={`marks-edit-row ${errors[sub.id] ? 'bad' : ''}`}>
                <div className="min0"><b className="code">{sub.code}</b> <span>{sub.name}</span> <small className="muted">· {sub.credits} cr</small>
                  {errors[sub.id] && <div className="err">{errors[sub.id]}</div>}
                </div>
                <label className="mark-cell"><span className="mark-label">Internal /40</span><input className="input" inputMode="decimal" type="number" min="0" max="40" step="0.5" value={v.internal ?? ''} onChange={(e) => set(sub.id, 'internal', e.target.value)} aria-label={`${sub.name} internal`} placeholder="—" /></label>
                <label className="mark-cell"><span className="mark-label">External /60</span><input className="input" inputMode="decimal" type="number" min="0" max="60" step="0.5" value={v.external ?? ''} onChange={(e) => set(sub.id, 'external', e.target.value)} aria-label={`${sub.name} external`} placeholder="—" /></label>
                <div className="marks-total"><span className="mark-label">Total</span>{t == null ? <span className="muted">—</span> : <><b className="tnum">{t}</b> <span className={`grade g-${g.replace('+', 'p')}`}>{g}</span></>}</div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
