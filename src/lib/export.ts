import { content, normal } from "./text";
import type { StudySet } from "./types";

const file = (name: string) => name.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, " ").replace(/ +/g, " ").trim().slice(0, 80) || "study set";
export function save(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function markdown(s: StudySet): string {
  const out = [`# ${s.title}`, ""];
  for (const n of s.notes) out.push(`## ${n.heading}`, "", ...n.points.map((p) => `- ${p}`), "");
  if (s.terms.length) out.push("## Key terms", "", ...s.terms.map((t) => `- **${t.term}**: ${t.definition}`), "");
  if (s.questions.length) {
    out.push("## Practice questions", "");
    s.questions.forEach((q, i) => out.push(`${i + 1}. ${q.prompt}`, ...q.options.map((o, j) => `   - ${String.fromCharCode(65 + j)}. ${o}`), ""));
    out.push("### Answers", "", ...s.questions.map((q, i) => `${i + 1}. ${String.fromCharCode(65 + q.answer)}. ${q.explanation}`), "");
  }
  return out.join("\n");
}
export function csv(s: StudySet): string {
  const cell = (v: string) => { const t = /^[=+\-@\t]/.test(v) ? "'" + v : v; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return "\ufeff" + [["Front", "Back", "Section"], ...s.cards.map((c) => [c.front, c.back, s.sections[c.section]?.title ?? ""])].map((r) => r.map(cell).join(",")).join("\r\n");
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\$\$?([^$]+?)\$\$?/g, (m, f: string) => (isMath(f) ? `\\(${f}\\)` : m)).replace(/\n/g, "<br>");
/** Tells $x^2$ apart from "between $5 and $10". */
export const isMath = (f: string) => /[\\^_=]/.test(f) || /^\s*[A-Za-z]\s*$/.test(f);

async function sha1(s: string) { const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s))); return h; }

/** Builds a real Anki package. Importing it again updates the same cards instead of adding copies. */
export async function anki(s: StudySet, locate?: (f: string) => string): Promise<Uint8Array> {
  const [{ default: init }, { default: JSZip }] = await Promise.all([import("sql.js"), import("jszip")]);
  const SQL = await init(locate ? { locateFile: locate } : undefined), db = new SQL.Database();
  const now = Date.now(), sec = Math.floor(now / 1000), created = Date.parse(s.createdAt) || now, deck = created, model = 1607392319;
  db.run(`create table col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
    create table notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
    create table cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
    create table revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
    create table graves (usn integer not null, oid integer not null, type integer not null);
    create index ix_notes_usn on notes (usn); create index ix_cards_usn on cards (usn); create index ix_revlog_usn on revlog (usn); create index ix_cards_nid on cards (nid); create index ix_cards_sched on cards (did, queue, due); create index ix_revlog_cid on revlog (cid); create index ix_notes_csum on notes (csum);`);
  const d = (id: number, name: string) => ({ id, name, mod: sec, usn: -1, desc: "", dyn: 0, conf: 1, collapsed: false, browserCollapsed: false, extendNew: 0, extendRev: 0, newToday: [0, 0], revToday: [0, 0], lrnToday: [0, 0], timeToday: [0, 0] });
  const fld = (name: string, ord: number) => ({ name, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] });
  const models = { [model]: { id: model, name: "Study card", type: 0, mod: sec, usn: -1, sortf: 0, did: deck, vers: [], tags: [], req: [[0, "any", [0]]], flds: [fld("Front", 0), fld("Back", 1), fld("Section", 2)], tmpls: [{ name: "Card 1", ord: 0, qfmt: "{{Front}}", afmt: "{{FrontSide}}<hr id=answer>{{Back}}<p class=src>{{Section}}</p>", bqfmt: "", bafmt: "", did: null }], css: ".card{font-family:Georgia,serif;font-size:21px;text-align:center;line-height:1.5}.src{font-size:14px;opacity:.6}", latexPre: "", latexPost: "" } };
  const dconf = { 1: { id: 1, name: "Default", mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false, new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true }, rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200 }, lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 } } };
  const conf = { activeDecks: [1], curDeck: 1, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true, curModel: String(model), nextPos: s.cards.length + 1, sortType: "noteFld", sortBackwards: false, addToCur: true };
  db.run("insert into col values (1,?,?,?,11,0,0,0,?,?,?,?,'{}')", [sec, now, now, JSON.stringify(conf), JSON.stringify(models), JSON.stringify({ 1: d(1, "Default"), [deck]: d(deck, s.title.replace(/::/g, " ")) }), JSON.stringify(dconf)]);
  for (const [i, c] of s.cards.entries()) {
    const front = esc(c.front), h = await sha1(front), csum = (h[0] << 24 | h[1] << 16 | h[2] << 8 | h[3]) >>> 0, id = created + i;
    db.run("insert into notes values (?,?,?,?,-1,'',?,?,?,0,'')", [id, c.id.replace(/-/g, "").slice(0, 16), model, sec, [front, esc(c.back), esc(s.sections[c.section]?.title ?? "")].join("\x1f"), front, csum]);
    db.run("insert into cards values (?,?,?,0,?,-1,0,0,?,0,0,0,0,0,0,0,0,'')", [id, id, deck, sec, i + 1]);
  }
  const zip = new JSZip();
  zip.file("collection.anki2", db.export()); zip.file("media", "{}");
  db.close();
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export async function download(s: StudySet, kind: "anki" | "markdown" | "csv" | "json") {
  const n = file(s.title);
  if (kind === "markdown") save(`${n}.md`, markdown(s), "text/markdown");
  else if (kind === "csv") save(`${n}.csv`, csv(s), "text/csv");
  else if (kind === "json") save(`${n}.json`, JSON.stringify(s), "application/json");
  else { const wasm = (await import("sql.js/dist/sql-wasm-browser.wasm?url")).default; save(`${n}.apkg`, (await anki(s, () => wasm)) as BlobPart, "application/octet-stream"); }
}

/** Sentences in the source that best explain a card, for "Show in source". */
export function locate(text: string, probe: string): number {
  const want = new Set(content(probe)); let best = -1, score = 0;
  text.split("\n").forEach((p, i) => { const c = content(p); let n = 0; for (const w of new Set(c)) if (want.has(w)) n++; const s = n / Math.sqrt(c.length + 4) + (normal(p).includes(normal(probe).slice(0, 80)) ? 2 : 0); if (s > score) { score = s; best = i; } });
  return best;
}
