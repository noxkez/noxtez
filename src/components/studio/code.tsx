"use client";
import { useEffect, useState } from "react";
import { Copy, save, type EditorProps } from "./common";
const examples: Record<string, string> = {
  javascript: "const square=x=>x*x;",
  typescript: "function add(a:number,b:number){return a+b}",
  html: "<main><p>Hello</p><p>World</p></main>",
  css: "body{margin:0;color:#111}",
  sql: "select name,count(*) from orders group by name order by name",
  graphql: "query Names{people{id name}}",
  markdown: "|a|b|\n|-|-|\n|1|2|",
  yaml: "items: [1,2,3]",
  cron: "*/15 9-17 * * MON-FRI",
  json: '{"name":"Sam","tasks":[1,2],"active":true}',
};
function infer(x: unknown, depth = 0): string {
  if (depth > 60) throw Error("The JSON is nested too deeply.");
  if (x === null) return "null";
  if (Array.isArray(x))
    return "Array<" + ([...new Set(x.map((v) => infer(v, depth + 1)))].join(" | ") || "unknown") + ">";
  if (typeof x === "object")
    return (
      "{ " +
      Object.entries(x)
        .map(([k, v]) => JSON.stringify(k) + ": " + infer(v, depth + 1))
        .join("; ") +
      " }"
    );
  return typeof x;
}
export default function Code({ id, files }: EditorProps) {
  const lang = id.split("-")[0],
    [value, set] = useState(examples[lang]),
    [out, show] = useState(""),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    if (id !== "html-format" || !files[0]) return;
    let active = true;
    lock(true);
    set("");
    show("");
    warn("");
    void files[0].arrayBuffer().then((bytes) => new TextDecoder("utf-8", { fatal: true }).decode(bytes)).then(
      (source) => {if(active)set(source);},
      () => {if(active)warn("Cannot read this file as UTF-8 HTML.");},
    ).finally(() => {if(active)lock(false);});
    return () => {active = false;};
  }, [id, files]);
  async function run() {
    lock(true);
    warn("");
    show("");
    try {
      if (!value.trim()) throw Error("Enter source text first.");
      if (lang === "sql") return show((await import("sql-formatter")).format(value, { keywordCase: "upper" }));
      if (lang === "cron") return show((await import("cronstrue")).default.toString(value, { verbose: true }));
      const { format } = await import("prettier/standalone");
      const plugins =
        lang === "html"
          ? [await import("prettier/plugins/html")]
          : lang === "css"
            ? [await import("prettier/plugins/postcss")]
            : lang === "graphql"
              ? [await import("prettier/plugins/graphql")]
              : lang === "markdown"
                ? [await import("prettier/plugins/markdown")]
                : lang === "yaml"
                  ? [await import("prettier/plugins/yaml")]
                  : [
                      await import("prettier/plugins/typescript"),
                      await import("prettier/plugins/babel"),
                      await import("prettier/plugins/estree"),
                    ];
      show(
        await format(lang === "json" ? "export type Root = " + infer(JSON.parse(value)) : value, {
          parser: lang === "javascript" ? "babel" : lang === "json" ? "typescript" : lang,
          plugins,
        }),
      );
    } catch (e) {
      warn(String(e).slice(0, 500));
    } finally {
      lock(false);
    }
  }
  return (
    <div className="lab">
      <label className="field">
        Source
        <textarea
          rows={6}
          spellCheck={false}
          maxLength={100000}
          disabled={busy}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            show("");
            warn("");
          }}
        />
      </label>
      <div className="visual-row">
        <button className="button button-primary" disabled={busy} onClick={run}>
          Run tool
        </button>
        <button
          className="button button-outline"
          onClick={() => {
            set("");
            show("");
            warn("");
          }}
        >
          Clear
        </button>
        {out && (
          <>
            <Copy text={out} />
            <button
              className="button button-outline"
              onClick={() =>
                save(
                  "result." +
                    ((
                      { javascript: "js", typescript: "ts", json: "ts", markdown: "md", cron: "txt" } as Record<
                        string,
                        string
                      >
                    )[lang] ?? lang),
                  out,
                )
              }
            >
              Download
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <pre className="answer">{out}</pre>
    </div>
  );
}
