"use client";
import { useState, useEffect, useRef } from "react";
const colors = ["#6831cc", "#116756", "#b73255", "#2048b5", "#994000", "#754096"];
export default function Wheel() {
  const [text, set] = useState(""),
    [winner, show] = useState(""),
    [angle, spin] = useState(0),
    [busy, lock] = useState(false),
    [remove, toggle] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const names = text
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const rows = names.length ? names.slice(0, 250) : ["A", "B", "C", "D", "E", "F"];
  const part = 360 / rows.length;
  function roll() {
    if (busy || !names.length || names.length > 250) return;
    const pick = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * names.length);
    const reduced =
      document.documentElement.dataset.motion === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    lock(true);
    show("");
    spin(Math.ceil(angle / 360) * 360 + 1080 - (pick + 0.5) * part);
    timer.current = window.setTimeout(
      () => {
        show(names[pick]);
        lock(false);
        if (remove) set(names.filter((_, i) => i !== pick).join("\n"));
      },
      reduced ? 0 : 1350,
    );
  }
  return (
    <div className="studio-grid">
      <div className="lab">
        <label className="field">
          One name per line
          <textarea
            rows={6}
            disabled={busy}
            maxLength={10000}
            value={text}
            onChange={(e) => {
              set(e.target.value);
              show("");
            }}
          />
        </label>
        <div className="visual-row">
          <button
            className="button button-outline"
            disabled={busy}
            onClick={() => {
              set("Alex\nSam\nLee\nJess\nAri\nRobin");
              show("");
            }}
          >
            Use sample
          </button>
          <label className="check-field">
            <input
              type="checkbox"
              checked={remove}
              disabled={busy}
              onChange={(e) => toggle(e.target.checked)}
            />
            Remove winners
          </label>
        </div>
        <button
          className="button button-primary"
          disabled={busy || !names.length || names.length > 250}
          onClick={roll}
        >
          Pick a name
        </button>
        {names.length > 250 && <p role="alert">Use up to 250 entries per spin.</p>}
        <h2 role="status">{winner}</h2>
      </div>
      <div style={{ display: "grid", justifyItems: "center", margin: "0 auto", width: "min(100%,310px)" }}>
        <b aria-hidden="true" style={{ fontSize: 25, color: "var(--accent)" }}>
          ▼
        </b>
        <div
          aria-hidden="true"
          style={{
            aspectRatio: "1",
            width: "100%",
            position: "relative",
            borderRadius: "50%",
            overflow: "hidden",
            boxShadow: "0 4px 0 var(--strong-line), 0 10px 24px #0002",
            background:
              "conic-gradient(" +
              rows
                .map((_, i) => colors[i % colors.length] + " " + i * part + "deg " + (i + 1) * part + "deg")
                .join(",") +
              ")",
            transform: "rotate(" + angle + "deg)",
            transition: "transform 1.3s cubic-bezier(.14,.6,.09,1)",
          }}
        >
          {rows.length <= 24 &&
            rows.map((name, i) => (
              <b
                key={i}
                style={{
                  position: "absolute",
                  left: "50%",
                  width: "46%",
                  top: "50%",
                  transformOrigin: "0 50%",
                  transform: "translateY(-50%) rotate(" + ((i + 0.5) * part - 90) + "deg)",
                  color: "white",
                  fontSize: rows.length > 14 ? 10 : 13,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  textAlign: "right",
                }}
              >
                {name.slice(0, 12)}
              </b>
            ))}
          <div
            style={{
              position: "absolute",
              inset: "40%",
              borderRadius: "50%",
              background: "var(--surface)",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
            }}
          >
            {names.length}
          </div>
        </div>
      </div>
    </div>
  );
}
