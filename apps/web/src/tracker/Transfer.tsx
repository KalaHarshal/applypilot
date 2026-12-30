import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp } from "lucide-react";
import { api } from "../profile";
import type { Card } from "./data";

type Row = {
  row: number;
  company: string;
  title: string;
  status: string;
  stage?: string;
  warning?: string;
  location?: string;
  url?: string;
};
type Result = { rows: Row[]; added: number };
const template =
  "Company,Title,Location,URL,Stage,Application Date,Follow-up,Starred,Source,Notes,Description\r\n";
function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function Transfer({ visible, all }: { visible: Card[]; all: Card[] }) {
  const [file, setFile] = useState("");
  const [selected, pick] = useState<number[]>([]);
  const [scope, setScope] = useState("Filtered");
  const [include, includePrivate] = useState(false);
  const cache = useQueryClient();
  const cards = scope === "Filtered" ? visible : all;
  const exportRows = useMutation({
    mutationFn: () =>
      api<{ text: string }>("transfer/export", {
        ids: cards.map((c) => c.id),
        private: include,
      }),
    onSuccess: (result) => download(result.text, "ApplyPilot-" + scope),
  });
  const load = useMutation({
    mutationFn: async (input: File | null) => {
      if (input) {
        if (input.size > 2000000) throw Error("Choose a CSV under 2 MB.");
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          await input.arrayBuffer(),
        );
        setFile(text);
        return api<Result>("transfer/import", { text });
      }
      return api<Result>("transfer/import", { text: file, selected });
    },
    onSuccess: (r, input) => {
      pick(
        input
          ? r.rows.filter((x) => x.status === "Ready").map((x) => x.row)
          : [],
      );
      if (!input)
        for (const key of ["applications", "discover", "metrics"])
          cache.invalidateQueries({ queryKey: [key] });
    },
  });
  const rows = load.data?.rows ?? [];
  const ready = rows.filter((r) => r.status === "Ready");
  return (
    <div className="transfer">
      <h3>Export applications</h3>
      <div className="row wrap">
        {["Filtered", "All"].map((s) => (
          <button
            key={s}
            className="connect"
            aria-pressed={scope === s}
            onClick={() => setScope(s)}
          >
            {s} · {s === "Filtered" ? visible.length : all.length}
          </button>
        ))}
      </div>
      <label className="approval">
        <input
          type="checkbox"
          checked={include}
          onChange={(e) => includePrivate(e.target.checked)}
        />
        Include private notes and job descriptions
      </label>
      <button
        className="connect"
        disabled={!cards.length || exportRows.isPending}
        onClick={() => exportRows.mutate()}
      >
        <Download />
        Download CSV
      </button>
      {exportRows.error && <p role="alert">{exportRows.error.message}</p>}
      <hr />
      <div className="row wrap between">
        <h3>Import applications</h3>
        <button
          className="link"
          onClick={() => download(template, "ApplyPilot-template")}
        >
          Get template
        </button>
      </div>
      <p>
        Choose a UTF-8 CSV with Company and Title or Role. Use YYYY-MM-DD dates.
        Up to 500 records and 2 MB. Extra columns are ignored.
      </p>
      <label className="dropfile">
        <FileUp />
        Choose CSV for review
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={load.isPending}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              pick([]);
              load.mutate(f);
            }
            e.target.value = "";
          }}
        />
      </label>
      {load.isPending && <p role="status">Processing spreadsheet…</p>}
      {load.error && <p role="alert">{load.error.message}</p>}
      {load.data && load.variables === null && (
        <p role="status">
          {load.data.added} imported. Existing applications were preserved.
        </p>
      )}
      {!!rows.length && (
        <>
          <p>
            {ready.length} ready ·{" "}
            {rows.filter((x) => x.status === "Duplicate").length} duplicates ·{" "}
            {
              rows.filter(
                (x) => !["Ready", "Duplicate", "Imported"].includes(x.status),
              ).length
            }{" "}
            invalid
          </p>
          {ready.length > 0 && (
            <label className="approval">
              <input
                type="checkbox"
                checked={ready.length === selected.length}
                onChange={(e) =>
                  pick(e.target.checked ? ready.map((r) => r.row) : [])
                }
              />
              Select all valid rows
            </label>
          )}
          <div className="records">
            {rows.map((r) => (
              <label key={r.row}>
                <input
                  type="checkbox"
                  disabled={r.status !== "Ready"}
                  checked={selected.includes(r.row)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...selected, r.row]
                        : selected.filter((n) => n !== r.row),
                    )
                  }
                />
                <span>
                  <b>
                    #{r.row} · {r.company} · {r.title}
                  </b>
                  <br />
                  {[r.stage, r.location, r.status, r.warning]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </label>
            ))}
          </div>
          <button
            className="primary"
            disabled={!selected.length || load.isPending}
            onClick={() => load.mutate(null)}
          >
            Import selected ({selected.length})
          </button>
        </>
      )}
    </div>
  );
}
