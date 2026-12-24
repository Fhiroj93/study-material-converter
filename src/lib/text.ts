export const STOP = new Set("a about above after again against all almost also although always am among an and another any are around as at away back be became because become been before being below between both but by came can cannot come could did do does doing done down during each either else enough etc even ever every few first for from further get give go goes going had has have having he her here hers him himself his how however i if in into is it its itself just know known last least less let like likely long made make makes making many may me might more most much must my never new next no nor not nothing now of off often on once one only onto or other others our out over own part per perhaps put rather same see seem seen several shall she should show shown since so some something still such take than that the their them then there therefore these they thing this those though three through thus to together too toward two under until up upon us use used uses using usually very via was way we well were what when where whether which while who whole whose why will with within without would yet you your example examples figure fig table chapter section page slide e.g i.e called refers means defined".split(" "));

const ABBR = /(?:\b(?:e\.g|i\.e|etc|vs|dr|mr|mrs|ms|prof|fig|eq|no|vol|approx|st|dept|inc|ltd|cf|al|ch|sec|pp?)|\b[A-Z])\.$/i;

/** Splits text into sentences without breaking on abbreviations, initials or decimals. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n{2,}|\n(?=\s*(?:[-•*▪◦]|\d+[.)])\s)/)) {
    const flat = para.replace(/\s+/g, " ").trim();
    let from = 0;
    for (const m of flat.matchAll(/[.!?।]+["')\]]*(?=\s+["'(\[]?[\p{Lu}\p{Lo}\d])/gu)) {
      const end = m.index + m[0].length;
      if (m[0] === "." && ABBR.test(flat.slice(from, end))) continue;
      out.push(flat.slice(from, end).trim());
      from = end;
    }
    if (flat.slice(from).trim()) out.push(flat.slice(from).trim());
  }
  return out.map((s) => s.replace(/^(?:[-•*▪◦]|\d+[.)])\s+/, ""));
}

/** Light stemming, enough to treat "cells" and "cell" as one word. */
export const stem = (w: string) => { const s = w.toLowerCase(); return s.length > 4 ? s.replace(/(?:ies)$/, "y").replace(/(?:sses)$/, "ss").replace(/([^s])s$/, "$1") : s; };
export const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) ?? [];
export const content = (s: string) => words(s).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w)).map(stem);
export const normal = (s: string) => words(s.normalize("NFKC")).join(" ").toLowerCase();
export const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const uid = () => crypto.randomUUID();

/** Repeatable shuffle, so the same document gives the same material. */
export function shuffle<T>(list: T[], seed: number): T[] {
  const a = [...list];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) & 0x7fffffff; return h; };
