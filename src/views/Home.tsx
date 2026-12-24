import { useRef, useState } from "react";
import { generateAi, PROVIDERS, type Provider } from "../lib/ai";
import { generateBasic } from "../lib/basic";
import { ACCEPT, readFile, readText } from "../lib/read";
import { SAMPLE } from "../lib/sample";
import { keep, parseBackup, type Settings } from "../lib/store";
import { uid } from "../lib/text";
import { ReadError, type Section, type StudySet } from "../lib/types";
import { plural } from "../ui";
import { due } from "./Cards";

const OCR: [string, string][] = [["eng", "English"], ["eng+hin", "English and Hindi"], ["eng+tam", "English and Tamil"], ["eng+tel", "English and Telugu"], ["eng+ben", "English and Bengali"], ["eng+mar", "English and Marathi"], ["spa", "Spanish"], ["fra", "French"], ["deu", "German"], ["por", "Portuguese"], ["ara", "Arabic"], ["ind", "Indonesian"]];

export default function Home({ sets, settings: s, setSettings, add }: { sets: StudySet[] | null; settings: Settings; setSettings(s: Settings): void; add(s: StudySet): Promise<void> }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(""), [error, setError] = useState(""), [over, setOver] = useState(false), [paste, setPaste] = useState(false), [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null), stop = useRef<AbortController | null>(null);
  const ai = s.ai, p = PROVIDERS[ai.provider], ready = !s.useAi || ai.provider === "ollama" || !!ai.key || (ai.provider === "openai" && !!ai.baseUrl);
  const setAi = (x: Partial<typeof ai>) => setSettings({ ...s, ai: { ...ai, ...x } });

  async function make(title: string, source: string, read: () => Promise<Section[]>) {
    if (!ready) { setError("Add an API key in AI settings, or switch AI off."); return; }
    setError(""); setNote(""); setBusy("Reading…"); stop.current = new AbortController();
    try {
      const sections = await read();
      setBusy("Writing notes and questions…");
      await new Promise((r) => setTimeout(r, 30));
      let made, note = "";
      if (s.useAi) { const r = await generateAi(sections, ai, (d, t) => setBusy(`Writing notes and questions, part ${Math.min(d + 1, t)} of ${t}…`), stop.current.signal); made = r.made; if (r.failed) note = `${plural(r.failed, "part")} used the basic method instead. ${r.reason}`; }
      else made = generateBasic(sections);
      keep();
      await add({ id: uid(), title, source, createdAt: new Date().toISOString(), madeWith: s.useAi ? "ai" : "basic", sections, results: [], ...made });
      setNote(note);
    } catch (e) { if ((e as Error).name !== "AbortError") { if (!(e instanceof ReadError)) console.error(e); setError((e as Error).message); } }
    finally { setBusy(""); }
  }
  async function files(list: FileList | File[]) {
    const all = [...list];
    if (!all.length) return;
    if (all.length === 1 && all[0].name.endsWith(".json")) { try { const b = parseBackup(await all[0].text()); await add({ ...b, id: uid() }); } catch (e) { setError(e instanceof SyntaxError ? "This isn't a study set backup." : (e as Error).message); } return; }
    const name = all[0].name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    await make(all.length > 1 ? `${name} and ${all.length - 1} more` : name, all.map((f) => f.name).join(", "), async () => { const out: Section[] = []; for (const f of all) out.push(...(await readFile(f, s.ocr, (t) => setBusy(all.length > 1 ? `${f.name}: ${t}` : t)))); return out; });
  }
  return (
    <main className="home">
      <section className="cover">
        <h1>Turn course material into something you can study</h1>
        <p>Add a PDF, slides or notes. Get revision notes, key terms, flashcards and practice questions.</p>
        <div className={over ? "drop over" : "drop"} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) files(e.dataTransfer.files); }}>
          {busy ? <div className="working"><p role="status">{busy}</p>{s.useAi && <button onClick={() => stop.current?.abort()}>Stop</button>}</div> : paste ? (
            <form onSubmit={(e) => { e.preventDefault(); const first = text.trim().split("\n")[0].replace(/^#+\s*/, "").slice(0, 60); make(first || "Pasted notes", "Pasted text", async () => readText(text)); }}><label htmlFor="text">Your notes</label><textarea id="text" rows={9} value={text} onChange={(e) => setText(e.target.value)} autoFocus /><div className="acts"><button className="primary" disabled={!text.trim()}>Make study set</button><button type="button" onClick={() => setPaste(false)}>Cancel</button></div></form>
          ) : <><p className="big">Drop files here</p><p>PDF, Word, PowerPoint, EPUB, subtitles, text or photos of pages</p><div className="acts"><button className="primary" onClick={() => input.current?.click()}>Choose files</button><button onClick={() => setPaste(true)}>Paste text</button><button onClick={() => make("Photosynthesis (sample)", "Sample text", async () => readText(SAMPLE))}>Try a sample</button></div></>}
          <input ref={input} type="file" multiple hidden accept={ACCEPT + ",.json"} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; files(f); }} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}{note && <p className="note" role="status">{note}</p>}
        <p className="private">{s.useAi ? (ai.provider === "ollama" ? "Your files are read in this browser and handled by the AI on this computer." : `Your files are read in this browser. Their text is sent to ${ai.provider === "gemini" ? "Google Gemini" : (() => { try { return new URL(ai.baseUrl || p.baseUrl).hostname; } catch { return "the AI service"; } })()} with your key.`) : "Everything happens in this browser. Your files aren't uploaded anywhere."}</p>
      </section>

      <section className="settings">
        <label className="switch"><input type="checkbox" role="switch" checked={s.useAi} onChange={(e) => setSettings({ ...s, useAi: e.target.checked })} /><span aria-hidden="true" />Use AI for better questions and explanations</label>
        <p>{s.useAi ? p.note : "Off: material is picked from your document's own sentences. This works best when it has clear headings and definitions."}</p>
        {s.useAi && <div className="grid">
          <label>Service<select value={ai.provider} onChange={(e) => setAi({ provider: e.target.value as Provider, model: "", baseUrl: "", key: "" })}>{Object.entries(PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
          {ai.provider !== "ollama" && <label>API key<input type="password" autoComplete="off" value={ai.key} onChange={(e) => setAi({ key: e.target.value.trim() })} /></label>}
          <label>Model<input value={ai.model} placeholder={p.model} onChange={(e) => setAi({ model: e.target.value.trim() })} /></label>
          {ai.provider !== "gemini" && <label>Address<input value={ai.baseUrl} placeholder={p.baseUrl} onChange={(e) => setAi({ baseUrl: e.target.value.trim() })} /></label>}
          <label>Write in<input value={ai.language} onChange={(e) => setAi({ language: e.target.value })} /></label>
          {ai.provider !== "ollama" && <div className="keyrow"><label className="check"><input type="checkbox" checked={s.remember} onChange={(e) => setSettings({ ...s, remember: e.target.checked })} />Remember the key in this browser</label>{p.keyUrl && <a href={p.keyUrl} target="_blank" rel="noreferrer">Get a key</a>}</div>}
        </div>}
        <label className="inline">Language of scanned pages <select value={s.ocr} onChange={(e) => setSettings({ ...s, ocr: e.target.value })}>{OCR.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      </section>

      {sets && sets.length > 0 && <section className="shelf"><h2>Your study sets</h2><ul>{sets.map((x) => { const d = due(x.cards).length; return <li key={x.id}><a href={`#/set/${x.id}`}><strong>{x.title}</strong><span>{plural(x.cards.length, "card")}, {plural(x.questions.length, "question")}</span>{d > 0 && <span className="due">{plural(d, "card")} to review</span>}</a></li>; })}</ul></section>}
    </main>
  );
}
