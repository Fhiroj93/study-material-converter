import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { toSections, type Line } from "./sections";
import { words } from "./text";
import { ReadError, type Section } from "./types";

export type Progress = (text: string) => void;
export const ACCEPT = ".pdf,.docx,.pptx,.epub,.txt,.md,.html,.htm,.srt,.vtt,image/*";

/** Reads a file on this device. Nothing is uploaded. */
export async function readFile(file: File, ocrLanguage: string, onProgress: Progress): Promise<Section[]> {
  if (file.size > 200e6) throw new ReadError("That file is over 200 MB. Split it and try again.");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "", name = file.name.replace(/\.[^.]+$/, "");
  let lines: Line[];
  try {
    if (ext === "pdf") lines = await pdf(file, ocrLanguage, onProgress);
    else if (ext === "docx") lines = html(await docx(file));
    else if (ext === "pptx") lines = await pptx(file);
    else if (ext === "epub") lines = await epub(file);
    else if (["html", "htm"].includes(ext)) lines = html(await file.text());
    else if (["srt", "vtt"].includes(ext)) lines = subtitles(await file.text());
    else if (["txt", "md", "markdown"].includes(ext)) lines = plain(await file.text());
    else if (file.type.startsWith("image/")) lines = await ocr([file], ocrLanguage, onProgress);
    else throw new ReadError(ext === "doc" || ext === "ppt" ? `Old .${ext} files can't be read. Open it, save it as .${ext}x, and try again.` : "This kind of file isn't supported. Use PDF, Word, PowerPoint, EPUB, text or a picture.");
  } catch (e) {
    if (e instanceof ReadError) throw e;
    console.error(e);
    throw new ReadError(/password/i.test((e as Error).name + (e as Error).message) ? "This PDF has a password. Remove it and try again." : "This file couldn't be read. It may be damaged. Try saving it again from the program that made it.");
  }
  return check(toSections(lines, name));
}
export const readText = (text: string) => check(toSections(plain(text), "Notes"));
function check(s: Section[]) { if (s.reduce((n, x) => n + words(x.text).length, 0) < 30) throw new ReadError("There isn't enough text here to study from. Add at least a paragraph."); return s; }

export function plain(text: string): Line[] {
  const md = /^#{1,6}\s/m.test(text);
  return text.replace(/\r\n?/g, "\n").split("\n").map((l) => { const h = /^#{1,6}\s+(.+?)\s*#*$/.exec(l); return h ? { text: h[1], heading: true } : { text: l.replace(/\*\*|__|`/g, ""), ...(md ? { heading: false } : {}) }; });
}
export function subtitles(text: string): Line[] {
  const seen: string[] = [];
  for (const l of text.replace(/\r/g, "").split("\n")) { const t = l.replace(/<[^>]+>/g, "").trim(); if (!t || /^\d+$/.test(t) || t.includes("-->") || /^(WEBVTT|NOTE|Kind:|Language:|STYLE)/.test(t) || seen.at(-1) === t) continue; seen.push(t); }
  const whole = seen.join(" ").replace(/\s+/g, " ");
  return whole.split(/(?<=[.!?])\s+(?=\p{Lu})/u).map((t) => ({ text: t, heading: false }));
}
export function html(source: string): Line[] {
  const doc = new DOMParser().parseFromString(source, "text/html"), out: Line[] = [];
  doc.querySelectorAll("script,style,nav,footer,noscript,svg").forEach((n) => n.remove());
  for (const el of doc.body.querySelectorAll("h1,h2,h3,h4,p,li,td,blockquote,pre,dt,dd")) {
    if (el.parentElement?.closest("li,td,blockquote") && el.tagName !== "LI") continue;
    const own = el.tagName === "LI" ? [...el.childNodes].filter((n) => !/^(UL|OL)$/.test(n.nodeName)).map((n) => n.textContent).join("") : (el.textContent ?? "");
    const text = own.replace(/\s+/g, " ").trim();
    if (text) out.push({ text: el.tagName === "LI" ? "• " + text : text, heading: /^H\d$/.test(el.tagName) });
  }
  return out.length ? out : plain(doc.body.textContent ?? "");
}
async function docx(file: File) { const m = await import("mammoth"); return (await (m.default ?? m).convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value; }

const xml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
async function unzip(file: File) { return (await import("jszip")).default.loadAsync(await file.arrayBuffer()); }
async function pptx(file: File): Promise<Line[]> {
  const zip = await unzip(file), out: Line[] = [];
  const A = "http://schemas.openxmlformats.org/drawingml/2006/main", P = "http://schemas.openxmlformats.org/presentationml/2006/main", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rels = xml((await zip.file("ppt/_rels/presentation.xml.rels")?.async("text")) ?? "<x/>"), target = new Map([...rels.getElementsByTagName("Relationship")].map((r) => [r.getAttribute("Id"), r.getAttribute("Target")!]));
  const order = [...xml((await zip.file("ppt/presentation.xml")?.async("text")) ?? "<x/>").getElementsByTagNameNS(P, "sldId")].map((s) => "ppt/" + target.get(s.getAttributeNS(R, "id"))?.replace(/^\/?(ppt\/)?/, ""));
  const paragraphs = (n: Element) => [...n.getElementsByTagNameNS(A, "p")].map((p) => [...p.getElementsByTagNameNS(A, "t")].map((t) => t.textContent).join("").trim()).filter(Boolean);
  for (const [i, path] of order.entries()) {
    const text = await zip.file(path)?.async("text");
    if (!text) continue;
    let title = "";
    const body: string[] = [];
    for (const sp of xml(text).getElementsByTagNameNS(P, "sp")) {
      const type = sp.getElementsByTagNameNS(P, "ph")[0]?.getAttribute("type") ?? "", ps = paragraphs(sp);
      if (/title/i.test(type) && !title) title = ps.join(" "); else if (!/sldNum|ftr|dt/.test(type)) body.push(...ps);
    }
    for (const cell of xml(text).getElementsByTagNameNS(A, "tc")) body.push(paragraphs(cell).join(" "));
    const rel = await zip.file(path.replace("slides/", "slides/_rels/") + ".rels")?.async("text"), noteFile = /notesSlides\/notesSlide\d+\.xml/.exec(rel ?? "")?.[0];
    const notes = noteFile ? await zip.file("ppt/" + noteFile)?.async("text") : undefined;
    if (notes) for (const sp of xml(notes).getElementsByTagNameNS(P, "sp")) if (sp.getElementsByTagNameNS(P, "ph")[0]?.getAttribute("type") === "body") body.push(...paragraphs(sp));
    out.push({ text: title || `Slide ${i + 1}`, heading: true, page: i + 1 }, ...body.filter(Boolean).map((t) => ({ text: t, heading: false, page: i + 1 })));
  }
  return out;
}
async function epub(file: File): Promise<Line[]> {
  const zip = await unzip(file), path = xml((await zip.file("META-INF/container.xml")?.async("text")) ?? "<x/>").getElementsByTagName("rootfile")[0]?.getAttribute("full-path");
  if (!path) throw new Error("no package");
  const opf = xml(await zip.file(path)!.async("text")), dir = path.replace(/[^/]*$/, ""), items = new Map([...opf.getElementsByTagName("item")].map((i) => [i.getAttribute("id"), i.getAttribute("href")!])), out: Line[] = [];
  for (const ref of opf.getElementsByTagName("itemref")) { const href = items.get(ref.getAttribute("idref")), f = href && zip.file(decodeURIComponent(new URL(href, "http://x/" + dir).pathname.slice(1))); if (f) out.push(...html(await f.async("text"))); }
  return out;
}

async function pdf(file: File, lang: string, onProgress: Progress): Promise<Line[]> {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const task = lib.getDocument({ data: await file.arrayBuffer() }), doc = await task.promise, out: Line[] = [], scanned: number[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (n % 10 === 1) onProgress(`Reading page ${n} of ${doc.numPages}…`);
      const page = await doc.getPage(n), { items } = await page.getTextContent();
      let text = "", size = 0, chars = 0, y: number | null = null, right = 0, count = 0;
      const lines: Line[] = [], end = () => { if (text.trim()) lines.push({ text: text.replace(/\s+/g, " ").trim(), size: size / Math.max(1, chars), page: n }); text = ""; size = chars = 0; };
      for (const it of items as TextItem[]) {
        if (it.str === undefined) continue;
        const h = Math.hypot(it.transform[2], it.transform[3]) || it.height, top = it.transform[5], x = it.transform[4];
        if (y !== null && it.str.trim() && Math.abs(top - y) > h * 0.5) end();
        else if (text && x - right > h * 0.18 && !/\s$/.test(text)) text += " ";
        text += it.str;
        if (it.str.trim()) { y = top; right = x + it.width; size += h * it.str.length; chars += it.str.length; count += it.str.length; }
        if (it.hasEOL) { end(); y = null; }
      }
      end();
      if (count < 25) scanned.push(n); else out.push(...lines);
      page.cleanup();
    }
    if (scanned.length) {
      // Pages without a text layer are pictures of pages, so read them with OCR.
      const pages = scanned.slice(0, 150);
      async function* images() {
        for (const n of pages) { const page = await doc.getPage(n), v = page.getViewport({ scale: 2 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await page.render({ canvas: c, viewport: v }).promise; yield c; page.cleanup(); }
      }
      out.push(...(await ocr(images(), lang, onProgress, pages.length, pages)));
      out.sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
    }
  } finally { await task.destroy(); }
  return out;
}

async function ocr(images: Iterable<Blob | HTMLCanvasElement> | AsyncIterable<Blob | HTMLCanvasElement>, lang: string, onProgress: Progress, total = 1, pages?: number[]): Promise<Line[]> {
  onProgress("Loading the text reader…");
  const { createWorker } = await import("tesseract.js");
  let worker: Awaited<ReturnType<typeof createWorker>>;
  try { worker = await createWorker(lang.split("+")); } catch { throw new ReadError("The text reader couldn't load. It's downloaded on first use, so check your connection."); }
  const out: Line[] = [];
  let i = 0;
  try {
    for await (const img of images) {
      onProgress(`Reading picture ${i + 1} of ${total}…`);
      const { data } = await worker.recognize(img);
      out.push(...data.text.split("\n").map((text) => ({ text, page: pages?.[i] })));
      i++;
    }
  } finally { await worker.terminate(); }
  return out;
}
