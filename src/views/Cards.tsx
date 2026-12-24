import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createEmptyCard, fsrs, Rating, type Card as Memory, type Grade } from "ts-fsrs";
import type { Flashcard, StudySet } from "../lib/types";
import { plural, Rich } from "../ui";

const schedule = fsrs({ request_retention: 0.9 });
/** Backups and older saves hold dates as text. */
const revive = (m?: Memory): Memory => (m ? { ...m, due: new Date(m.due), last_review: m.last_review ? new Date(m.last_review) : undefined } : createEmptyCard());
export const due = (cards: Flashcard[], now = Date.now()) => cards.filter((c) => !c.memory || +new Date(c.memory.due) <= now);
const wait = (to: Date) => { const m = Math.max(1, Math.round((+to - Date.now()) / 60_000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : m < 43200 ? plural(Math.round(m / 1440), "day") : `${Math.round(m / 43200)} mo`; };
const GRADES: [Grade, string][] = [[Rating.Again, "Forgot"], [Rating.Hard, "Hard"], [Rating.Good, "Good"], [Rating.Easy, "Easy"]];

export default function Cards({ set, change, source }: { set: StudySet; change(s: StudySet): void; source(section: number, probe: string): void }) {
  const [queue, setQueue] = useState<string[]>(() => due(set.cards).slice(0, 30).map((c) => c.id));
  const [shown, setShown] = useState(false), [edit, setEdit] = useState<Flashcard | null>(null), [list, setList] = useState(false), [done, setDone] = useState(0);
  const card = set.cards.find((c) => c.id === queue[0]);
  const options = useMemo(() => (card ? schedule.repeat(revive(card.memory), new Date()) : null), [card]);
  const box = useRef<HTMLButtonElement>(null);
  const grade = useCallback((g: Grade) => {
    if (!card || !options) return;
    const memory = options[g].card;
    change({ ...set, cards: set.cards.map((c) => (c.id === card.id ? { ...c, memory } : c)) });
    // A forgotten card comes back later in the same session.
    setQueue((q) => (g === Rating.Again ? [...q.slice(1, 5), q[0], ...q.slice(5)] : q.slice(1)));
    if (g !== Rating.Again) setDone((n) => n + 1);
    setShown(false);
  }, [card, options, set, change]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (edit || list || (e.target as HTMLElement).matches("input,textarea,select") || e.ctrlKey || e.metaKey) return; if (!shown && (e.key === " " || e.key === "Enter") && !(e.target as HTMLElement).matches(".review button, .review a")) { e.preventDefault(); setShown(true); } else if (shown && /^[1-4]$/.test(e.key)) grade(GRADES[Number(e.key) - 1][0]); };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, [shown, grade, edit, list]);
  const save = (c: Flashcard) => { const old = set.cards.some((x) => x.id === c.id); change({ ...set, cards: old ? set.cards.map((x) => (x.id === c.id ? c : x)) : [...set.cards, c] }); setEdit(null); };

  if (edit) return <form className="cardform" onSubmit={(e) => { e.preventDefault(); if (edit.front.trim() && edit.back.trim()) save({ ...edit, checked: undefined }); }}><h2>{set.cards.some((c) => c.id === edit.id) ? "Edit card" : "New card"}</h2><label>Front<textarea rows={3} value={edit.front} onChange={(e) => setEdit({ ...edit, front: e.target.value })} autoFocus /></label><label>Back<textarea rows={4} value={edit.back} onChange={(e) => setEdit({ ...edit, back: e.target.value })} /></label><div className="acts"><button className="primary">Save card</button><button type="button" onClick={() => setEdit(null)}>Cancel</button></div></form>;
  if (list) return <><div className="acts bar"><button onClick={() => setList(false)}>Back to review</button><button onClick={() => setEdit({ id: crypto.randomUUID(), front: "", back: "", section: 0 })}>New card</button></div><ul className="cardlist">{set.cards.map((c) => <li key={c.id}><div><b><Rich>{c.front}</Rich></b><p><Rich>{c.back}</Rich></p>{c.checked === false && <small className="warn">Not found word for word in your document. Check it.</small>}</div><button className="text" onClick={() => setEdit(c)}>Edit</button><button className="text" onClick={() => { change({ ...set, cards: set.cards.filter((x) => x.id !== c.id) }); setQueue((q) => q.filter((i) => i !== c.id)); }}>Delete</button></li>)}</ul></>;
  if (!card || !options) {
    const later = set.cards.filter((c) => c.memory).map((c) => +new Date(c.memory!.due)).filter((t) => t > Date.now()).sort((a, b) => a - b)[0], more = due(set.cards);
    return <div className="empty"><h2>{done ? `${plural(done, "card")} reviewed` : set.cards.length ? "Nothing to review now" : "No cards yet"}</h2>{more.length > 0 ? <p>{plural(more.length, "more card")} ready when you are.</p> : later ? <p>Your next card is due in {wait(new Date(later))}. Coming back then is what makes it stick.</p> : <p>Add a card of your own to begin.</p>}<div className="acts">{more.length > 0 && <button className="primary" onClick={() => setQueue(more.slice(0, 30).map((c) => c.id))}>Keep going</button>}<button onClick={() => setList(true)}>See all cards</button></div></div>;
  }
  return (
    <div className="review">
      <p className="count">{plural(queue.length, "card")} left <button className="text" onClick={() => setList(true)}>See all cards</button></p>
      <div className="index"><div className="face"><Rich>{card.front}</Rich></div>{shown && <div className="face back" aria-live="polite"><Rich>{card.back}</Rich></div>}</div>
      {shown ? <><div className="grades">{GRADES.map(([g, name], i) => <button key={name} data-g={i + 1} onClick={() => grade(g)}><b>{name}</b><small>{wait(options[g].card.due)}</small></button>)}</div>
        <p className="under">{card.checked === false && <span className="warn">Not found word for word in your document. Check it. </span>}<button className="text" onClick={() => source(card.section, card.back)}>Show in source</button> <button className="text" onClick={() => setEdit(card)}>Edit card</button></p></>
        : <div className="grades one"><button ref={box} className="primary" onClick={() => setShown(true)}>Show answer</button></div>}
      <p className="keys">Keyboard: Space shows the answer, 1 to 4 choose how well you knew it.</p>
    </div>
  );
}
