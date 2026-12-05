export const STATUS_TONE = {
  Active: 'green',
  Graduated: 'blue',
  'On Leave': 'amber',
  Dropped: 'red',
};

export const CHART_COLORS = ['#4f46e5', '#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];
export const STATUS_COLORS = { Active: '#10b981', Graduated: '#3b82f6', 'On Leave': '#f59e0b', Dropped: '#ef4444' };

const AVATAR_GRADIENTS = [
  ['#6366f1', '#8b5cf6'], ['#0ea5e9', '#6366f1'], ['#10b981', '#0ea5e9'], ['#f59e0b', '#ef4444'],
  ['#ec4899', '#8b5cf6'], ['#14b8a6', '#22c55e'], ['#f97316', '#ec4899'],
];
export function avatarStyle(seed = '') {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
  return { background: `linear-gradient(135deg, ${a}, ${b})` };
}

export const fullName = (s) => `${s.first_name} ${s.last_name}`;
export const initials = (s) => `${s.first_name?.[0] || ''}${s.last_name?.[0] || ''}`.toUpperCase();

export function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function age(dob) {
  if (!dob) return null;
  const d = new Date(`${dob}T00:00:00`);
  const t = new Date();
  let a = t.getFullYear() - d.getFullYear();
  if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a--;
  return a;
}

export const cgpaColor = (c) => (c >= 9 ? 'var(--green)' : c >= 7 ? 'var(--brand)' : c >= 6 ? 'var(--amber)' : 'var(--red)');
export const attColor = (a) => (a >= 85 ? 'var(--green)' : a >= 75 ? 'var(--blue)' : 'var(--red)');
