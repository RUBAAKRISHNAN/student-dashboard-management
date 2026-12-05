async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth:expired'));
    const err = new Error(body.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.errors = body.errors;
    throw err;
  }
  return body;
}

export const qs = (params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  const s = new URLSearchParams(clean).toString();
  return s ? `?${s}` : '';
};

const json = (method, data) => ({ method, body: JSON.stringify(data) });

export const api = {
  // auth
  me: () => request('/auth/me'),
  hints: () => request('/auth/hints'),
  login: (username, password) => request('/auth/login', json('POST', { username, password })),
  register: (data) => request('/auth/register', json('POST', data)),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (current, next) => request('/auth/password', json('POST', { current, next })),
  // data
  meta: () => request('/meta'),
  stats: (filters) => request(`/stats${qs(filters)}`),
  students: (filters) => request(`/students${qs(filters)}`),
  student: (id) => request(`/students/${id}`),
  create: (data) => request('/students', json('POST', data)),
  update: (id, data) => request(`/students/${id}`, json('PUT', data)),
  remove: (id) => request(`/students/${id}`, { method: 'DELETE' }),
  results: (id) => request(`/students/${id}/results`),
  saveMarks: (id, marks) => request(`/students/${id}/marks`, json('PUT', { marks })),
  subjects: (filters) => request(`/subjects${qs(filters)}`),
  createSubject: (data) => request('/subjects', json('POST', data)),
  updateSubject: (id, data) => request(`/subjects/${id}`, json('PUT', data)),
  deleteSubject: (id) => request(`/subjects/${id}`, { method: 'DELETE' }),
  users: () => request('/users'),
  createUser: (data) => request('/users', json('POST', data)),
  resetPassword: (id, password) => request(`/users/${id}/password`, json('PUT', { password })),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),
  importFile: (file, update) => request(`/import${update ? '?update=1' : ''}`, {
    method: 'POST', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' },
  }),
};

/** Fetch a file (PDF / Excel) from the API and save it with the server's filename. */
export async function downloadFile(path, params) {
  const res = await fetch(`/api${path}${qs(params)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Could not generate the file.');
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const name = cd.match(/filename="?([^"]+)"?/)?.[1] || 'download';
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return name;
}

/** Open a PDF in a new browser tab (the browser's own PDF viewer: zoom, print, save). */
export function previewPdf(path, params) {
  window.open(`/api${path}${qs({ ...params, disposition: 'inline' })}`, '_blank', 'noopener');
}
