import PDFDocument from 'pdfkit';

const C = {
  brand: '#4f46e5',
  brandDark: '#3730a3',
  ink: '#1e293b',
  muted: '#64748b',
  line: '#e2e8f0',
  zebra: '#f8fafc',
  head: '#eef2ff',
  green: '#059669',
  amber: '#d97706',
  red: '#dc2626',
  blue: '#2563eb',
};
const STATUS_COLOR = { Active: C.green, Graduated: C.blue, 'On Leave': C.amber, Dropped: C.red };

const fmtDate = (s) => {
  if (!s) return '-';
  const d = new Date(`${s}T00:00:00`);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const now = () => new Date().toLocaleString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function header(doc, title, subtitle) {
  const w = doc.page.width;
  doc.save();
  doc.rect(0, 0, w, 78).fill(C.brand);
  doc.rect(0, 78, w, 4).fill(C.brandDark);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(20).text(title, 40, 22, { width: w - 80 });
  doc.font('Helvetica').fontSize(10).fillColor('#c7d2fe').text(subtitle, 40, 48, { width: w - 80 });
  doc.font('Helvetica').fontSize(9).fillColor('#e0e7ff')
    .text(`Generated: ${now()}`, 40, 30, { width: w - 80, align: 'right' });
  doc.restore();
  doc.x = 40;
  doc.y = 100;
}

function footers(doc, label) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const { width, height } = doc.page;
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.moveTo(40, height - 34).lineTo(width - 40, height - 34).lineWidth(0.5).strokeColor(C.line).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(C.muted)
      .text(label, 40, height - 26, { width: 300, lineBreak: false })
      .text(`Page ${i + 1} of ${range.count}`, width - 240, height - 26, { width: 200, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
}

function sectionTitle(doc, text) {
  ensureSpace(doc, 40);
  doc.moveDown(0.6);
  const y = doc.y;
  doc.rect(40, y + 2, 4, 14).fill(C.brand);
  doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(13).text(text, 52, y, { lineBreak: false });
  doc.y = y + 24;
  doc.x = 40;
}

function ensureSpace(doc, h) {
  if (doc.y + h > doc.page.height - doc.page.margins.bottom - 10) {
    doc.addPage();
    doc.y = doc.page.margins.top;
  }
}

function kpis(doc, items) {
  const gap = 12;
  const total = doc.page.width - 80;
  const w = (total - gap * (items.length - 1)) / items.length;
  const y = doc.y;
  items.forEach(([label, value, color], i) => {
    const x = 40 + i * (w + gap);
    doc.roundedRect(x, y, w, 58, 8).fillAndStroke('#ffffff', C.line);
    doc.rect(x, y + 10, 3, 38).fill(color);
    doc.fillColor(C.muted).font('Helvetica').fontSize(8.5).text(label.toUpperCase(), x + 14, y + 12, { width: w - 20 });
    doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(18).text(String(value), x + 14, y + 27, { width: w - 20 });
  });
  doc.y = y + 72;
  doc.x = 40;
}

/**
 * Draw a table with automatic page breaks and repeated header.
 * columns: [{ label, key, width, align, render?(row) -> string, color?(row) -> hex, bold? }]
 */
function table(doc, columns, rows, { fontSize = 8.5, rowH = 18 } = {}) {
  const x0 = 40;
  const fullW = columns.reduce((s, c) => s + c.width, 0);

  const drawHead = () => {
    const y = doc.y;
    doc.rect(x0, y, fullW, rowH + 2).fill(C.head);
    let x = x0;
    doc.font('Helvetica-Bold').fontSize(fontSize).fillColor(C.brandDark);
    for (const c of columns) {
      doc.text(c.label, x + 5, y + 6, { width: c.width - 10, align: c.align || 'left', lineBreak: false });
      x += c.width;
    }
    doc.y = y + rowH + 2;
  };

  drawHead();
  rows.forEach((row, i) => {
    if (doc.y + rowH > doc.page.height - doc.page.margins.bottom - 10) {
      doc.addPage();
      doc.y = doc.page.margins.top;
      drawHead();
    }
    const y = doc.y;
    if (i % 2 === 1) doc.rect(x0, y, fullW, rowH).fill(C.zebra);
    let x = x0;
    for (const c of columns) {
      const val = c.render ? c.render(row, i) : row[c.key];
      doc.font(c.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize)
        .fillColor(c.color ? c.color(row) : C.ink)
        .text(val == null || val === '' ? '-' : String(val), x + 5, y + 5,
          { width: c.width - 10, align: c.align || 'left', lineBreak: false, ellipsis: true });
      x += c.width;
    }
    doc.moveTo(x0, y + rowH).lineTo(x0 + fullW, y + rowH).lineWidth(0.4).strokeColor(C.line).stroke();
    doc.y = y + rowH;
  });
  doc.x = x0;
  doc.moveDown(0.5);
}

function describeFilters(q) {
  const parts = [];
  if (q.department) parts.push(`Department: ${q.department}`);
  if (q.year) parts.push(`Year: ${q.year}`);
  if (q.status) parts.push(`Status: ${q.status}`);
  if (q.gender) parts.push(`Gender: ${q.gender}`);
  if (q.search) parts.push(`Search: "${q.search}"`);
  return parts.length ? parts.join('  |  ') : 'All students';
}

/** Full institution report: summary + department breakdown + students grouped by department. */
export function buildFullReport(students, stats, query = {}) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, bufferPages: true,
    info: { Title: 'Student Report', Author: 'Student Management System' } });

  header(doc, 'Student Management System  -  Student Report', `Scope: ${describeFilters(query)}`);

  sectionTitle(doc, 'Summary');
  kpis(doc, [
    ['Total Students', stats.total, C.brand],
    ['Active', stats.active, C.green],
    ['Average CGPA', stats.avg_cgpa.toFixed(2), C.blue],
    ['Avg Attendance', `${stats.avg_attendance}%`, C.amber],
    ['Attendance < 75%', stats.low_attendance, C.red],
    ['CGPA 9.0+', stats.toppers, '#7c3aed'],
  ]);

  if (stats.departments.length) {
    sectionTitle(doc, 'Department Overview');
    const totalW = doc.page.width - 80;
    table(doc, [
      { label: 'Department', key: 'name', width: totalW * 0.4, bold: true },
      { label: 'Students', key: 'count', width: totalW * 0.15, align: 'center' },
      { label: 'Share', width: totalW * 0.15, align: 'center',
        render: (d) => `${((d.count / stats.total) * 100).toFixed(1)}%` },
      { label: 'Average CGPA', width: totalW * 0.15, align: 'center', render: (d) => d.avg_cgpa.toFixed(2) },
      { label: 'Avg Attendance', width: totalW * 0.15, align: 'center', render: (d) => `${d.avg_attendance.toFixed(1)}%` },
    ], stats.departments);

    sectionTitle(doc, 'Status Breakdown');
    table(doc, [
      { label: 'Status', key: 'name', width: 200, bold: true, color: (s) => STATUS_COLOR[s.name] },
      { label: 'Students', key: 'count', width: 120, align: 'center' },
      { label: 'Share', width: 120, align: 'center',
        render: (s) => (stats.total ? `${((s.count / stats.total) * 100).toFixed(1)}%` : '0%') },
    ], stats.by_status);
  }

  // Student list, grouped by department
  const groups = new Map();
  for (const s of students) {
    if (!groups.has(s.department)) groups.set(s.department, []);
    groups.get(s.department).push(s);
  }

  const cols = [
    { label: '#', width: 28, align: 'center', render: (_, i) => i + 1 },
    { label: 'Roll No', key: 'roll_no', width: 70, bold: true },
    { label: 'Name', width: 140, render: (s) => `${s.first_name} ${s.last_name}` },
    { label: 'Gender', key: 'gender', width: 52 },
    { label: 'Year', key: 'year', width: 38, align: 'center' },
    { label: 'Email', key: 'email', width: 175 },
    { label: 'Phone', key: 'phone', width: 92 },
    { label: 'CGPA', width: 46, align: 'center', render: (s) => Number(s.cgpa).toFixed(2),
      color: (s) => (s.cgpa >= 9 ? C.green : s.cgpa < 6 ? C.red : C.ink) },
    { label: 'Attend.', width: 52, align: 'center', render: (s) => `${Number(s.attendance).toFixed(1)}%`,
      color: (s) => (s.attendance < 75 ? C.red : C.ink) },
    { label: 'Status', key: 'status', width: 68, color: (s) => STATUS_COLOR[s.status] || C.ink },
  ];

  doc.addPage();
  doc.y = doc.page.margins.top;
  sectionTitle(doc, `Student Records (${students.length})`);
  if (!students.length) {
    doc.font('Helvetica').fontSize(11).fillColor(C.muted).text('No students match the selected filters.');
  }
  for (const [dept, list] of groups) {
    ensureSpace(doc, 70);
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.brand)
      .text(`${dept}`, 40, doc.y, { continued: true })
      .font('Helvetica').fillColor(C.muted).text(`   ${list.length} student${list.length === 1 ? '' : 's'}`);
    doc.moveDown(0.3);
    table(doc, cols, list);
  }

  doc.moveDown(1);
  ensureSpace(doc, 30);
  doc.font('Helvetica-Oblique').fontSize(8).fillColor(C.muted)
    .text('Red CGPA = below 6.0  |  Green CGPA = 9.0 and above  |  Red attendance = below the 75% requirement', 40);

  footers(doc, 'Student Management System  -  Confidential');
  doc.end();
  return doc;
}

/** Single-student report card (portrait). */
export function buildStudentReport(s, results = null) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true,
    info: { Title: `Student Report - ${s.roll_no}`, Author: 'Student Management System' } });
  const name = `${s.first_name} ${s.last_name}`;
  header(doc, 'Student Profile Report', `${name}  -  ${s.roll_no}`);

  // Identity card
  const y = doc.y;
  const W = doc.page.width - 80;
  doc.roundedRect(40, y, W, 96, 10).fillAndStroke('#f8fafc', C.line);
  doc.circle(92, y + 48, 32).fill(C.brand);
  const initials = `${s.first_name[0] || ''}${s.last_name[0] || ''}`.toUpperCase();
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text(initials, 60, y + 37, { width: 64, align: 'center' });
  doc.fillColor(C.ink).fontSize(18).text(name, 140, y + 20);
  doc.font('Helvetica').fontSize(10).fillColor(C.muted)
    .text(`${s.department}  |  Year ${s.year}  |  Roll No ${s.roll_no}`, 140, y + 46);
  const st = s.status;
  doc.roundedRect(140, y + 64, 70, 18, 9).fill(STATUS_COLOR[st] || C.muted);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(9).text(st, 140, y + 69, { width: 70, align: 'center' });
  doc.y = y + 112;
  doc.x = 40;

  sectionTitle(doc, 'Academic Performance');
  kpis(doc, [
    ['CGPA', Number(s.cgpa).toFixed(2), s.cgpa >= 9 ? C.green : s.cgpa < 6 ? C.red : C.brand],
    ['Attendance', `${Number(s.attendance).toFixed(1)}%`, s.attendance < 75 ? C.red : C.green],
    ['Year of Study', s.year, C.blue],
    ...(results?.has_marks ? [
      ['Credits', results.credits_earned, '#7c3aed'],
      ['Arrears', results.arrears, results.arrears ? C.red : C.green],
    ] : []),
  ]);

  // Progress bars
  const bar = (label, value, max, color) => {
    const by = doc.y;
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(label, 40, by);
    doc.roundedRect(160, by + 1, W - 120, 9, 4.5).fill('#e2e8f0');
    doc.roundedRect(160, by + 1, Math.max(9, ((W - 120) * value) / max), 9, 4.5).fill(color);
    doc.y = by + 20;
  };
  bar('CGPA (out of 10)', Number(s.cgpa), 10, C.brand);
  bar('Attendance (out of 100%)', Number(s.attendance), 100, s.attendance < 75 ? C.red : C.green);
  if (s.attendance < 75) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.red)
      .text('Attendance is below the 75% minimum requirement.', 40, doc.y + 2);
    doc.moveDown(0.5);
  }

  sectionTitle(doc, 'Personal & Contact Details');
  const rows = [
    ['Full Name', name], ['Roll Number', s.roll_no], ['Email', s.email], ['Phone', s.phone],
    ['Gender', s.gender], ['Date of Birth', fmtDate(s.dob)], ['Department', s.department],
    ['Year', `Year ${s.year}`], ['Enrollment Date', fmtDate(s.enrollment_date)], ['Status', s.status],
    ['Address', s.address],
  ].map(([k, v]) => ({ k, v }));
  table(doc, [
    { label: 'Field', key: 'k', width: 160, bold: true },
    { label: 'Value', key: 'v', width: W - 160, color: (r) => (r.k === 'Status' ? STATUS_COLOR[r.v] : C.ink) },
  ], rows, { fontSize: 10, rowH: 22 });

  if (results?.has_marks) {
    doc.addPage();
    doc.y = doc.page.margins.top;
    sectionTitle(doc, 'Semester-wise Results');
    doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
      .text('Internal out of 40, external out of 60. Grades: O >= 90, A+ >= 80, A >= 70, B+ >= 60, B >= 50, C >= 45, RA = re-appear (arrear).', 40);
    doc.moveDown(0.6);
    for (const sem of results.semesters) {
      ensureSpace(doc, 80);
      doc.font('Helvetica-Bold').fontSize(11).fillColor(C.brand)
        .text(`Semester ${sem.semester}`, 40, doc.y, { continued: true })
        .font('Helvetica').fillColor(C.muted)
        .text(`    SGPA ${sem.sgpa.toFixed(2)}   |   Credits ${sem.earned}/${sem.credits}${sem.arrears ? `   |   Arrears ${sem.arrears}` : ''}`);
      doc.moveDown(0.3);
      table(doc, [
        { label: 'Code', key: 'code', width: 60, bold: true },
        { label: 'Subject', key: 'name', width: W - 340 },
        { label: 'Credits', key: 'credits', width: 50, align: 'center' },
        { label: 'Internal', width: 60, align: 'center', render: (m) => Number(m.internal).toFixed(0) },
        { label: 'External', width: 60, align: 'center', render: (m) => Number(m.external).toFixed(0) },
        { label: 'Total', width: 50, align: 'center', bold: true, render: (m) => Number(m.total).toFixed(0) },
        { label: 'Grade', key: 'grade', width: 60, align: 'center', bold: true,
          color: (m) => (m.passed ? (m.gp >= 9 ? C.green : C.ink) : C.red) },
      ], sem.subjects, { fontSize: 9, rowH: 19 });
    }
    ensureSpace(doc, 40);
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(12).fillColor(C.ink)
      .text(`CGPA: ${results.cgpa != null ? results.cgpa.toFixed(2) : '-'}     Credits earned: ${results.credits_earned}     Arrears: ${results.arrears}`, 40);
  }

  footers(doc, `Student Management System  -  ${s.roll_no}`);
  doc.end();
  return doc;
}
