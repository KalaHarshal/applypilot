import { useState, useEffect, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import { api } from "./profile";

type Session = { protected: boolean; unlocked: boolean };
export function Access({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () => api<Session>("session"),
    refetchInterval: (q) => (q.state.data?.protected ? 30000 : false),
    retry: 1,
  });
  const [mounted, keep] = useState(false);
  useEffect(() => {
    if (session.data?.unlocked) keep(true);
    function expired() {
      void cache.invalidateQueries({ queryKey: ["session"] });
    }
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("pilot-access")
        : null;
    if (channel)
      channel.onmessage = (event) => {
        if (event.data !== "locked" || !session.data?.protected) return;
        keep(false);
        cache.setQueryData(["session"], { protected: true, unlocked: false });
      };
    window.addEventListener("pilot-locked", expired);
    return () => {
      channel?.close();
      window.removeEventListener("pilot-locked", expired);
    };
  }, [cache, session.data?.unlocked, session.data?.protected]);
  const unlock = useMutation({
    mutationFn: (form: HTMLFormElement) =>
      api("session", { key: String(new FormData(form).get("access")).trim() }),
    onSuccess: (_, form) => {
      form.reset();
      cache.setQueryData(["session"], { protected: true, unlocked: true });
      void cache.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "session",
      });
    },
  });
  if (!session.data)
    return (
      <main className="access">
        {session.error ? (
          <button onClick={() => session.refetch()}>
            Reconnect to ApplyPilot
          </button>
        ) : (
          "Opening ApplyPilot…"
        )}
      </main>
    );
  const locked = !session.data.unlocked;
  return (
    <>
      {locked && (
        <main className="access">
          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              unlock.mutate(e.currentTarget);
            }}
          >
            <LockKeyhole size={28} />
            <h1>Unlock ApplyPilot</h1>
            <p>
              Copy the value of <b>PILOT_ACCESS_KEY</b> from the .env file in
              your project folder. Keep it private.
            </p>
            <label>
              Personal access key
              <input
                name="access"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
            {unlock.error && <p role="alert">{unlock.error.message}</p>}
            <button className="primary" disabled={unlock.isPending}>
              Unlock workspace
            </button>
            <small>
              Sessions last up to 12 hours and end when the server restarts.
            </small>
          </form>
        </main>
      )}
      {(mounted || !locked) && <div hidden={locked}>{children}</div>}
    </>
  );
}
