import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Plus } from "lucide-react";
import { api } from "../profile";
import { type Board } from "./models";
export function Watchlist({ boards }: { boards: Board[] }) {
  const [provider, setProvider] = useState("greenhouse");
  const [token, setToken] = useState("");
  const [company, setCompany] = useState("");
  const cache = useQueryClient();
  const change = useMutation({
    mutationFn: (path: string) =>
      api<{ error?: string; count?: number }>(
        path,
        path === "watch"
          ? { provider, company: company.trim(), token: token.trim() }
          : {},
      ),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["discover"] }),
  });
  return (
    <div className="sources">
      <p>
        Follow an employer whose careers page uses Greenhouse, Lever or Ashby.
        Copy the board token from the end of the board URL. Refreshes run every
        six hours while the worker is running.
      </p>
      <div className="presetBoards">
        <b>Remote software jobs · Remotive</b>
        <p>
          Discover jobs across employers. Check the listed regions before
          applying. The public feed has a 24-hour delay.
        </p>
        <button
          className="connect"
          disabled={change.isPending}
          onClick={() => {
            setProvider("remotive");
            setCompany("Remotive · Software");
            setToken("software-dev");
            change.reset();
          }}
        >
          Use Remotive feed
        </button>
      </div>
      <div className="presetBoards">
        <b>Employers hiring in India</b>
        <p>
          Choose an employer to fill the form. Review the board before syncing.
        </p>
        <div className="row wrap">
          {starters.map(([name, system, slug]) => (
            <button
              key={name}
              type="button"
              className="connect"
              disabled={change.isPending}
              onClick={() => {
                setCompany(name);
                setProvider(system);
                setToken(slug);
                change.reset();
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate("watch");
        }}
      >
        <label>
          Provider
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              setToken(e.target.value === "remotive" ? "software-dev" : "");
              setCompany(
                e.target.value === "remotive" ? "Remotive · Software" : "",
              );
            }}
          >
            <option value="greenhouse">Greenhouse</option>
            <option value="lever">Lever</option>
            <option value="ashby">Ashby</option>
            <option value="remotive">Remotive</option>
          </select>
        </label>
        <label>
          Employer
          <input
            required
            maxLength={120}
            readOnly={provider === "remotive"}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </label>
        <label>
          Board token
          <input
            required
            maxLength={90}
            pattern="[a-zA-Z0-9_\-]+"
            readOnly={provider === "remotive"}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <button
          type="button"
          hidden={provider === "remotive"}
          className="link"
          onClick={() => {
            if (provider === "remotive") return;
            if (provider === "lever") {
              setCompany("Zoox");
              setToken("zoox");
              return;
            }
            if (provider === "ashby") {
              setCompany("Linear");
              setToken("Linear");
              return;
            }
            setCompany("Razorpay");
            setToken("razorpaysoftwareprivatelimited");
          }}
        >
          Use{" "}
          {provider === "remotive"
            ? "Remotive"
            : provider === "lever"
              ? "Zoox"
              : provider === "ashby"
                ? "Linear"
                : "Razorpay"}{" "}
          example
        </button>
        <button className="primary" disabled={change.isPending}>
          <Plus />
          Follow and sync
        </button>
      </form>
      {change.isPending && <p role="status">Updating watchlist…</p>}
      {change.error && <p role="alert">{change.error.message}</p>}
      {change.data?.error && <p role="alert">{change.data.error}</p>}
      {change.data?.count !== undefined && (
        <p role="status">{change.data.count} listings synced</p>
      )}
      {boards.map((b) => (
        <section key={b.token}>
          <h3>{b.company}</h3>
          <p>
            {b.token === "demo" ? "Fictional examples" : b.token} ·{" "}
            {b.enabled ? "Enabled" : "Paused"}
          </p>
          {b.token !== "demo" && (
            <p>
              {b.synced
                ? "Last success · " + new Date(b.synced).toLocaleString()
                : "No successful sync yet"}
              {b.enabled && (
                <>
                  <br />
                  Next check · {new Date(b.next_run).toLocaleString()}
                </>
              )}
            </p>
          )}
          {b.error && <p role="alert">{b.error}</p>}
          <div className="row">
            {b.enabled && b.token !== "demo" && (
              <button
                className="link"
                disabled={change.isPending}
                onClick={() => change.mutate("watch/" + b.token + "/refresh")}
              >
                <RefreshCw />
                Refresh
              </button>
            )}
            <button
              disabled={change.isPending}
              onClick={() => change.mutate("watch/" + b.token + "/toggle")}
            >
              {b.enabled ? "Pause" : "Resume"}
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
const starters = [
  ["Razorpay", "greenhouse", "razorpaysoftwareprivatelimited"],
  ["Groww", "greenhouse", "groww"],
  ["Meesho", "lever", "meesho"],
  ["Drivetrain", "lever", "drivetrain"],
  ["Universal Electronics", "lever", "uei"],
];
