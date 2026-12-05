from datetime import datetime

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

DEPARTMENTS = [
    "Computer Science",
    "Information Technology",
    "Electronics & Communication",
    "Electrical & Electronics",
    "Mechanical",
    "Civil",
]
STATUSES = ["Active", "Graduated", "On Leave", "Dropped"]
GENDERS = ["Male", "Female", "Other"]


class Student(db.Model):
    __tablename__ = "students"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    roll_no = db.Column(db.String(20), unique=True, nullable=False, index=True)
    first_name = db.Column(db.String(60), nullable=False)
    last_name = db.Column(db.String(60), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    phone = db.Column(db.String(20))
    gender = db.Column(db.String(10), nullable=False)
    dob = db.Column(db.Date)
    department = db.Column(db.String(60), nullable=False, index=True)
    year = db.Column(db.Integer, nullable=False)
    enrollment_date = db.Column(db.Date)
    cgpa = db.Column(db.Numeric(4, 2), default=0)
    attendance = db.Column(db.Numeric(5, 2), default=0)
    status = db.Column(db.String(20), nullable=False, default="Active", index=True)
    address = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}"

    @property
    def initials(self):
        return (self.first_name[:1] + self.last_name[:1]).upper()

    @property
    def age(self):
        if not self.dob:
            return None
        today = datetime.today().date()
        return today.year - self.dob.year - ((today.month, today.day) < (self.dob.month, self.dob.day))

    def to_dict(self):
        return {
            "id": self.id,
            "roll_no": self.roll_no,
            "name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "gender": self.gender,
            "dob": self.dob.isoformat() if self.dob else None,
            "department": self.department,
            "year": self.year,
            "enrollment_date": self.enrollment_date.isoformat() if self.enrollment_date else None,
            "cgpa": float(self.cgpa or 0),
            "attendance": float(self.attendance or 0),
            "status": self.status,
            "address": self.address,
        }

    def to_form(self):
        d = self.to_dict()
        d.update(first_name=self.first_name, last_name=self.last_name,
                 year=str(self.year), cgpa=f"{float(self.cgpa or 0):.2f}",
                 attendance=f"{float(self.attendance or 0):.1f}")
        return {k: ("" if v is None else v) for k, v in d.items()}
