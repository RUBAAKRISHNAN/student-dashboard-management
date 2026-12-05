"""PDF report generation with ReportLab."""
from datetime import datetime
from io import BytesIO

from reportlab.graphics.charts.barcharts import HorizontalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import (CondPageBreak, KeepTogether, Paragraph, SimpleDocTemplate,
                                Spacer, Table, TableStyle)

ORG_NAME = "Student Management System"
PRIMARY = colors.HexColor("#4F46E5")
PRIMARY_DARK = colors.HexColor("#3730A3")
INK = colors.HexColor("#0F172A")
MUTED = colors.HexColor("#64748B")
LINE = colors.HexColor("#E2E8F0")
ZEBRA = colors.HexColor("#F8FAFC")
STATUS_COLORS = {
    "Active": colors.HexColor("#059669"),
    "Graduated": colors.HexColor("#2563EB"),
    "On Leave": colors.HexColor("#D97706"),
    "Dropped": colors.HexColor("#DC2626"),
}
PAGE = landscape(A4)


class NumberedCanvas(rl_canvas.Canvas):
    """Canvas that draws header/footer with 'Page X of Y'."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
        self.generated = datetime.now().strftime("%d %b %Y, %I:%M %p")

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(total)
            super().showPage()
        super().save()

    def _draw_chrome(self, total):
        w, h = PAGE
        # header band
        self.setFillColor(PRIMARY)
        self.rect(0, h - 22 * mm, w, 22 * mm, stroke=0, fill=1)
        self.setFillColor(colors.white)
        self.setFont("Helvetica-Bold", 15)
        self.drawString(15 * mm, h - 13 * mm, ORG_NAME)
        self.setFont("Helvetica", 9)
        self.drawString(15 * mm, h - 18 * mm, "Student Records Report")
        self.drawRightString(w - 15 * mm, h - 13 * mm, f"Generated: {self.generated}")
        self.drawRightString(w - 15 * mm, h - 18 * mm, "Source: MySQL · students table")
        # footer
        self.setStrokeColor(LINE)
        self.line(15 * mm, 12 * mm, w - 15 * mm, 12 * mm)
        self.setFillColor(MUTED)
        self.setFont("Helvetica", 8)
        self.drawString(15 * mm, 7 * mm, "Confidential · For internal use only")
        self.drawRightString(w - 15 * mm, 7 * mm, f"Page {self._pageNumber} of {total}")


def _styles():
    ss = getSampleStyleSheet()
    return {
        "h1": ParagraphStyle("h1", parent=ss["Heading1"], fontName="Helvetica-Bold",
                             fontSize=18, textColor=INK, spaceAfter=2),
        "h2": ParagraphStyle("h2", parent=ss["Heading2"], fontName="Helvetica-Bold",
                             fontSize=12.5, textColor=INK, spaceBefore=10, spaceAfter=6),
        "muted": ParagraphStyle("muted", parent=ss["Normal"], fontSize=9, textColor=MUTED),
        "cell": ParagraphStyle("cell", parent=ss["Normal"], fontSize=7.6, leading=9.5,
                               textColor=INK, alignment=TA_LEFT),
        "kpi_v": ParagraphStyle("kpi_v", fontName="Helvetica-Bold", fontSize=20,
                                textColor=PRIMARY_DARK, leading=24),
        "kpi_l": ParagraphStyle("kpi_l", fontName="Helvetica", fontSize=8.5,
                                textColor=MUTED, leading=11),
    }


def _kpi_row(stats, st):
    items = [
        (str(stats["total"]), "Total Students"),
        (str(stats["active"]), "Active Students"),
        (f'{stats["avg_cgpa"]:.2f}', "Average CGPA"),
        (f'{stats["avg_attendance"]:.1f}%', "Average Attendance"),
        (str(stats["low_attendance"]), "Below 75% Attendance"),
    ]
    cells = [[Paragraph(v, st["kpi_v"]), Paragraph(l, st["kpi_l"])] for v, l in items]
    t = Table([cells], colWidths=[(PAGE[0] - 30 * mm) / 5] * 5)
    t.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE),
        ("BACKGROUND", (0, 0), (-1, -1), ZEBRA),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
    ]))
    return t


def _dept_table(students, st):
    rows = {}
    for s in students:
        r = rows.setdefault(s.department, {"n": 0, "active": 0, "cgpa": 0.0, "att": 0.0})
        r["n"] += 1
        r["active"] += s.status == "Active"
        r["cgpa"] += float(s.cgpa or 0)
        r["att"] += float(s.attendance or 0)
    data = [["Department", "Students", "Active", "Avg CGPA", "Avg Attendance"]]
    for dept in sorted(rows, key=lambda d: -rows[d]["n"]):
        r = rows[dept]
        data.append([dept, r["n"], r["active"], f'{r["cgpa"] / r["n"]:.2f}',
                     f'{r["att"] / r["n"]:.1f}%'])
    t = Table(data, colWidths=[62 * mm, 22 * mm, 20 * mm, 24 * mm, 30 * mm], repeatRows=1)
    t.setStyle(_grid_style(len(data), align_from=1))
    return t, rows


def _dept_chart(rows):
    names = sorted(rows, key=lambda d: rows[d]["n"])
    d = Drawing(105 * mm, 62 * mm)
    d.add(String(0, 62 * mm - 10, "Students by Department", fontName="Helvetica-Bold",
                 fontSize=9.5, fillColor=INK))
    bc = HorizontalBarChart()
    bc.x, bc.y = 52 * mm, 4 * mm
    bc.width, bc.height = 48 * mm, 50 * mm
    bc.data = [[rows[n]["n"] for n in names]]
    bc.categoryAxis.categoryNames = names
    bc.categoryAxis.labels.fontSize = 7
    bc.categoryAxis.labels.fillColor = MUTED
    bc.categoryAxis.strokeColor = LINE
    bc.valueAxis.valueMin = 0
    bc.valueAxis.labels.fontSize = 7
    bc.valueAxis.labels.fillColor = MUTED
    bc.valueAxis.strokeColor = LINE
    bc.valueAxis.visibleGrid = True
    bc.valueAxis.gridStrokeColor = LINE
    bc.bars[0].fillColor = PRIMARY
    bc.bars[0].strokeColor = None
    bc.barLabelFormat = "%d"
    bc.barLabels.fontSize = 7
    bc.barLabels.nudge = 7
    d.add(bc)
    return d


def _grid_style(nrows, align_from=None):
    cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), PRIMARY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8),
        ("FONTSIZE", (0, 1), (-1, -1), 8),
        ("TEXTCOLOR", (0, 1), (-1, -1), INK),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    for i in range(1, nrows):
        if i % 2 == 0:
            cmds.append(("BACKGROUND", (0, i), (-1, i), ZEBRA))
    if align_from is not None:
        cmds.append(("ALIGN", (align_from, 0), (-1, -1), "CENTER"))
    return TableStyle(cmds)


def _students_table(students, st):
    header = ["#", "Roll No", "Name", "Email", "Phone", "Gender", "Department",
              "Year", "DOB", "Enrolled", "CGPA", "Attend.", "Status"]
    data = [header]
    status_cmds = []
    for i, s in enumerate(students, start=1):
        data.append([
            i, s.roll_no, Paragraph(s.full_name, st["cell"]), Paragraph(s.email, st["cell"]),
            s.phone or "-", s.gender, Paragraph(s.department, st["cell"]), s.year,
            s.dob.strftime("%d-%m-%Y") if s.dob else "-",
            s.enrollment_date.strftime("%d-%m-%Y") if s.enrollment_date else "-",
            f"{float(s.cgpa or 0):.2f}", f"{float(s.attendance or 0):.1f}%", s.status,
        ])
        status_cmds.append(("TEXTCOLOR", (12, i), (12, i), STATUS_COLORS.get(s.status, INK)))
        status_cmds.append(("FONTNAME", (12, i), (12, i), "Helvetica-Bold"))
        if float(s.attendance or 0) < 75:
            status_cmds.append(("TEXTCOLOR", (11, i), (11, i), STATUS_COLORS["Dropped"]))
    widths = [8, 17, 30, 50, 26, 13, 34, 9, 18, 18, 11, 14, 17]
    t = Table(data, colWidths=[w * mm for w in widths], repeatRows=1)
    style = _grid_style(len(data))
    for c in status_cmds:
        style.add(*c)
    style.add("FONTSIZE", (0, 1), (-1, -1), 7.6)
    style.add("ALIGN", (7, 0), (7, -1), "CENTER")
    style.add("ALIGN", (10, 0), (11, -1), "RIGHT")
    t.setStyle(style)
    return t


def build_report(students, stats):
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=PAGE, leftMargin=15 * mm, rightMargin=15 * mm,
        topMargin=28 * mm, bottomMargin=18 * mm,
        title="Student Records Report", author=ORG_NAME,
    )
    st = _styles()
    story = [
        Paragraph("Student Records Report", st["h1"]),
        Paragraph(f"Complete export of all {len(students)} student records stored in the database.",
                  st["muted"]),
        Spacer(1, 8),
        _kpi_row(stats, st),
        Spacer(1, 6),
    ]

    if students:
        dept_tbl, rows = _dept_table(students, st)
        status_tbl_data = [["Status", "Students"]] + [[k, v] for k, v in stats["by_status"].items()]
        status_tbl = Table(status_tbl_data, colWidths=[30 * mm, 20 * mm])
        status_tbl.setStyle(_grid_style(len(status_tbl_data), align_from=1))
        left = [Paragraph("Department Summary", st["h2"]), dept_tbl,
                Paragraph("Status Summary", st["h2"]), status_tbl]
        overview = Table([[left, _dept_chart(rows)]],
                         colWidths=[165 * mm, PAGE[0] - 30 * mm - 165 * mm])
        overview.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (1, 0), (1, 0), 16),
        ]))
        story.append(KeepTogether(overview))
        story.append(CondPageBreak(70 * mm))
        story.append(Paragraph("All Student Records", st["h2"]))
        story.append(_students_table(students, st))
    else:
        story.append(Paragraph("No student records found.", st["muted"]))

    doc.build(story, canvasmaker=NumberedCanvas)
    buf.seek(0)
    return buf
