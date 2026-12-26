# Study Material Converter

**Turn a PDF, slides, a textbook chapter or a photo of your notes into revision notes, key terms, flashcards and practice questions.**

**[Open the converter](https://study-material-converter.vercel.app)**. No account needed. Your files stay in your browser.

It runs entirely in your browser. No account, no server, no API key needed. Your files are never uploaded.

![Home](docs/home.png)
![Notes](docs/notes.png)

## What it does

- **Reads what students really have:** PDF, Word, PowerPoint (with speaker notes), EPUB, lecture subtitles, Markdown, text, scanned pages and photos.
- **Makes five things from it:** revision notes, a glossary, flashcards, a quiz and a clean copy of the source.
- **Schedules your reviews** with FSRS, the modern spaced repetition method. You see each card just before you would forget it.
- **Shows its evidence.** Every card and answer has "Show in source", which highlights the sentence it came from.
- **Finds your weak spots.** After a quiz it lists which parts to read again.
- **Exports a real Anki deck** (`.apkg`), Markdown, CSV, a print-ready PDF or a backup file. Importing an updated deck doesn't create duplicates.

![Flashcards](docs/cards.png)

## Two ways to make material

| | Basic (default) | With AI |
|---|---|---|
| Needs | Nothing | Your own key, or Ollama on your computer |
| How | Picks key sentences and definitions from the document itself | Writes explanations, why and how questions, and formulas |
| Can it be wrong? | It only rearranges your text, so it doesn't invent facts | Yes. Each item must quote your document. Items whose quote can't be found are marked "Check it" |
| Privacy | Nothing leaves the browser | Text goes to the service you choose. With Ollama it stays on your computer |

Supported services: Google Gemini, OpenAI, anything with an OpenAI-compatible API (OpenRouter, Groq, LM Studio), and Ollama.

Your key stays in the browser tab. It is saved for later only if you tick "Remember".

**Ollama:** let the page connect by starting it like this:

```bash
OLLAMA_ORIGINS=http://localhost:5173 ollama serve
```

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and choose **Try a sample**.

### Put it online for free

The build is a folder of static files, so any host works. For GitHub Pages, open **Settings → Pages**, choose **GitHub Actions** as the source and push to `main`. The [workflow](.github/workflows/pages.yml) does the rest.

## Project layout

```
src/lib/read.ts       One reader for each file type
src/lib/sections.ts   Finds headings, removes page numbers and repeated headers
src/lib/basic.ts      Notes, terms and questions without AI
src/lib/ai.ts         AI services, checking answers against the source
src/lib/export.ts     Anki, Markdown and CSV
src/views/            Screens
tests/                npm test
```

To support a new definition style, add a pattern to `findTerms` in [`src/lib/basic.ts`](src/lib/basic.ts) and an example to the tests.

## Limits

- Basic mode understands English best, and works best on text with headings and clear definitions.
- Equations and diagrams inside PDFs aren't extracted. AI mode can write formulas that appear in the text.
- Text in complex tables can come out in the wrong order. Check the Source tab.
- The reader for scanned pages is downloaded from jsDelivr on first use. Handwriting is rarely read well.
- Study sets live in this browser. Download a backup before you clear browser data or change computers.

## License

[MIT](LICENSE)
