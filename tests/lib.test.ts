import { describe, expect, it, vi } from "vitest";
import { accept, chunk, generateAi, parseJson, supported } from "../src/lib/ai";
import { findTerms, generateBasic, keySentences } from "../src/lib/basic";
import { anki, csv, isMath, markdown } from "../src/lib/export";
import { plain, subtitles } from "../src/lib/read";
import { toSections } from "../src/lib/sections";
import { sentences } from "../src/lib/text";
import type { StudySet } from "../src/lib/types";

const BIO = `# Cell biology
A cell is the basic structural and functional unit of life. Cells were first seen by Robert Hooke in 1665. The cell membrane is a thin barrier that controls what enters and leaves the cell. Mitochondria are the organelles that release energy from food through respiration. The nucleus contains the genetic material of the cell and controls its activities.
Osmosis: movement of water across a partially permeable membrane from high to low water potential.
Diffusion refers to the net movement of particles from high concentration to low concentration.
The jelly-like fluid that fills the cell is called cytoplasm.
# Photosynthesis
Photosynthesis is the process by which green plants make glucose from carbon dioxide and water using light energy. It takes place in the chloroplast. Chlorophyll is a green pigment that absorbs light energy, mainly red and blue. Light intensity, carbon dioxide concentration and temperature can each limit the rate of photosynthesis. A limiting factor is a condition that holds back the rate of a process when it is in short supply. This process stores energy in glucose. Glucose is used in respiration or stored as starch.`;

describe("reading", () => {
  it("splits sentences without breaking abbreviations", () => {
    expect(sentences("Dr. Smith measured 3.14 cm, e.g. a pipe. It worked. J. K. Rowling wrote it! Did it?")).toEqual(["Dr. Smith measured 3.14 cm, e.g. a pipe.", "It worked.", "J. K. Rowling wrote it!", "Did it?"]);
  });
  it("uses markdown headings", () => expect(toSections(plain(BIO), "x").map((s) => s.title)).toEqual(["Cell biology", "Photosynthesis"]));
  it("finds headings by font size, joins broken lines and drops page furniture", () => {
    const body = (page: number) => [{ text: "University of Examples", size: 9, page }, { text: `Topic ${"ABCDE"[page - 1]}`, size: 18, page }, { text: `Topic ${"ABCDE"[page - 1]} has a hyphen-`, size: 11, page }, { text: `ated word ${"ABCDE"[page - 1]} and continues on the next line with enough words to be kept as its own section here okay.`, size: 11, page }, { text: `Page ${page}`, size: 9, page }];
    const s = toSections([1, 2, 3, 4, 5].flatMap(body), "x");
    expect(s.map((x) => x.title)).toEqual(["Topic A", "Topic B", "Topic C", "Topic D", "Topic E"]);
    expect(s[0].text).toBe("Topic A has a hyphenated word A and continues on the next line with enough words to be kept as its own section here okay.");
  });
  it("cleans subtitles", () => expect(subtitles("WEBVTT\n\n1\n00:01 --> 00:02\nHello <b>there</b>\n\n2\n00:02 --> 00:03\nHello there\nfriends. Next one.").map((l) => l.text)).toEqual(["Hello there friends.", "Next one."]));
});

describe("basic mode", () => {
  const sections = toSections(plain(BIO), "x"), g = generateBasic(sections);
  it("finds definitions in several styles", () => {
    const t = findTerms(sections).map((x) => x.term);
    for (const x of ["Cell", "Cell membrane", "Osmosis", "Diffusion", "Cytoplasm", "Photosynthesis", "Chlorophyll", "Limiting factor"]) expect(t).toContain(x);
    for (const bad of ["This process", "It", "This"]) expect(t).not.toContain(bad);
  });
  it("only uses words from the document", () => { for (const n of g.notes) for (const p of n.points) expect(BIO.replace(/\s+/g, " ")).toContain(p); });
  it("makes answerable questions", () => {
    expect(g.questions.length).toBeGreaterThan(6);
    for (const q of g.questions) {
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      if (q.kind !== "truefalse") { expect(q.options).toHaveLength(4); expect(q.prompt.toLowerCase()).not.toContain(` ${q.options[q.answer].toLowerCase()} `); }
    }
  });
  it("picks a summary that is shorter than the text", () => expect(keySentences(sections[1].text, 3)).toHaveLength(3));
  it("copes with odd input", () => { for (const t of ["", "x", "?!? 123", "a ".repeat(5000)]) expect(() => generateBasic([{ title: "t", text: t }])).not.toThrow(); });
});

describe("AI mode", () => {
  const sections = [{ title: "Cells", text: "A cell is the basic unit of life. Mitochondria release energy from food through respiration." }, { title: "Long", text: "Sentence number one is here. ".repeat(900) }];
  it("keeps every word when it splits long material", () => {
    const c = chunk(sections, 5000);
    expect(c.every((x) => x.text.length <= 5100)).toBe(true);
    expect(c.map((x) => x.text.match(/Sentence/g)?.length ?? 0).reduce((a, b) => a + b, 0)).toBe(900);
  });
  it("checks quotes against the source", () => {
    expect(supported("Mitochondria release energy from food", sections[0].text)).toBe(true);
    expect(supported("Mitochondria were discovered in 1857 by Kölliker", sections[0].text)).toBe(false);
  });
  it("repairs fenced JSON and single LaTeX backslashes", () => {
    expect(parseJson('Sure!\n```json\n{"a":"$\\frac{1}{2}$ and \\"q\\""}\n```')).toEqual({ a: '$\\frac{1}{2}$ and "q"' });
    expect(() => parseJson("no")).toThrow(/format/);
  });
  it("drops broken questions and marks unsupported ones", () => {
    const g = accept({ questions: [{ section: 0, prompt: "Unit of life?", options: ["Cell", "Atom", "Rock", "Sea"], answer: 0, quote: "A cell is the basic unit of life" }, { prompt: "Bad", options: ["A", "A"], answer: 0 }, { prompt: "Bad2", options: ["A", "B"], answer: 7 }], cards: [{ front: "Who?", back: "Me", quote: "invented text that is not there" }] }, { sections: [0], text: sections[0].text });
    expect(g.questions).toHaveLength(1);
    expect(g.questions[0].options[g.questions[0].answer]).toBe("Cell");
    expect(g.questions[0].checked).toBe(true);
    expect(g.cards[0].checked).toBe(false);
  });
  const settings = { provider: "openai" as const, key: "k", model: "m", baseUrl: "http://ai.test/v1", language: "English" };
  it("falls back for a part that fails, and reports it", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => { n++; const user = JSON.parse(init.body as string).messages[1].content as string; if (user.startsWith("[Section 1]")) return new Response("{}", { status: 400 }); return Response.json({ choices: [{ message: { content: JSON.stringify({ notes: [{ section: 0, heading: "Cells", points: ["Cells are the unit of life"] }] }) } }] }); });
    const r = await generateAi([sections[0], { title: "b", text: "Sentence number one is here and it is long enough to matter. ".repeat(200) }], settings, () => {});
    expect(r.failed).toBeGreaterThan(0); expect(r.made.notes[0].heading).toBe("Cells"); expect(n).toBeGreaterThan(1);
    vi.unstubAllGlobals();
  });
  it("explains a rejected key", async () => { vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 })); await expect(generateAi([sections[0]], settings, () => {})).rejects.toThrow(/key/); vi.unstubAllGlobals(); });
});

describe("exports", () => {
  const sections = toSections(plain(BIO), "x"), set: StudySet = { id: "1", title: "Biology: <cells>", createdAt: "2026-01-02T03:04:05Z", source: "x", madeWith: "basic", sections, results: [], ...generateBasic(sections) };
  it("writes markdown and spreadsheet-safe CSV", () => {
    expect(markdown(set)).toContain("## Photosynthesis");
    expect(csv({ ...set, cards: [{ id: "1", front: "=1+1", back: 'say "hi"', section: 0 }] })).toContain("'=1+1,\"say \"\"hi\"\"\",Cell biology");
  });
  it("makes an Anki package", async () => {
    const { writeFileSync } = await import("node:fs");
    const bytes = await anki({ ...set, cards: [...set.cards, { id: "math-card-0000-1", front: "Energy $E = mc^2$ & <b>", back: "costs $5 or $10", section: 0 }] });
    expect(bytes.length).toBeGreaterThan(1000);
    if (process.env.ANKI_OUT) writeFileSync(process.env.ANKI_OUT, bytes);
  });
  it("tells formulas from prices", () => { expect(isMath("x^2")).toBe(true); expect(isMath("5 and ")).toBe(false); });
});
