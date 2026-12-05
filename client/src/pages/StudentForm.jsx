import { ArrowLeft, GraduationCap, Save, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/feedback.jsx';
import { ErrorState, Loading, Spinner } from '../components/ui.jsx';
import { useAsync } from '../hooks.js';

const EMPTY = {
  roll_no: '', first_name: '', last_name: '', email: '', phone: '', gender: '', dob: '',
  department: '', year: '', enrollment_date: '', cgpa: '', attendance: '', status: 'Active', address: '',
};
const REQUIRED = ['roll_no', 'first_name', 'last_name', 'email', 'gender', 'department', 'year', 'status'];

function clientValidate(f) {
  const e = {};
  for (const k of REQUIRED) if (!String(f[k]).trim()) e[k] = 'This field is required.';
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Enter a valid email address.';
  if (f.phone && !/^[+\d][\d\s-]{5,18}$/.test(f.phone)) e.phone = 'Digits, spaces, + and - only.';
  if (f.cgpa !== '' && (Number(f.cgpa) < 0 || Number(f.cgpa) > 10)) e.cgpa = 'CGPA must be between 0 and 10.';
  if (f.attendance !== '' && (Number(f.attendance) < 0 || Number(f.attendance) > 100)) e.attendance = 'Attendance must be between 0 and 100.';
  if (f.dob && f.dob >= new Date().toISOString().slice(0, 10)) e.dob = 'Date of birth must be in the past.';
  return e;
}

export default function StudentForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const meta = useAsync(() => api.meta(), []);
  const existing = useAsync(() => (editing ? api.student(id) : Promise.resolve(null)), [id]);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existing.data) {
      const s = existing.data;
      setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k] ?? ''])));
    } else if (!editing) setForm(EMPTY);
    setErrors({});
  }, [existing.data, editing]);

  if (meta.error) return <ErrorState error={meta.error} onRetry={meta.reload} />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (meta.loading || existing.loading) return <Loading />;
  const { departments, statuses, genders, years } = meta.data;
  const autoCgpa = editing && existing.data?.marks_count > 0;

  const change = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = clientValidate(form);
    setErrors(errs);
    if (Object.keys(errs).length) { toast('Please fix the highlighted fields.', 'error'); return; }
    setSaving(true);
    try {
      const saved = editing ? await api.update(id, form) : await api.create(form);
      toast(`${saved.first_name} ${saved.last_name} ${editing ? 'updated' : 'added'} successfully.`, 'success');
      navigate(`/students/${saved.id}`);
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      toast(err.errors ? 'Please fix the highlighted fields.' : err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const F = ({ name, label, type = 'text', span, placeholder, options, ...rest }) => (
    <div className={`field ${span ? `span-${span}` : ''}`}>
      <label htmlFor={name}>{label}{REQUIRED.includes(name) && <span className="req"> *</span>}</label>
      {options ? (
        <select id={name} name={name} className={`select ${errors[name] ? 'invalid' : ''}`} value={form[name]} onChange={change}>
          <option value="">Select…</option>
          {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
        </select>
      ) : type === 'textarea' ? (
        <textarea id={name} name={name} rows={2} className={`input ${errors[name] ? 'invalid' : ''}`} value={form[name]} onChange={change} placeholder={placeholder} />
      ) : (
        <input id={name} name={name} type={type} className={`input ${errors[name] ? 'invalid' : ''}`} value={form[name]} onChange={change} placeholder={placeholder} {...rest} />
      )}
      {errors[name] && <div className="err">{errors[name]}</div>}
    </div>
  );

  return (
    <>
      <Link to={editing ? `/students/${id}` : '/students'} className="btn btn-ghost btn-sm" style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Back
      </Link>
      <div className="page-head">
        <div>
          <h1>{editing ? 'Edit Student' : 'Add New Student'}</h1>
          <p>{editing ? `Updating record ${existing.data?.roll_no}` : 'Fill in the details below. Fields marked * are required.'}</p>
        </div>
      </div>

      <form className="card" onSubmit={submit} noValidate>
        <div className="form-section">
          <h3><span className="stat-icon tone-brand"><User size={17} /></span> Personal Information</h3>
          <div className="form-grid">
            {F({ name: 'first_name', label: 'First name', placeholder: 'e.g. Priya' })}
            {F({ name: 'last_name', label: 'Last name', placeholder: 'e.g. Sharma' })}
            {F({ name: 'gender', label: 'Gender', options: genders })}
            {F({ name: 'email', label: 'Email', type: 'email', placeholder: 'name@college.edu', autoCapitalize: 'none' })}
            {F({ name: 'phone', label: 'Phone', type: 'tel', placeholder: '+91 98765 43210' })}
            {F({ name: 'dob', label: 'Date of birth', type: 'date' })}
            {F({ name: 'address', label: 'Address', type: 'textarea', span: 3, placeholder: 'Street, City, State' })}
          </div>
        </div>
        <div className="form-section">
          <h3><span className="stat-icon tone-violet"><GraduationCap size={17} /></span> Academic Information</h3>
          <div className="form-grid">
            {F({ name: 'roll_no', label: 'Roll number', placeholder: 'e.g. 24CS001' })}
            {F({ name: 'department', label: 'Department', options: departments })}
            {F({ name: 'year', label: 'Year of study', options: years.map((y) => ({ value: String(y), label: `Year ${y}` })) })}
            {F({ name: 'enrollment_date', label: 'Enrollment date', type: 'date' })}
            {autoCgpa
              ? F({ name: 'cgpa', label: 'CGPA (auto from marks)', type: 'number', disabled: true, title: 'Calculated from the Results tab' })
              : F({ name: 'cgpa', label: 'CGPA (0 – 10)', type: 'number', step: '0.01', min: 0, max: 10, placeholder: '8.25', inputMode: 'decimal' })}
            {F({ name: 'attendance', label: 'Attendance % (0 – 100)', type: 'number', step: '0.1', min: 0, max: 100, placeholder: '86.5', inputMode: 'decimal' })}
            {F({ name: 'status', label: 'Status', options: statuses })}
          </div>
        </div>
        <div className="form-foot sticky-foot">
          <Link to={editing ? `/students/${id}` : '/students'} className="btn btn-ghost">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <Spinner /> : <Save size={16} />} {editing ? 'Save Changes' : 'Add Student'}
          </button>
        </div>
      </form>
    </>
  );
}
