#!/usr/bin/env python3
"""Make the other-language body of a guide without spending model tokens on the bulk of it.

  python3 translate_body.py mt BODY --to en [--out FILE]   free offline machine translation (Opus-MT, CTranslate2)
  python3 translate_body.py extract BODY [--out segs.tsv]  only the text to translate: id<TAB>html, one per line
  python3 translate_body.py apply BODY TSV [TSV ...] [--out FILE]   put translated segments back (later TSVs win)
  python3 translate_body.py test BODY                      extract + apply must give back the same bytes

mt writes FILE (default body.<to>.html next to BODY), FILE.tsv (every segment, translated) and review.tsv
(id, source, machine translation) for the few lines worth a look: titles, glossary terms, card fronts,
memory tricks, and lines whose tap-to-reveal words or links could not be placed. Write corrections only,
as id<TAB>html lines in fix.tsv, then: apply BODY FILE.tsv fix.tsv --out FILE.
The first mt run installs ctranslate2 + sentencepiece and downloads one ~170 MB model (Hugging Face) into
~/.cache/study-guide. Formulas (div.f), code, scripts and anything marked translate="no" are left alone.
"""
import argparse, html, os, re, subprocess, sys, time, unicodedata
from pathlib import Path

INLINE = {"b", "strong", "i", "em", "u", "mark", "small", "sub", "sup", "span", "a", "abbr", "q", "s",
          "code", "kbd", "cite", "dfn", "var", "br", "wbr", "time"}
VOID = {"br", "wbr", "img", "hr", "input", "meta", "link", "source", "col", "area", "base", "embed", "track"}
SKIP = {"script", "style", "pre", "svg", "math", "template", "textarea"}
ATTRS = ("data-why", "data-note", "title", "alt", "aria-label", "placeholder")
TOKEN = re.compile(r"<!--.*?-->|<[^>]*>|[^<]+", re.S)
TAG = re.compile(r"<(/?)([a-zA-Z][\w-]*)([^>]*)>", re.S)
ATTR = re.compile(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")
LETTER = re.compile(r"[^\W\d_]")
WORD = re.compile(r"(?<!\w)[A-ZÀ-Ý]?[a-zà-ÿ'’]{2,}(?!\w)")  # a real word, not a symbol or formula such as pH, Kw, HCl
# recurring box titles and labels: fixed translations, never sent to review
PHRASES = {"trucco per ricordare": "Memory trick", "mettiti alla prova": "Test yourself", "in breve": "In short",
           "schema da ricordare": "Memory scheme", "lo sapevi?": "Did you know?", "attenzione": "Watch out",
           "attenzione!": "Watch out!", "esempio": "Example", "perché?": "Why?", "perché": "Why", "formula": "Formula",
           "definizione": "Definition", "riassunto": "Summary", "glossario": "Glossary", "fonti": "Sources",
           "verifica finale": "Final test", "errore tipico": "Common mistake", "trappola": "Trap", "vero": "True",
           "falso": "False", "vero o falso": "True or false", "ricorda": "Remember", "passo dopo passo": "Step by step"}
REPOS = ["ooeoeo/opus-mt-{s}-{t}-ct2-float16", "gaudi/opus-mt-{s}-{t}-ctranslate2"]
MODEL_FILES = ["config.json", "model.bin", "shared_vocabulary.json", "source.spm", "target.spm"]


def segments(s):
    """Text segments (block content with inline tags) and translatable attribute values, with exact spans."""
    toks = [(m.start(), m.end(), m.group()) for m in TOKEN.finditer(s)]
    segs, stack, cur, skip = [], [], [], 0

    def flush(top=None):
        nonlocal cur
        if cur:
            a, b = toks[cur[0]][0], toks[cur[-1]][1]
            raw = s[a:b]
            a += len(raw) - len(raw.lstrip()); b -= len(raw) - len(raw.rstrip())
            if b > a and WORD.search(html.unescape(re.sub(r"<[^>]+>", "", s[a:b]))):
                top = top or (stack[-1] if stack else ("", set(), False, False))
                segs.append(dict(kind="t", start=a, end=b, ctx=(top[0], top[1], [e[1] for e in stack])))
        cur = []

    for i, (a, b, t) in enumerate(toks):
        m = TAG.fullmatch(t)
        if not m:  # text or comment
            if t.startswith("<!--"):
                flush()
            elif not skip:
                cur.append(i)
            continue
        close, name, rest = m.group(1) == "/", m.group(2).lower(), m.group(3)
        attrs = {k.lower(): (v if v is not None else w) for k, v, w in ATTR.findall(rest)}
        classes = set(attrs.get("class", "").split())
        if close:
            if any(e[0] == name for e in stack):
                while stack:
                    e = stack.pop()
                    if e[3]:  # leaving a skipped element
                        skip -= 1
                    elif not skip:
                        if e[2] or name not in INLINE:  # end of a block, or of an inline element that was its own segment
                            flush(e)
                        elif e[0] == name:
                            cur.append(i)
                    if e[0] == name:
                        break
            continue
        if skip:
            if name not in VOID and not rest.rstrip().endswith("/"):
                stack.append((name, classes, False, False))
            continue
        if name in SKIP or attrs.get("translate") == "no" or classes & {"f", "notranslate"}:
            flush(); skip += 1
            stack.append((name, classes, False, True))
            continue
        own = False
        if name in INLINE:
            parent = stack[-1] if stack else ("", set(), False, False)
            if name == "time" or "card" in parent[1]:
                own = True
            elif name in ("b", "strong") and not any(LETTER.search(toks[k][2]) for k in cur if not toks[k][2].startswith("<")):
                depth, k = 0, i  # a bold title glued to what follows ("<b>Trucco</b>Sieyès…") is its own segment
                while k < len(toks):
                    mm = TAG.fullmatch(toks[k][2])
                    if mm and mm.group(2).lower() == name:
                        depth += -1 if mm.group(1) else 1
                        if depth == 0:
                            break
                    k += 1
                nxt = s[toks[k][1]:toks[k][1] + 1] if k < len(toks) else ""
                own = bool(nxt) and not (nxt.isspace() or nxt in ",.;:!?)»”\"" or nxt == "<" and re.match(r"<(br|/)", s[toks[k][1]:toks[k][1] + 3]))
        if name in INLINE and not own:
            cur.append(i)
        else:
            flush()
            for am in ATTR.finditer(t):
                if am.group(1).lower() in ATTRS:
                    val, g = (am.group(2), 2) if am.group(2) is not None else (am.group(3), 3)
                    if WORD.search(html.unescape(val)):
                        segs.append(dict(kind="a", start=a + am.start(g), end=a + am.end(g), quote=t[am.start(g) - 1],
                                         ctx=(name, classes, [e[1] for e in stack])))
        if name not in VOID and not rest.rstrip().endswith("/"):
            stack.append((name, classes, own, False))
    flush()
    segs.sort(key=lambda d: d["start"])
    for n, d in enumerate(segs, 1):
        d["id"] = f"{d['kind']}{n}"
    return segs


def esc(x):
    return x.replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n")


def unesc(x):
    return re.sub(r"\\(.)", lambda m: {"t": "\t", "n": "\n"}.get(m.group(1), m.group(1)), x)


def splice(s, segs, new):
    out, pos = [], 0
    for d in segs:
        if d["id"] in new:
            val = new[d["id"]]
            if d["kind"] == "a":
                val = val.replace(d["quote"], "&quot;" if d["quote"] == '"' else "&#39;")
            out += [s[pos:d["start"]], val]
            pos = d["end"]
    return "".join(out) + s[pos:]


def read_tsv(paths):
    new = {}
    for p in paths:
        for line in Path(p).read_text(encoding="utf-8").splitlines():
            if "\t" in line and not line.startswith("#"):
                k, v = line.split("\t", 1)
                cols = [c for c in v.split("\t") if not c.lstrip().startswith("#")]  # a copied review line: id, source, fix
                for i in k.split(","):
                    new[i.strip()] = unesc(cols[-1]) if cols else ""
    return new


# ---------- machine translation ----------

def pip(*pkgs):
    if subprocess.run([sys.executable, "-m", "pip", "install", "-q", *pkgs], capture_output=True).returncode:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", *pkgs], capture_output=True)


def load_mt(src, tgt):
    try:
        import ctranslate2, sentencepiece
    except ImportError:
        print("installing ctranslate2 + sentencepiece …", file=sys.stderr)
        pip("ctranslate2", "sentencepiece")
        import ctranslate2, sentencepiece
    d = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "study-guide" / f"opus-mt-{src}-{tgt}"
    if not all((d / f).exists() for f in MODEL_FILES):
        import urllib.request
        d.mkdir(parents=True, exist_ok=True)
        for repo in REPOS:
            try:
                for f in MODEL_FILES:
                    if not (d / f).exists():
                        print(f"downloading {repo.format(s=src, t=tgt)}/{f} …", file=sys.stderr)
                        urllib.request.urlretrieve(f"https://huggingface.co/{repo.format(s=src, t=tgt)}/resolve/main/{f}", d / (f + ".part"))
                        (d / (f + ".part")).rename(d / f)
                break
            except Exception as e:
                print(f"  failed: {e}", file=sys.stderr)
                for f in MODEL_FILES:
                    (d / f).unlink(missing_ok=True)
        if not all((d / f).exists() for f in MODEL_FILES):
            raise RuntimeError(f"no {src}-{tgt} model could be downloaded from huggingface.co")
    tr = ctranslate2.Translator(str(d), device="cpu", compute_type="int8", intra_threads=os.cpu_count() or 2)
    sp_s = sentencepiece.SentencePieceProcessor(model_file=str(d / "source.spm"))
    sp_t = sentencepiece.SentencePieceProcessor(model_file=str(d / "target.spm"))

    fixed = PHRASES if src == "it" else {v.lower(): k.capitalize() for k, v in PHRASES.items()}

    def protect(x, keep):  # symbols the model drops or garbles (→ ≈ ² – emoji) travel as QX1, QX2…
        def sub(m):
            c = m.group()
            if len(keep) < 26 and (c[0] in " –—" or unicodedata.category(c) in ("Sm", "So", "No", "Sk", "Co")):
                keep.append(c); return "QX" + chr(64 + len(keep))
            return c
        return re.sub(r"\s?[–—]\s?|[^\x00-\x7f]", sub, x.replace("«", '"').replace("»", '"'))

    def mt(texts):
        keeps = [[] for _ in texts]
        prot = [protect(x, keeps[k]) for k, x in enumerate(texts)]
        todo = [k for k, x in enumerate(texts) if x.strip().lower() not in fixed]
        order = sorted(todo, key=lambda k: len(prot[k]))
        res = tr.translate_batch([sp_s.encode(prot[k], out_type=str)[:400] + ["</s>"] for k in order],
                                 beam_size=2, max_batch_size=32, max_decoding_length=512)
        out = [fixed.get(x.strip().lower(), "") for x in texts]
        for k, r in zip(order, res):
            y = sp_t.decode(r.hypotheses[0])
            out[k] = re.sub(r"QX([A-Z])", lambda m: keeps[k][ord(m.group(1)) - 65] if ord(m.group(1)) - 65 < len(keeps[k]) else "", y)
        return out
    return mt


SENT = re.compile(r"(?<=[.!?…])\s+(?=[«\"“(\[]?[A-ZÀ-ÖØ-Þ0-9])")
PRE, SUF = re.compile(r"^[^\w«\"“(\[]+"), re.compile(r"[^\w.!?…»\"”)\]%°'’]+$")
ARTICLES = re.compile(r"^(the|a|an|il|lo|la|i|gli|le|un|una|uno|l'|un'|dell[oa']?|del|dei|degli|delle)\s*", re.I)
SUBSUP = re.compile(r"(?:[^\s<>]|<(?:sub|sup)>[^<]*</(?:sub|sup)>)*<(?:sub|sup)>[^<]*</(?:sub|sup)>(?:[^\s<>]|<(?:sub|sup)>[^<]*</(?:sub|sup)>)*")


def plain(h):
    return html.unescape(re.sub(r"<[^>]+>", "", h))


def pieces(text):
    """Sentences to translate, with leading/trailing symbols (emoji, arrows) kept aside."""
    pre = PRE.match(text); pre = pre.group() if pre else ""
    suf = SUF.search(text[len(pre):]); suf = suf.group() if suf else ""
    core = text[len(pre):len(text) - len(suf)] if suf else text[len(pre):]
    return pre, [x for x in SENT.split(core) if x.strip()], suf


def top_inline(h):
    """Top-level inline elements of a segment: (open tag, close tag, inner plain text, tag name, attrs text)."""
    out, depth, start = [], 0, None
    for m in TOKEN.finditer(h):
        tm = TAG.fullmatch(m.group())
        if not tm or tm.group(2).lower() in VOID:
            continue
        if tm.group(1):
            depth -= 1
            if depth == 0 and start:
                out.append((start[0], m.group(), plain(h[start[1]:m.start()]), start[2], start[3]))
        else:
            if depth == 0:
                start = (m.group(), m.end(), tm.group(2).lower(), tm.group(3))
            depth += 1
    return [e for e in out if e[3] not in ("sub", "sup")]


def rebuild(h, tr):
    """Translate one segment's html: plain text through MT, inline tags put back where their words landed."""
    if re.search(r"<br\s*/?>", h, re.I):
        parts = re.split(r"(<br\s*/?>)", h, flags=re.I)
        res = [rebuild(p, tr) if k % 2 == 0 and LETTER.search(plain(p)) else (p, 0, False) for k, p in enumerate(parts)]
        return "".join(r[0] for r in res), sum(r[1] for r in res), any(r[2] for r in res)
    pre, sents, suf = pieces(plain(h))
    chunks = [["t", pre + " ".join(tr(x) for x in sents) + suf]]
    lost, failed = 0, False

    def place(target, make, ci=True, kinds=("t",)):
        if not target.strip():
            return False
        rx = re.compile(r"(?<!\w)" + re.escape(target) + r"(?!\w)", re.I if ci else 0)
        for k, c in enumerate(chunks):
            if c[0] in kinds:
                m = rx.search(c[1])
                if m:
                    chunks[k:k + 1] = [[c[0], c[1][:m.start()]], *make(m.group()), [c[0], c[1][m.end():]]]
                    return True
        return False

    for open_t, close_t, inner, name, rest in top_inline(h):
        cands = []
        for c in (tr(inner).strip().rstrip("."), inner.strip()):
            for x in (c, ARTICLES.sub("", c, count=1)):
                if x and x not in cands:
                    cands.append(x)
        if not any(place(c, lambda w, o=open_t, cl=close_t: [["h", o], ["w", w], ["h", cl]]) for c in cands):
            if name in ("span", "a", "abbr") and (rest.strip() or name != "span"):
                failed = True
            else:
                lost += 1
    for run in SUBSUP.findall(h):
        if not place(plain(run), lambda w, r=run: [["h", r]], ci=False, kinds=("t", "w")):
            lost += 1
    return "".join(c[1] if c[0] == "h" else html.escape(c[1], quote=False) for c in chunks), lost, failed


def review_worthy(d):
    name, classes, path = d["ctx"]
    return (name in ("h1", "h2", "h3", "dt") or ("card" in (path[-1] if path else set()) and name == "b")
            or any("memo" in c for c in path) or "memo" in classes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["mt", "extract", "apply", "test"])
    ap.add_argument("body")
    ap.add_argument("tsv", nargs="*")
    ap.add_argument("--to", choices=["it", "en"])
    ap.add_argument("--from", dest="src", choices=["it", "en"])
    ap.add_argument("--out")
    a = ap.parse_args()
    body = Path(a.body); s = body.read_text(encoding="utf-8"); segs = segments(s)

    if a.cmd == "test":
        new = {d["id"]: unesc(esc(s[d["start"]:d["end"]])) for d in segs}
        ok = splice(s, segs, new) == s
        print(("round trip OK" if ok else "ROUND TRIP FAILED") + f": {sum(d['kind'] == 't' for d in segs)} text segments, "
              f"{sum(d['kind'] == 'a' for d in segs)} attributes, {sum(len(plain(s[d['start']:d['end']])) for d in segs):,} characters of text")
        sys.exit(0 if ok else 1)
    if a.cmd == "extract":
        out = Path(a.out or body.with_name("segs.tsv"))
        out.write_text("".join(f"{d['id']}\t{esc(s[d['start']:d['end']])}\n" for d in segs), encoding="utf-8")
        n = sum(len(s[d["start"]:d["end"]]) for d in segs)
        print(f"wrote {out}: {len(segs)} segments, ≈{n // 4:,} tokens. Translate the text after each tab (keep ids, tags,"
              f" attributes and entities), save as {out.stem}.<lang>.tsv, then run apply.")
        return
    if a.cmd == "apply":
        out = Path(a.out or body.with_name("body.out.html"))
        new = read_tsv(a.tsv)
        unknown = set(new) - {d["id"] for d in segs}
        out.write_text(splice(s, segs, new), encoding="utf-8")
        print(f"wrote {out}: {len(set(new) & {d['id'] for d in segs})}/{len(segs)} segments replaced"
              + (f"; unknown ids ignored: {', '.join(sorted(unknown))}" if unknown else ""))
        return

    to = a.to or ("en" if ".it." in body.name else "it")
    src = a.src or ("it" if to == "en" else "en")
    out = Path(a.out or body.with_name(f"body.{to}.html"))
    t0 = time.time()
    try:
        mt = load_mt(src, tgt=to)
    except Exception as e:
        print(f"Offline translator unavailable ({e}).\nFallback: python3 {sys.argv[0]} extract {body} → translate segs.tsv → apply.", file=sys.stderr)
        sys.exit(3)
    texts = set()
    for d in segs:
        h = s[d["start"]:d["end"]]
        for part in re.split(r"<br\s*/?>", h, flags=re.I):
            texts.update(pieces(plain(part))[1])
            texts.update(e[2] for e in top_inline(part) if LETTER.search(e[2]))
    texts = sorted(x for x in texts if LETTER.search(x))
    cache = dict(zip(texts, mt(texts)))
    tr = lambda x: cache.get(x) or cache.setdefault(x, mt([x])[0]) if LETTER.search(x) else x

    new, review, lost, failed = {}, {}, 0, 0
    fixed = {k.lower() for k in PHRASES} | {v.lower() for v in PHRASES.values()}
    for d in segs:
        h = s[d["start"]:d["end"]]
        if d["kind"] == "a":
            pre, sents, suf = pieces(html.unescape(h))
            new[d["id"]] = html.escape(pre + " ".join(tr(x) for x in sents) + suf, quote=False)
            continue
        t, lo, fa = rebuild(h, tr)
        new[d["id"]], lost, failed = t, lost + lo, failed + fa
        if fa or (review_worthy(d) and plain(h).strip().lower() not in fixed):
            r = review.setdefault(h, [[], t, fa])
            r[0].append(d["id"])
    Path(str(out) + ".tsv").write_text("".join(f"{k}\t{esc(v)}\n" for k, v in new.items()), encoding="utf-8")
    rv = out.with_name("review.tsv")
    rv.write_text("# id\tsource\tmachine translation: write corrections only, as id<TAB>html lines in fix.tsv\n"
                  + "".join(f"{','.join(ids)}\t{esc(h)}\t{esc(t)}" + ("\t# tap-to-reveal or link not placed" if fa else "") + "\n"
                            for h, (ids, t, fa) in review.items()), encoding="utf-8")
    out.write_text(splice(s, segs, new), encoding="utf-8")
    print(f"wrote {out} in {time.time() - t0:.0f} s: {len(segs)} segments ({len(texts)} unique sentences/phrases). "
          f"{len(review)} lines to review in {rv} ({failed} with tap-to-reveal words or links not placed)."
          + (f" {lost} bold/italic marks dropped." if lost else ""))


if __name__ == "__main__":
    main()
