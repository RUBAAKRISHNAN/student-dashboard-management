import { Check, Eye, FileDown, FileSpreadsheet, FileText, Users } from 'lucide-react';
import { useState } from 'react';
import { api, downloadFile, previewPdf } from '../api.js';
import { useAsync } from '../hooks.js';
import { Modal, useToast } from './feedback.jsx';
import { Spinner } from './ui.jsx';

const FORMATS = {
  pdf: { icon: FileText, tone: 'red', title: 'PDF report', text: 'Formatted report, ready to print or share.' },
  xlsx: { icon: FileSpreadsheet, tone: 'green', title: 'Excel (.xlsx)', text: 'Students, summary and marks sheets to edit or analyse.' },
};

/**
 * Asks what to export before downloading.
 *  - list mode:    choose filters, format (PDF / Excel), then preview or download
 *  - student mode: one student's report card (PDF), preview or download
 */
export default function ReportDialog({ student, initialFilters = {}, onClose }) {
  const toast = useToast();
  const isStudent = Boolean(student);
  const [format, setFormat] = useState('pdf');
  const [f, setF] = useState({
    department: initialFilters.department || '', year: initialFilters.year || '',
    status: initialFilters.status || '', gender: initialFilters.gender || '',
  });
  const search = initialFilters.search || '';
  const [busy, setBusy] = useState(false);

  const meta = useAsync(() => (isStudent ? Promise.resolve(null) : api.meta()), []);
  const count = useAsync(() => (isStudent ? Promise.resolve(null) : api.stats({ ...f, search })), [JSON.stringify(f), search]);

  const path = isStudent ? `/students/${student.id}/report` : format === 'pdf' ? '/report' : '/export';
  const params = isStudent ? {} : { ...f, search };
  const total = count.data?.total;

  const download = async () => {
    setBusy(true);
    try {
      const name = await downloadFile(path, params);
      toast(`Downloaded ${name}`, 'success');
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Modal
      title={isStudent ? 'Student report card' : 'Download report'}
      icon={<span className="stat-icon tone-brand sm"><FileDown size={18} /></span>}
      onClose={onClose}
      busy={busy}
      width={560}
      footer={<>
        {format === 'pdf' && (
          <button className="btn btn-ghost" onClick={() => previewPdf(path, params)} disabled={busy || total === 0}>
            <Eye size={16} /> Preview
          </button>
        )}
        <button className="btn btn-primary" onClick={download} disabled={busy || total === 0}>
          {busy ? <Spinner /> : <FileDown size={16} />}
          {busy ? 'Preparing…' : `Download ${format === 'pdf' ? 'PDF' : 'Excel'}`}
        </button>
      </>}
    >
      {isStudent ? (
        <div className="report-summary">
          <FileText size={20} />
          <div>
            <b>{student.name}</b> · {student.roll_no}
            <div className="muted">Profile, attendance, CGPA and semester-wise mark sheet (PDF).</div>
          </div>
        </div>
      ) : (
        <>
          <div className="label-row">Which students?</div>
          <div className="filter-grid">
            <select className="select" value={f.department} onChange={set('department')} aria-label="Department">
              <option value="">All departments</option>{meta.data?.departments.map((d) => <option key={d}>{d}</option>)}
            </select>
            <select className="select" value={f.year} onChange={set('year')} aria-label="Year">
              <option value="">All years</option>{meta.data?.years.map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>
            <select className="select" value={f.status} onChange={set('status')} aria-label="Status">
              <option value="">All statuses</option>{meta.data?.statuses.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="select" value={f.gender} onChange={set('gender')} aria-label="Gender">
              <option value="">All genders</option>{meta.data?.genders.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
          <div className={`report-summary ${total === 0 ? 'warn' : ''}`}>
            <Users size={18} />
            <span>
              {count.loading ? 'Counting…' : total === 0 ? 'No students match these filters.' : <><b>{total}</b> student{total === 1 ? '' : 's'} will be included{search ? <> (search: “{search}”)</> : ''}.</>}
            </span>
          </div>

          <div className="label-row">Format</div>
          <div className="format-grid">
            {Object.entries(FORMATS).map(([key, fm]) => (
              <button key={key} type="button" className={`format-card ${format === key ? 'on' : ''}`} onClick={() => setFormat(key)} aria-pressed={format === key}>
                <span className={`stat-icon tone-${fm.tone} sm`}><fm.icon size={18} /></span>
                <span className="format-text"><b>{fm.title}</b><small>{fm.text}</small></span>
                {format === key && <span className="format-check"><Check size={14} /></span>}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
