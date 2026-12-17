"use client";
import { useEffect, useState, useRef, type PointerEvent } from "react";
import type { PDFDocumentProxy, PageViewport } from "pdfjs-dist";
import { PDFDocument } from "pdf-lib";
import { apply, listItems, type Action, type Item, type Point } from "./pdf-actions";
import { textLayer, type Run } from "./pdf-text";
import { save, Color, Range, errorText, type EditorProps } from "./common";
import { Download, Undo2, ZoomIn, ZoomOut } from "lucide-react";
const modes: Record<string, string> = {
  "pdf-editor": "Add text",
  "pdf-text-editor": "Edit text",
  "pdf-annotate": "Highlight",
  "pdf-logo": "Image",
  "pdf-whiteout": "Whiteout",
  "pdf-shapes": "Freehand",
  "pdf-bookmarks": "Bookmarks",
  "pdf-links": "Web link",
  "pdf-ocr": "OCR",
};
const tools = [
  "Add text",
  "Edit text",
  "Check",
  "Highlight",
  "Underline",
  "StrikeOut",
  "Note",
  "Image",
  "Whiteout",
  "Freehand",
  "Arrow",
  "Line",
  "Box",
  "Bookmarks",
  "Web link",
  "OCR",
];
const initial = (k: string) => (k === "Highlight" ? "#ffcc00" : "#5b34bd");
const labels: Record<string, string> = {
  StrikeOut: "Strikethrough",
  Image: "Image or logo",
  OCR: "Searchable PDF",
};
const directions: Record<string, string> = {
  "Edit text":
    "Tap a text object or choose one below. Replacement uses its current font and position. Check the result for overflow.",
  "Add text": "Tap a baseline on the page to place your text.",
  Check: "Tap the page to place a check mark.",
  Note: "Enter a comment, then tap the page. Open the saved note in a PDF viewer.",
  Whiteout:
    "Drag a white rectangle. This only covers content. Use a redaction tool to remove sensitive information.",
  Image: "Choose an image, then drag a placement box. The image keeps its aspect ratio.",
  Freehand: "Draw on the page. Each completed stroke is saved to this copy.",
  Bookmarks: "Add a bookmark to the current page. Rename or remove an entry from the outline.",
  "Web link": "Enter an address and drag a clickable rectangle. Choose an existing link to update it.",
  OCR: "English scans only. Pages containing selectable text are skipped. Review the output for recognition errors.",
};
type DocBytes = Uint8Array;
export default function Advanced({ id, files }: EditorProps) {
  const [mode, select] = useState(modes[id] || "Add text"),
    [ink, tint] = useState(initial(modes[id])),
    [size, setSize] = useState(16);
  const [page, go] = useState(0),
    [pages, total] = useState(0),
    [zoom, scale] = useState(1);
  const [bytes, load] = useState<DocBytes>(),
    [history, track] = useState<DocBytes[]>([]);
  const [choice, choose] = useState(-1),
    [value, write] = useState(id === "pdf-editor" ? "Approved" : ""),
    [picture, image] = useState("");
  const [items, list] = useState<Item[]>([]),
    [runs, objects] = useState<Run[]>([]);
  const [busy, working] = useState("Opening file…"),
    [issue, warn] = useState(""),
    [notice, say] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    view = useRef<PageViewport | null>(null),
    pdf = useRef<PDFDocumentProxy | null>(null);
  const draft = useRef<Point[]>([]),
    base = useRef<HTMLCanvasElement | null>(null),
    abort = useRef<AbortController | null>(null);
  const direct = mode === "Edit text",
    book = mode === "Bookmarks",
    url = mode === "Web link",
    ocr = mode === "OCR";
  const pointMode = ["Add text", "Note", "Check"].includes(mode);
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    void files[0]
      .arrayBuffer()
      .then((b) => {
        if (!controller.signal.aborted) load(new Uint8Array(b));
      })
      .catch(() => {
        warn("Could not read the file.");
        working("");
      });
    return () => controller.abort();
  }, [files]);
  useEffect(() => {
    if (!bytes) return;
    let closed = false,
      task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    view.current = null;
    draft.current = [];
    base.current = null;
    choose(-1);
    list([]);
    objects([]);
    working("Preparing page…");
    warn("");
    void (async () => {
      const engine = await import("pdfjs-dist");
      if (closed) return;
      engine.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      task = engine.getDocument({ data: bytes.slice(), useSystemFonts: true, useWasm: false });
      const doc = await task.promise;
      if (closed) return;
      if (doc.numPages > 80) throw Error("Open a document with up to 80 pages.");
      pdf.current = doc;
      total(doc.numPages);
      const sheet = await doc.getPage(page + 1),
        unit = sheet.getViewport({ scale: 1 });
      const v = sheet.getViewport({ scale: 1200 / Math.max(unit.width, unit.height) });
      const back = document.createElement("canvas");
      back.width = Math.round(v.width);
      back.height = Math.round(v.height);
      if (closed) return;
      await sheet.render({ canvas: back, viewport: v }).promise;
      const annotations = await sheet.getAnnotations();
      for (const a of annotations) {
        if (a.subtype === "Text" && a.rect) {
          const [x, y] = v.convertToViewportPoint(a.rect[0], a.rect[3]);
          const c = back.getContext("2d")!;
          c.fillStyle = "#ffc329";
          c.fillRect(x, y, 25, 25);
          c.fillStyle = "#33240a";
          c.font = "bold 19px Arial";
          c.fillText("≡", x + 7, y + 18);
        }
      }
      if (closed || !canvas.current) return;
      base.current = back;
      view.current = v;
      const target = canvas.current;
      target.width = back.width;
      target.height = back.height;
      target.getContext("2d")!.drawImage(back, 0, 0);
      if (direct) {
        const result = await textLayer(bytes, page);
        if (closed) return;
        objects(result.runs);
        if (result.runs.length) {
          choose(result.runs[0].id);
          write(result.runs[0].text);
        } else write("");
      }
      if (book || url) {
        const doc = await PDFDocument.load(bytes);
        if (!closed) list(listItems(doc, page, book));
      }
    })()
      .catch((e) => {
        if (!closed) warn(errorText(e));
      })
      .finally(() => {
        if (!closed) working("");
      });
    return () => {
      closed = true;
      pdf.current = null;
      void task?.destroy();
    };
  }, [bytes, page, direct, book, url]);
  useEffect(() => {
    const c = canvas.current,
      v = view.current;
    if (!c || !v || !base.current) return;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(base.current, 0, 0);
    if (!direct) return;
    for (const run of runs) {
      const [x, y] = v.convertToViewportPoint(run.bounds[0], run.bounds[1]),
        [r, t] = v.convertToViewportPoint(run.bounds[2], run.bounds[3]);
      ctx.strokeStyle = run.id === choice ? "#7532ea" : "#9172dc80";
      ctx.lineWidth = run.id === choice ? 3 : 1;
      ctx.strokeRect(x, y, r - x, t - y);
    }
  }, [direct, choice, runs]);
  function switchMode(k: string) {
    select(k);
    choose(-1);
    write(k === "Add text" ? "Approved" : "");
    warn("");
    say("");
    tint(initial(k));
    draft.current = [];
  }
  function selectItem(index: number) {
    choose(index);
    write(
      direct
        ? (runs.find((x) => x.id === index)?.text ?? "")
        : (items.find((x) => x.index === index)?.label ?? ""),
    );
  }
  async function commit(command: Action["command"], points: Point[] = []) {
    if (!bytes || !pdf.current || !view.current || busy) return;
    const v = view.current,
      documentProxy = pdf.current;
    working("Applying change…");
    warn("");
    say("");
    try {
      let changed: DocBytes,
        message = "";
      if (direct) {
        if (choice < 0) throw Error("Select an existing text object.");
        if (command === "edit" && !value.trim()) throw Error("Use Delete text to remove this object.");
        const next = await textLayer(bytes, page, { id: choice, text: command === "remove" ? "" : value });
        if (command === "edit") {
          const check = await textLayer(next.bytes, page);
          if (!check.runs.some((r) => r.text.trim() === value.trim()))
            throw Error("This font cannot encode the replacement. The original was kept.");
        }
        changed = next.bytes;
      } else {
        const doc = await PDFDocument.load(bytes);
        if (ocr) {
          const engine = await import("./ocr");
          message = await engine.recognize(doc, documentProxy, working, abort.current!.signal);
        } else
          await apply(doc, page, v, { kind: mode, points, value, ink, index: choice, command, size, picture });
        changed = await doc.save();
      }
      if (changed.length > 75_000_000) throw Error("This edit exceeds the 75 MB output limit.");
      track((prev) => {
        const next = [...prev, bytes].slice(-8);
        while (next.length > 1 && next.reduce((n, x) => n + x.length, 0) > 70_000_000) next.shift();
        return next;
      });
      load(changed);
      say(message || "Change applied. Download to save your copy.");
      if (book || url) write("");
    } catch (e) {
      warn(errorText(e));
      if (base.current) canvas.current?.getContext("2d")?.drawImage(base.current, 0, 0);
    } finally {
      working("");
    }
  }
  async function insert(file?: File) {
    if (!file) return;
    warn("");
    image("");
    try {
      if (file.size > 8_000_000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw Error("Choose a PNG, JPEG or WebP up to 8 MB.");
      const img = await createImageBitmap(file);
      const c = document.createElement("canvas"),
        factor = Math.min(1, 1800 / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * factor));
      c.height = Math.max(1, Math.round(img.height * factor));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      img.close();
      image(c.toDataURL("image/png"));
    } catch (e) {
      warn(errorText(e));
    }
  }
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || busy || !view.current || !base.current || book || ocr) return;
    const c = e.currentTarget,
      rect = c.getBoundingClientRect(),
      clamp = (a: number) => Math.min(1, Math.max(0, a));
    const p: Point = [clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height)];
    if (e.type === "pointerdown") {
      if (direct) {
        const [x, y] = view.current.convertToPdfPoint(p[0] * c.width, p[1] * c.height);
        const match = runs.find(
          ({ bounds: [l, b, r, t] }) => x >= l - 2 && x <= r + 2 && y >= b - 2 && y <= t + 2,
        );
        if (match) selectItem(match.id);
        return;
      }
      if (url && choice !== -1) {
        warn("Select New entry before drawing another link.");
        return;
      }
      c.setPointerCapture(e.pointerId);
      draft.current = [p];
      return;
    }
    if (!draft.current.length || !c.hasPointerCapture(e.pointerId)) return;
    const ctx = c.getContext("2d")!,
      a = draft.current[0];
    ctx.drawImage(base.current, 0, 0);
    if (e.type === "pointercancel") {
      draft.current = [];
      return;
    }
    if (!pointMode) {
      if (mode === "Freehand") {
        if (draft.current.length < 1600) draft.current.push(p);
      } else draft.current = [a, p];
    }
    if (e.type === "pointerup") {
      c.releasePointerCapture(e.pointerId);
      void commit("add", draft.current);
      draft.current = [];
      return;
    }
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (["Freehand", "Line", "Arrow"].includes(mode)) {
      ctx.moveTo(a[0] * c.width, a[1] * c.height);
      for (const pt of draft.current) ctx.lineTo(pt[0] * c.width, pt[1] * c.height);
    } else if (!pointMode)
      ctx.rect(a[0] * c.width, a[1] * c.height, (p[0] - a[0]) * c.width, (p[1] - a[1]) * c.height);
    ctx.stroke();
    ctx.restore();
  }
  const locked = !!busy || !pages;
  const entries = direct ? runs.map((r) => ({ index: r.id, label: r.text, level: 0 })) : items;
  return (
    <div className="pdf-editor lab" aria-busy={!!busy}>
      <div className="visual-row pdf-bar">
        <label className="field">
          <span className="sr-only">Editing tool</span>
          <select
            aria-label="Editing tool"
            value={mode}
            disabled={locked}
            onChange={(e) => switchMode(e.target.value)}
          >
            {tools.map((t) => (
              <option key={t} value={t}>
                {labels[t] ?? t}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label="Page number"
          value={page}
          disabled={locked}
          onChange={(e) => {
            go(+e.target.value);
            say("");
          }}
        >
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i}>
              Page {i + 1} / {pages}
            </option>
          ))}
        </select>
        <button
          className="icon-button"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => scale(zoom - 0.5)}
        >
          <ZoomOut size={18} />
        </button>
        <button
          className="icon-button"
          aria-label="Zoom in"
          disabled={zoom >= 3}
          onClick={() => scale(zoom + 0.5)}
        >
          <ZoomIn size={18} />
        </button>
        <button
          className="button button-outline"
          disabled={locked || !history.length}
          onClick={() => {
            load(history.at(-1));
            track(history.slice(0, -1));
            say("Change undone.");
          }}
        >
          <Undo2 size={16} />
          Undo
        </button>
        <button
          className="button button-primary"
          disabled={locked || !bytes || !history.length}
          onClick={() => {
            if (bytes) save("edited.pdf", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
          }}
        >
          <Download size={16} />
          Download PDF
        </button>
      </div>
      {busy && <p role="status">{busy}</p>}
      {issue && (
        <p role="alert" className="form-error">
          {issue}
        </p>
      )}
      {!busy && notice && <small role="status">{notice}</small>}
      <div className="edit-surface">
        <div className="page-frame">
          <canvas
            aria-label="PDF page preview"
            ref={canvas}
            style={{
              width: zoom === 1 ? "auto" : 100 * zoom + "%",
              maxHeight: zoom === 1 ? "57dvh" : "none",
              maxWidth: zoom === 1 ? "100%" : "none",
              touchAction: book || ocr ? "auto" : "none",
            }}
            onPointerDown={draw}
            onPointerMove={draw}
            onPointerUp={draw}
            onPointerCancel={draw}
          />
        </div>
        <fieldset disabled={locked} className="lab">
          <strong>{labels[mode] ?? mode}</strong>
          {(book || url || direct) && (
            <label className="field">
              {direct ? "Text on page" : book ? "Document outline" : "Links on this page"}
              <select value={choice} onChange={(e) => selectItem(+e.target.value)}>
                {!direct && <option value={-1}>New entry</option>}
                {entries.map((item) => (
                  <option key={item.index} value={item.index}>
                    {"· ".repeat(item.level)}
                    {item.label.slice(0, 90)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {direct && !entries.length && !busy && (
            <p>No editable page text found. Use OCR on image-only scans.</p>
          )}
          {(direct || book || url || mode === "Add text" || mode === "Note") && (
            <label className="field">
              {direct
                ? "Replacement"
                : book
                  ? "Bookmark title"
                  : url
                    ? "Web address"
                    : mode === "Note"
                      ? "Comment"
                      : "New text"}
              <input
                value={value}
                disabled={direct && choice === -1}
                placeholder={url ? "https://example.com" : ""}
                maxLength={2000}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          {mode === "Image" && (
            <>
              <label className="field">
                Logo or image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void insert(e.target.files?.[0])}
                />
              </label>
              {picture && <img src={picture} alt="Selected logo" style={{ maxHeight: 65, maxWidth: "100%" }} />}
            </>
          )}
          {mode === "Add text" || ["Freehand", "Box", "Line", "Arrow"].includes(mode) ? (
            <Range
              name={mode === "Add text" ? "Font size" : "Stroke weight"}
              min={6}
              max={60}
              value={size}
              onChange={setSize}
            />
          ) : null}
          {!book && !direct && !ocr && !["Image", "Whiteout", "Note"].includes(mode) && (
            <Color name="Color" value={ink} onChange={tint} />
          )}
          {book && choice < 0 && (
            <button className="button button-primary" onClick={() => void commit("add")}>
              Add bookmark
            </button>
          )}
          {(book || direct || url) && choice >= 0 && (
            <div className="visual-row">
              <button className="button button-primary" onClick={() => void commit("edit")}>
                {direct ? "Replace text" : book ? "Rename bookmark" : "Update link"}
              </button>
              <button className="button button-outline" onClick={() => void commit("remove")}>
                {direct ? "Delete text" : book ? "Remove branch" : "Remove link"}
              </button>
            </div>
          )}
          {ocr && (
            <button className="button button-primary" onClick={() => void commit("add")}>
              Recognize English text
            </button>
          )}
          <small>{directions[mode] ?? "Drag from one corner to the other to mark a region."}</small>
        </fieldset>
      </div>
    </div>
  );
}
