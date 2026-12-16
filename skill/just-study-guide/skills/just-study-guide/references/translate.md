# The second language: `scripts/translate_body.py`

The guide is written once, in its primary language. The other language comes from free offline machine translation (Opus-MT models through CTranslate2), so the model's tokens go only to the few lines that matter.

## Steps

1. `python3 <skill>/scripts/translate_body.py mt out/body.it.html --to en`
   The first run installs `ctranslate2` and `sentencepiece` with pip and downloads one model of about 170 MB from huggingface.co into `~/.cache/study-guide`. Later runs are offline. A long guide takes about 20 s.
   It writes `out/body.en.html`, `out/body.en.html.tsv` (every segment, translated) and `out/review.tsv`.
2. Read `out/review.tsv`. It has one line per text that needs a human eye: `ids <TAB> source <TAB> machine translation`. Those are titles, glossary terms, card fronts, memory tricks, and lines where a tap-to-reveal word or a link couldn't be placed (marked `# … not placed`). Repeated texts share one line, with their ids separated by commas.
3. Write only the lines you change to `out/fix.tsv`, as `ids <TAB> corrected html`: keep the ids, tags and attributes, and translate the text. A memory trick that only works in one language (a rhyme, an acronym) gets a new one that works in the other language, or is dropped.
4. `python3 <skill>/scripts/translate_body.py apply out/body.it.html out/body.en.html.tsv out/fix.tsv --out out/body.en.html` (later files win).
5. Build with `--lang en` and the title and subtitle you translated yourself. The component counts (all but words) must match the first build.

What it leaves alone: formulas in `div.f`, code, scripts, anything with `translate="no"`, and segments with no real words (`pH`, `HCl`, `K<sub>w</sub>`). It translates the visible text plus the `data-why`, `data-note`, `title`, `alt` and `aria-label` attributes. Bold and italic are put back around the translated words. When they can't be found, the mark is dropped and the summary line counts it. Symbols the models garble (→ ≈ ² – emoji) are protected.

Quality: the translation is plainer than a human one and sometimes picks the wrong sense of a word. That is why titles, terms and tricks are reviewed. Tell the user in one line that the second version is machine-translated and reviewed only where it matters.

## When `mt` can't run (exit code 3)

If there is no pip, no network for the first download, or no model for the pair, translate the segments yourself. It is still cheaper than rewriting the body, because only the text is sent:

1. `python3 <skill>/scripts/translate_body.py extract out/body.it.html --out out/segs.tsv` prints the size in tokens.
2. Translate `segs.tsv` in chunks of about 150 lines into `segs.en.tsv`. Keep the ids, tags, attributes and entities, and translate only the text.
3. `python3 <skill>/scripts/translate_body.py apply out/body.it.html out/segs.en.tsv --out out/body.en.html`

`translate_body.py test BODY` checks that extract followed by apply gives back the same bytes, after any change to the script.

For a student who only wants to read a guide in another language now and then, the browser's own "Translate page" (Chrome, Safari, Edge) also works on the file, for free.
