import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "./profile";

const actions = {
  restore: [
    "Restore profile",
    "Creates a new profile version. Your current version stays in history.",
  ],
  revision: [
    "Delete profile revision",
    "Submission links to this version will be removed. Independent copies remain.",
  ],
  application: [
    "Delete application",
    "Removes notes, events, tailored copies, planner entries and the submission. Studio drafts, inbox messages and discovery listings remain.",
  ],
  resume: [
    "Delete Studio version",
    "Child versions remain as independent drafts.",
  ],
  copy: [
    "Delete tailored copy",
    "The application and submitted documents remain.",
  ],
  pdf: ["Delete submitted PDF", "The submission record and answers remain."],
  message: ["Delete inbox message", "The tracked application remains."],
  purge: [
    "Erase entire workspace",
    "Deletes all database records including profiles, submissions, feeds and extension pairings. Demo data returns on demo setup.",
  ],
};
type Item = {
  kind: keyof typeof actions;
  id: number;
  version: number;
  label: string;
};
type Inventory = { items: Item[]; mode: string };
export function DataControls() {
  const [value, select] = useState("");
  const [confirmation, type] = useState("");
  const { data, error } = useQuery({
    queryKey: ["data"],
    queryFn: () => api<Inventory>("data"),
    refetchOnWindowFocus: false,
  });
  const run = useMutation({
    mutationFn: (item: Item) =>
      api("data", {
        kind: item.kind,
        id: item.id,
        version: item.version,
        confirmation,
      }),
    onSuccess: (_, item) => {
      if (item.kind === "purge") {
        try {
          localStorage.removeItem("applypilot.daily." + data?.mode);
        } catch {}
      }
      window.location.reload();
    },
  });
  const items: Item[] = [
    ...(data?.items ?? []),
    { kind: "purge", id: 0, version: 0, label: data?.mode ?? "" },
  ];
  const key = (i: Item) => [i.kind, i.id, i.version].join("-");
  const item = items.find((i) => key(i) === value);
  const expected =
    item?.kind === "purge"
      ? "PURGE " + data?.mode
      : item?.kind === "restore"
        ? "RESTORE " + item.id
        : "DELETE " + item?.kind + " " + item?.id;
  return (
    <section
      style={{ marginTop: 32, borderTop: "1px solid #dadfdc", paddingTop: 22 }}
    >
      <h2>Workspace data</h2>
      <p>
        Export includes personal details and PDFs. Store it privately. Use{" "}
        <code>npm run backup</code> for a restorable database copy.
      </p>
      <a href="/api/v1/data/export" download>
        Download private export (.ndjson)
      </a>
      {error && <p role="alert">{error.message}</p>}
      {data && (
        <fieldset
          disabled={run.isPending}
          style={{ border: 0, padding: 0, marginTop: 22, minWidth: 0 }}
        >
          <label>
            Manage {data.mode} workspace
            <select
              style={{ width: "100%" }}
              value={value}
              onChange={(e) => {
                select(e.target.value);
                type("");
                run.reset();
              }}
            >
              <option value="">Select an action and record</option>
              {Object.entries(actions).map(([kind, [label]]) => (
                <optgroup key={kind} label={label}>
                  {items
                    .filter((i) => i.kind === kind)
                    .map((i) => (
                      <option key={key(i)} value={key(i)}>
                        {label} · {i.label} {i.id ? "#" + i.id : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          {item && (
            <>
              <p>
                {actions[item.kind][1]} Backups and browser copies are
                unaffected.
              </p>
              <label>
                Type <strong>{expected}</strong> to confirm
                <input
                  autoComplete="off"
                  value={confirmation}
                  onChange={(e) => type(e.target.value)}
                />
              </label>
              <button
                className="primary"
                style={{
                  marginTop: 12,
                  background: item.kind === "restore" ? undefined : "#9a3030",
                }}
                disabled={confirmation !== expected}
                onClick={() => run.mutate(item)}
              >
                {actions[item.kind][0]}
              </button>
              {run.error && <p role="alert">{run.error.message}</p>}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
