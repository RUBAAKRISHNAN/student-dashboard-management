import { CalendarX, FileStack, GraduationCap, SlidersHorizontal, Trophy, UserRoundCheck } from 'lucide-react';
import ReportButton from '../components/ReportButton.jsx';

const QUICK = [
  { icon: FileStack, tone: 'brand', title: 'Complete report', text: 'Every student with summary statistics, department overview and status breakdown.', params: {} },
  { icon: UserRoundCheck, tone: 'green', title: 'Active students', text: 'Only students who are currently enrolled and attending classes.', params: { status: 'Active' } },
  { icon: Trophy, tone: 'violet', title: 'Final year', text: 'All Year 4 students — useful for placement and graduation planning.', params: { year: '4' } },
  { icon: CalendarX, tone: 'red', title: 'On leave', text: 'Students currently on leave of absence.', params: { status: 'On Leave' } },
  { icon: GraduationCap, tone: 'blue', title: 'Graduated', text: 'Alumni records of students who have completed the programme.', params: { status: 'Graduated' } },
  { icon: SlidersHorizontal, tone: 'amber', title: 'Custom report', text: 'Pick any department, year, status and gender combination.', params: {}, primary: true },
];

export default function Reports() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p>Generated live from the MySQL database. Each report lets you choose PDF or Excel, then preview or download.</p>
        </div>
      </div>
      <div className="report-grid">
        {QUICK.map((q) => (
          <div key={q.title} className="card report-card">
            <div className={`stat-icon tone-${q.tone}`}><q.icon size={22} /></div>
            <h3>{q.title}</h3>
            <p>{q.text}</p>
            <ReportButton params={q.params} label={q.primary ? 'Build report' : 'Get report'} className={`btn ${q.primary ? 'btn-primary' : 'btn-ghost'} btn-block`} />
          </div>
        ))}
      </div>
      <div className="card tip-card">
        <b>Tip:</b> On the <b>Students</b> page, the Report button uses your current search and filters. Each student also has
        their own report card with a semester-wise mark sheet.
      </div>
    </>
  );
}
