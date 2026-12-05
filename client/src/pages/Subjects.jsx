import { BookOpen, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ConfirmDialog, Modal, useToast } from '../components/feedback.jsx';
import { Empty, ErrorState, Loading, Spinner } from '../components/ui.jsx';
import { useAsync } from '../hooks.js';

export default function Subjects() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const meta = useAsync(() => api.meta(), []);
  const [dept, setDept] = useState('Computer Science');
  const [sem, setSem] = useState('');
  const list = useAsync(() => api.subjects({ department: dept, semester: sem }), [dept, sem]);
  const [editing, setEditing] = useState(null); // {} for new, subject for edit
  const [deleting, setDeleting] = useState(null);

  if (meta.error) return <ErrorState error={meta.error} onRetry={meta.reload} />;
  if (meta.loading) return <Loading />;

  const bySem = new Map();
  for (const s of list.data || []) {
    if (!bySem.has(s.semester)) bySem.set(s.semester, []);
    bySem.get(s.semester).push(s);
  }

  const remove = async () => {
    try {
      await api.deleteSubject(deleting.id);
      toast(`${deleting.code} deleted.`, 'success');
      setDeleting(null);
      list.reload();
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Subjects</h1>
          <p>Curriculum per department and semester. Credits are used to calculate SGPA and CGPA.</p>
        </div>
        {isAdmin && <div className="actions"><button className="btn btn-primary" onClick={() => setEditing({ department: dept, semester: sem || 1, credits: 3 })}><Plus size={16} /> Add subject</button></div>}
      </div>

      <div className="card toolbar-card">
        <select className="select grow" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
          {meta.data.departments.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className="select" value={sem} onChange={(e) => setSem(e.target.value)} aria-label="Semester">
          <option value="">All semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Semester {n}</option>)}
        </select>
      </div>

      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : !list.data.length ? (
        <div className="card"><Empty title="No subjects" text="Add the first subject for this department." /></div>
      ) : (
        <div className="subject-grid">
          {[...bySem.entries()].map(([n, subs]) => (
            <div className="card" key={n}>
              <div className="card-head">
                <h3>Semester {n}</h3>
                <span>{subs.reduce((a, s) => a + s.credits, 0)} credits</span>
              </div>
              <ul className="subject-list">
                {subs.map((s) => (
                  <li key={s.id}>
                    <span className="stat-icon tone-brand sm"><BookOpen size={16} /></span>
                    <div className="min0 grow">
                      <b className="truncate">{s.name}</b>
                      <small className="muted">{s.code} · {s.credits} credits · {s.marks_count} mark{s.marks_count === 1 ? '' : 's'}</small>
                    </div>
                    {isAdmin && (
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><Pencil size={15} /></button>
                        <button className="icon-btn danger" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}><Trash2 size={15} /></button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {editing && <SubjectForm subject={editing} departments={meta.data.departments} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && (
        <ConfirmDialog title="Delete subject?" onCancel={() => setDeleting(null)} onConfirm={remove}
          message={<><b>{deleting.code} – {deleting.name}</b> will be removed{deleting.marks_count ? <>, together with <b>{deleting.marks_count}</b> student mark{deleting.marks_count > 1 ? 's' : ''}. CGPAs will be recalculated</> : ''}.</>} />
      )}
    </>
  );
}

function SubjectForm({ subject, departments, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !subject.id;
  const [f, setF] = useState({ code: subject.code || '', name: subject.name || '', department: subject.department, semester: String(subject.semester || 1), credits: String(subject.credits || 3) });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (isNew) await api.createSubject(f); else await api.updateSubject(subject.id, f);
      toast(`Subject ${isNew ? 'added' : 'updated'}.`, 'success');
      onSaved();
    } catch (err) {
      setErrors(err.errors || {});
      if (!err.errors) toast(err.message, 'error');
    } finally { setBusy(false); }
  };

  const field = (k, label, input) => (
    <div className="field">
      <label htmlFor={`sf-${k}`}>{label}</label>
      {input}
      {errors[k] && <div className="err">{errors[k]}</div>}
    </div>
  );

  return (
    <Modal title={isNew ? 'Add subject' : 'Edit subject'} onClose={onClose} busy={busy} width={520}
      icon={<span className="stat-icon tone-brand sm"><BookOpen size={18} /></span>}>
      <form onSubmit={submit} className="stack">
        <div className="form-grid two">
          {field('code', 'Code', <input id="sf-code" className={`input ${errors.code ? 'invalid' : ''}`} value={f.code} onChange={set('code')} placeholder="e.g. CS301" required />)}
          {field('credits', 'Credits', <select id="sf-credits" className="select" value={f.credits} onChange={set('credits')}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select>)}
        </div>
        {field('name', 'Subject name', <input id="sf-name" className={`input ${errors.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} required />)}
        <div className="form-grid two">
          {field('department', 'Department', <select id="sf-department" className="select" value={f.department} onChange={set('department')}>{departments.map((d) => <option key={d}>{d}</option>)}</select>)}
          {field('semester', 'Semester', <select id="sf-semester" className="select" value={f.semester} onChange={set('semester')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Semester {n}</option>)}</select>)}
        </div>
        <div className="sheet-foot flush">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Save size={16} />} Save</button>
        </div>
      </form>
    </Modal>
  );
}
