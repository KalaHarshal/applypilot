import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, type Health, type Snapshot } from "./profile";
import { initial } from "./Today";
import { CheckCircle2, Circle, LockKeyhole } from "lucide-react";

export function Settings({
  mode,
  current,
  go,
}: {
  mode: Health["mode"];
  current?: Snapshot | null;
  go: (n: number, connect?: boolean) => void;
}) {
  const key = "applypilot.daily." + mode;
  const [goal, setGoal] = useState(String(initial(key)));
  const [notice, setNotice] = useState("");
  const extension = useQuery({
    queryKey: ["connection"],
    queryFn: () => api<{ paired: boolean }>("connection"),
  });
  const versions = useQuery({
    queryKey: ["setupCounts"],
    staleTime: 0,
    queryFn: () =>
      api<{ resumes: number; activities: number; boards: number }>(
        "setup-counts",
      ),
  });
  const lock = useMutation({
    mutationFn: () => api("session/lock", {}),
    onSuccess: () => {
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("pilot-access");
        channel.postMessage("locked");
        channel.close();
      }
      location.reload();
    },
  });
  const checks = [
    ["Save your profile", !!current, 1],
    [
      "Add skills and projects",
      !!(current?.profile.skills.length && current.profile.projects?.length),
      1,
    ],
    ["Save a visual resume", !!versions.data?.resumes, 6],
    ["Pair Chrome", !!extension.data?.paired, 4],
  ] as const;
  return (
    <section className="preferences">
      <h1>Settings</h1>
      <div className="prefGrid">
        <div className="card stack">
          <h2>Workspace setup</h2>
          <p>
            {checks.filter(([, done]) => done).length} of {checks.length}{" "}
            complete · {mode}
          </p>
          {checks.map(([title, done, index]) => (
            <button
              key={title}
              className="prefStep"
              onClick={() => go(index, index === 4)}
            >
              {done ? (
                <CheckCircle2 aria-label="Complete" />
              ) : (
                <Circle aria-label="Incomplete" />
              )}
              {title}
            </button>
          ))}
          {(extension.error || versions.error) && (
            <p role="alert">Some setup checks are unavailable.</p>
          )}
          <button className="link" onClick={() => go(3)}>
            System status and data controls
          </button>
        </div>
        <form
          className="card stack"
          onChange={() => setNotice("")}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            try {
              localStorage.setItem(key, goal);
              localStorage.setItem(
                "pilot.start." + mode,
                String(data.get("start")),
              );
              localStorage.setItem(
                "pilot.resume." + mode,
                String(data.get("resume")),
              );
              setNotice("Saved in this browser.");
            } catch {
              setNotice(
                "Browser storage is unavailable. Check your preferences before leaving.",
              );
            }
          }}
        >
          <h2>Application preferences</h2>
          <label>
            Daily application target
            <input
              type="number"
              required
              min="1"
              max="50"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </label>
          <label>
            Start page
            <select name="start" defaultValue={preference("start", mode)}>
              <option value="">Overview</option>
              <option value="discover">Discover</option>
              <option value="applications">Applications</option>
              <option value="planner">Planner</option>
              <option value="resume">Resume Studio</option>
            </select>
          </label>
          <label>
            LaTeX review on opening Studio
            <select name="resume" defaultValue={preference("resume", mode)}>
              <option value="">Automatic</option>
              <option value="open">Expanded</option>
              <option value="closed">Collapsed</option>
            </select>
          </label>
          <small>
            Saved per browser and workspace. Direct links still open their
            original page.
          </small>
          <button className="primary">Save preferences</button>
          <span role="status">{notice}</span>
        </form>
      </div>
      {mode === "personal" && (
        <div className="card stack">
          <h2>Personal access</h2>
          <p>
            Lock this browser session on this address. Paired extensions keep
            their own permissions.
          </p>
          <button
            className="connect"
            disabled={lock.isPending}
            onClick={() => lock.mutate()}
          >
            <LockKeyhole /> Lock workspace
          </button>
          {lock.error && <p role="alert">{lock.error.message}</p>}
        </div>
      )}
    </section>
  );
}
export function preference(name: string, mode: string) {
  try {
    return localStorage.getItem("pilot." + name + "." + mode) || "";
  } catch {
    return "";
  }
}
