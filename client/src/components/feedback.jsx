import { CircleAlert, CircleCheck, Info, Trash2, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Spinner } from './ui.jsx';

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = (id) => setToasts((t) => t.filter((x) => x.id !== id));
  const push = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, message, type }]);
    setTimeout(() => dismiss(id), 4000);
  }, []);
  const Icon = { success: CircleCheck, error: CircleAlert, info: Info };
  const color = { success: 'var(--green)', error: 'var(--red)', info: 'var(--brand)' };

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {toasts.map((t) => {
          const I = Icon[t.type];
          return (
            <div key={t.id} className={`toast ${t.type}`} role="status">
              <I size={20} color={color[t.type]} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{t.message}</span>
              <button className="icon-btn sm" onClick={() => dismiss(t.id)} aria-label="Close"><X size={14} /></button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------------------
// Modal (centered on desktop, bottom sheet on phones)
// ---------------------------------------------------------------------------
export function Modal({ open = true, onClose, title, icon, children, footer, width = 480, busy = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && !busy && onClose?.();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, busy, onClose]);
  if (!open) return null;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose?.()}>
      <div className="sheet" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          {icon}
          <h3>{title}</h3>
          <button className="icon-btn sm" onClick={onClose} disabled={busy} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Confirmation dialog for destructive actions. */
export function ConfirmDialog({ title, message, confirmLabel = 'Delete', onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } };
  return (
    <Modal title={title} onClose={onCancel} busy={busy} width={420}
      icon={<span className="stat-icon tone-red sm"><Trash2 size={18} /></span>}
      footer={<>
        <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn btn-danger" onClick={run} disabled={busy}>{busy ? <Spinner /> : <Trash2 size={16} />} {confirmLabel}</button>
      </>}>
      <p style={{ margin: 0, color: 'var(--text-2)' }}>{message}</p>
    </Modal>
  );
}

export function ConfirmDelete({ student, onCancel, onConfirm }) {
  if (!student) return null;
  return (
    <ConfirmDialog
      title="Delete student?"
      message={<><b>{student.first_name} {student.last_name}</b> ({student.roll_no}) and all their marks will be permanently removed. This cannot be undone.</>}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
