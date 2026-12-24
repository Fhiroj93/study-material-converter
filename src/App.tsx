import { useCallback, useEffect, useState } from "react";
import { getSet, listSets, loadSettings, putSet, removeSet, saveSettings, type Settings } from "./lib/store";
import type { StudySet } from "./lib/types";
import Home from "./views/Home";
import SetView from "./views/SetView";

export default function App() {
  const [sets, setSets] = useState<StudySet[] | null>(null);
  const [open, setOpen] = useState<StudySet | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => { try { setSets(await listSets()); } catch { setSets([]); setError("This browser is blocking storage, so study sets won't be kept after you close the page."); } }, []);
  const route = useCallback(async () => {
    const id = /^#\/set\/([\w-]+)/.exec(location.hash)?.[1];
    if (!id) { setOpen(null); refresh(); return; }
    const s = await getSet(id).catch(() => undefined);
    if (s) setOpen(s); else location.hash = "";
  }, [refresh]);
  useEffect(() => { route(); addEventListener("hashchange", route); return () => removeEventListener("hashchange", route); }, [route]);
  useEffect(() => { document.title = open ? open.title : "Study Material Converter"; scrollTo(0, 0); }, [open?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = useCallback((s: StudySet) => { setOpen(s); putSet(s).catch(() => setError("Your last change couldn't be saved. The browser may be out of space.")); }, []);
  const add = async (s: StudySet) => { try { await putSet(s); location.hash = `/set/${s.id}`; } catch { setOpen(s); } };
  return <>
    {error && <p className="error top" role="alert">{error}</p>}
    {open ? <SetView key={open.id} set={open} change={change} remove={async () => { await removeSet(open.id); location.hash = ""; }} /> : <Home sets={sets} settings={settings} setSettings={(s) => { setSettings(s); saveSettings(s); }} add={add} />}
  </>;
}
