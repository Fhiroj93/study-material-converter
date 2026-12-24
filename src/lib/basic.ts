import { content, hash, normal, sentences, shuffle, stem, STOP, uid, upper, words } from "./text";
import type { Flashcard, Generated, Note, Question, Section, Term } from "./types";

/**
 * Builds study material without any AI. It selects and rearranges what the document
 * already says, so it can't invent facts. It works best on well-structured text.
 */
const BAD_START = /^(?:this|that|these|those|it|they|he|she|we|you|i|there|here|what|which|who|how|when|where|why|if|as|in|on|at|for|from|with|by|but|and|or|so|because|although|however|one|some|many|most|another|each|every|both|all|its|their|his|her|our|my|note|example|figure|table|step|answer|question|q|a)\b/i;
const VERB = /\b(?:is|are|was|were|has|have|can|will|does|do|should|must|may)\b/i;

function cleanTerm(t: string): string | null {
  const s = t.replace(/^(?:an?|the)\s+/i, "").replace(/\s*\([^)]*\)\s*$/, "").replace(/^["'“‘]|["'”’]$/g, "").trim();
  const w = words(s);
  if (!w.length || w.length > 5 || s.length > 60 || BAD_START.test(s) || VERB.test(s) || /[,;:!?]/.test(s) || w.every((x) => STOP.has(x.toLowerCase()) || /^\d+$/.test(x))) return null;
  return upper(s);
}

export function findTerms(sections: Section[]): Term[] {
  const seen = new Set<string>(), out: Term[] = [];
  const add = (raw: string, def: string, section: number) => {
    const term = cleanTerm(raw), definition = upper(def.replace(/\s+/g, " ").trim().replace(/[;,]$/, ""));
    if (!term || words(definition).length < 4 || definition.length > 420) return;
    const k = words(term).map(stem).join(" ");
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ term, definition: /[.!?।]$/.test(definition) ? definition : definition + ".", section });
  };
  sections.forEach((sec, i) => {
    for (const line of sec.text.split("\n")) {
      const m = /^\s*(?:[-•*▪◦]|\d+[.)])?\s*([^:–—]{2,60}?)\s*(?::|\s[–—-]\s)\s*(\S.{14,})$/.exec(line);
      if (m && /^[\p{Lu}\p{Lo}]/u.test(m[1])) add(m[1], m[2].split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0], i);
    }
    for (const s of sentences(sec.text)) {
      let m = /^(.{20,}?),?\s+(?:is|are)\s+(?:called|known as|termed|referred to as)\s+(?:an?\s+|the\s+)?([^,.;]{2,50})[.;]?$/.exec(s);
      if (m) { add(m[2], m[1], i); continue; }
      m = /^((?:(?:An?|The)\s+)?[^,.;:]{2,70}?)\s+(?:is|are)\s+(?:defined as|the (?:process|study|ability|act|method|branch|science|measure|rate|amount|property|set|part|unit|point) (?:of|in|that|by|where)\b|an?\b|the\b)/.exec(s);
      if (m) { const rest = s.slice(m[1].length).trim(); add(m[1], rest.replace(/^(?:is|are)\s+(?:defined as\s+)?/, ""), i); continue; }
      m = /^((?:(?:An?|The)\s+)?[^,.;:]{2,60}?)\s+(?:refers to|means|describes|denotes|consists of)\s+(.+)$/.exec(s);
      if (m) { add(m[1], m[2], i); }
    }
  });
  return out;
}

/** Ranks sentences by how much they share with the rest of the section (TextRank). */
export function keySentences(text: string, want: number, title = ""): string[] {
  const list = sentences(text).filter((s) => { const n = words(s).length; return n >= 6 && n <= 45 && !/[?]$/.test(s) && /\p{L}/u.test(s); }).slice(0, 160);
  if (list.length <= want) return list;
  const bags = list.map((s) => new Set(content(s))), head = new Set(content(title));
  const n = list.length, w = bags.map((a, i) => bags.map((b, j) => { if (i === j || a.size < 2 || b.size < 2) return 0; let c = 0; for (const x of a) if (b.has(x)) c++; return c / (Math.log(a.size) + Math.log(b.size)); }));
  const sums = w.map((r) => r.reduce((p, c) => p + c, 0));
  let score = Array<number>(n).fill(1);
  for (let k = 0; k < 25; k++) score = score.map((_, i) => 0.15 + 0.85 * w.reduce((t, r, j) => t + (sums[j] ? (r[i] / sums[j]) * score[j] : 0), 0));
  const rank = score.map((s, i) => ({ i, s: s * (i === 0 ? 1.2 : 1) * (BAD_START.test(list[i]) ? 0.75 : 1) * ([...bags[i]].some((x) => head.has(x)) ? 1.15 : 1) })).sort((a, b) => b.s - a.s);
  const picked: number[] = [];
  for (const { i } of rank) {
    if (picked.length >= want) break;
    // Skip a sentence that mostly repeats one already chosen.
    if (picked.some((j) => { let c = 0; for (const x of bags[i]) if (bags[j].has(x)) c++; return c / Math.max(1, Math.min(bags[i].size, bags[j].size)) > 0.7; })) continue;
    picked.push(i);
  }
  return picked.sort((a, b) => a - b).map((i) => list[i]);
}

/** Repeated phrases of one to three words that stand out in this document. */
export function keyPhrases(sections: Section[], limit = 40): string[] {
  const count = new Map<string, { n: number; text: string }>();
  for (const s of sections) for (const sent of sentences(s.text)) {
    const w = words(sent);
    for (let i = 0; i < w.length; i++) for (let len = 1; len <= 3 && i + len <= w.length; len++) {
      const part = w.slice(i, i + len);
      if (part.some((x) => STOP.has(x.toLowerCase()) || x.length < 3 || /^\d/.test(x)) || !sent.includes(part.join(" "))) continue;
      const k = part.map(stem).join(" "), c = count.get(k);
      if (c) c.n++; else count.set(k, { n: 1, text: part.join(" ") });
    }
  }
  return [...count.values()].filter((c) => c.n >= 2 && c.text.length > 4).map((c) => ({ ...c, score: c.n * (1 + words(c.text).length * 0.8) })).sort((a, b) => b.score - a.score).slice(0, limit).map((c) => c.text);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hide = (text: string, term: string) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?:s|es)?(?![\\p{L}\\p{N}])`, "giu"), "_____");
const similar = (a: string, b: string) => normal(a) === normal(b) || normal(a).includes(normal(b)) || normal(b).includes(normal(a));

export function generateBasic(sections: Section[]): Generated {
  const terms = findTerms(sections), phrases = keyPhrases(sections);
  const notes: Note[] = sections.map((s, i) => ({ heading: s.title, section: i, points: keySentences(s.text, Math.max(3, Math.min(8, Math.round(words(s.text).length / 90))), s.title) })).filter((n) => n.points.length);
  const names = [...terms.map((t) => t.term), ...phrases.map(upper)];
  const others = (answer: string, seed: number) => { const pool: string[] = []; for (const n of shuffle(names, seed)) { if (pool.length === 3) break; if (!similar(n, answer) && !pool.some((p) => similar(p, n))) pool.push(n); } return pool; };

  const cards: Flashcard[] = terms.map((t) => ({ id: uid(), front: `Define ${/^[A-Z][a-z]/.test(t.term) && words(t.term).length < 4 ? t.term.charAt(0).toLowerCase() + t.term.slice(1) : t.term}`, back: t.definition, section: t.section }));
  const questions: Question[] = [];
  const multiple = (prompt: string, answer: string, explanation: string, section: number, kind: Question["kind"]) => {
    const seed = hash(prompt), wrong = others(answer, seed);
    if (wrong.length < 3) return false;
    const options = shuffle([answer, ...wrong], seed + 1);
    questions.push({ id: uid(), kind, prompt, options, answer: options.indexOf(answer), explanation, section });
    return true;
  };
  for (const [k, t] of terms.entries()) {
    const clue = hide(t.definition, t.term);
    if (k % 3 !== 2) multiple(`Which term fits this description? ${clue}`, t.term, `${t.term}: ${t.definition}`, t.section, "choice");
    else {
      const swap = terms[(k + 1 + (hash(t.term) % Math.max(1, terms.length - 1))) % terms.length], fake = hash(t.definition) % 2 === 0 && swap && !similar(swap.term, t.term);
      questions.push({ id: uid(), kind: "truefalse", prompt: `${t.term}: ${hide(fake ? swap.definition : t.definition, fake ? swap.term : t.term)}`, options: ["True", "False"], answer: fake ? 1 : 0, explanation: fake ? `That describes ${swap.term}. ${t.term}: ${t.definition}` : `${t.term}: ${t.definition}`, section: t.section });
    }
  }
  const usedSentences = new Set<string>();
  for (const n of notes) {
    let made = 0;
    for (const p of n.points) {
      if (made >= 3) break;
      const hit = [...terms.map((t) => t.term), ...phrases].filter((x) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(x)}(?![\\p{L}\\p{N}])`, "iu").test(p)).sort((a, b) => b.length - a.length)[0];
      if (!hit || usedSentences.has(p) || terms.some((t) => normal(p).includes(normal(t.definition).slice(0, 60)))) continue;
      const blanked = hide(p, hit);
      if (words(blanked).length < 6) continue;
      usedSentences.add(p);
      if (multiple(`Fill in the blank: ${blanked}`, upper(hit), p, n.section, "blank")) made++;
      cards.push({ id: uid(), front: blanked, back: upper(hit), section: n.section });
    }
  }
  return { notes, terms, cards, questions: shuffle(questions, 11) };
}
