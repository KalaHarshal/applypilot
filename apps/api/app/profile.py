from datetime import datetime
from typing import Literal

from pydantic import (
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from app.github import Evidence
from app.matching import skills
from app.validation import InputModel


class Career(InputModel):
    model_config = ConfigDict(
        str_strip_whitespace=True, extra="forbid", str_max_length=500
    )
    current_address: str = ""
    permanent_address: str = ""
    leetcode: str = ""
    university: str = ""
    college: str = ""
    degree: str = ""
    branch: str = ""
    semesters: str = ""
    backlogs: int | None = Field(default=None, ge=0, le=100)
    gaps: str = ""
    tenth: float | None = Field(default=None, ge=0, le=100)
    twelfth: float | None = Field(default=None, ge=0, le=100)
    roles: str = ""
    cities: str = ""
    relocation: Literal["Undecided", "Yes", "No"] = "Undecided"
    availability: str = ""
    notice: int | None = Field(default=None, ge=0, le=720)
    stipend: int | None = Field(default=None, ge=0, le=10_000_000)
    ctc: float | None = Field(default=None, ge=0, le=10000)
    duration: str = ""
    ppo: Literal["Flexible", "Preferred", "Required"] = "Flexible"
    certificates: str = ""


class Project(InputModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=90)
    stack: str = Field(default="", max_length=500)
    contribution: str = Field(min_length=5, max_length=700)
    repository: str = Field(default="", max_length=200)
    demo_url: str = Field(default="", max_length=300)
    status: Literal["Completed", "In progress", "Idea", "Archived"] = "Completed"
    architecture: str = Field(default="", max_length=1500)
    challenge: str = Field(default="", max_length=1500)
    metrics: str = Field(default="", max_length=1000)
    interview: str = Field(default="", max_length=2000)
    variations: str = Field(default="", max_length=3000)

    @field_validator("repository")
    @classmethod
    def repository_name(cls, value):
        from app.github import Repository

        return Repository(repo=value).repo if value else value

    @field_validator("demo_url")
    @classmethod
    def demo_link(cls, value):
        return Profile.check_link(value)

    evidence: list[Evidence] = Field(default_factory=list, max_length=6)

    @model_validator(mode="after")
    def check_evidence(self):
        seen = set()
        allowed = set(skills(self.contribution))
        for item in self.evidence:
            if not set(item.tags) <= allowed or len(set(item.tags)) != len(item.tags):
                raise ValueError(
                    "Evidence must reference distinct skills named in your contribution"
                )
            key = (item.repo.lower(), item.sha)
            if key in seen:
                raise ValueError("This commit is already linked")
            seen.add(key)
        return self


class Answers(InputModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=2000
    )
    introduction: str = ""
    highlight: str = ""
    strengths: str = ""
    internship: str = ""
    challenge: str = ""
    motivation: str = ""


class Profile(InputModel):
    answers: Answers = Field(default_factory=Answers)
    career: Career = Field(default_factory=Career)
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=80)
    first_name: str = Field(default="", max_length=80)
    last_name: str = Field(default="", max_length=80)
    phone: str = Field(default="", max_length=32)
    city: str = Field(default="", max_length=100)
    github: str = Field(default="", max_length=300)
    linkedin: str = Field(default="", max_length=300)
    projects: list[Project] = Field(default_factory=list, max_length=20)
    email: EmailStr | None = None
    location: str = Field(default="", max_length=100)
    role: str = Field(default="", max_length=100)
    work_mode: Literal["Flexible", "Remote", "Hybrid", "On-site"] = "Flexible"
    skills: list[str] = Field(default_factory=list, max_length=120)
    portfolio: str = Field(default="", max_length=300)
    schools: str = Field(default="", max_length=3000)
    employment: str = Field(default="", max_length=9000)
    certificates: str = Field(default="", max_length=3000)
    skill_groups: str = Field(default="", max_length=3000)
    education: str = Field(default="", max_length=140)
    grad_year: int | None = Field(default=None, ge=1950, le=2100)
    experience: float | None = Field(default=None, ge=0, le=80)
    cgpa: float | None = Field(default=None, ge=0, le=10)
    resume_skills: list[str] = Field(default_factory=list, max_length=120)

    @field_validator("skills", "resume_skills")
    @classmethod
    def normalize(cls, items):
        result = {}
        for skill in items:
            if not 1 <= len(skill) <= 40:
                raise ValueError("Use 1–40 characters per skill")
            result.setdefault(skill.casefold(), skill)
        return list(result.values())

    @field_validator("portfolio", "github", "linkedin")
    @classmethod
    def check_link(cls, value):
        from pydantic import HttpUrl

        if value:
            link = HttpUrl(value)
            if link.username or link.password or any(c.isspace() for c in value):
                raise ValueError("Use a public web address without credentials")
        return value


class Edit(InputModel):
    version: int = Field(ge=0)
    profile: Profile


class Snapshot(Edit):
    saved_at: datetime
