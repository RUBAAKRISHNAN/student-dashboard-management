(() => {
  // ---------- Charts ----------
  const css = getComputedStyle(document.documentElement);
  const series = css.getPropertyValue('--series-1').trim() || '#257de0';
  const muted = css.getPropertyValue('--text-secondary').trim() || '#64748b';
  const grid = css.getPropertyValue('--grid').trim() || '#eef2f7';

  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.color = muted;

  const baseOpts = (horizontal) => ({
    indexAxis: horizontal ? 'y' : 'x',
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f172a', padding: 10, cornerRadius: 8, displayColors: false,
        callbacks: { label: (c) => `${c.parsed[horizontal ? 'x' : 'y']} students` }
      }
    },
    scales: {
      [horizontal ? 'x' : 'y']: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: grid }, border: { display: false } },
      [horizontal ? 'y' : 'x']: { grid: { display: false }, border: { color: grid } }
    }
  });

  const barStyle = { backgroundColor: series, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 28 };

  const dept = window.DASH.dept;
  new Chart(document.getElementById('deptChart'), {
    type: 'bar',
    data: { labels: dept.map((d) => d[0]), datasets: [{ data: dept.map((d) => d[1]), ...barStyle }] },
    options: baseOpts(true)
  });

  const cgpa = window.DASH.cgpa;
  new Chart(document.getElementById('cgpaChart'), {
    type: 'bar',
    data: { labels: cgpa.map((d) => d[0]), datasets: [{ data: cgpa.map((d) => d[1]), ...barStyle }] },
    options: baseOpts(false)
  });

  // ---------- Table search / filter / sort ----------
  const table = document.getElementById('studentTable');
  const tbody = table.querySelector('tbody');
  const rows = Array.from(tbody.rows);
  const search = document.getElementById('searchInput');
  const deptF = document.getElementById('deptFilter');
  const statusF = document.getElementById('statusFilter');
  const countLabel = document.getElementById('countLabel');
  const empty = document.getElementById('emptyState');

  function applyFilters() {
    const q = search.value.trim().toLowerCase();
    const d = deptF.value, s = statusF.value;
    let visible = 0;
    rows.forEach((r) => {
      const show = (!q || r.dataset.search.includes(q)) &&
                   (!d || r.dataset.dept === d) &&
                   (!s || r.dataset.status === s);
      r.style.display = show ? '' : 'none';
      if (show) visible++;
    });
    countLabel.textContent = `(${visible} of ${rows.length})`;
    empty.classList.toggle('d-none', visible !== 0);
  }
  [search, deptF, statusF].forEach((el) => el.addEventListener('input', applyFilters));

  table.querySelectorAll('th[data-sort]').forEach((th, idx) => {
    th.classList.add('sortable');
    th.addEventListener('click', () => {
      const asc = th.dataset.dir !== 'asc';
      table.querySelectorAll('th').forEach((h) => delete h.dataset.dir);
      th.dataset.dir = asc ? 'asc' : 'desc';
      const num = th.dataset.sort === 'num';
      const colIdx = Array.from(th.parentNode.children).indexOf(th);
      rows.sort((a, b) => {
        let x = a.cells[colIdx].dataset.value, y = b.cells[colIdx].dataset.value;
        if (num) { x = parseFloat(x); y = parseFloat(y); return asc ? x - y : y - x; }
        return asc ? x.localeCompare(y) : y.localeCompare(x);
      });
      rows.forEach((r) => tbody.appendChild(r));
    });
  });
})();
