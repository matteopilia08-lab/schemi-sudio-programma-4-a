# Extras on request

Read this file only when the user asks for one of the extras below, either in the brief or as a follow-up after the guide exists. Phrases such as "cerca su internet e aggiungi cose", "rendilo più interessante", "aggiungi tutto dei documenti originali", "non tralasciare niente", "crea un sito interattivo" or "fai che colga l'attenzione" all count. Several extras often come together; do them in the order below, because each one feeds the next.

Contents:

1. Cover everything in the originals
2. Enrich from the web
3. Flag errors in the sources ("precisazioni")
4. Label what is uncertain or illustrative
5. Interactive site version
6. Updating something already shared
7. Report

## 1. Cover everything in the originals

When the user asks for *everything* from the documents, they usually mean it literally: their teacher examines on the handout, so a missing paragraph is a lost mark. Summarising is the wrong instinct here.

- Build `notes/coverage.md`: one line per fact in the sources (every concept, definition, date, name, place, number, example, anecdote and quotation), with its file and page. Work from `notes/` first. If those notes were too telegraphic for a passage, read just that passage again from `text/`, which is already on disk and cheap. Never go back to page images for this.
- Check each line against the output. A quick search for the key word in the HTML finds most gaps; mark each line `✓` or `✗`.
- Put every `✗` into the section where it belongs, not into a catch-all "other" box. Keep the source's own examples, and quote its quotations word for word, in full, in quotation marks.
- Keep the handout's terms even when the web uses others. If the handout says "educazione negativa" and "tre maestri", those exact words appear, with any wider term alongside.
- In the report, state the count, for example "64 of 64 points from the handouts are in".

## 2. Enrich from the web

Here, more web is the point, unlike the default gap-filling in step 4 of the skill. Teenagers remember stories, paradoxes and numbers more than definitions, so look for facts that make a student say "davvero?":

- paradoxes and contradictions (the author of the most famous book on education gave up his own children);
- conflict and risk (books condemned or burned, censorship, flight, prison);
- records and striking numbers (how many volumes, articles or years, and who did it alone);
- human details (a nickname, a habit, the one picture on a wall, a moment of empathy);
- what became of it (who was influenced, the film, the modern scientific reading, what it means today);
- myth against reality (a famous anecdote that historians now doubt).

How to search cheaply and well:

- Plan 4–8 targeted searches and send them in one turn: one per person, work or event, plus one for modern relevance. Scrape at most one or two pages that clearly hold several facts, such as an encyclopedia article on the central case. Don't scrape everything.
- Prefer encyclopedias, university and museum pages, scholarly articles and official sources. Use a popular site only for a well-known fact, and never as the only source for a surprising claim.
- Keep every added fact with its URL. Each one goes in the guide's Sources list, next to the handouts, with a few words on what it was used for.
- Stay inside the class scope and the students' age. Extras decorate the lesson; they must not replace it or push it out of shape.

Where the extras go:

- in the section they belong to, as a `box why` or a short paragraph;
- for the best 8–12, also as a "Lo sapevi?" / "Did you know?" flashcard deck (`.cards`, with a teaser question on the front and the fact on the back);
- as new quiz questions, but only when the fact is useful for the exam.

## 3. Flag errors in the sources ("precisazioni")

Handouts contain typos and simplifications, and a student who repeats the right fact without knowing that the handout says otherwise can be marked wrong. So never correct the source silently.

When the web, or what you know for certain, contradicts the handout on a date, number, name or attribution, add an `Attenzione` / `Note` box at that point with:

- what the handout says;
- what is correct;
- where that comes from.

Typical cases:

- a mistyped date (a work dated 1792 that came out in 1762);
- a simplified number ("17 volumes" when it was 17 volumes of text plus 11 of plates);
- a misspelled name (Jean-Marie instead of Jean-Marc).

When sources disagree with each other rather than one being wrong (the handout says the boy escaped twice, historians count up to eight), give both versions and say which is which.

Also list every correction in the report, so the user can tell the teacher if they wish.

## 4. Label what is uncertain or illustrative

- Anecdotes that historians doubt or that rest on one later witness get a signal word: "si racconta", "secondo la tradizione", "gli storici discutono" / "the story goes", "historians doubt". Tell the anecdote anyway, because it is often the most memorable part; just don't present it as fact.
- Modern hypotheses (a later diagnosis, a reinterpretation) are hypotheses: name who proposed them.
- Any visual that suggests a quantity the sources don't give (progress bars, meters, "how much equality is left") carries a small "schema qualitativo" / "qualitative sketch" label. Never invent numbers and show them as data.
- Ages, dates and details taken from general knowledge rather than from the handout or a fetched page are listed as such in the Sources.

## 5. Interactive site version

This is a separate page built from the same notes. The study guide stays as it is unless the user asks to replace it. The aim is attention: the site should feel like a place to explore, while still holding every fact the guide holds.

**Opening.** One interaction that turns the topic's central idea into a gesture, so the first second explains the lesson. For the Enlightenment: the page starts dark, a circle of light follows the finger or mouse, and one tap lights the whole page.

**Each section does something.** Pick the pattern that makes that concept act:

- *Rival theories*: a two-way switch that changes the same workspace (innate ideas waking up, or senses writing on an empty tablet).
- *A process or argument in stages*: a slider whose picture changes at each stage (from the state of nature to private property to a corrupt society).
- *Growth or a sequence*: buttons for each stage, with a figure that grows and a short list of what happens in that stage.
- *A collection or a work*: a clickable shelf, map or timeline in which each item reveals its card.
- *A historical case or experiment*: a step-by-step "lab" in which the student makes the choices the historical figure faced (which diagnosis, which stimulus works, spelling the first word with wooden dice), then sees the real outcome.
- *Myth against reality, or old view against new*: cards that flip from the claim to the finding.
- *Ending*: a quiz of 8–12 questions with feedback after each answer and a meter that fills (a lamp that brightens). Reuse the guide's multiple-choice questions and their `data-why` explanations rather than writing new ones, and carry over its step schemes as interactions, since those are where the reasoning lives.

**Look.** Take the look from the subject's own world (18th-century engravings: white, black ink and one red; a lab notebook for chemistry; a map for geography). Use the guide's bundled fonts from `assets/fonts/` (Lexend for text, the subject's display font for titles), embedded as base64 `@font-face` so the page works offline, plus full-width colour bands that alternate and big key numbers. Keep it sober: muted colours, a few emoji at most. The user once rejected a site as "troppo carina".

**Build.**

- Write one self-contained HTML file with inline CSS and JS and no libraries. Keep the content in arrays rendered with `map().join('')`.
- Make it work at 360 px wide, with 44 px tap targets and `prefers-reduced-motion` respected.
- Write SVG colours that use CSS variables as `style="fill:var(--x)"`, not as `fill="var(--x)"` attributes. Inside dark bands, redefine `--bg` too.
- If Playwright is available, click through every interaction at 1280 px and 390 px. Check that there are no console errors and that `scrollWidth` doesn't exceed the viewport, and look at a few screenshots.
- End with a Sources footer as in the guide.

**Deliver.** Attach the file, as with the guide. Publish it as a web page only if the user asks.

## 6. Updating a guide or site

When the user asks for changes, edit the body (or the site file), rebuild, and send the new file. Copy the previous file to `<name>.v1.html` first.

## 7. Report

Add to the usual report, in a few lines:

- what came from the web, grouped by section;
- every correction to the sources;
- what is labelled uncertain or illustrative;
- the coverage count.
