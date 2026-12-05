import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Eye, Pencil, Search, SlidersHorizontal, Trash2, Upload, UserPlus, X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import ReportButton from '../components/ReportButton.jsx';
import { ConfirmDelete, useToast } from '../components/feedback.jsx';
import { Avatar, Empty, ErrorState, Loading, Meter, StatusBadge } from '../components/ui.jsx';
import { useAsync, useDebounced } from '../hooks.js';
import { attColor, cgpaColor, fullName } from '../utils.js';

const PAGE_SIZES = [10, 25, 50];
const FILTER_KEYS = ['search', 'department', 'year', 'status', 'gender', 'sort', 'dir'];
const SORTS = [
  ['roll_no', 'Roll No'], ['first_name', 'Name'], ['department', 'Department'], ['year', 'Year'],
  ['cgpa', 'CGPA'], ['attendance', 'Attendance'], ['status', 'Status'],
];

export default function Students() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const [searchText, setSearchText] = useState(filters.search);
  const search = useDebounced(searchText, 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [toDelete, setToDelete] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const meta = useAsync(() => api.meta(), []);
  const query = { ...filters, search };
  const key = JSON.stringify(query);
  const { data: students, error, loading, reload } = useAsync(() => api.students(query), [key]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  const set = (k, v) => update({ [k]: v });
  useEffect(() => { if (search !== filters.search) set('search', search); }, [search]); // eslint-disable-line
  useEffect(() => setPage(1), [key, pageSize]);

  const sortBy = (col) => update({ sort: col, dir: filters.sort === col && filters.dir !== 'desc' ? 'desc' : 'asc' });
  const clear = () => { setSearchText(''); setParams({}, { replace: true }); };
  const activeFilters = ['department', 'year', 'status', 'gender'].filter((k) => filters[k]);
  const anyActive = activeFilters.length > 0 || searchText;

  const pages = Math.max(1, Math.ceil((students?.length || 0) / pageSize));
  const rows = useMemo(() => (students || []).slice((page - 1) * pageSize, page * pageSize), [students, page, pageSize]);

  const onDelete = async () => {
    try {
      await api.remove(toDelete.id);
      toast(`${fullName(toDelete)} was deleted.`, 'success');
      setToDelete(null);
      reload();
    } catch (e) { toast(e.message, 'error'); }
  };

  const Th = ({ col, children }) => (
    <th className={`sortable ${filters.sort === col ? 'sorted' : ''}`} onClick={() => sortBy(col)}>
      {children}
      <span className="sort-ind">
        {filters.sort !== col ? <ArrowUpDown size={13} /> : filters.dir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
      </span>
    </th>
  );

  const reportParams = { search, department: filters.department, year: filters.year, status: filters.status, gender: filters.gender };
  const select = (k, all, opts) => (
    <select className="select" value={filters[k]} onChange={(e) => set(k, e.target.value)} aria-label={all}>
      <option value="">{all}</option>
      {opts}
    </select>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Students</h1>
          <p>{students ? `${students.length} record${students.length === 1 ? '' : 's'}${anyActive ? ' match your filters' : ' in the database'}` : 'Loading records…'}</p>
        </div>
        <div className="actions">
          <ReportButton params={reportParams} label={anyActive ? 'Report (filtered)' : 'Report'} />
          {isAdmin && <Link to="/data" className="btn btn-ghost hide-sm"><Upload size={16} /> Import</Link>}
          {isAdmin && <Link to="/students/new" className="btn btn-primary"><UserPlus size={16} /> Add Student</Link>}
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="card">
          <div className="toolbar">
            <div className="search">
              <Search size={16} />
              <input className="input" placeholder="Search name, roll no or email…" value={searchText} onChange={(e) => setSearchText(e.target.value)} aria-label="Search students" />
              {searchText && <button className="search-clear" onClick={() => setSearchText('')} aria-label="Clear search"><X size={14} /></button>}
            </div>
            <button className={`btn btn-ghost show-sm-flex ${activeFilters.length ? 'has-dot' : ''}`} onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}>
              <SlidersHorizontal size={16} /> Filters{activeFilters.length ? ` (${activeFilters.length})` : ''}
            </button>
            <div className={`filters ${showFilters ? 'open' : ''}`}>
              {select('department', 'All departments', meta.data?.departments.map((d) => <option key={d}>{d}</option>))}
              {select('year', 'All years', meta.data?.years.map((y) => <option key={y} value={y}>Year {y}</option>))}
              {select('status', 'All statuses', meta.data?.statuses.map((s) => <option key={s}>{s}</option>))}
              {select('gender', 'All genders', meta.data?.genders.map((g) => <option key={g}>{g}</option>))}
              <select className="select show-sm" value={`${filters.sort || 'roll_no'}:${filters.dir || 'asc'}`} aria-label="Sort"
                onChange={(e) => { const [s, d] = e.target.value.split(':'); update({ sort: s, dir: d }); }}>
                {SORTS.flatMap(([k, l]) => [
                  <option key={`${k}a`} value={`${k}:asc`}>Sort: {l} ↑</option>,
                  <option key={`${k}d`} value={`${k}:desc`}>Sort: {l} ↓</option>,
                ])}
              </select>
              {anyActive && <button className="btn btn-ghost btn-sm" onClick={clear}><X size={14} /> Clear all</button>}
            </div>
          </div>

          {loading && !students ? <Loading label="Loading students…" /> : students.length === 0 ? (
            <Empty title="No students found" text={anyActive ? 'Try changing or clearing the filters.' : 'Add your first student to get started.'}
              action={anyActive ? <button className="btn btn-ghost" onClick={clear}>Clear filters</button>
                : isAdmin && <Link to="/students/new" className="btn btn-primary"><UserPlus size={16} /> Add Student</Link>} />
          ) : (
            <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
              {/* Desktop / tablet: table */}
              <div className="table-wrap hide-sm">
                <table>
                  <thead>
                    <tr>
                      <Th col="first_name">Student</Th>
                      <Th col="roll_no">Roll No</Th>
                      <Th col="department">Department</Th>
                      <Th col="year">Year</Th>
                      <Th col="cgpa">CGPA</Th>
                      <Th col="attendance">Attendance</Th>
                      <Th col="status">Status</Th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id} onClick={() => navigate(`/students/${s.id}`)}>
                        <td>
                          <div className="cell-student">
                            <Avatar student={s} />
                            <div className="min0"><b className="truncate">{fullName(s)}</b><small className="truncate">{s.email}</small></div>
                          </div>
                        </td>
                        <td className="tnum" style={{ fontWeight: 600 }}>{s.roll_no}</td>
                        <td style={{ color: 'var(--text-2)' }}>{s.department}</td>
                        <td className="tnum">{s.year}</td>
                        <td>
                          <span className="tnum" style={{ fontWeight: 700, color: cgpaColor(s.cgpa) }}>{s.cgpa.toFixed(2)}</span>
                          {s.arrears > 0 && <span className="mini-badge tone-red" title="Arrears">{s.arrears} RA</span>}
                        </td>
                        <td><Meter value={s.attendance} max={100} color={attColor(s.attendance)} label={`${s.attendance.toFixed(0)}%`} /></td>
                        <td><StatusBadge status={s.status} /></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row-actions">
                            <Link className="icon-btn" to={`/students/${s.id}`} title="View" aria-label="View"><Eye size={16} /></Link>
                            <ReportButton student={{ id: s.id, roll_no: s.roll_no, name: fullName(s) }} className="icon-btn" label="" title="Report card" />
                            {isAdmin && <Link className="icon-btn" to={`/students/${s.id}/edit`} title="Edit" aria-label="Edit"><Pencil size={16} /></Link>}
                            {isAdmin && <button className="icon-btn danger" title="Delete" aria-label="Delete" onClick={() => setToDelete(s)}><Trash2 size={16} /></button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phones: cards */}
              <ul className="m-list show-sm">
                {rows.map((s) => (
                  <li key={s.id} className="m-card">
                    <Link to={`/students/${s.id}`} className="m-card-main">
                      <Avatar student={s} />
                      <div className="min0 grow">
                        <div className="m-card-top"><b className="truncate">{fullName(s)}</b><StatusBadge status={s.status} /></div>
                        <small className="muted truncate">{s.roll_no} · {s.department} · Y{s.year}</small>
                      </div>
                    </Link>
                    <div className="m-card-stats">
                      <div><small>CGPA</small><b className="tnum" style={{ color: cgpaColor(s.cgpa) }}>{s.cgpa.toFixed(2)}</b></div>
                      <div><small>Attendance</small><b className="tnum" style={{ color: attColor(s.attendance) }}>{s.attendance.toFixed(0)}%</b></div>
                      <div><small>Arrears</small><b className="tnum" style={{ color: s.arrears ? 'var(--red)' : 'var(--text-2)' }}>{s.arrears}</b></div>
                      <div className="m-card-actions">
                        <ReportButton student={{ id: s.id, roll_no: s.roll_no, name: fullName(s) }} className="icon-btn" label="" title="Report card" />
                        {isAdmin && <Link className="icon-btn" to={`/students/${s.id}/edit`} aria-label="Edit"><Pencil size={16} /></Link>}
                        {isAdmin && <button className="icon-btn danger" aria-label="Delete" onClick={() => setToDelete(s)}><Trash2 size={16} /></button>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="pager">
                <span className="pager-info">
                  <b>{(page - 1) * pageSize + 1}</b>–<b>{Math.min(page * pageSize, students.length)}</b> of <b>{students.length}</b>
                  <select className="select select-sm" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Rows per page">
                    {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
                  </select>
                </span>
                <div className="pager-btns">
                  <button className="icon-btn" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
                  {Array.from({ length: pages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1)
                    .map((p, i, arr) => (
                      <span key={p} style={{ display: 'contents' }}>
                        {i > 0 && p - arr[i - 1] > 1 && <span className="muted">…</span>}
                        <button className={`icon-btn ${p === page ? 'cur' : ''}`} onClick={() => setPage(p)}>{p}</button>
                      </span>
                    ))}
                  <button className="icon-btn" disabled={page === pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      <ConfirmDelete student={toDelete} onCancel={() => setToDelete(null)} onConfirm={onDelete} />
    </>
  );
}
