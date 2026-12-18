import {
  PDFDocument,
  PDFDict,
  PDFArray,
  PDFName,
  PDFHexString,
  PDFString,
  PDFNumber,
  PDFRef,
  rgb,
  degrees,
} from "pdf-lib";
import type { PageViewport } from "pdfjs-dist";
const key = PDFName.of;
const decoded = (s: unknown) => (s instanceof PDFString || s instanceof PDFHexString ? s.decodeText() : "");
const dict = (d: PDFDict, k: string) => d.lookupMaybe(key(k), PDFDict);
export type Item = { index: number; label: string; level: number };
function outline(doc: PDFDocument) {
  const nodes: { d: PDFDict; level: number; parent: PDFDict }[] = [];
  const seen = new Set<PDFDict>();
  function walk(parent: PDFDict, level: number) {
    if (level > 60) throw Error("This outline has too many nested levels.");
    let d = dict(parent, "First");
    while (d) {
      if (seen.has(d) || nodes.length > 5000) throw Error("This outline is cyclic or too large.");
      seen.add(d);
      nodes.push({ d, level, parent });
      walk(d, level + 1);
      d = dict(d, "Next");
    }
  }
  const root = dict(doc.catalog, "Outlines");
  if (root) walk(root, 0);
  return nodes;
}
function links(doc: PDFDocument, page: number) {
  const annots = doc.getPage(page).node.Annots();
  const rows: { index: number; url: string; obj: PDFDict }[] = [];
  if (annots)
    for (let i = 0; i < annots.size(); i++) {
      const obj = doc.context.lookup(annots.get(i));
      if (!(obj instanceof PDFDict) || obj.lookup(key("Subtype")) !== key("Link")) continue;
      const a = dict(obj, "A");
      if (a?.lookup(key("S")) === key("URI")) rows.push({ index: i, obj, url: decoded(a.lookup(key("URI"))) });
    }
  return rows;
}
export function listItems(doc: PDFDocument, page: number, book: boolean): Item[] {
  return book
    ? outline(doc).map(({ d, level }, index) => ({
        index,
        level,
        label: decoded(d.lookup(key("Title"))) || "Untitled",
      }))
    : links(doc, page).map(({ index, url }) => ({ index, label: url, level: 0 }));
}
export type Point = [number, number];
export type Action = {
  kind: string;
  points: Point[];
  value: string;
  ink: string;
  index: number;
  command: "add" | "edit" | "remove";
  size: number;
  picture?: string;
};
function bookmarks(doc: PDFDocument, page: number, a: Action) {
  const ctx = doc.context;
  let root = dict(doc.catalog, "Outlines");
  const title = PDFHexString.fromText(a.value.trim());
  if (a.command !== "remove" && !a.value.trim()) throw Error("Enter a bookmark title.");
  if (a.command === "add") {
    if (!root) {
      root = ctx.obj({ Type: "Outlines" });
      doc.catalog.set(key("Outlines"), ctx.register(root));
    }
    const last = dict(root, "Last");
    const item = ctx.obj({
      Parent: doc.catalog.get(key("Outlines")),
      Title: title,
      Dest: [doc.getPage(page).ref, "Fit"],
    });
    const ref = ctx.register(item);
    if (last) {
      item.set(key("Prev"), root.get(key("Last"))!);
      last.set(key("Next"), ref);
    } else root.set(key("First"), ref);
    root.set(key("Last"), ref);
  } else {
    const item = outline(doc)[a.index];
    if (!item) throw Error("Select a bookmark.");
    const { d, parent } = item;
    if (a.command === "edit") {
      d.set(key("Title"), title);
      return;
    }
    const prev = dict(d, "Prev"),
      next = dict(d, "Next");
    const update = (target: PDFDict, k: string, val: ReturnType<PDFDict["get"]>) =>
      val ? target.set(key(k), val) : target.delete(key(k));
    update(prev ?? parent, prev ? "Next" : "First", d.get(key("Next")));
    update(next ?? parent, next ? "Prev" : "Last", d.get(key("Prev")));
  }
  if (!root) return;
  const nodes = outline(doc);
  if (!nodes.length) {
    doc.catalog.delete(key("Outlines"));
    return;
  }
  const count = new Map<PDFDict, number>();
  for (const { d, parent } of nodes.reverse()) {
    const open = (d.lookupMaybe(key("Count"), PDFNumber)?.asNumber() ?? 0) >= 0;
    const n = count.get(d) ?? 0;
    if (n) d.set(key("Count"), PDFNumber.of(open ? n : -n));
    else d.delete(key("Count"));
    count.set(parent, (count.get(parent) ?? 0) + 1 + (open ? n : 0));
  }
  root.set(key("Count"), PDFNumber.of(count.get(root) ?? 0));
}
export async function apply(doc: PDFDocument, page: number, view: Pick<PageViewport,"width"|"height"|"rotation"|"convertToPdfPoint">, a: Action) {
  const sheet = doc.getPage(page),
    ctx = doc.context;
  const toPdf = ([x, y]: Point) => {
    const [px, py] = view.convertToPdfPoint(x * view.width, y * view.height);
    return { x: px, y: py };
  };
  const first = a.points[0] ?? [0, 0],
    last = a.points.at(-1) ?? first;
  const x1 = Math.min(first[0], last[0]),
    x2 = Math.max(first[0], last[0]),
    y1 = Math.min(first[1], last[1]),
    y2 = Math.max(first[1], last[1]);
  const corners = [toPdf([x1, y1]), toPdf([x2, y1]), toPdf([x1, y2]), toPdf([x2, y2])];
  const Rect = [
    Math.min(...corners.map((p) => p.x)),
    Math.min(...corners.map((p) => p.y)),
    Math.max(...corners.map((p) => p.x)),
    Math.max(...corners.map((p) => p.y)),
  ];
  const [x, y, r, t] = Rect,
    width = r - x,
    height = t - y;
  const C = [1, 3, 5].map((i) => parseInt(a.ink.slice(i, i + 2), 16) / 255);
  const color = rgb(C[0], C[1], C[2]);
  const add = (d: PDFDict) => sheet.node.addAnnot(ctx.register(d));
  const origin = toPdf(first),
    rotate = degrees(view.rotation);
  if (a.kind === "Bookmarks") {
    bookmarks(doc, page, a);
    return;
  }
  if (a.kind === "Web link") {
    const item = links(doc, page).find((l) => l.index === a.index);
    if (a.command !== "add" && !item) throw Error("Select a link.");
    if (a.command === "remove") {
      sheet.node.Annots()!.remove(a.index);
      return;
    }
    let url: URL;
    try {
      url = new URL(a.value.trim());
    } catch {
      throw Error("Enter a full web URL.");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
      throw Error("Use HTTP or HTTPS without credentials.");
    const A = ctx.obj({ S: "URI", URI: PDFString.of(url.href.replaceAll("(", "%28").replaceAll(")", "%29")) });
    if (a.command === "edit") {
      item!.obj.set(key("A"), A);
      return;
    }
    if (width < 1 || height < 1) throw Error("Drag to select the link region.");
    add(ctx.obj({ Type: "Annot", Subtype: "Link", Rect, Border: [0, 0, 1], C, A, F: 4 }));
    return;
  }
  if (a.kind === "Note") {
    if (!a.value.trim()) throw Error("Enter your comment.");
    add(
      ctx.obj({
        Type: "Annot",
        Subtype: "Text",
        Name: "Comment",
        Rect: [origin.x, origin.y - 18, origin.x + 18, origin.y],
        Contents: PDFHexString.fromText(a.value),
        C: [1, 0.8, 0.15],
        F: 4,
      }),
    );
    return;
  }
  if (a.kind === "Add text" || a.kind === "Check") {
    if (!a.value.trim() && a.kind === "Add text") throw Error("Enter some text.");
    if (a.kind === "Check") {
      const [u, v] = first;
      const mid = toPdf([u + 0.012, v + 0.012]);
      sheet.drawLine({ start: origin, end: mid, color, thickness: 2 });
      sheet.drawLine({ start: mid, end: toPdf([u + 0.04, v - 0.015]), color, thickness: 2 });
      return;
    }
    sheet.drawText(a.value, { ...origin, color, size: a.size, rotate });
    return;
  }
  if (["Freehand", "Arrow", "Line"].includes(a.kind)) {
    if (a.points.length < 2) throw Error("Drag a stroke on the page.");
    const line = (start: Point, end: Point) =>
      sheet.drawLine({ start: toPdf(start), end: toPdf(end), color, thickness: a.size / 6 });
    if (a.kind === "Freehand") a.points.slice(1).forEach((pt, i) => line(a.points[i], pt));
    else line(first, last);
    if (a.kind === "Arrow") {
      const angle = Math.atan2((last[1] - first[1]) * view.height, (last[0] - first[0]) * view.width);
      for (const side of [-0.5, 0.5])
        line(last, [
          last[0] - 0.035 * Math.cos(angle + side),
          last[1] - (0.035 * Math.sin(angle + side) * view.width) / view.height,
        ]);
    }
    return;
  }
  if (width < 1 || height < 1) throw Error("Drag a larger rectangle on the page.");
  if (a.kind === "Whiteout") {
    sheet.drawRectangle({ x, y, width, height, color: rgb(1, 1, 1) });
    return;
  }
  if (a.kind === "Box") {
    sheet.drawRectangle({ x, y, width, height, borderColor: color, borderWidth: a.size / 6 });
    return;
  }
  if (a.kind === "Image") {
    if (!a.picture) throw Error("Choose a logo or photo first.");
    const img = await doc.embedPng(a.picture);
    const [w, h] = view.rotation % 180 ? [height, width] : [width, height];
    sheet.drawImage(img, { ...corners[2], ...img.scaleToFit(w, h), rotate });
    return;
  }
  if (!["StrikeOut", "Underline", "Highlight"].includes(a.kind)) throw Error("Pick an annotation.");
  add(
    ctx.obj({
      Type: "Annot",
      Subtype: a.kind,
      Rect,
      QuadPoints: corners.flatMap((p) => [p.x, p.y]),
      C,
      CA: a.kind === "Highlight" ? 0.42 : 1,
      F: 4,
    }),
  );
}
