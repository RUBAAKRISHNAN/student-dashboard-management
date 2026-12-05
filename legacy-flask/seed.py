"""Seed the database with realistic sample students.

Run directly:  python seed.py          (adds samples only if table is empty)
               python seed.py --reset  (wipes the table and re-seeds)
"""
import random
import sys
from datetime import date, timedelta

from models import DEPARTMENTS, Student, db

FIRST_M = ["Arjun", "Rahul", "Karthik", "Vikram", "Aditya", "Rohan", "Siddharth", "Pranav",
           "Harish", "Naveen", "Suresh", "Manoj", "Ashwin", "Gokul", "Dinesh", "Varun",
           "Ajay", "Kiran", "Surya", "Balaji"]
FIRST_F = ["Priya", "Ananya", "Divya", "Kavya", "Sneha", "Meera", "Lakshmi", "Pooja",
           "Nandhini", "Deepika", "Swathi", "Harini", "Keerthana", "Aishwarya", "Ishita",
           "Revathi", "Sowmya", "Janani", "Rubaa", "Shruthi"]
LAST = ["Sharma", "Kumar", "Reddy", "Iyer", "Nair", "Patel", "Krishnan", "Rao", "Menon",
        "Gupta", "Subramanian", "Pillai", "Verma", "Raman", "Natarajan", "Joshi",
        "Srinivasan", "Bose", "Das", "Chandran"]
CITIES = [("Chennai", "Tamil Nadu"), ("Coimbatore", "Tamil Nadu"), ("Bengaluru", "Karnataka"),
          ("Hyderabad", "Telangana"), ("Kochi", "Kerala"), ("Madurai", "Tamil Nadu"),
          ("Pune", "Maharashtra"), ("Mysuru", "Karnataka"), ("Trichy", "Tamil Nadu")]
STREETS = ["MG Road", "Anna Nagar", "Gandhi Street", "Lake View Road", "Nehru Avenue",
           "Park Street", "Temple Road", "Main Bazaar", "Station Road", "College Road"]
DEPT_CODES = {"Computer Science": "CS", "Information Technology": "IT",
              "Electronics & Communication": "EC", "Electrical & Electronics": "EE",
              "Mechanical": "ME", "Civil": "CE"}


def make_students(n=60, seed=42):
    rnd = random.Random(seed)
    today = date(2026, 12, 1)
    out, used_emails, counters = [], set(), {}
    for _ in range(n):
        gender = rnd.choice(["Male", "Female"]) if rnd.random() > 0.03 else "Other"
        first = rnd.choice(FIRST_F if gender == "Female" else FIRST_M)
        last = rnd.choice(LAST)
        dept = rnd.choices(DEPARTMENTS, weights=[28, 20, 16, 12, 14, 10])[0]
        year = rnd.choice([1, 2, 3, 4])
        batch = today.year - year + (1 if today.month < 7 else 0)
        status = rnd.choices(["Active", "On Leave", "Dropped"], weights=[90, 6, 4])[0]
        if year == 4 and rnd.random() < 0.2:
            status = "Graduated"
        code = DEPT_CODES[dept]
        counters[(code, batch)] = counters.get((code, batch), 0) + 1
        roll = f"{str(batch)[2:]}{code}{counters[(code, batch)]:03d}"

        base = f"{first}.{last}".lower()
        email = f"{base}@college.edu"
        i = 1
        while email in used_emails:
            i += 1
            email = f"{base}{i}@college.edu"
        used_emails.add(email)

        dob = date(batch - 18, 1, 1) + timedelta(days=rnd.randint(0, 600))
        enrol = date(batch, 7, 1) + timedelta(days=rnd.randint(0, 40))
        cgpa = round(min(10, max(4.5, rnd.gauss(7.6, 1.0))), 2)
        attendance = round(min(100, max(55, rnd.gauss(84, 8))), 1)
        city, state = rnd.choice(CITIES)
        out.append(Student(
            roll_no=roll, first_name=first, last_name=last, email=email,
            phone=f"+91 {rnd.randint(70000, 99999)} {rnd.randint(10000, 99999)}",
            gender=gender, dob=dob, department=dept, year=year,
            enrollment_date=enrol, cgpa=cgpa, attendance=attendance, status=status,
            address=f"{rnd.randint(1, 250)}, {rnd.choice(STREETS)}, {city}, {state}",
        ))
    return out


def seed_students(reset=False):
    if reset:
        Student.query.delete()
        db.session.commit()
    if Student.query.count() == 0:
        db.session.add_all(make_students())
        db.session.commit()
        return True
    return False


if __name__ == "__main__":
    import os
    os.environ["AUTO_SEED"] = "0"
    from app import app
    with app.app_context():
        added = seed_students(reset="--reset" in sys.argv)
        print("Seeded sample students." if added else "Table not empty, nothing added (use --reset).")
        print("Total students:", Student.query.count())
