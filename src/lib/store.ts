import { openDB } from "idb";
import type { StudySet } from "./types";
import type { AiSettings } from "./ai";

const db = () => openDB("study-material-converter", 1, { upgrade(d) { d.createObjectStore("sets", { keyPath: "id" }); } });
export const listSets = async () => ((await (await db()).getAll("sets")) as StudySet[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const getSet = async (id: string) => (await (await db()).get("sets", id)) as StudySet | undefined;
export const putSet = async (s: StudySet) => { await (await db()).put("sets", s); };
export const removeSet = async (id: string) => { await (await db()).delete("sets", id); };
/** Asks the browser not to clear saved sets when it runs low on space. */
export const keep = () => navigator.storage?.persist?.().catch(() => false);

/** Accepts a backup file and refuses anything that doesn't look like one. */
export function parseBackup(text: string): StudySet {
  const s = JSON.parse(text) as StudySet;
  const ok = s && typeof s.title === "string" && typeof s.id === "string" && [s.sections, s.notes, s.terms, s.cards, s.questions].every(Array.isArray)
    && s.sections.every((x) => typeof x?.title === "string" && typeof x?.text === "string") && s.notes.every((n) => typeof n?.heading === "string" && Array.isArray(n.points) && n.points.every((p) => typeof p === "string"))
    && s.cards.every((c) => typeof c?.front === "string" && typeof c?.back === "string") && s.terms.every((t) => typeof t?.term === "string" && typeof t?.definition === "string") && s.questions.every((q) => typeof q?.prompt === "string" && Array.isArray(q.options) && q.options.every((o) => typeof o === "string"));
  if (!ok) throw new Error("This isn't a study set backup.");
  return { ...s, results: Array.isArray(s.results) ? s.results : [] };
}

export interface Settings { useAi: boolean; remember: boolean; ocr: string; ai: AiSettings }
const KEY = "smc-settings";
const DEFAULT: Settings = { useAi: false, remember: false, ocr: "eng", ai: { provider: "gemini", key: "", model: "", baseUrl: "", language: "English" } };
export function loadSettings(): Settings { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? "{}"); return { ...DEFAULT, ...s, ai: { ...DEFAULT.ai, ...s.ai } }; } catch { return DEFAULT; } }
/** The key goes to permanent storage only if the person asked for that. Otherwise it lasts until the tab closes. */
export function saveSettings(s: Settings) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem(KEY, JSON.stringify(s.remember ? s : { ...s, ai: { ...s.ai, key: "" } })); } catch { /* storage can be blocked */ } }
