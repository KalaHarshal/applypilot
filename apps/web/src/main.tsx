import { Access } from "./Access";
import { Settings, preference } from "./Settings";
import { Settings as Gear } from "lucide-react";
import { PageBoundary } from "./PageBoundary";
import { DataControls } from "./DataControls";
import "./planner.css";
import { Guide, Tour, route } from "./Guide";

import { CalendarDays } from "lucide-react";

import { FilePenLine } from "lucide-react";
import { useWorkspaceNavigation } from "./navigation";
import { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { motion, MotionConfig } from "motion/react";
import {
  Moon,
  Sun,
  Puzzle,
  Ellipsis,
  Compass,
  BriefcaseBusiness,
  LayoutDashboard,
  UserRound,
  History,
  Activity,
  ChevronRight,
  Monitor,
  Database,
  Server,
  Cpu,
  Download,
  Check,
  RotateCw,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./style.css";
import { Discover } from "./discover/Discover";
import { Board } from "./tracker/Board";
import { Editor } from "./Editor";
import { Overview } from "./Overview";
import { api, blank, type Health, type Snapshot } from "./profile";

import "./polish.css";
import "./workspace.css";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./flight.css";
const Planner = lazy(async () => ({
  default: (await import("./Planner")).Planner,
}));
const Resume = lazy(async () => ({
  default: (await import("./Resume")).Resume,
}));
const pages = [
  ["Overview", LayoutDashboard],
  ["My profile", UserRound],
  ["Version history", History],
  ["System status", Activity],
  ["Applications", BriefcaseBusiness],
  ["Discover", Compass],
  ["Resume Studio", FilePenLine],
  ["Planner", CalendarDays],
  ["Settings", Gear],
] as const;
const primary = [0, 5, 4, 7];
const secondary = [6, 1, 2, 3];
const shortLabels: Record<number, string> = {
  0: "Home",
  4: "Board",
  5: "Jobs",
  7: "Planner",
};

function WorkspaceNav({
  page,
  go,
}: {
  page: number;
  go: (index: number) => void;
}) {
  const item = (i: number, compact = false) => {
    const [title, Icon] = pages[i];
    return (
      <button
        key={title}
        title={title}
        aria-label={title}
        aria-current={page === i ? "page" : undefined}
        className={
          secondary.includes(i) && !compact ? "secondaryLink" : undefined
        }
        onClick={() => {
          document.getElementById("morePages")?.hidePopover?.();
          if (i !== page) go(i);
        }}
      >
        <Icon aria-hidden="true" />
        <span className="fullLabel">{title}</span>
        {shortLabels[i] && <span className="shortLabel">{shortLabels[i]}</span>}
      </button>
    );
  };
  return (
    <nav aria-label="Workspace">
      {[...primary, ...secondary].map((i) => item(i))}
      <button
        className="morePages"
        popoverTarget="morePages"
        data-active={secondary.includes(page)}
      >
        <Ellipsis aria-hidden="true" />
        <span>More</span>
      </button>
      <div id="morePages" popover="auto" role="group" aria-label="More pages">
        {secondary.map((i) => item(i, true))}
      </div>
    </nav>
  );
}

const date = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 10000, refetchOnWindowFocus: false },
  },
});

function exportProfile(data: Snapshot) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "applypilot-profile-v" + data.version + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Workspace() {
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  function switchTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("pilot.theme", next);
    } catch {
      /* In-memory theme remains available. */
    }
  }
  const { page, route: address, navigate } = useWorkspaceNavigation();
  useEffect(() => {
    document.title = pages[page][0] + " · ApplyPilot";
    document.getElementById("workspace")?.focus({ preventScroll: true });
  }, [address, page]);
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<Snapshot | null>("profile"),
  });
  const status = useQuery({
    queryKey: ["health"],
    queryFn: () => api<Health>("health"),
    refetchInterval: 15000,
  });
  const history = useQuery({
    queryKey: ["history"],
    queryFn: () => api<Snapshot[]>("history"),
    enabled: page === 2,
  });
  const current = profile.data;
  const p = current?.profile ?? blank;
  const initials = p.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const online = !!status.data && !status.error;
  const ok = online && status.data?.worker === "online";
  const mode = online ? status.data?.mode : undefined;
  const [start, setStart] = useState(true);
  useEffect(() => {
    if (!start || !mode) return;
    setStart(false);
    const target = preference("start", mode);
    if (
      !location.hash &&
      ["discover", "applications", "planner", "resume"].includes(target)
    ) {
      window.history.replaceState(window.history.state, "", "#" + target);
      window.dispatchEvent(
        new PopStateEvent("popstate", { state: window.history.state }),
      );
    }
  }, [mode, start]);
  const [step, guide] = useState(-1);
  function move(n: number) {
    if (n >= route.length) {
      go(0);
      return;
    }
    go(route[n].page);
    guide(n);
  }
  const [listing, setListing] = useState<number | null>(null);
  useEffect(() => {
    function reset() {
      guide(-1);
      setListing(null);
    }
    window.addEventListener("popstate", reset);
    return () => window.removeEventListener("popstate", reset);
  }, []);
  function go(index: number, connect = false) {
    setListing(null);
    guide(-1);
    navigate(index, connect);
    window.scrollTo(0, 0);
  }
  return (
    <div className="shell">
      <button
        className="skip26"
        onClick={() => document.getElementById("workspace")?.focus()}
      >
        Skip to content
      </button>
      <aside>
        <div className="brand row">
          <b>
            <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <path d="M2 12 34 3 19 33l-4-14Z" fill="currentColor" />
              <path d="M15 19 34 3 18 23l-4 6Z" fill="#ff824f" />
            </svg>
          </b>
          ApplyPilot
        </div>
        <WorkspaceNav page={page} go={go} />
        <button className="pluginLink" onClick={() => go(4, true)}>
          <Puzzle />
          Chrome assistant
          <ChevronRight />
        </button>
        <div className="account">
          <Monitor />
          Local workspace
          <br />
          v0.44.0
        </div>
      </aside>
      <main id="workspace" tabIndex={-1}>
        <header className="row between">
          <div className="row crumb">
            <span>Workspace</span>
            <ChevronRight />
            {pages[page][0]}
          </div>
          <div className="row">
            <small>
              {mode === "demo"
                ? "Demo data"
                : mode === "personal"
                  ? "Personal"
                  : status.error
                    ? "Offline"
                    : "Connecting…"}
            </small>
            <button
              className="gear"
              onClick={switchTheme}
              title={dark ? "Use light theme" : "Use dark theme"}
              aria-label={dark ? "Use light theme" : "Use dark theme"}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="gear"
              aria-label="Settings"
              title="Settings"
              onClick={() => go(8)}
            >
              <Gear size={20} />
            </button>
            <button
              className="avatar"
              aria-label="Open profile"
              onClick={() => go(1)}
            >
              {initials || <UserRound />}
            </button>
          </div>
        </header>
        <motion.div
          className="body"
          key={address}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          <PageBoundary>
            {step >= 0 && (
              <Tour step={step} move={move} stop={() => guide(-1)} />
            )}
            {page === 8 ? (
              mode ? (
                <Settings mode={mode} current={current} go={go} />
              ) : (
                <p>Connecting to workspace…</p>
              )
            ) : page === 7 ? (
              <Suspense fallback={<p>Loading planner…</p>}>
                <Planner />
              </Suspense>
            ) : page === 5 ? (
              <Discover initial={listing} profile={() => go(1)} />
            ) : page === 4 ? (
              <Board />
            ) : page === 3 ? (
              <section className="card">
                <h2>System status</h2>
                <p>
                  Checked every 15 seconds. The worker refreshes watched job
                  boards every six hours.
                </p>
                {(
                  [
                    [Server, "API", online],
                    [Database, "PostgreSQL", online],
                    [Cpu, "Background worker", ok],
                  ] as const
                ).map(([Icon, name, up]) => (
                  <div className="fact" key={name}>
                    <Icon />
                    {name}
                    <strong className="row">
                      <i className={up ? "green" : ""} />
                      {up ? "Online" : "Unconfirmed"}
                    </strong>
                  </div>
                ))}
                <p>
                  Last heartbeat ·{" "}
                  {status.data?.heartbeat
                    ? date(status.data.heartbeat)
                    : "Waiting"}
                </p>
                <button
                  className="primary"
                  onClick={() => void cache.invalidateQueries()}
                >
                  <RotateCw />
                  Refresh
                </button>
                <DataControls />
              </section>
            ) : profile.isPending ? (
              <p>Opening workspace…</p>
            ) : profile.error && !current ? (
              <button onClick={() => profile.refetch()}>
                Unable to load profile. Retry
              </button>
            ) : page === 6 ? (
              <Suspense fallback={<p>Opening Resume Studio…</p>}>
                <Resume
                  reviewMode={preference("resume", mode ?? "")}
                  profile={p}
                  version={current?.version ?? 0}
                />
              </Suspense>
            ) : page === 0 ? (
              <Overview
                mode={mode}
                open={(id) => {
                  go(5);
                  setListing(id);
                }}
                current={current}
                ok={ok}
                go={go}
                initials={initials}
                guide={
                  <Guide demo={mode === "demo"} current={current} move={move} />
                }
              />
            ) : page === 1 ? (
              <Editor
                version={current?.version ?? 0}
                profile={p}
                close={() => go(0)}
              />
            ) : (
              <section className="card">
                <h2>Version history</h2>
                <p>
                  The latest 20 saved profiles. Exports include personal
                  details.
                </p>
                {history.isPending ? (
                  "Loading…"
                ) : history.error ? (
                  <button onClick={() => history.refetch()}>
                    Retry history
                  </button>
                ) : history.data?.length ? (
                  history.data.map((row) => (
                    <details key={row.version}>
                      <summary>
                        Version {row.version} · {date(row.saved_at)}{" "}
                        {row.version === current?.version && <Check />}
                      </summary>
                      <pre>{JSON.stringify(row.profile, null, 2)}</pre>
                      <button
                        className="link"
                        onClick={() => exportProfile(row)}
                      >
                        <Download />
                        Export JSON
                      </button>
                    </details>
                  ))
                ) : (
                  "No saved versions yet."
                )}
              </section>
            )}
          </PageBoundary>
        </motion.div>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <MotionConfig reducedMotion="user">
      <Access>
        <Workspace />
      </Access>
    </MotionConfig>
  </QueryClientProvider>,
);
