import { useEffect, useRef, useState } from "react";
import { download, locate } from "../lib/export";
import type { StudySet } from "../lib/types";
import { Confirm, plural, Rich } from "../ui";
import Cards, { due } from "./Cards";
import Quiz from "./Quiz";

const TABS = ["Notes", "Key terms", "Flashcards", "Quiz", "Source"] as const;
type Tab = (typeof TABS)[number];
export default function SetView({ set, change, remove }: { set: StudySet; change(s: StudySet): void; remove(): void }) {
  const [tab, setTab] = useState<Tab>("Notes"), [mark, setMark] = useState<{ section: number; line: number } | null>(null), [error, setError] = useState(""), [q, setQ] = useState(""), [hide, setHide] = useState(false);
  const target = useRef<HTMLElement>(null);
  const source = (section: number, probe: string) => { setMark({ section, line: probe ? locate(set.sections[section]?.text ?? "", probe) : -1 }); setTab("Source"); };
  useEffect(() => { if (tab === "Source" && mark) target.current?.scrollIntoView({ block: "center" }); }, [tab, mark]);
  const get = async (k: Parameters<typeof download>[1]) => { setError(""); try { await download(set, k); } catch (e) { console.error(e); setError("The file couldn't be made. Reload the page and try again."); } };
  const ready = due(set.cards).length;
  return (
    <main className="set">
      <header><a href="#" className="back">All study sets</a><input className="title" aria-label="Title" value={set.title} onChange={(e) => change({ ...set, title: e.target.value })} />
        <div className="acts"><button onClick={() => get("anki")} disabled={!set.cards.length}>Anki deck</button><button onClick={() => { setTab("Notes"); setTimeout(() => print(), 50); }}>Print or PDF</button>
          <details className="menu"><summary>More</summary><div><button onClick={() => get("markdown")}>Download as Markdown</button><button onClick={() => get("csv")}>Cards as CSV</button><button onClick={() => get("json")}>Backup file</button><Confirm sure="Yes, delete it" onYes={remove}>Delete study set</Confirm></div></details></div></header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="tabs" role="tablist" aria-label="Study material" onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { const n = TABS[(TABS.indexOf(tab) + d + TABS.length) % TABS.length]; setTab(n); document.getElementById("t-" + n)?.focus(); } }}>{TABS.map((t) => <button key={t} id={"t-" + t} role="tab" aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} onClick={() => { setTab(t); setMark(null); }}>{t}{t === "Flashcards" && ready > 0 && <span className="badge">{ready}</span>}</button>)}</div>
      <div className={`paper ${tab === "Notes" || tab === "Source" ? "ruled" : ""}`} role="tabpanel" aria-labelledby={"t-" + tab}>
        {tab === "Notes" && (set.notes.length ? <article className="notes"><h1 className="printonly">{set.title}</h1>{set.notes.map((n, i) => <section key={i}><h2>{n.heading}</h2><ul>{n.points.map((p, j) => <li key={j}><Rich>{p}</Rich></li>)}</ul><button className="text" onClick={() => source(n.section, "")}>Show in source{set.sections[n.section]?.page ? `, page ${set.sections[n.section].page}` : ""}</button></section>)}</article> : <div className="empty"><h2>No notes could be made</h2><p>The text may be too short. Read it under Source.</p></div>)}
        {tab === "Key terms" && (set.terms.length ? <><div className="tools"><input type="search" aria-label="Search terms" placeholder="Search terms" value={q} onChange={(e) => setQ(e.target.value)} /><label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />Hide definitions to test yourself</label></div><dl className={hide ? "terms hide" : "terms"}>{set.terms.filter((t) => `${t.term} ${t.definition}`.toLowerCase().includes(q.toLowerCase())).map((t) => <div key={t.term} tabIndex={hide ? 0 : undefined}><dt><Rich>{t.term}</Rich></dt><dd><Rich>{t.definition}</Rich></dd></div>)}</dl></> : <div className="empty"><h2>No definitions found</h2><p>Basic mode looks for lines like &ldquo;Osmosis: movement of water&hellip;&rdquo;. Try again with AI switched on.</p></div>)}
        {tab === "Flashcards" && <Cards set={set} change={change} source={source} />}
        {tab === "Quiz" && <Quiz set={set} change={change} source={source} />}
        {tab === "Source" && <article className="notes source">{set.sections.map((s, i) => <section key={i} ref={mark?.section === i && mark.line < 0 ? target : undefined}><h2>{s.title}{s.page && <small> page {s.page}</small>}</h2>{s.text.split("\n").map((p, j) => { const hit = mark?.section === i && mark.line === j; return p.trim() && <p key={j} ref={hit ? (target as React.RefObject<HTMLParagraphElement>) : undefined}>{hit ? <mark>{p}</mark> : p}</p>; })}</section>)}</article>}
      </div>
      <p className="made">{plural(set.sections.length, "section")} from {set.source}. {set.madeWith === "ai" ? "Written with AI, which can make mistakes. Use Show in source to check anything important." : "Picked from the document's own sentences, without AI."}</p>
    </main>
  );
}
