import { AlertTriangle, DatabaseZap, Inbox, LoaderCircle, RefreshCw } from 'lucide-react';
import { STATUS_TONE, avatarStyle, initials } from '../utils.js';

export function StatusBadge({ status }) {
  return <span className={`badge tone-${STATUS_TONE[status] || 'brand'}`}>{status}</span>;
}

export function Avatar({ student, size }) {
  return (
    <div className={`avatar ${size || ''}`} style={avatarStyle(student.email || student.roll_no)}>
      {initials(student)}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = 'brand' }) {
  return (
    <div className="card stat">
      <div className={`stat-icon tone-${tone}`}><Icon size={22} /></div>
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value tnum">{value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

export function Meter({ value, max, color, label }) {
  return (
    <div className="meter">
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} />
      </div>
      <span className="tnum" style={{ fontWeight: 600, color, minWidth: 44, textAlign: 'right' }}>{label}</span>
    </div>
  );
}

export function Spinner({ size = 16 }) {
  return <LoaderCircle size={size} className="spin" />;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="center-state">
      <Spinner size={28} />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ title = 'Nothing here', text, action }) {
  return (
    <div className="center-state">
      <div className="stat-icon tone-brand"><Inbox size={28} /></div>
      <h3>{title}</h3>
      {text && <p style={{ margin: 0 }}>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const isServer = !error?.status || error.status >= 500;
  return (
    <div className="card">
      <div className="center-state">
        <div className="stat-icon tone-red">{isServer ? <DatabaseZap size={28} /> : <AlertTriangle size={28} />}</div>
        <h3>{isServer ? 'Cannot reach the server or database' : 'Something went wrong'}</h3>
        <p style={{ margin: 0, maxWidth: 460 }}>
          {isServer
            ? <>Make sure the API is running (<code className="inline">npm run dev</code>) and the MySQL details in <code className="inline">server/.env</code> are correct.</>
            : error.message}
        </p>
        {onRetry && <button className="btn btn-primary" onClick={onRetry}><RefreshCw size={16} /> Try again</button>}
      </div>
    </div>
  );
}
