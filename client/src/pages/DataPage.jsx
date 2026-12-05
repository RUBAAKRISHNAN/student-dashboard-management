import { CircleAlert, CircleCheck, FileSpreadsheet, FileUp, Info, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadFile } from '../api.js';
import ReportButton from '../components/ReportButton.jsx';
import { useToast } from '../components/feedback.jsx';
import { Spinner } from '../components/ui.jsx';

export default function DataPage() {
  const toast = useToast();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [update, setUpdate] = useState(false);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const pick = (f) => {
    if (!f) return;
    if (!/\.(xlsx|csv)$/i.test(f.name)) { toast('Please choose an .xlsx or .csv file.', 'error'); return; }
    if (f.size > 5 * 1024 * 1024) { toast('File is too large (max 5 MB).', 'error'); return; }
    setFile(f);
    setResult(null);
  };

  const run = async () => {
    setBusy(true);
    try {
      const r = await api.importFile(file, update);
      setResult(r);
      toast(`Import finished: ${r.created} added, ${r.updated} updated, ${r.skipped} skipped.`, r.skipped ? 'info' : 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally { setBusy(false); }
  };

  const template = async () => {
    try { await downloadFile('/import/template'); } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Import / Export</h1>
          <p>Add many students at once from Excel, or export the database.</p>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head"><h3><Upload size={16} className="i-inline" /> Import students</h3></div>
          <div className="card-body stack">
            <div
              className={`dropzone ${drag ? 'drag' : ''} ${file ? 'has-file' : ''}`}
              onClick={() => input.current.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
              role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current.click()}
            >
              <input ref={input} type="file" accept=".xlsx,.csv" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
              <span className="stat-icon tone-brand"><FileUp size={24} /></span>
              {file ? (
                <><b>{file.name}</b><small className="muted">{(file.size / 1024).toFixed(1)} KB · tap to choose another</small></>
              ) : (
                <><b>Drop an Excel or CSV file here</b><small className="muted">or tap to browse · .xlsx / .csv · max 5 MB</small></>
              )}
            </div>
            <label className="check">
              <input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} />
              <span>Update students whose roll number already exists</span>
            </label>
            <div className="btn-row">
              <button className="btn btn-ghost" onClick={template}><FileSpreadsheet size={16} /> Download template</button>
              <button className="btn btn-primary" onClick={run} disabled={!file || busy}>{busy ? <Spinner /> : <Upload size={16} />} Import</button>
            </div>
            <div className="alert tone-blue"><Info size={18} />
              <span>Required columns: Roll No, First &amp; Last Name (or Name), Email, Gender, Department, Year, Status. Short forms like CSE / ECE and dates like 14/02/2006 are understood.</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3><FileSpreadsheet size={16} className="i-inline" /> Export</h3></div>
          <div className="card-body stack">
            <p className="muted" style={{ margin: 0 }}>
              Choose which students to include, then download a formatted PDF report or an Excel workbook with
              Students, Summary and Marks sheets.
            </p>
            <ReportButton label="Choose & download" className="btn btn-success btn-block" />
          </div>
        </div>
      </div>

      {result && (
        <div className="card">
          <div className="card-head"><h3>Import result</h3></div>
          <div className="card-body">
            <div className="stats-grid compact">
              <div className="mini-stat tone-green"><b>{result.created}</b><span>added</span></div>
              <div className="mini-stat tone-blue"><b>{result.updated}</b><span>updated</span></div>
              <div className={`mini-stat ${result.skipped ? 'tone-red' : 'tone-brand'}`}><b>{result.skipped}</b><span>skipped</span></div>
            </div>
            {result.errors.length === 0 ? (
              <div className="alert tone-green"><CircleCheck size={18} /> Every row was imported. <Link to="/students" className="link">View students →</Link></div>
            ) : (
              <>
                <div className="alert tone-amber" style={{ marginBottom: 12 }}><CircleAlert size={18} /> These rows were skipped. Fix them in your file and import again.</div>
                <ul className="error-list">
                  {result.errors.map((e) => (
                    <li key={e.row}>
                      <span className="pill tone-red">Row {e.row}</span>
                      <div className="min0"><b>{e.roll_no || '(no roll no)'}</b><div className="muted">{e.messages.join(' · ')}</div></div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
