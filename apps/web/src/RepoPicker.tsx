import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { api, type Project } from "./profile";

type Repo = {
  name: string;
  language?: string;
  description?: string;
  archived?: boolean;
  fork?: boolean;
  private?: boolean;
};
type Page = { items: Repo[]; more: boolean };
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function GitHubProjects({
  url,
  projects,
  add,
}: {
  url: string;
  projects: Project[];
  add: (list: Project[]) => void;
}) {
  const owner = url
    .trim()
    .match(
      /^(?:https?:\/\/(?:www\.)?github\.com\/)?([a-z0-9][a-z0-9-]{0,38})\/?$/i,
    )?.[1];
  if (!owner)
    return (
      <small>Enter your GitHub profile URL above to browse repositories.</small>
    );
  return <Picker key={owner} owner={owner} projects={projects} add={add} />;
}
function Picker({
  owner,
  projects,
  add,
}: {
  owner: string;
  projects: Project[];
  add: (list: Project[]) => void;
}) {
  const [items, set] = useState<Repo[]>([]);
  const [query, search] = useState("");
  const [selected, select] = useState<string[]>([]);
  const [note, notice] = useState("");
  const [permission, allow] = useState(false);
  const [next, page] = useState(0);
  const list = useMutation({
    mutationFn: (n: number) =>
      api<Page>("github/repositories", { owner, page: n, confirmed: true }),
    onSuccess: (data, n) => {
      const merged = new Map((n === 1 ? [] : items).map((r) => [r.name, r]));
      data.items.forEach((r) => merged.set(r.name, r));
      set([...merged.values()]);
      page(data.more ? n + 1 : 0);
      if (n === 1) select([]);
      notice(merged.size ? "" : "No public repositories found.");
    },
  });
  const exists = (r: Repo) =>
    projects.some(
      (p) =>
        p.repository
          ?.toLowerCase()
          .replace(/^https:\/\/github.com\//, "")
          .replace(/\.git$/, "") === (owner + "/" + r.name).toLowerCase() ||
        key(p.name) === key(r.name),
    );
  const chosen = items.filter((r) => selected.includes(r.name) && !exists(r));
  const room = 20 - projects.length;
  async function read(file: File) {
    try {
      if (file.size > 2000000) throw Error();
      const data = JSON.parse(await file.text());
      if (
        data.owner?.toLowerCase() !== owner.toLowerCase() ||
        !Array.isArray(data.items)
      )
        throw Error();
      const unique = new Map<string, Repo>();
      for (const row of data.items) {
        if (
          typeof row.name !== "string" ||
          !/^[A-Za-z0-9._-]{1,100}$/.test(row.name) ||
          [".", ".."].includes(row.name)
        )
          throw Error();
        unique.set(row.name.toLowerCase(), {
          name: row.name,
          archived: !!row.archived,
          private: !!row.private,
        });
      }
      set([...unique.values()]);
      select([]);
      search("");
      page(0);
      list.reset();
      notice(
        "Loaded locally. Private entries stay out of the profile unless selected.",
      );
    } catch {
      notice("Choose an ApplyPilot repository list for @" + owner + ".");
    }
  }
  return (
    <details className="repoPicker">
      <summary>
        <GitBranch size={17} /> Browse projects from @{owner}
      </summary>
      <p>
        Fetch public repository names, descriptions and languages from GitHub,
        or open a local list. Choose the projects you worked on.
      </p>
      <label className="repoChoice">
        <input
          type="checkbox"
          checked={permission}
          onChange={(e) => allow(e.target.checked)}
        />{" "}
        Allow this lookup for @{owner}
      </label>
      <div className="row wrap">
        <button
          type="button"
          className="connect"
          disabled={!permission || list.isPending}
          onClick={() => {
            notice("");
            search("");
            list.mutate(1);
          }}
        >
          {list.isPending ? "Loading…" : "Fetch public projects"}
        </button>
        <label>
          Open a local list
          <input
            type="file"
            accept=".json"
            disabled={list.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {list.error && <p role="alert">{list.error.message}</p>}
      {note && <p role="status">{note}</p>}
      {items.length > 0 && (
        <>
          <label>
            Search {items.length} repositories
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="repoList">
            {items
              .filter((r) =>
                r.name.toLowerCase().includes(query.trim().toLowerCase()),
              )
              .map((r) => {
                const checked = selected.includes(r.name) && !exists(r);
                return (
                  <label className="repoChoice" key={r.name}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        exists(r) || (!checked && chosen.length >= room)
                      }
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, r.name]
                            : selected.filter((s) => s !== r.name),
                        )
                      }
                    />
                    <span>
                      <b>{r.name}</b>{" "}
                      {[
                        r.language,
                        r.fork && "Fork",
                        r.private && "Private",
                        r.archived && "Archived",
                        exists(r) && "Already added",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      <small>{r.description}</small>
                    </span>
                  </label>
                );
              })}
          </div>
          {next > 0 && (
            <button
              type="button"
              className="link"
              disabled={!permission || list.isPending}
              onClick={() => list.mutate(next)}
            >
              Load more repositories
            </button>
          )}
          <p>
            {room} project slots left. Add your contribution and mark finished
            work Completed before saving your profile.
          </p>
          <button
            type="button"
            className="connect"
            disabled={!chosen.length || chosen.length > room || list.isPending}
            onClick={() => {
              add(
                chosen.map((r) => ({
                  name: r.name.slice(0, 90),
                  stack: r.language || "",
                  repository: r.private ? "" : owner + "/" + r.name,
                  status: "In progress",
                  contribution: "",
                })),
              );
              notice(
                "Added " +
                  chosen.length +
                  " to your unsaved draft. Complete their details below.",
              );
              select([]);
            }}
          >
            Add selected to draft ({chosen.length})
          </button>
        </>
      )}
    </details>
  );
}
