"""Student Management Dashboard - Flask + MySQL + PDF reports."""
import os
from datetime import date, datetime

from dotenv import load_dotenv
from flask import (Flask, flash, jsonify, redirect, render_template, request,
                   send_file, url_for)
from sqlalchemy import create_engine, func, text
from sqlalchemy.engine import make_url

from models import DEPARTMENTS, GENDERS, STATUSES, Student, db

load_dotenv()


def create_app():
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "change-me-in-production")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv(
        "DATABASE_URL",
        "mysql+pymysql://root:password@localhost:3306/student_db",
    )
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"pool_pre_ping": True}
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    ensure_database(app.config["SQLALCHEMY_DATABASE_URI"])
    db.init_app(app)

    with app.app_context():
        db.create_all()
        if os.getenv("AUTO_SEED", "1") == "1" and Student.query.count() == 0:
            from seed import seed_students
            seed_students()

    register_routes(app)
    return app


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def ensure_database(uri):
    """Create the MySQL database if it doesn't exist yet."""
    url = make_url(uri)
    if not url.drivername.startswith("mysql") or not url.database:
        return
    server = create_engine(url.set(database=""))
    with server.connect() as conn:
        conn.execute(text(
            f"CREATE DATABASE IF NOT EXISTS `{url.database}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"))
    server.dispose()


def get_stats():
    total = Student.query.count()
    active = Student.query.filter_by(status="Active").count()
    avg_cgpa = db.session.query(func.avg(Student.cgpa)).scalar() or 0
    avg_att = db.session.query(func.avg(Student.attendance)).scalar() or 0

    by_dept = dict(
        db.session.query(Student.department, func.count(Student.id))
        .group_by(Student.department).all()
    )
    by_status = dict(
        db.session.query(Student.status, func.count(Student.id))
        .group_by(Student.status).all()
    )
    by_year = dict(
        db.session.query(Student.year, func.count(Student.id))
        .group_by(Student.year).all()
    )
    dept_cgpa = {
        d: round(float(c or 0), 2)
        for d, c in db.session.query(Student.department, func.avg(Student.cgpa))
        .group_by(Student.department).all()
    }
    cgpa_bands = {"< 6.0": 0, "6.0 - 6.9": 0, "7.0 - 7.9": 0, "8.0 - 8.9": 0, "9.0+": 0}
    for (c,) in db.session.query(Student.cgpa).all():
        c = float(c or 0)
        if c < 6:
            cgpa_bands["< 6.0"] += 1
        elif c < 7:
            cgpa_bands["6.0 - 6.9"] += 1
        elif c < 8:
            cgpa_bands["7.0 - 7.9"] += 1
        elif c < 9:
            cgpa_bands["8.0 - 8.9"] += 1
        else:
            cgpa_bands["9.0+"] += 1
    low_attendance = Student.query.filter(Student.attendance < 75).count()

    return {
        "total": total,
        "active": active,
        "avg_cgpa": round(float(avg_cgpa), 2),
        "avg_attendance": round(float(avg_att), 1),
        "low_attendance": low_attendance,
        "by_dept": {d: by_dept.get(d, 0) for d in DEPARTMENTS if by_dept.get(d)},
        "by_status": {s: by_status.get(s, 0) for s in STATUSES},
        "by_year": {y: by_year.get(y, 0) for y in sorted(by_year)},
        "dept_cgpa": dept_cgpa,
        "cgpa_bands": cgpa_bands,
    }


def parse_form(form, student=None):
    """Validate form data. Returns (data, errors)."""
    errors = {}
    data = {k: (form.get(k) or "").strip() for k in (
        "roll_no", "first_name", "last_name", "email", "phone", "gender",
        "dob", "department", "year", "enrollment_date", "cgpa",
        "attendance", "status", "address")}

    for field in ("roll_no", "first_name", "last_name", "email", "gender",
                  "department", "year", "status"):
        if not data[field]:
            errors[field] = "This field is required."

    if data["email"] and ("@" not in data["email"] or "." not in data["email"].split("@")[-1]):
        errors["email"] = "Enter a valid email address."
    if data["phone"] and not data["phone"].replace("+", "").replace(" ", "").replace("-", "").isdigit():
        errors["phone"] = "Phone may contain digits, spaces, + and - only."
    if data["gender"] and data["gender"] not in GENDERS:
        errors["gender"] = "Choose a valid gender."
    if data["department"] and data["department"] not in DEPARTMENTS:
        errors["department"] = "Choose a valid department."
    if data["status"] and data["status"] not in STATUSES:
        errors["status"] = "Choose a valid status."

    try:
        data["year"] = int(data["year"]) if data["year"] else None
        if data["year"] is not None and not 1 <= data["year"] <= 4:
            raise ValueError
    except ValueError:
        errors["year"] = "Year must be between 1 and 4."

    for field, lo, hi, label in (("cgpa", 0, 10, "CGPA"), ("attendance", 0, 100, "Attendance")):
        try:
            data[field] = float(data[field]) if data[field] else 0.0
            if not lo <= data[field] <= hi:
                raise ValueError
        except ValueError:
            errors[field] = f"{label} must be between {lo} and {hi}."

    for field in ("dob", "enrollment_date"):
        try:
            data[field] = datetime.strptime(data[field], "%Y-%m-%d").date() if data[field] else None
        except ValueError:
            errors[field] = "Enter a valid date."
    if data.get("dob") and isinstance(data["dob"], date) and data["dob"] >= date.today():
        errors["dob"] = "Date of birth must be in the past."

    # uniqueness
    if data["roll_no"] and "roll_no" not in errors:
        q = Student.query.filter(Student.roll_no == data["roll_no"])
        if student:
            q = q.filter(Student.id != student.id)
        if q.first():
            errors["roll_no"] = "This roll number already exists."
    if data["email"] and "email" not in errors:
        q = Student.query.filter(Student.email == data["email"])
        if student:
            q = q.filter(Student.id != student.id)
        if q.first():
            errors["email"] = "This email is already registered."

    return data, errors


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
def register_routes(app):
    ctx = {"departments": DEPARTMENTS, "statuses": STATUSES, "genders": GENDERS}

    @app.route("/")
    def dashboard():
        students = Student.query.order_by(Student.roll_no).all()
        return render_template("dashboard.html", students=students,
                               stats=get_stats(), **ctx)

    @app.route("/students/new", methods=["GET", "POST"])
    def add_student():
        if request.method == "POST":
            data, errors = parse_form(request.form)
            if not errors:
                s = Student(**data)
                db.session.add(s)
                db.session.commit()
                flash(f"Student {s.full_name} added successfully.", "success")
                return redirect(url_for("view_student", student_id=s.id))
            flash("Please fix the highlighted fields.", "danger")
            return render_template("form.html", form=request.form, errors=errors,
                                   mode="add", **ctx), 400
        return render_template("form.html", form={}, errors={}, mode="add", **ctx)

    @app.route("/students/<int:student_id>")
    def view_student(student_id):
        s = db.get_or_404(Student, student_id)
        return render_template("student.html", s=s)

    @app.route("/students/<int:student_id>/edit", methods=["GET", "POST"])
    def edit_student(student_id):
        s = db.get_or_404(Student, student_id)
        if request.method == "POST":
            data, errors = parse_form(request.form, student=s)
            if not errors:
                for k, v in data.items():
                    setattr(s, k, v)
                db.session.commit()
                flash(f"Student {s.full_name} updated.", "success")
                return redirect(url_for("view_student", student_id=s.id))
            flash("Please fix the highlighted fields.", "danger")
            return render_template("form.html", form=request.form, errors=errors,
                                   mode="edit", s=s, **ctx), 400
        return render_template("form.html", form=s.to_form(), errors={},
                               mode="edit", s=s, **ctx)

    @app.route("/students/<int:student_id>/delete", methods=["POST"])
    def delete_student(student_id):
        s = db.get_or_404(Student, student_id)
        name = s.full_name
        db.session.delete(s)
        db.session.commit()
        flash(f"Student {name} deleted.", "info")
        return redirect(url_for("dashboard"))

    @app.route("/report")
    def report():
        from report import build_report
        students = Student.query.order_by(Student.department, Student.roll_no).all()
        pdf = build_report(students, get_stats())
        filename = f"student_report_{datetime.now():%Y%m%d_%H%M}.pdf"
        return send_file(pdf, mimetype="application/pdf", as_attachment=True,
                         download_name=filename)

    @app.route("/api/students")
    def api_students():
        return jsonify([s.to_dict() for s in Student.query.order_by(Student.roll_no)])

    @app.errorhandler(404)
    def not_found(_):
        return render_template("404.html"), 404


app = create_app()

if __name__ == "__main__":
    app.run(debug=os.getenv("FLASK_DEBUG", "1") == "1",
            host="127.0.0.1", port=int(os.getenv("PORT", 5000)))
