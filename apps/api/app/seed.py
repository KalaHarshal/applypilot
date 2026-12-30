from datetime import date, timedelta

from sqlalchemy.dialects.postgresql import insert

from app.db import Application, Revision, Session
from app.profile import Profile
from app.tracker import Capture, store


def seed():
    person = Profile(
        name="Maya Rao",
        first_name="Maya",
        last_name="Rao",
        city="Pune",
        portfolio="https://example.org/portfolio",
        projects=[
            {
                "name": "Campus Planner",
                "contribution": "I built a React schedule editor and tested the Python API with Pytest.",
            },
            {
                "name": "Book Exchange",
                "contribution": "I designed PostgreSQL tables for a student book exchange.",
            },
        ],
        email="maya@example.org",
        location="Pune, India",
        role="Full Stack Developer",
        work_mode="Hybrid",
        skills=["React", "TypeScript", "Python", "PostgreSQL", "Git"],
        education="B.Tech · Computer Science",
    )
    with Session.begin() as db:
        db.execute(
            insert(Revision)
            .values(version=1, profile=person.model_dump())
            .on_conflict_do_nothing()
        )

        samples = [
            ("Tandem", "Software Engineer Intern", "Bengaluru", "Saved", None),
            ("Grove", "React Developer", "Remote · India", "Preparing", 3),
            ("Canvas Labs", "Frontend Intern", "Mumbai", "Saved", None),
            ("Orbit", "Backend Developer", "Pune", "Applied", 1),
            ("Northstar", "Full Stack Intern", "Pune · Hybrid", "Assessment", 0),
            ("Fern Studio", "Product Engineer", "Remote · India", "Interview", 2),
            ("Luma", "Web Developer", "Pune", "Offer", 5),
        ]
        for company, title, location, stage, offset in samples:
            posting = Capture(
                company=company,
                title=title,
                location=location,
                description="Fictional vacancy for the ApplyPilot demo. Work with a small product team to build and test web applications.",
            )
            result = store(db, posting, "Demo", stage)
            if not result["duplicate"] and offset is not None:
                db.get(Application, result["id"]).follow_up = date.today() + timedelta(
                    days=offset
                )


if __name__ == "__main__":
    seed()


def seed_discovery():
    from app.db import Watch
    from app.discovery import apply_scan

    with Session.begin() as db:
        if db.get(Watch, "demo"):
            return
        demo = Watch(token="demo", company="Sample vacancies")
        db.add(demo)
        db.flush()
        examples = [
            (
                "Canopy",
                "Full Stack Developer Intern",
                "Pune · Hybrid",
                "Required: React, TypeScript, PostgreSQL. Responsibilities: Build APIs using Python and FastAPI. Preferred: Docker or Kubernetes. Batch of 2027.",
            ),
            (
                "Orbit Labs",
                "Backend Engineer",
                "Bengaluru",
                "Required: Java or Python, SQL, Git. Responsibilities: Build services using Redis and Docker. Preferred: AWS. Minimum 2 years of experience.",
            ),
            (
                "Opal",
                "Web Engineering Intern",
                "Remote · India",
                "Required: React, TypeScript and Git. Preferred: Vue or Angular. Minimum CGPA 7.0.",
            ),
            (
                "River Studio",
                "Mobile Developer",
                "Mumbai",
                "Required: Flutter and Dart. Responsibilities: Build Android applications with Firebase. Preferred: Git.",
            ),
            (
                "Fieldwork",
                "Product Analyst",
                "Pune",
                "Required: SQL and Python. Preferred: Tableau, Power BI.",
            ),
            (
                "Mosaic",
                "Software Developer",
                "Hyderabad",
                "Required: React or Vue, Node.js and PostgreSQL. Preferred: Docker and Redis.",
            ),
        ]
        jobs = {
            i: (Capture(company=c, title=t, location=l, description=d), None)
            for i, (c, t, l, d) in enumerate(examples)
        }
        apply_scan(db, demo, jobs)
