import { Pipeline } from "./Pipeline";
import { Today } from "./Today";
import {
  Activity,
  ArrowUpRight,
  ChevronRight,
  GraduationCap,
  MapPin,
  BriefcaseBusiness,
  CalendarDays,
  UserRound,
} from "lucide-react";
import { FollowUps } from "./tracker/Board";
import { Landscape } from "./Landscape";
import { progress, blank, type Snapshot } from "./profile";
export function Overview({
  current,
  mode,
  open,
  ok,
  go,
  initials,
  guide,
}: {
  open: (id: number) => void;
  mode?: string;
  current: Snapshot | null | undefined;
  ok: boolean;
  go: (index: number) => void;
  initials: string;
  guide: React.ReactNode;
}) {
  const p = current?.profile ?? blank;
  const { missing, total, done } = progress(p);
  const now = new Date();
  const greeting =
    now.getHours() < 12
      ? "morning"
      : now.getHours() < 18
        ? "afternoon"
        : "evening";
  return (
    <>
      <section className="banner">
        <Landscape />
        <div className="intro">
          <div className="eyebrow">
            <CalendarDays />
            {now.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </div>
          <h1>
            {current ? (
              <>
                Good {greeting}, <em>{p.name.split(/\s+/)[0]}.</em>
              </>
            ) : (
              "Welcome to ApplyPilot"
            )}
          </h1>
          <p>
            {p.role
              ? "Your next role · " + p.role
              : "Set your target role and build your career profile."}
          </p>
          <div className="heroActions">
            <button className="primary" onClick={() => go(5)}>
              Find jobs <ArrowUpRight />
            </button>
            <button className="editLink" onClick={() => go(1)}>
              {current ? "Edit profile" : "Create profile"}
              <ArrowUpRight />
            </button>
          </div>
        </div>
      </section>
      <Pipeline />
      <Today key={mode} mode={mode ?? "offline"} go={go} open={open} />
      {guide}
      <FollowUps open={() => go(4)} />
      <div className="columns">
        <section className="card">
          <div className="row between">
            <h2>Career profile</h2>
            <button className="link" onClick={() => go(2)}>
              History <ChevronRight />
            </button>
          </div>
          <div className="identity row">
            <span className="avatar">{initials || <UserRound />}</span>
            <div>
              <h3>{p.name || "Your name"}</h3>
              {p.email || "No email added"}
            </div>
          </div>
          {(
            [
              [MapPin, p.location, "Location"],
              [GraduationCap, p.education, "Education"],
              [BriefcaseBusiness, p.work_mode, "Work preference"],
            ] as const
          ).map(([Icon, value, label]) => (
            <div className="fact" key={label}>
              <Icon />
              <span>{label}</span>
              <strong>{value || "—"}</strong>
            </div>
          ))}
          <div className="skills">
            <h4>Skills</h4>
            <div className="row tags">
              {p.skills.length
                ? p.skills.map((s) => <span key={s}>{s}</span>)
                : "Add skills in your profile"}
            </div>
          </div>
        </section>
        <div className="stack">
          <section className="card">
            <h2>Profile setup</h2>
            <div className="row setup">
              <div
                className="ring"
                style={{
                  background:
                    "conic-gradient(#167863 " +
                    (done / total) * 360 +
                    "deg,#e6eeeb 0)",
                }}
              >
                <b>{Math.round((done / total) * 100)}%</b>
              </div>
              <div>
                <h3>
                  {done} of {total} fields
                </h3>
                <p>
                  {missing.length
                    ? "Next up · " + missing[0]
                    : "All profile fields filled"}
                </p>
              </div>
            </div>
            <button className="secondary" onClick={() => go(1)}>
              {missing.length ? "Complete profile" : "Review profile"}
              <ChevronRight />
            </button>
          </section>
          <section className="card">
            <div className="row between">
              <h2>Workspace</h2>
              <Activity />
            </div>
            <p className="row">
              <i className={ok ? "green" : ""} />
              {ok ? "All systems online" : "Check system status"}
            </p>
            <button className="link" onClick={() => go(3)}>
              View system status <ChevronRight />
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
