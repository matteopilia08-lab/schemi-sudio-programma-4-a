#!/usr/bin/env python3
"""Assemble a study guide page from the shared template and a body file, then check it.

Usage:
  python3 build_guide.py --body out/body.it.html --lang it --mode study \
      --title "Il pH" --subtitle "Chimica · 3º liceo artistico" --out out/ph-3artistico.it.html

  --mode   quick (ripasso veloce: direct, opens in the plain view, few exercises)
           study (verifica o interrogazione: full guide with exercises)       [default]
           long  (studio a lungo termine: everything, flashcards in every section)
  --theme  scienze | storia | umanistica | neutro | auto [default: guessed from title and subtitle]

The body file holds only the <section> elements (content sections, then #final,
#summary, #glossary, #sources). The template supplies all CSS, JS, fonts and labels;
the basemap is added only when the body contains a <figure class="map">.
Prints the checks; exits 1 if any check fails, so problems are fixed before sharing.
"""
import argparse, base64, html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE, FONTS, LAND = ROOT / "assets" / "guide.html", ROOT / "assets" / "fonts", ROOT / "assets" / "land.txt"

LABELS = {
    "en": dict(search="Search", contents="Contents", top="Top", smaller="Smaller text", bigger="Bigger text", skip="Skip to content", results="results",
               showAnswer="show answer", right="Right!", wrong="Not quite.",
               retry="Retry the wrong ones", orderHint="Tap the steps in the right order.",
               orderDone="Right order!", mistakes="wrong taps", restart="Start again",
               shuffle="Shuffle", flipAll="Turn all", cardHint="Tap a card to turn it.",
               glossCards="Study as flashcards", tapReveal="tap to reveal",
               revealAll="Show all", clozeHint="Say each hidden answer aloud, then tap to check.",
               nextStep="Next step", showAll="Show all steps",
               predict="Try to guess the next step before you open it.",
               why="Why:", trap="where people slip", start="Start", drill="Practice",
               plain="Plain view", interactive="Interactive", easy="Easy reading",
               listen="Listen", stop="Stop", next="Next", exit="Exit", done="Done!",
               question="Question", sections="sections", exercises="exercises",
               reviewWrong="Review the ones you got wrong", know="I know it", again="Again",
               due="To review", allCards="All cards", hideNames="Hide names",
               showNames="Show names", mapHint="Tap a place for details."),
    "it": dict(search="Cerca", contents="Indice", top="Torna su", smaller="Testo più piccolo", bigger="Testo più grande", skip="Vai al contenuto", results="risultati",
               showAnswer="mostra risposta", right="Giusto!", wrong="Non proprio.",
               retry="Riprova le sbagliate", orderHint="Tocca i passaggi nell'ordine giusto.",
               orderDone="Ordine giusto!", mistakes="tocchi sbagliati", restart="Ricomincia",
               shuffle="Mescola", flipAll="Gira tutte", cardHint="Tocca una carta per girarla.",
               glossCards="Ripassa con le flashcard", tapReveal="tocca per scoprire",
               revealAll="Mostra tutto", clozeHint="Di' a voce ogni risposta nascosta, poi tocca per controllare.",
               nextStep="Passaggio successivo", showAll="Mostra tutti i passaggi",
               predict="Prova a indovinare il passaggio dopo prima di aprirlo.",
               why="Perché:", trap="qui si sbaglia", start="Inizia", drill="Allenati",
               plain="Tabellario", interactive="Interattiva", easy="Lettura facile",
               listen="Ascolta", stop="Stop", next="Avanti", exit="Esci", done="Fatto!",
               question="Domanda", sections="sezioni", exercises="esercizi",
               reviewWrong="Ripassa le sbagliate", know="Lo so", again="Ripasso",
               due="Da ripassare", allCards="Tutte le carte", hideNames="Nascondi i nomi",
               showNames="Mostra i nomi", mapHint="Tocca un luogo per i dettagli."),
}
THEMES = {  # display font, five muted section colours (the first is also the accent)
    "scienze": ("bricolage-700.woff2", ["#2a8c82", "#3a6fb0", "#5b5fc7", "#4a8f4a", "#c07a2c"]),
    "storia": ("fraunces-600.woff2", ["#9c3d4c", "#b07d2b", "#35618f", "#6f7d3a", "#8a5a44"]),
    "umanistica": ("fraunces-600.woff2", ["#7a5ea8", "#2f8f83", "#a8456a", "#4f6d8a", "#b07d2b"]),
    "neutro": ("bricolage-700.woff2", ["#3a6fb0", "#2a8c82", "#c07a2c", "#7a5ea8", "#4a8f4a"]),
}
GUESS = [  # checked in order: "scienze umane" must match before "scienze"
    ("umanistica", r"scienze umane|filosof|letter|italiano|latino|greco|arte|pedagog|psicolog|sociolog|antropolog|philosoph|literat|art\b|psychol"),
    ("storia", r"storia|geograf|histor|geograph|diritto|econom|educazione civica"),
    ("scienze", r"chimic|fisic|matemat|biolog|scienz|informatic|anatom|farmac|chem|physic|math|biol|scien|pharma"),
]
END_IDS = {"summary", "glossary", "sources", "final"}
MODES = {  # word limit, minimum exercises in #final, exercise and hook required in every content section
    "quick": dict(words=1300, final=3, per_section=False, hook=False, cards=False),
    "study": dict(words=4500, final=6, per_section=True, hook=True, cards=False),
    "long": dict(words=11000, final=10, per_section=True, hook=True, cards=True),
}


def fontface(family, file, weight):
    b64 = base64.b64encode((FONTS / file).read_bytes()).decode()
    return (f'@font-face{{font-family:"{family}";src:url(data:font/woff2;base64,{b64}) format("woff2");'
            f"font-weight:{weight};font-display:swap}}")


def visible_words(body):
    t = re.sub(r"<script.*?</script>|<[^>]+>", " ", body, flags=re.S)
    return len(html.unescape(t).split())


def check(body, mode):
    errs, M = [], MODES[mode]
    for ph in ["[?]", "TODO", "TOPIC", "SECTION TITLE", "HOOK", "QUESTION?", "{{"]:
        if ph in body:
            errs.append(f"placeholder left in the body: {ph}")
    secs = re.findall(r'<section id="([^"]+)"(.*?)</section>', body, re.S)
    if not secs:
        errs.append("no <section id=...> found")
    content = [(i, s) for i, s in secs if i not in END_IDS]
    scheme = r'class="(?:steps|tree|cards|timeline)"|class="cloze"|<table|class="map"|class="box formula"'
    for sid, s in content:
        if M["hook"] and 'class="hook"' not in s:
            errs.append(f"#{sid}: no hook")
        if M["per_section"] and not re.search(r'class="(?:mcq|order)"', s):
            errs.append(f"#{sid}: no interactive exercise (mcq or order)")
        if not re.search(scheme, s):
            errs.append(f"#{sid}: no scheme (steps, tree, table, timeline, map, cards, cloze or formula box)")
        if M["cards"] and 'class="card"' not in s:
            errs.append(f"#{sid}: no flashcards (needed in long mode)")
    final = dict(secs).get("final", "")
    n_final = len(re.findall(r'class="(?:mcq|order)"', final))
    if n_final < M["final"]:
        errs.append(f"#final has {n_final} exercises; {mode} mode needs at least {M['final']}")
    for m in re.finditer(r'<div class="mcq"[^>]*>(.*?)</div>', body, re.S):
        ok = len(re.findall(r"<button[^>]*\bdata-ok\b", m.group(1)))
        nb = len(re.findall(r"<button\b", m.group(1)))
        q = re.sub(r"<[^>]+>", "", m.group(1))[:50].strip()
        if ok != 1:
            errs.append(f"mcq '{q}…' has {ok} correct answers (needs exactly 1)")
        if nb < 2:
            errs.append(f"mcq '{q}…' has fewer than 2 options")
    for m in re.finditer(r'<div class="order"[^>]*>(.*?)</div>', body, re.S):
        if len(re.findall(r"<li\b", m.group(1))) < 3:
            errs.append("an order exercise has fewer than 3 steps")
    for m in re.finditer(r'<ol class="steps">(.*?)</ol>', body, re.S):
        if any('class="why"' not in li for li in re.findall(r"<li[^>]*>(.*?)</li>", m.group(1), re.S)):
            errs.append("a step in a step scheme has no 'why'")
    num = r"-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?"
    for m in re.finditer(r'data-(box|at|line|area)="([^"]*)"', body):
        k, v = m.groups()
        if k == "box":
            if not re.fullmatch(r"-?[\d.]+,-?[\d.]+,-?[\d.]+,-?[\d.]+", v):
                errs.append(f"map data-box '{v}' is not lon1,lat1,lon2,lat2")
        elif not re.fullmatch(rf"{num}(?:\s+{num})*", v.strip()):
            errs.append(f"map data-{k} '{v[:40]}' is not 'lon,lat lon,lat …'")
    for t in ("section", "details", "div", "ol", "ul", "aside", "table", "figure"):
        o, c = len(re.findall(rf"<{t}\b", body)), body.count(f"</{t}>")
        if o != c:
            errs.append(f"unbalanced <{t}>: {o} opened, {c} closed")
    w = visible_words(body)
    if w > M["words"]:
        errs.append(f"{w} words; {mode} mode allows {M['words']}. Cut prose, never schemes or exercises")
    return errs


def stats(body):
    kinds = [("sections", r"<section "), ("mcq", r'class="mcq"'), ("order", r'class="order"'),
             ("step schemes", r'class="steps"'), ("trees", r'class="tree"'), ("tables", r"<table"),
             ("maps", r'class="map"'), ("flashcards", r'class="card"'), ("cloze", r'class="cloze"'),
             ("open questions", r'class="quiz"'), ("aside", r"<aside"), ("details", r"<details")]
    return " · ".join(f"{n} {len(re.findall(p, body))}" for n, p in kinds) + f" · words {visible_words(body)}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--body", required=True)
    ap.add_argument("--lang", required=True, choices=sorted(LABELS))
    ap.add_argument("--title", required=True)
    ap.add_argument("--subtitle", default="")
    ap.add_argument("--out", required=True)
    ap.add_argument("--mode", default="study", choices=sorted(MODES))
    ap.add_argument("--theme", default="auto", choices=["auto"] + sorted(THEMES))
    a = ap.parse_args()

    body = Path(a.body).read_text(encoding="utf-8")
    theme = a.theme
    if theme == "auto":
        hay = f"{a.title} {a.subtitle}".lower()
        theme = next((t for t, rx in GUESS if re.search(rx, hay)), "neutro")
    disp, cols = THEMES[theme]
    theme_css = (":root{--acc:%s;%s}" % (cols[0], ";".join(f"--c{i+1}:{c}" for i, c in enumerate(cols)))
                 + "@media (prefers-color-scheme:dark){:root{%s;--acc:color-mix(in srgb,%s 78%%,white)}}"
                 % (";".join(f"--c{i+1}:color-mix(in srgb,{c} 78%,white)" for i, c in enumerate(cols)), cols[0]))
    fonts_css = fontface("Lexend", "lexend.woff2", "300 700") + fontface("Disp", disp, "100 900")
    mapdata = ""
    if 'class="map"' in body:
        mapdata = '<script type="text/plain" id="landdata">' + LAND.read_text().strip() + "</script>"
    L = LABELS[a.lang]
    page = TEMPLATE.read_text(encoding="utf-8")
    for k, v in L.items():
        page = page.replace("{{L_" + k + "}}", html.escape(v))
    page = (page.replace("{{LANG}}", a.lang).replace("{{TITLE}}", html.escape(a.title))
                .replace("{{SUBTITLE}}", html.escape(a.subtitle))
                .replace("{{BODY_CLASS}}", f"m-{a.mode} t-{theme}" + (" plain" if a.mode == "quick" else ""))
                .replace("{{LABELS_JSON}}", json.dumps(L, ensure_ascii=False))
                .replace("{{THEME_CSS}}", theme_css).replace("{{FONTS_CSS}}", fonts_css)
                .replace("{{MAPDATA}}", mapdata).replace("{{BODY}}", body))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(page, encoding="utf-8")

    errs = check(body, a.mode)
    print(f"wrote {a.out} ({len(page)//1024} KB, theme {theme}, mode {a.mode})\n{stats(body)}")
    if errs:
        print("CHECKS FAILED:\n- " + "\n- ".join(errs))
        sys.exit(1)
    print("checks passed")


if __name__ == "__main__":
    main()
