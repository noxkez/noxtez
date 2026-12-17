"use client";
import { useState, useEffect, type ReactNode } from "react";
import { Copy, type EditorProps } from "./common";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const rand = (n: number) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * n);
function shuffle<T>(x: T[]) {
  const a = x.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function B({ children, act, on = false }: { children: ReactNode; act: () => void; on?: boolean }) {
  return (
    <button className="button button-outline" aria-pressed={on} onClick={act}>
      {children}
    </button>
  );
}
function grid(size: number, children: ReactNode) {
  return (
    <div className="game-grid" style={{ gridTemplateColumns: "repeat(" + size + ",1fr)" }}>
      {children}
    </div>
  );
}
const peers = range(81).map((i) =>
  range(81).filter(
    (j) =>
      i !== j &&
      (i % 9 === j % 9 ||
        Math.floor(i / 9) === Math.floor(j / 9) ||
        (Math.floor(i / 27) === Math.floor(j / 27) && Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3))),
  ),
);
function solutions(g: number[], max = 1) {
  const found: number[][] = [];
  let budget = 150000;
  function fill() {
    if (--budget < 0) throw Error("Search too large. Add a few more digits.");
    let pos = -1,
      options: number[] = [];
    for (let i = 0; i < 81; i++)
      if (!g[i]) {
        let bits = 0;
        for (const p of peers[i]) bits |= 1 << g[p];
        const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(bits & (1 << d)));
        if (!digits.length) return;
        if (pos < 0 || digits.length < options.length) {
          pos = i;
          options = digits;
          if (digits.length === 1) break;
        }
      }
    if (pos < 0) {
      found.push(g.slice());
      return;
    }
    for (const n of options) {
      g[pos] = n;
      fill();
      g[pos] = 0;
      if (found.length >= max) return;
    }
  }
  if (!g.some((n, i) => n && peers[i].some((p) => g[p] === n))) fill();
  return found;
}
function Sudoku() {
  const [g, set] = useState<number[]>(Array(81).fill(0)),
    [fixed, lock] = useState<number[]>([]),
    [msg, say] = useState("");
  function make() {
    const digits = shuffle(range(9).map((i) => i + 1));
    const a = range(81).map((i) => digits[((i % 9) + Math.floor(i / 9) * 3 + Math.floor(i / 27)) % 9]);
    for (const i of shuffle(range(81)).slice(0, 47)) {
      const old = a[i];
      a[i] = 0;
      if (solutions(a, 2).length !== 1) a[i] = old;
    }
    set(a);
    lock(a.slice());
    say("Unique puzzle");
  }
  return (
    <>
      <div className="visual-row">
        <B act={make}>Generate puzzle</B>
        <B
          act={() => {
            try {
              const [s] = solutions(g.slice());
              if (s) set(s);
              say(s ? "Solved" : "No solution. Check repeated numbers.");
            } catch (e) {
              say(String(e));
            }
          }}
        >
          Solve
        </B>
        <B
          act={() => {
            lock([]);
            set(Array(81).fill(0));
            say("");
          }}
        >
          Clear
        </B>
        {msg}
      </div>
      {grid(
        9,
        g.map((v, i) => (
          <input
            key={i}
            aria-label={"Cell " + (i + 1)}
            inputMode="numeric"
            readOnly={!!fixed[i]}
            value={v || ""}
            onChange={(e) => {
              const n = Number(e.target.value.slice(-1));
              if (Number.isInteger(n)) {
                set(g.map((d, j) => (i === j ? n : d)));
                say("");
              }
            }}
          />
        )),
      )}
    </>
  );
}
function Board({ id }: { id: string }) {
  const bingo = id === "bingo",
    tic = id === "tic-tac-toe",
    n = bingo ? 5 : tic ? 3 : 8,
    all = range(n * n);
  const [tiles, place] = useState<number[]>([]),
    [open, reveal] = useState<number[]>([]),
    [flags, flag] = useState<number[]>([]),
    [mark, toggle] = useState(false);
  function reset() {
    reveal([]);
    flag([]);
    toggle(false);
    if (bingo) {
      const cols = range(5).map((i) => shuffle(range(15)).map((j) => 15 * i + j + 1));
      place(all.map((i) => cols[i % 5][Math.floor(i / 5)]));
      reveal([12]);
    } else place([]);
  }
  useEffect(reset, [id]);
  const near = (i: number) =>
    all.filter((j) => Math.abs((j % n) - (i % n)) <= 1 && Math.abs(Math.floor(j / n) - Math.floor(i / n)) <= 1);
  const symbol = (i: number) => (!open.includes(i) ? "" : open.indexOf(i) % 2 ? "O" : "X");
  const lines = [
    ...range(n).map((i) => range(n).map((j) => n * i + j)),
    ...range(n).map((i) => range(n).map((j) => n * j + i)),
    range(n).map((i) => i * (n + 1)),
    range(n).map((i) => (i + 1) * (n - 1)),
  ];
  const line = lines.find((l) => l.every((i) => open.includes(i) && (!tic || symbol(i) === symbol(l[0]))));
  const lost = !tic && !bingo && open.some((i) => tiles.includes(i));
  const end = tic
    ? line
      ? symbol(line[0]) + " wins"
      : open.length === 9
        ? "Draw"
        : ""
    : bingo
      ? line
        ? "Bingo!"
        : ""
      : lost
        ? "Mine hit"
        : open.length === 54
          ? "Board cleared"
          : "";
  function tap(i: number) {
    if (bingo) {
      if (i !== 12) reveal(open.includes(i) ? open.filter((k) => k !== i) : [...open, i]);
      return;
    }
    if (end || open.includes(i)) return;
    if (tic) return reveal([...open, i]);
    if (mark) return flag(flags.includes(i) ? flags.filter((k) => k !== i) : [...flags, i]);
    if (flags.includes(i)) return;
    const mines = tiles.length ? tiles : shuffle(all.filter((k) => !near(i).includes(k))).slice(0, 10);
    place(mines);
    const seen = new Set(open);
    function visit(j: number) {
      if (seen.has(j) || flags.includes(j)) return;
      seen.add(j);
      if (!near(j).some((k) => mines.includes(k))) near(j).forEach(visit);
    }
    visit(i);
    reveal([...seen]);
  }
  return (
    <>
      <div className="visual-row">
        <B act={reset}>New game</B>
        {bingo ? (
          <B act={() => print()}>Print card</B>
        ) : (
          !tic && (
            <B act={() => toggle(!mark)} on={mark}>
              Flag ({flags.length}/10)
            </B>
          )
        )}
        <b role="status">
          {end ||
            (tic
              ? (open.length % 2 ? "O" : "X") + " to move"
              : bingo
                ? "Mark called numbers"
                : "Find 10 mines")}
        </b>
      </div>
      <div className="print-card">
        {grid(
          n,
          all.map((i) => (
            <button
              key={i}
              aria-label={"Cell " + (i + 1)}
              aria-pressed={open.includes(i)}
              onClick={() => tap(i)}
            >
              {bingo
                ? i === 12
                  ? "Free"
                  : tiles[i]
                : tic
                  ? symbol(i)
                  : lost && tiles.includes(i)
                    ? "✹"
                    : flags.includes(i)
                      ? "⚑"
                      : open.includes(i)
                        ? near(i).filter((k) => tiles.includes(k)).length
                        : ""}
            </button>
          )),
        )}
      </div>
    </>
  );
}
function Timer({ id }: { id: string }) {
  const cube = id === "cube-timer",
    score = id === "scoreboard";
  const [base, set] = useState([0, 0]),
    [active, start] = useState(-1),
    [stamp, time] = useState(0),
    [now, tick] = useState(0),
    [minutes, limit] = useState(5),
    [inc, bonus] = useState(0),
    [moves, scramble] = useState(""),
    [times, add] = useState<number[]>([]);
  function reset() {
    set(score || cube ? [0, 0] : [minutes * 60000, minutes * 60000]);
    start(-1);
    if (cube) {
      let last = "";
      scramble(
        range(20)
          .map(() => {
            const face = "RLUDFB".replace(last, "")[rand(last ? 5 : 6)];
            last = face;
            return face + ["", "'", "2"][rand(3)];
          })
          .join(" "),
      );
    }
  }
  useEffect(reset, [minutes]);
  useEffect(() => {
    if (active < 0) return;
    const t = setInterval(() => tick(Date.now()), 50);
    return () => clearInterval(t);
  }, [active]);
  const values = base.map((v, i) => (i === active ? Math.max(0, v + (now - stamp) * (cube ? 1 : -1)) : v));
  const expired = !cube && !score && values.includes(0);
  function switchTo(i: number, move = false) {
    const t = Date.now(),
      next = base.map((v, j) => (j !== active ? v : cube ? v + t - stamp : Math.max(0, v - t + stamp)));
    if (!cube && next.includes(0)) return;
    if (move && active >= 0) next[active] += inc * 1000;
    if (cube && active === 0) add([next[0], ...times]);
    if (cube && i === 0) next[0] = 0;
    set(next);
    start(i);
    time(t);
    tick(t);
  }
  return (
    <>
      {cube ? (
        <div className="answer">{moves}</div>
      ) : (
        !score && (
          <div className="visual-row">
            <label className="field">
              Minutes
              <select value={minutes} onChange={(e) => limit(+e.target.value)}>
                {[1, 3, 5, 10, 15, 30, 60].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Increment (seconds)
              <select value={inc} onChange={(e) => bonus(+e.target.value)}>
                {[0, 1, 2, 3, 5, 10, 30].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
        )
      )}
      <div className="visual-row">
        {values.slice(0, cube ? 1 : 2).map((v, i) => (
          <div key={i} className="field">
            <strong>{cube ? "Solve" : i ? "Side B" : "Side A"}</strong>
            <output style={{ fontSize: "2rem", fontVariantNumeric: "tabular-nums" }}>
              {score
                ? v
                : cube
                  ? (v / 1000).toFixed(2) + "s"
                  : Math.floor(v / 60000) + ":" + String(Math.floor(v / 1000) % 60).padStart(2, "0")}
            </output>
            {score ? (
              <div className="visual-row">
                {[-1, 1, 2, 3].map((x) => (
                  <B key={x} act={() => set(base.map((n, j) => (i === j ? Math.max(0, n + x) : n)))}>
                    {x > 0 ? "+" : ""}
                    {x}
                  </B>
                ))}
              </div>
            ) : (
              <button
                className="button button-primary"
                disabled={expired || (!cube && active >= 0 && active !== i)}
                onClick={() =>
                  switchTo(cube ? (active < 0 ? 0 : -1) : active < 0 ? i : 1 - i, !cube && active >= 0)
                }
              >
                {expired
                  ? v
                    ? "Won on time"
                    : "Time up"
                  : active === i
                    ? cube
                      ? "Stop"
                      : "End turn"
                    : "Start"}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="visual-row">
        {!score && !cube && active >= 0 && <B act={() => switchTo(-1)}>Pause</B>}
        <B act={reset}>{cube ? "New scramble" : "Reset"}</B>
        {!!times.length && "Best " + (Math.min(...times) / 1000).toFixed(2) + "s · " + times.length + " solves"}
      </div>
    </>
  );
}
function Draw({ id }: { id: string }) {
  const [text, set] = useState(""),
    [a, min] = useState(1),
    [b, max] = useState(100),
    [count, qty] = useState(id === "teams" ? 2 : 1),
    [result, show] = useState(""),
    [roster, load] = useState<string[]>([]),
    [visible, see] = useState(-1),
    [wins, pick] = useState<string[]>([]);
  const team = id === "teams",
    santa = id === "secret-santa",
    bracket = id === "bracket",
    names = team || santa || bracket;
  const field = (label: string, v: number, f: (v: number) => void) => (
    <label className="field">
      {label}
      <input
        type="number"
        value={v}
        onChange={(e) => {
          f(+e.target.value);
          show("");
        }}
      />
    </label>
  );
  function run() {
    show("");
    see(-1);
    pick([]);
    load([]);
    if (names) {
      const rows = shuffle(
        text
          .split(/[\n,]/)
          .map((x) => x.trim())
          .filter(Boolean),
      );
      if (rows.length < 2 || rows.length > 128 || new Set(rows).size !== rows.length)
        return show("Use 2–128 distinct names.");
      if (team) {
        if (!(count >= 2 && count <= rows.length && Number.isInteger(count)))
          return show("Choose between 2 and " + rows.length + " groups.");
        return show(
          range(count)
            .map((i) => "Group " + (i + 1) + " · " + rows.filter((_, j) => j % count === i).join(", "))
            .join("\n"),
        );
      }
      load(rows);
      return;
    }
    if (id === "yes-no") return show(rand(2) ? "Yes" : "No");
    if (count < 1 || count > 100 || !Number.isInteger(count)) return show("Choose 1–100 draws.");
    if (id === "dice") {
      const r = range(count).map(() => 1 + rand(a));
      return show(
        a === 1
          ? range(count)
              .map(() => (rand(2) ? "Heads" : "Tails"))
              .join(", ")
          : r.join(" + ") + " = " + r.reduce((x, y) => x + y, 0),
      );
    }
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b - a + 1 < count || b - a >= 4294967296)
      return show("Choose a valid integer range with enough different numbers (up to 2³²).");
    const nums = new Set<number>();
    while (nums.size < count) nums.add(a + rand(b - a + 1));
    show([...nums].join(", "));
  }
  return (
    <>
      {names ? (
        <label className="field">
          Participants, one per line
          <textarea
            placeholder="Add names"
            maxLength={5000}
            onChange={(e) => {
              set(e.target.value);
              load([]);
              show("");
            }}
          />
        </label>
      ) : id === "yes-no" ? (
        <p>Think of a question, then draw your answer.</p>
      ) : id === "dice" ? (
        <div className="visual-row">
          {[1, 6, 20].map((x) => (
            <B
              key={x}
              on={a === x}
              act={() => {
                min(x);
                show("");
              }}
            >
              {x === 1 ? "Coin" : "D" + x}
            </B>
          ))}
        </div>
      ) : (
        <div className="visual-row">
          {field("Minimum", a, min)}
          {field("Maximum", b, max)}
        </div>
      )}
      {(team || (!names && id !== "yes-no")) && field(team ? "Groups" : "Draws", count, qty)}
      <button className="button button-primary" onClick={run}>
        {bracket ? "Create bracket" : team ? "Create groups" : "Draw"}
      </button>
      {result && (
        <>
          <output className="answer">{result}</output>
          <Copy text={result} />
        </>
      )}
      {santa && roster.length > 0 && (
        <>
          <p>
            Pass the device to each person. Hide the name before handing it over. Anyone using this tab can
            reveal a pairing.
          </p>
          {roster.map((name, i) => (
            <B key={i} act={() => see(visible === i ? -1 : i)}>
              {name} · {visible === i ? "Give to " + roster[(i + 1) % roster.length] + " · Hide" : "Reveal"}
            </B>
          ))}
        </>
      )}
      {bracket &&
        roster.length > 0 &&
        (roster.length === 1 ? (
          <h2>Winner · {roster[0]}</h2>
        ) : (
          <>
            <p>Select the winner of each match.</p>
            {range(Math.ceil(roster.length / 2)).map((i) => (
              <div className="visual-row" key={i}>
                {roster.slice(i * 2, i * 2 + 2).map((x) => (
                  <B
                    key={x}
                    on={wins[i] === x}
                    act={() => {
                      const next = wins.slice();
                      next[i] = x;
                      pick(next);
                    }}
                  >
                    {x}
                  </B>
                ))}
                {!roster[i * 2 + 1] && "Bye"}
              </div>
            ))}
            <button
              className="button button-primary"
              disabled={range(Math.floor(roster.length / 2)).some((i) => !wins[i])}
              onClick={() => {
                load(range(Math.ceil(roster.length / 2)).map((i) => wins[i] || roster[i * 2]));
                pick([]);
              }}
            >
              Next round
            </button>
          </>
        ))}
    </>
  );
}
export default function Games({ id }: EditorProps) {
  return (
    <div className="lab">
      {id === "sudoku" ? (
        <Sudoku />
      ) : ["bingo", "tic-tac-toe", "minesweeper"].includes(id) ? (
        <Board id={id} />
      ) : ["chess-clock", "scoreboard", "cube-timer"].includes(id) ? (
        <Timer id={id} />
      ) : (
        <Draw id={id} />
      )}
    </div>
  );
}
