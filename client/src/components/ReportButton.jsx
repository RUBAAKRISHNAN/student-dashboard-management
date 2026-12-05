import { FileDown } from 'lucide-react';
import { useState } from 'react';
import ReportDialog from './ReportDialog.jsx';

/** Button that opens the report options dialog (format, filters, preview / download). */
export default function ReportButton({ student, params, label = 'Report', className = 'btn btn-success', size = 16, title }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} title={title || label || 'Download report'} aria-label={label || title || 'Download report'}>
        <FileDown size={size} />
        {label && <span>{label}</span>}
      </button>
      {open && <ReportDialog student={student} initialFilters={params} onClose={() => setOpen(false)} />}
    </>
  );
}
