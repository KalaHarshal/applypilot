import { Transfer } from "./Transfer";
import { Star, FileSpreadsheet, CheckSquare } from "lucide-react";
import { stages } from "./data";
import "./workspace.css";
import { useState, type DragEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  MapPin,
  Plus,
  Puzzle,
  Search,
  Columns3,
  List,
  GripVertical,
  ArrowRight,
} from "lucide-react";
import { api } from "../profile";
import { useBoard, due, lane, lanes, type Card, type Stage } from "./data";
import { Connect, NewJob, Details, Panel } from "./Panels";
import "./board.css";

function Tile({ card, open }: { card: Card; open: () => void }) {
  const color =
    Array.from(card.company).reduce((s, c) => s + c.charCodeAt(0), 0) % 5;
  return (
    <button
      className="tile"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-pilot", String(card.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={open}
    >
      <span className="company">
        <b className={"logo tint" + color}>
          {card.company.slice(0, 1).toUpperCase()}
        </b>
        {card.company}
        <GripVertical />
      </span>
      <strong>{card.title}</strong>
      <span className="place">
        <MapPin />
        {card.location || "Unspecified"}
      </span>
      <span className="tilebase">
        <span>{card.stage}</span>
        {card.follow_up ? (
          <em className={due(card) ? "due" : ""}>
            <CalendarDays />
            {new Date(card.follow_up + "T12:00:00").toLocaleDateString(
              undefined,
              { month: "short", day: "numeric" },
            )}
          </em>
        ) : (
          <em>{card.source}</em>
        )}
      </span>
    </button>
  );
}

export function Board() {
  const query = useBoard();
  const cache = useQueryClient();
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<"add" | "connect" | "csv" | number | null>(
    () =>
      import.meta.env.MODE !== "portfolio" &&
      location.hash === "#applications/connect"
        ? "connect"
        : Number(location.hash.split("/")[1]) || null,
  );
  const [filter, setFilter] = useState("Active");
  const [list, setList] = useState(
    () => matchMedia("(max-width: 700px)").matches,
  );
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState("");
  const [starred, stars] = useState(false);
  const [source, bySource] = useState("");
  const [stage, byStage] = useState(() => {
    const match =
      /^#applications\/stage\/(Saved|Applied|Interview|Offer)$/.exec(
        location.hash,
      );
    const name = match?.[1];
    return name === "Saved" || name === "Applied"
      ? "lane:" + name
      : (name ?? "");
  });
  const [sort, order] = useState("Newest");
  const [choosing, choose] = useState(false);
  const [picks, pick] = useState<Card[]>([]);
  const [action, act] = useState("Shortlist");
  const rows = query.data ?? [];
  const active = rows.filter((c) => lane(c.stage) !== "Closed");
  const counts = {
    Active: active.length,
    "Due now": rows.filter(due).length,
    Closed: rows.length - active.length,
  };
  const visible = rows
    .filter(
      (c) =>
        (!starred || c.starred) &&
        (!source || source === c.source) &&
        (!stage || c.stage === stage || stage === "lane:" + lane(c.stage)),
    )
    .filter((c) =>
      filter === "Due now"
        ? due(c)
        : filter === "Closed"
          ? lane(c.stage) === "Closed"
          : lane(c.stage) !== "Closed",
    )
    .filter((c) =>
      [c.title, c.company, c.location, c.stage, c.source, c.notes]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase().trim()),
    );
  visible.sort((a, b) =>
    sort === "Company"
      ? a.company.localeCompare(b.company)
      : sort === "Next follow-up"
        ? (a.follow_up || "9999").localeCompare(b.follow_up || "9999")
        : sort === "Shortlist first"
          ? Number(b.starred) - Number(a.starred)
          : b.id - a.id,
  );
  const batch = useMutation({
    mutationFn: ({ items, action }: { items: Card[]; action: string }) =>
      api<{ changed: number }>("batch", {
        cards: items.map(({ id, version }) => ({ id, version })),
        ...(action === "Shortlist" || action === "Unstar"
          ? { starred: action === "Shortlist" }
          : { stage: action }),
      }),
    onSuccess: async ({ changed }) => {
      pick([]);
      choose(false);
      setNotice(
        changed + " application" + (changed === 1 ? "" : "s") + " updated",
      );
      await Promise.all(
        ["applications", "details", "planner", "metrics"].map((k) =>
          cache.invalidateQueries({ queryKey: [k] }),
        ),
      );
    },
    onError: () => {
      pick([]);
      void query.refetch();
    },
  });
  function execute() {
    const closes = ["Accepted", "Declined", "Rejected", "Withdrawn"].includes(
      action,
    );
    if (
      confirm(
        "Apply “" +
          action +
          "” to " +
          picks.length +
          " selected applications?" +
          (closes
            ? " This clears follow-ups and cancels open reminders and interviews."
            : "") +
          " No applications will be submitted.",
      )
    )
      batch.mutate({ items: picks, action });
  }
  const current = rows.find((c) => c.id === panel);
  function close() {
    setPanel(null);
    history.replaceState(history.state, "", "#applications");
    edit.reset();
  }
  function show(id: typeof panel) {
    setNotice("");
    edit.reset();
    setPanel(id);
  }
  const edit = useMutation({
    mutationFn: (card: Card) =>
      api("applications/" + card.id, {
        stage: card.stage,
        version: card.version,
        follow_up: card.follow_up,
        notes: card.notes,
      }),
    onSuccess: async (_, card) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["applications"] }),
        cache.invalidateQueries({ queryKey: ["details", card.id] }),
        cache.invalidateQueries({ queryKey: ["planner"] }),
        cache.invalidateQueries({ queryKey: ["metrics"] }),
      ]);
      close();
      setNotice(card.company + " · " + card.stage + " saved");
    },
    onError: () => void query.refetch(),
  });
  function drop(e: DragEvent, stage: Stage) {
    e.preventDefault();
    setTarget("");
    const card = rows.find(
      (c) => c.id === Number(e.dataTransfer.getData("application/x-pilot")),
    );
    if (
      card &&
      lane(card.stage) !== stage &&
      !edit.isPending &&
      !choosing &&
      !batch.isPending
    ) {
      if (
        stage === "Applied" &&
        !window.confirm(
          "Mark " +
            card.company +
            " as applied? This records your status only.",
        )
      )
        return;
      setNotice("");
      edit.mutate({ ...card, stage });
    }
  }
  function tile(card: Card) {
    const checked = picks.some((p) => p.id === card.id);
    return (
      <div className="tileFrame" key={card.id}>
        {choosing ? (
          <input
            aria-label={"Select " + card.company + " " + card.title}
            type="checkbox"
            checked={checked}
            disabled={batch.isPending || (!checked && picks.length >= 100)}
            onChange={() =>
              pick(
                checked
                  ? picks.filter((c) => c.id !== card.id)
                  : [...picks, card],
              )
            }
          />
        ) : (
          <button
            aria-label={
              (card.starred ? "Unstar " : "Shortlist ") +
              card.company +
              " " +
              card.title
            }
            className="starCard"
            aria-pressed={card.starred}
            disabled={batch.isPending || edit.isPending}
            onClick={() =>
              batch.mutate({
                items: [card],
                action: card.starred ? "Unstar" : "Shortlist",
              })
            }
          >
            <Star />
          </button>
        )}
        <Tile card={card} open={() => show(card.id)} />
      </div>
    );
  }
  const listView = choosing || list || filter === "Closed";
  return (
    <div className="tracker" onDragEnd={() => setTarget("")}>
      <div className="row between wrap">
        <div>
          <h1>Applications</h1>
          <p>Track your next move, from saved roles to offers.</p>
        </div>
        <div className="row wrap">
          {import.meta.env.MODE !== "portfolio" && (
            <>
              <button className="connect" onClick={() => show("csv")}>
                <FileSpreadsheet />
                CSV
              </button>
              <button className="connect" onClick={() => show("connect")}>
                <Puzzle />
                Chrome extension
              </button>
            </>
          )}
          <button className="primary" onClick={() => show("add")}>
            <Plus />
            Add job
          </button>
        </div>
      </div>
      <div className="tools row between wrap">
        <div className="row tabs">
          {Object.entries(counts).map(([key, n]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                byStage("");
                pick([]);
              }}
            >
              {key} <b>{n}</b>
            </button>
          ))}
        </div>
        <div className="row search">
          <label>
            <Search />
            <input
              type="search"
              aria-label="Search applications"
              placeholder="Search applications"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                pick([]);
              }}
            />
          </label>
          {filter !== "Closed" && (
            <button
              title={list ? "Show board" : "Show list"}
              aria-label={list ? "Show board" : "Show list"}
              onClick={() => setList(!list)}
            >
              {list ? <Columns3 /> : <List />}
            </button>
          )}
        </div>
      </div>
      <div className="boardOptions row wrap">
        <button
          className="connect"
          aria-pressed={starred}
          onClick={() => {
            stars(!starred);
            pick([]);
          }}
        >
          <Star />
          Shortlist
        </button>
        <select
          aria-label="Filter stage"
          value={stage}
          onChange={(e) => {
            byStage(e.target.value);
            pick([]);
            if (e.target.value)
              setFilter(
                !e.target.value.startsWith("lane:") &&
                  lane(e.target.value as Stage) === "Closed"
                  ? "Closed"
                  : "Active",
              );
          }}
        >
          <option value="">All stages</option>
          <option value="lane:Saved">Saved + Preparing</option>
          <option value="lane:Applied">Applied + Assessment</option>
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Filter source"
          value={source}
          onChange={(e) => {
            bySource(e.target.value);
            pick([]);
          }}
        >
          <option value="">All sources</option>
          {Array.from(new Set(rows.map((c) => c.source)))
            .sort()
            .map((s) => (
              <option key={s}>{s}</option>
            ))}
        </select>
        <select
          aria-label="Sort applications"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Newest", "Next follow-up", "Company", "Shortlist first"].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
        <button
          className="connect"
          aria-pressed={choosing}
          disabled={batch.isPending}
          onClick={() => {
            choose(!choosing);
            pick([]);
            setNotice("");
          }}
        >
          <CheckSquare />
          {choosing ? "Cancel" : "Select"}
        </button>
      </div>
      {choosing && (
        <div className="bulkBar row wrap">
          <button
            onClick={() => pick(picks.length ? [] : visible.slice(0, 100))}
          >
            {picks.length
              ? "Clear selection"
              : visible.length > 100
                ? "First 100"
                : "Select all"}
          </button>
          <span>{picks.length} selected</span>
          <select
            aria-label="Group action"
            value={action}
            onChange={(e) => act(e.target.value)}
          >
            {["Shortlist", "Unstar", ...stages].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button disabled={batch.isPending || !picks.length} onClick={execute}>
            Apply changes
          </button>
        </div>
      )}
      {batch.error && <p role="alert">{batch.error.message}</p>}
      {notice && panel === null && <p role="status">{notice}</p>}
      {query.isPending ? (
        <p>Opening board…</p>
      ) : query.error ? (
        <button onClick={() => query.refetch()}>
          Unable to load board. Retry
        </button>
      ) : !visible.length ? (
        <section className="card">
          <h2>
            {!rows.length
              ? "Save your first role"
              : filter === "Due now" && !text
                ? "No follow-ups due"
                : "No matching applications"}
          </h2>
          <p>
            {!rows.length
              ? "Add a job manually or pair the Chrome extension."
              : "Check another tab or adjust your search."}
          </p>
        </section>
      ) : listView ? (
        <div className="listing">{visible.map(tile)}</div>
      ) : (
        <div className="rail" aria-label="Application board">
          {lanes.map((stage) => {
            const cards = visible.filter((c) => lane(c.stage) === stage);
            return (
              <section
                key={stage}
                data-lane={stage}
                className={target === stage ? "lane over" : "lane"}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("application/x-pilot")) {
                    e.preventDefault();
                    setTarget(stage);
                  }
                }}
                onDrop={(e) => drop(e, stage)}
              >
                <h3>
                  <i />
                  {stage} <b>{cards.length}</b>
                </h3>
                {cards.map(tile)}
                {!cards.length && (
                  <span className="empty">Drop a role here</span>
                )}
              </section>
            );
          })}
        </div>
      )}
      {!panel && edit.error && <p role="alert">{edit.error.message}</p>}
      {!listView && visible.length > 0 && (
        <p className="help">
          Drag cards to change stage or open a card for all stages. Preparing
          appears under Saved, and Assessment under Applied.
        </p>
      )}
      {panel !== null && (
        <Panel
          title={
            panel === "csv"
              ? "Spreadsheet transfer"
              : panel === "connect"
                ? "Chrome extension"
                : panel === "add"
                  ? "Add a job"
                  : "Application details"
          }
          close={close}
        >
          {panel === "csv" ? (
            <Transfer visible={visible} all={rows} />
          ) : panel === "connect" ? (
            <Connect />
          ) : panel === "add" ? (
            <NewJob
              onSave={async (id, duplicate) => {
                await query.refetch();
                setNotice(
                  duplicate
                    ? "Already saved. Existing details were kept."
                    : "Job saved",
                );
                setPanel(id);
              }}
            />
          ) : (
            <>
              {notice && <p role="status">{notice}</p>}
              {current ? (
                <Details
                  key={current.id}
                  row={current}
                  save={(card) => edit.mutate(card)}
                  busy={edit.isPending}
                  error={edit.error?.message ?? ""}
                />
              ) : (
                <p>
                  {query.isFetching
                    ? "Looking up this posting…"
                    : "Card unavailable in this workspace."}
                </p>
              )}
            </>
          )}
        </Panel>
      )}
    </div>
  );
}

export function FollowUps({ open }: { open: () => void }) {
  const query = useBoard();
  const next = query.data?.filter(due) ?? [];
  return (
    <button className="summaryline" onClick={open}>
      <CalendarDays />
      <span>
        {query.error
          ? "Open applications"
          : next.length
            ? next.length +
              " follow-up" +
              (next.length > 1 ? "s" : "") +
              " due · " +
              next[0].company
            : "Applications · " + (query.data?.length ?? 0) + " tracked"}
      </span>
      <ArrowRight />
    </button>
  );
}
