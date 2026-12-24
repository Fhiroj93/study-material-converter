import { useState } from "react";
import { shuffle } from "../lib/text";
import type { Question, StudySet } from "../lib/types";
import { plural, Rich } from "../ui";

export default function Quiz({ set, change, source }: { set: StudySet; change(s: StudySet): void; source(section: number, probe: string): void }) {
  const [quiz, setQuiz] = useState<Question[] | null>(null), [at, setAt] = useState(0), [picked, setPicked] = useState<Record<string, number>>({}), [size, setSize] = useState(10), [part, setPart] = useState(-1);
  const pool = set.questions.filter((q) => part < 0 || q.section === part), last = set.results.at(-1);
  const start = (list: Question[]) => { setQuiz(shuffle(list, Date.now() & 0x7fffffff)); setAt(0); setPicked({}); };
  if (!set.questions.length) return <div className="empty"><h2>No questions could be made</h2><p>The document has too few clear terms and definitions. Try again with AI switched on.</p></div>;

  if (!quiz) return (
    <div className="quizstart">
      <h2>Test yourself</h2>
      <div className="grid"><label>Part<select value={part} onChange={(e) => setPart(Number(e.target.value))}><option value={-1}>Everything ({set.questions.length})</option>{set.sections.map((s, i) => { const n = set.questions.filter((q) => q.section === i).length; return n ? <option key={i} value={i}>{s.title} ({n})</option> : null; })}</select></label><label>Questions<select value={size} onChange={(e) => setSize(Number(e.target.value))}>{[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}<option value={9999}>All</option></select></label></div>
      <button className="primary" onClick={() => start(shuffle(pool, Date.now() & 0x7fffffff).slice(0, size))}>Start with {plural(Math.min(size, pool.length), "question")}</button>
      {last && <section><h3>Last time: {last.right} of {last.total}</h3>{last.weak.length > 0 && <><p>Read these again before your next try:</p><ul className="weak">{last.weak.map((i) => set.sections[i] && <li key={i}><button className="text" onClick={() => source(i, "")}>{set.sections[i].title}</button></li>)}</ul></>}</section>}
    </div>
  );
  if (at >= quiz.length) {
    const wrong = quiz.filter((q) => picked[q.id] !== q.answer), right = quiz.length - wrong.length;
    return <div className="quizend"><h2>{right} of {quiz.length} correct</h2>{wrong.length ? <><ul className="wrong">{wrong.map((q) => <li key={q.id}><b><Rich>{q.prompt}</Rich></b><p>You chose: <Rich>{q.options[picked[q.id]]}</Rich></p><p className="ok">Answer: <Rich>{q.options[q.answer]}</Rich></p><p><Rich>{q.explanation}</Rich> <button className="text" onClick={() => source(q.section, q.explanation)}>Show in source</button></p></li>)}</ul><div className="acts"><button className="primary" onClick={() => start(wrong)}>Retry the ones you missed</button><button onClick={() => setQuiz(null)}>Done</button></div></> : <><p>Every one right.</p><button className="primary" onClick={() => setQuiz(null)}>Done</button></>}</div>;
  }
  const q = quiz[at], chosen = picked[q.id], answered = chosen !== undefined;
  const next = () => {
    if (at + 1 === quiz.length) { const wrong = quiz.filter((x) => picked[x.id] !== x.answer); change({ ...set, results: [...set.results.slice(-49), { at: new Date().toISOString(), right: quiz.length - wrong.length, total: quiz.length, weak: [...new Set(wrong.map((x) => x.section))] }] }); }
    setAt(at + 1);
  };
  return (
    <div className="question">
      <p className="count">Question {at + 1} of {quiz.length} <button className="text" onClick={() => setQuiz(null)}>Stop</button></p>
      <h2>{q.kind === "truefalse" && <span className="tf">True or false? </span>}<Rich>{q.prompt}</Rich></h2>
      <div className="options" role="group" aria-label="Answers">{q.options.map((o, i) => <button key={i} disabled={answered} data-state={!answered ? "" : i === q.answer ? "right" : i === chosen ? "wrong" : "rest"} onClick={() => setPicked({ ...picked, [q.id]: i })}><span aria-hidden="true">{answered && i === q.answer ? "✓" : answered && i === chosen ? "✗" : String.fromCharCode(65 + i)}</span><span><Rich>{o}</Rich></span></button>)}</div>
      {answered && <div className="explain" role="status"><p><b>{chosen === q.answer ? "Correct." : "Not quite."}</b> <Rich>{q.explanation}</Rich></p>{q.checked === false && <p className="warn">Not found word for word in your document. Check it.</p>}<div className="acts"><button className="primary" onClick={next} autoFocus>{at + 1 === quiz.length ? "See results" : "Next question"}</button><button className="text" onClick={() => source(q.section, q.explanation)}>Show in source</button></div></div>}
    </div>
  );
}
