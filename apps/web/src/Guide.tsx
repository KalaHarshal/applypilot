import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Play, Route, X } from "lucide-react";
import { api, type Snapshot } from "./profile";
import { useBoard } from "./tracker/data";
import { motion } from "motion/react";
export const route = [
  {
    page: 1,
    name: "Describe your work",
    tip: "Check your target role and add a project. Save the profile before continuing.",
  },
  {
    page: 5,
    name: "Find a role",
    tip: "Use Watchlist to follow a company. Open Skill demand, select a skill and save a matching job.",
  },
  {
    page: 4,
    name: "Review the application",
    tip: "Open a card and expand Application studio to inspect project suggestions. Drag cards to update their stage.",
  },
  {
    page: 6,
    name: "Tailor a resume",
    tip: "Select your saved role and check job fit. Save a version to download its PDF.",
  },
  {
    page: 7,
    name: "Prepare for interviews",
    tip: "Choose Practice to rehearse a timed round. Save your review in Journal, then explore Analytics.",
  },
];
export function Guide({
  demo,
  move,
  current,
}: {
  demo: boolean;
  move: (n: number) => void;
  current?: Snapshot | null;
}) {
  const jobs = useBoard();
  const count = useQuery({
    queryKey: ["setupCounts"],
    queryFn: () =>
      api<{ resumes: number; activities: number; boards: number }>(
        "setup-counts",
      ),
    staleTime: 0,
    enabled: !demo,
  });
  const stats = count.data;
  const done = [
    !!current?.profile.role && !!current.profile.projects?.length,
    !!stats?.boards,
    !!jobs.data?.length,
    !!stats?.resumes,
    !!stats?.activities,
  ];
  return (
    <section className="guide7 card">
      <div className="row wrap between">
        <div>
          <div className="eyebrow">
            <Route />
            {demo ? "Portfolio walkthrough" : "Workspace setup"}
          </div>
          <h2>
            {demo
              ? "From job search to interview"
              : done.filter(Boolean).length + " of 5 steps complete"}
          </h2>
        </div>
        <button
          className="primary"
          onClick={() => move(demo ? 0 : Math.max(0, done.indexOf(false)))}
        >
          <Play />
          {demo
            ? "Start demo tour"
            : done.every(Boolean)
              ? "Review setup"
              : "Continue setup"}
        </button>
      </div>
      <div className="route7">
        {route.map((r, i) => (
          <button key={r.page} onClick={() => move(i)}>
            <span>{!demo && done[i] ? <Check /> : "0" + (i + 1)}</span>
            {!demo && i === 1 ? "Follow a board" : r.name}
          </button>
        ))}
      </div>
    </section>
  );
}
export function Tour({
  step,
  move,
  stop,
}: {
  step: number;
  move: (n: number) => void;
  stop: () => void;
}) {
  const item = route[step];
  return (
    <motion.section
      key={step}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="tour7"
    >
      <div>
        <b>
          {step + 1} / {route.length} · {item.name}
        </b>
        <p>{item.tip}</p>
      </div>
      <div className="row">
        {step > 0 && <button onClick={() => move(step - 1)}>Back</button>}
        <button onClick={() => move(step + 1)}>
          {step === route.length - 1 ? "Finish" : "Next"}
          <ArrowRight />
        </button>
        <button aria-label="End walkthrough" onClick={stop}>
          <X />
        </button>
      </div>
    </motion.section>
  );
}
