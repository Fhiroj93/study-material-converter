import { words } from "./text";
import type { Section } from "./types";

export interface Line { text: string; /** Font size, when the format has one */ size?: number; bold?: boolean; page?: number; heading?: boolean }

const NUMBERED = /^(?:chapter|unit|module|lesson|part|section)\s+[\dIVX]+\b|^\d{1,2}(?:\.\d{1,2}){0,2}\.?\s+\p{Lu}/iu;

/** Removes page numbers and headers that repeat on many pages. */
export function dropRepeats(lines: Line[]): Line[] {
  const pages = new Set(lines.map((l) => l.page)).size;
  if (pages < 4) return lines.filter((l) => !/^\s*(?:page\s+)?\d{1,4}(?:\s*(?:of|\/)\s*\d+)?\s*$/i.test(l.text));
  const key = (t: string) => t.replace(/\d+/g, "#").trim().toLowerCase(), on = new Map<string, Set<number | undefined>>();
  for (const l of lines) { const k = key(l.text); if (k.length < 90) (on.get(k) ?? on.set(k, new Set()).get(k)!).add(l.page); }
  return lines.filter((l) => (on.get(key(l.text))?.size ?? 0) < Math.max(3, pages * 0.4) && !/^\s*(?:page\s+)?\d{1,4}\s*$/i.test(l.text));
}

/** Groups lines under headings, using the format's own headings or else the font size. */
export function toSections(raw: Line[], fallback: string): Section[] {
  const lines = dropRepeats(raw).filter((l) => l.text.trim());
  const weight = new Map<number, number>();
  for (const l of lines) if (l.size) { const s = Math.round(l.size * 2) / 2; weight.set(s, (weight.get(s) ?? 0) + l.text.length); }
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const isHeading = (l: Line) => {
    if (l.heading !== undefined) return l.heading;
    const t = l.text.trim(), n = words(t).length;
    if (!n || n > 14 || t.length > 110 || /[.,;:]$/.test(t) || /^[-•*▪]/.test(t) || !/\p{L}{2}/u.test(t)) return false;
    if (l.size && body) return l.size >= body * 1.15 || (!!l.bold && l.size >= body * 0.98 && (NUMBERED.test(t) || n <= 8));
    return NUMBERED.test(t) || (n <= 10 && t === t.toUpperCase() && /\p{Lu}{3}/u.test(t));
  };
  const out: Section[] = [];
  let cur: Section = { title: fallback, text: "", page: lines[0]?.page }, lastHeading = false;
  for (const l of lines) {
    const t = l.text.trim();
    if (isHeading(l)) {
      // A long title can wrap over two lines.
      if (lastHeading && !cur.text && l.heading === undefined && l.page === cur.page) { cur.title = `${cur.title} ${t}`; continue; }
      if (cur.text.trim()) out.push(cur);
      cur = { title: t, text: "", page: l.page };
      lastHeading = true;
    } else {
      const joins = cur.text && !/[.!?:।]\n?$/.test(cur.text) && /^[\p{Ll}(]/u.test(t);
      cur.text = joins ? cur.text.replace(/(\p{L})-\n$/u, "$1").replace(/\n$/, cur.text.endsWith("-\n") ? "" : " ") + t + "\n" : cur.text + t + "\n";
      lastHeading = false;
    }
  }
  if (cur.text.trim()) out.push(cur);
  // Very small parts read better joined to the one before.
  const merged: Section[] = [];
  for (const s of out) { const prev = merged.at(-1); if (prev && words(s.text).length < 15 && words(prev.text).length < 400) prev.text += `\n${s.title}: ${s.text}`; else merged.push({ ...s, text: s.text.trim() }); }
  return merged.flatMap(split);
}

/** Documents without headings are cut into parts of a readable size. */
function split(s: Section): Section[] {
  const MAX = 900, total = words(s.text).length;
  if (total <= MAX * 1.4) return [s];
  const parts: string[] = [""];
  for (const p of s.text.split("\n")) { if (words(parts.at(-1)!).length >= MAX) parts.push(""); parts[parts.length - 1] += p + "\n"; }
  return parts.filter((p) => p.trim()).map((text, i, a) => ({ ...s, title: a.length > 1 ? `${s.title}, part ${i + 1}` : s.title, text: text.trim() }));
}
