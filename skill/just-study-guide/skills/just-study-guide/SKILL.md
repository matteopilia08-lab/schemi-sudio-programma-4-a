---
name: "just-study-guide"
description: Turn photos of pages, scans, PDFs or notes into one interactive study guide (a single HTML file for the phone) in Italian, English or both, sized to the class and to the student's purpose, with as few tokens as possible. Photos are read with free local OCR, and the second language comes from a free offline translator. Every guide has quizzes with feedback, flashcards with spaced repetition, tap-to-reveal schemes for facts to learn by heart, step schemes for reasoning in science, and maps for history and geography. Use it whenever the user gives photos, scans, PDFs or notes and wants a lesson, summary, study guide, "spiegazione", "riassunto", "dispensa", "schema", "ripasso" or quiz on any subject, or a brief names a class (e.g. "5º liceo scientifico"), even if they never say "study guide". With no sources, it researches the web. Also use it for follow-ups such as more quizzes, flashcards or "mappe", web curiosities, full coverage of the originals, corrections to the handouts, or an interactive website. When a guide is finished it is also sent to the student's website automatically.
---

# Just study guide

Turn source material into **one self-contained HTML file** that the student opens on a phone, tablet or computer, with no internet needed. It can be searched, has a plain "Tabellario" view of the same content (also used for printing), an easy-reading mode with read-aloud, and a practice mode that shows one question at a time. Italian, English, or both as two separate matching files.

Two goals pull against each other, and this skill resolves them on purpose:

- **Token efficiency beats speed.** The user does not mind waiting. Local tools do the reading (OCR, text extraction) and the translating. The model reads each page's text once, keeps compact notes on disk, and writes only the body of the guide. Never re-read raw pages, never view an image that OCR already read, and never run parallel helpers just to go faster.
- **The guide must grab attention and stick.** The template already does the look: two fonts (Lexend for reading and a display font chosen by subject), a colour per section, number badges, progress ticks, a score, "retry the wrong ones", and flashcards with spaced repetition. Your job is content that gives the student something to do in every section: recall, order, predict, apply. The readers include students with undiagnosed learning difficulties (DSA) and neurodivergent students, so keep sentences short, one idea per paragraph, and the structure visible.

## 1. Read the brief: one question, at most

The user usually gives a short brief. Use what it says and infer the rest. **Ask the language and, if the brief doesn't make it clear, the purpose**, in one message, then wait. If the user doesn't answer, go on with the suggested language and `study`, and say so:

> **A cosa ti serve?**
> 1. ⚡ **Ripasso veloce**: dritto al punto (concetti, date, formule), poche interazioni, da leggere in 10 minuti
> 2. 📝 **Verifica o interrogazione**: spiegazione completa, con schemi ed esercizi in ogni sezione
> 3. 🧠 **Studio a lungo termine**: tutto, più flashcard da ripassare nei giorni successivi

| Field | If missing |
|---|---|
| **Purpose → `--mode`** | Ask, as above. Map hints without asking: "per domani", "ripasso", "breve" → `quick`; "verifica", "interrogazione", "media" → `study`; "esame", "tutto l'anno", "completa" → `long` |
| **Language** | Always ask, suggesting a default from the asker's position: the language they write in, their country or school system (an Italian school → Italiano), and any hint like CLIL. For example: "Lingua: Italiano (consigliato), English o entrambi (due file uguali)?" Skip the question only when the brief names the language |
| Class / Classe | Infer it from the brief or the sources (the level of the book); otherwise assume the year the topic is usually taught in a liceo. State the assumption in your first message ("Classe: 4º liceo (dedotta)"), but don't ask |
| Subject, topic | Infer from the pages |
| Sources | Don't ask. With none, research the topic (step 2b). Ask only if the user named files that you can't find |
| Notes, extras | Exam date, the teacher's focus, pages to skip; extras only on request (see "Extras on request") |

### What the purpose (mode) controls

| | `quick` | `study` | `long` |
|---|---|---|---|
| Length of `body.<lang>.html` | ≤ 1,300 words | ≤ 4,500 words | ≤ 11,000 words |
| Each content section | Key facts, big numbers and one scheme (table, tree, timeline, map, cards, cloze or formula box); no hook or exercises needed | Hook, ≥ 1 scheme, 2–5 exercises | As `study`, plus a flashcard deck, context, links between topics and common mistakes |
| Final check (`#final`) | ≥ 3 questions | ≥ 6 | ≥ 10 |
| Opens in | Tabellario (plain view, everything shown); interactive one tap away | Interactive | Interactive |

`.mcq` and `.order` both count as final-check questions. Count words before building: the build fails above the limit. Cut prose, never schemes or exercises.

### What the class controls

The class sets the scope of the lesson, not just the tone. For pH, a 5º scientifico covers logarithms, Ka/Kb and calculations, while a 3º artistico covers the 0–14 scale, everyday examples and what acids and bases do.

- **Technical tracks** (scientifico, tecnico, scienze applicate, university STEM): full formulas, short derivations, worked numeric examples.
- **Humanities tracks** (classico, linguistico, scienze umane): key formulas and concepts kept, fewer calculations, more links to history, texts and ideas.
- **Arts and vocational tracks** (artistico, professionale) and younger students: the basic formulas still included, always explained in words, with analogies and visual examples.

Every formula gets one plain sentence saying what it means and when it is used.

## 2. Read the sources with local tools

Work in `<topic>-guide/` next to the sources, with `text/`, `notes/` and `out/` subfolders. Everything is saved to disk, so the work can resume without re-reading anything.

```
python3 <skill>/scripts/intake.py <files or folders> --out <topic>-guide/text [--lang ita+eng]
```

It handles photos (straightens and cleans them, then OCR), PDFs with text or scanned, Word, ODT, PowerPoint, Excel, EPUB, HTML and txt/md. It removes running headers, page numbers and duplicate shots, and puts everything in reading order in `text/all.md`. It prints an estimate of the tokens needed to read it, the pages it couldn't read well (`LOOK`, `check`), and printed page numbers missing from a sequence. If tesseract is missing it installs it where it can, or prints the command to ask the user to run.

- **Never open uploaded photos or scans as images.** Run `intake.py` first. View an image only for a page flagged `LOOK`, using the small copy in `text/look/`, or when a figure, table or formula carries meaning the text can't. Even then, view just that page.
- **Photos already visible in the conversation** (pasted into the chat) are already paid for: read them directly and don't OCR them.
- Ask the user in one message about missing or unreadable pages ("Le pagine 34 e 36 ci sono, la 35 manca: me la mandi?"). Tell them in one line that OCR is good on clear photos and weak on handwriting, glare and curved pages.
- Details, flags and tips for better photos: `references/intake.md`.

## 2b. No sources: research the topic

Missing sources are not a reason to stop or to deliver less. Research the topic yourself and deliver the full guide:

1. List the 5–10 sub-topics the class needs (for Italian schools, the *Indicazioni nazionali*) in `notes/plan.md`.
2. Send 5–10 targeted searches in one turn. Prefer encyclopedias (Treccani, Britannica, Wikipedia), university pages and official sources. Read in full only the 2–4 best pages, and use snippets for the rest.
3. Confirm every date, number, formula and definition that goes in a formula box, timeline or quiz answer in two independent sources. Where sources disagree, say so in the guide.
4. Write `notes/NN.md` as in step 3, with the source's short name and URL instead of page numbers.
5. In Sources, list every URL with a few words on what it gave, then add: «Guida costruita da ricerca sul web: confrontala con il tuo libro di testo e con gli appunti del professore» / "Built from web research: check it against your textbook and your teacher's notes".

## 3. Take notes once, in chunks

Read `text/all.md` in chunks of about 3,000 words, **once**, and write `notes/NN.md` in this shape:

```
## p. 41–48 · <section title>
- CONCEPT: <name> — <one-line definition>
- FORMULA: <formula> — <what each symbol is> — <when used>
- DATE/PERSON: <1789 · Estates-General> — <why it matters>
- PLACE: <Varennes · 5.04,49.22 (lon,lat)> — <what happened there>   (becomes a map)
- ARGUMENT: <thesis> ← <reason> / ✗ <objection>
- EXAMPLE: <the book's example in ≤ 2 lines>
- LIST: <items to learn by heart, with their shared properties>   (becomes a table, tree or flashcards)
- STEPS: <step 1> → <step 2> → … ★<the step students get wrong>   (becomes a step scheme)
- FIGURE p.45: <what it shows, if it matters>
- [?] <anything unclear, contradictory or cut off>
```

Notes are telegraphic and keep page references. Leave out anything already covered. From here on, build only from `notes/`.

## 4. Outline and fill gaps

1. Write `out/outline.md`: the class scope in two lines ("Included: … / Left out for this class: …"), 3–8 sections in teaching order, and for each one the hook, the scheme (which kind, for which LIST, STEPS or PLACE note) and the exercise ideas, including the misconceptions the wrong answers will use.
2. Use web search **only** for the `[?]` items and for what the class scope needs and the pages lack, unless the user asked for enrichment. Batch the searches, keep each URL for Sources, and follow the more reliable source when they disagree, saying so.
3. If something essential is missing and the web can't fill it (the teacher's own handout), ask the user for exactly that page or document.

## 5. Write the body

Write the guide **directly in its language** from the notes. With both languages, write the primary language only (the brief's language, or Italian); the other comes from the translator in step 6.

**Write only the body**: the `<section>` elements in `out/body.<lang>.html`. The CSS, JS, fonts, labels and map data are in `assets/` and the build script adds them, so never write CSS or JS yourself.

### Make it easy to follow and hard to put down

- **Open each section with a hook** (`study` and `long`): a question, a surprising fact, a short scene, an everyday situation. "Why does lemon juice stop an apple going brown?"
- **Plain words first, then the precise term**, bold the first time it appears. Short paragraphs, one idea each. Use analogies for abstract ideas.
- **Big numbers**: a key number or date on its own as `<p class="big">1789</p>`, followed by one line saying why it matters.
- **Emoji**: a few, as signposts in a hook or a box title (⚡ 💡 ⚠️ 🧪 📜 🗺️), never one on every line. Keep the page sober: the user once rejected a site as "troppo carina".
- **Subject structure.** Science and maths: formula → meaning in words → step scheme → worked example → common mistake. History: map or timeline → causes, events, consequences → people → why it matters. Philosophy: problem → thesis → argument step by step → objection → links. Literature and art: context → key passage or work → analysis → themes.

### Schemes: make it stick

Students lose marks on the facts they must know by heart (the *nozionistica*: dates, names, classifications, units, lists) and on the reasoning they can't rebuild alone (derivations, procedures, mechanisms, proofs, chains of causes). Every content section gets a scheme aimed at whichever of the two it holds:

| The material is… | Use |
|---|---|
| Items sharing the same properties (elements, organelles, authors and works) | **Comparison table** with the answers as `cloze` cells |
| A classification or hierarchy | **Tree** (`ul.tree`) with key items as `cloze` |
| Dates and events | **Timeline** with the years as `cloze` |
| Places, routes, fronts, borders, the spread of something | **Map** (`figure.map`); see `references/maps.md`. Tapping a place shows its note, steps reveal routes in order, and labels can be hidden for a quiz |
| Isolated terms, symbols, formulas, definitions | **Flashcards** (`.cards`); the student marks each one "Lo so" or "Ripasso" and it comes back when it is due |
| A list to recite in order, or a pair easily confused | **Memory trick** (`box memo`), only when it is truly memorable and 100% correct |
| Reasoning in steps: derivation, calculation, mechanism, proof, cause and effect | **Step scheme** (`ol.steps`), revealed one step at a time: each step says what you do (`.do`) and why (`.why`), and `li.trap` marks where students slip |
| Shape, cycles, forces, circuits, graphs | **Inline SVG** with labels, colours as `style="fill:var(--acc)"` |

In science and maths, **every non-obvious passage in a formula or method gets a step scheme**, even for less technical classes. Each *why* is a real reason ("because each HA that splits gives one H⁺ and one A⁻"), never the step repeated.

### Exercises: practise, don't reread

End each content section with a recap box, then "Mettiti alla prova" / "Test yourself":

- **Multiple choice** (`.mcq`): 3–4 options, exactly one `data-ok`. **Each wrong option is a mistake a real student makes** (a forgotten sign, cause and effect swapped, a confused date) and explains itself in `data-why`. A `.why` paragraph explains the right answer. The page shuffles options; add `data-fixed` to keep the order (true/false).
- **Order** (`.order`): after every step scheme and for sequences. 4–7 items written in the right order (the page shuffles them), worded differently from the scheme.
- **Open question** (`details.quiz`): "explain in your own words" and oral-exam questions.
- Cloze and flashcards already practise pure recall, so don't add multiple-choice questions that only ask for a definition back. In science, at least one question per section applies the idea to a new case or targets the trap step.

### Building blocks

Boxes: `<aside class="box key|formula|example|warn|why|memo|recap">`, each starting with `<b>Title</b>`. Long formulas go in `<div class="f">`. Use `<sup>`, `<sub>` and Unicode (·, ×, √, ≈, ≤, →, ⇌). Don't put a `<div>` inside `.mcq` or `.order`.

```html
<section id="s1"><details open><summary><h2>1. SECTION TITLE</h2></summary>
<p class="hook">HOOK</p>
<p>…</p>
<p class="big">0–14</p><p>ONE LINE ON WHY THIS NUMBER MATTERS</p>

<table><tr><th>Substance</th><th>pH</th></tr><tr><td>Gastric juice</td><td><span class="cloze">1–2</span></td></tr></table>
<ul class="tree"><li><b>Acids</b><ul><li><b>strong</b>: <span class="cloze">HCl, HNO<sub>3</sub></span></li></ul></li></ul>
<ol class="timeline"><li><time><span class="cloze">1789</span></time> Estates-General</li></ol>
<figure class="map" data-box="-5,42,9,51.5"><figcaption>CAPTION</figcaption><ul>
<li data-at="2.35,48.86" data-note="WHAT HAPPENED HERE">Paris</li>
<li data-line="2.35,48.86 4.9,49.2" data-step="1" data-c="3" data-note="1791: the flight">Route</li>
</ul></figure>
<div class="cards"><div class="card"><b>FRONT</b><span>BACK</span></div></div>
<aside class="box memo"><b>Memory trick</b>…</aside>

<ol class="steps">
<li><div class="do">WHAT YOU DO</div><div class="why">WHY</div></li>
<li class="trap"><div class="do">…</div><div class="why">…</div></li>
</ol>

<aside class="box recap"><b>Recap</b>2–3 LINES</aside>
<h3>Test yourself</h3>
<div class="mcq"><p class="q">QUESTION?</p>
<button data-ok>RIGHT ANSWER</button>
<button data-why="WHY THIS TEMPTING ANSWER IS WRONG">WRONG ANSWER</button>
<p class="why">WHY THE RIGHT ANSWER IS RIGHT</p></div>
<div class="order"><p class="q">Put in order …</p><ol><li>FIRST</li><li>SECOND</li><li>THIRD</li><li>FOURTH</li></ol></div>
<details class="quiz"><summary>OPEN QUESTION?</summary><p>MODEL ANSWER.</p></details>
</details></section>

<!-- after the content sections, in this order -->
<section id="final"><details open><summary><h2>Final check</h2></summary> mixed .mcq / .order across the guide </details></section>
<section id="summary"><details open><summary><h2>Summary</h2></summary><p>…</p></details></section>
<section id="glossary"><details><summary><h2>Glossary</h2></summary><dl><dt>TERM</dt><dd>…</dd></dl></details></section>
<section id="sources"><details><summary><h2>Sources</h2></summary><ol><li>BOOK, pp. 41–48</li><li>Appunti (FILE NAME)</li><li><a href="URL">SITE</a></li></ol></details></section>
```

The glossary turns into a flashcard deck at the tap of a button, so put every bold term in it. Titles you write yourself:

| English | Italiano |
|---|---|
| Key idea · Formula · Example · Common mistake · Why it matters · Memory trick · Recap | Idea chiave · Formula · Esempio · Errore comune · Perché è importante · Trucco per ricordare · In breve |
| Test yourself · Final check · Summary · Glossary · Sources | Mettiti alla prova · Verifica finale · Riepilogo · Glossario · Fonti |

## 6. Build, check, deliver

1. **Build and check:**
   `python3 <skill>/scripts/build_guide.py --body out/body.<lang>.html --lang <it|en> --mode <quick|study|long> --title "<Topic>" --subtitle "<Subject> · <Class>" --out out/<topic>-<class>.<lang>.html`
   `--theme auto` (the default) picks the display font and colours from the subject: `scienze`, `storia`, `umanistica` or `neutro`. Pass one to override. The script prints the count of each component and fails on: leftover placeholders or `[?]`; a section missing what its mode needs; a multiple-choice question without exactly one right answer; a step without a *why*; a bad map coordinate; unbalanced tags; too many words. Fix the body and run it again until it passes.
2. For `study` and `long`, if Playwright is available, open the page once at 390 px, check for console errors and look at one screenshot.
3. Keep `notes/` and the body, so "add the next chapter" reuses them.
4. **Both languages:** `python3 <skill>/scripts/translate_body.py mt out/body.<lang>.html --to <other>`. This is free offline machine translation, about 20 s for a long guide; the first run downloads a model of about 170 MB. Then read only `out/review.tsv` (titles, glossary terms, card fronts, memory tricks, and tap-to-reveal words it couldn't place), write the corrections to `out/fix.tsv`, run `apply`, and build the result with the other `--lang`. Translate the title and subtitle yourself. The two builds' component counts (all but words) must match. They are two separate files with no link between them. If `mt` can't run, use `extract` and `apply`. Details: `references/translate.md`.
5. **Send it to the website, then deliver the file.** The user's class site (GitHub Pages, encrypted school section) takes guides automatically:
   `python3 <skill>/scripts/publish_site.py out/<topic>-<class>.<lang>.html`
   It reads title, subject (from the subtitle's "Subject · Class") and `quick`/`study`/`long` from the file, so the guide lands in the right **subject folder** with the right "ripasso/studio" tag and reading time, encrypted like the admin Upload tab does. Publishing the same title and subject again **replaces** the guide (same link) instead of duplicating it. With both languages, publish each file. **Simple + interactive:** publish the simple guide first, then the interactive page (the "sito interattivo" extra) with `--variant-of "<title of the simple guide>"`: the site shows one card with a button to switch between them, never two. Overrides: `--subject --title --desc --use --icon`; `--dry-run` shows what would happen.
   - **Cleanup:** when the user asks for a cleanup ("cleanup", "unisci…") of one or more subjects, run `python3 <skill>/scripts/publish_site.py --cleanup "Scienze umane" ["Storia" …]`. In each folder it pairs a guide with its interactive site (one card, one switch button). Pairs it is sure about are done; for the rest it prints `ASK:` lines (exit 4): ask the user which title is the interactive one and rerun with `--interactive "<title>"`. Never guess.\n   - It needs the site repo and the **admin password** (the master secret: never print it, never write it into notes or files). Use `STUDY_SITE_REPO` / `STUDY_SITE_PASSWORD` from the environment, or the user's one-time `publish_site.py --setup`. If it exits with code 2 (not configured), ask the user once for the repo and tell them to run `--setup` (or give the password for this session only); don't keep asking.
   - Exit 3 (no network, wrong password, GitHub error): say so in one line and send the file by hand. The page goes live about a minute after upload.
   - Whatever happens, **also send the HTML file** as an attachment (SendUserFile with `display: "attach"`): it opens offline on any phone, and printing the Tabellario view gives an answer key. Publish as an artifact only if the user asks.
   - The site has a full-text search box over all guides and a small 🤖 assistant: each student connects their own API key (kept on their device) and asks about the guide they have open. Nothing to do from the skill; mention it only if asked.
6. **Report** in a few lines: language(s) and mode; the class assumed and the scope; the pages covered (or the main sites, for web research); the build's count line; pages that couldn't be read or are missing; what came from the web. If the other language is machine-translated, say so in one line ("versione inglese tradotta in automatico, rivista solo nei titoli, termini e trucchi"). Say where the guide went ("online nella cartella Storia", or why not). Name the page's buttons once: 📋 Tabellario (everything visible), Aa (easy reading with read-aloud), 🎯 Allenati (one question at a time).
7. **Changes later:** edit the body, rebuild, send the new file, and keep the old one as `<name>.v1.html`.

## Extras on request

The guide stays lean by default. When the user asks for more, read `references/extras.md`:

- **Everything from the originals** ("aggiungi tutto", "non tralasciare niente"): a coverage checklist from `notes/`.
- **Web enrichment** ("cerca su internet", "rendilo più interessante"): verified facts that grab attention, each with its URL, the best in a "Lo sapevi?" block.
- **Corrections to the sources** ("precisazioni"): never fix silently. An *Attenzione* box gives what the handout says, what is correct, and the source.
- **Uncertain or illustrative content**: legends get "si racconta", qualitative visuals get "schema qualitativo"; never invent numbers.
- **Interactive site** ("sito interattivo"): a separate page from the same notes, with one interaction per concept.

## When to ask the user

Ask in one message, and only when it changes the result:

- The language (always, with a suggested default), and the purpose when it isn't clear.
- Pages are unreadable, missing from a sequence, or out of order (`intake.py` reports these).
- A figure or table is essential and OCR can't capture it. Name the page.
- Sources conflict on something important, or the class scope seems to exclude something the brief asks for.
- Material you can't find (a teacher's handout, a previous chapter).
