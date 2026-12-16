#!/usr/bin/env python3
"""Turn source files into clean text pages, as cheaply as possible in tokens.

Usage:
  python3 intake.py SRC [SRC ...] --out <topic>-guide/text [--lang ita+eng]

SRC can be files or folders: photos (jpg, png, webp, tif, heic*), PDFs (text or scanned),
Word/ODT/EPUB/HTML/RTF, PowerPoint, Excel, txt/md. Output in --out:
  pNNN.txt     one clean text file per page, in reading order
  all.md       every page in one file, with "## [N] file · p. X" headers (read this in chunks)
  report.tsv   per page: method, OCR confidence, words, printed page number, flag
  look/        small greyscale copies of the pages flagged LOOK, the only ones worth viewing as images
Photos are cleaned (straightened, evened out) before OCR; the better of two clean-ups is kept.
Running headers, footers, page numbers and duplicate pages are removed. Never opens anything as an image.
"""
import argparse, concurrent.futures as cf, csv, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

IMG = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp", ".gif", ".heic", ".heif"}
PANDOC = {".docx": "docx", ".odt": "odt", ".epub": "epub", ".html": "html", ".htm": "html", ".rtf": "rtf", ".pptx": "pptx"}
TESS_PKG = {"ita": "ita", "eng": "eng", "fra": "fra", "deu": "deu", "spa": "spa", "lat": "lat", "grc": "grc", "por": "por"}
os.environ.setdefault("OMP_THREAD_LIMIT", "1")  # one thread per tesseract; pages run in parallel instead


def run(cmd, **kw):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, **kw)
    except FileNotFoundError:  # tool not installed
        return subprocess.CompletedProcess(cmd, 127, "", f"{cmd[0]} not found")


def natural(p):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", str(p))]


def ensure_tesseract(lang):
    need = lang.split("+")
    have = set(run(["tesseract", "--list-langs"]).stdout.split()) if shutil.which("tesseract") else set()
    missing = [l for l in need if l not in have]
    if not missing:
        return True
    if os.geteuid() == 0 and shutil.which("apt-get"):
        pkgs = ["tesseract-ocr"] + [f"tesseract-ocr-{TESS_PKG.get(l, l)}" for l in missing]
        print("installing", " ".join(pkgs), "…", file=sys.stderr)
        run(["apt-get", "update", "-qq"])
        run(["apt-get", "install", "-y", "-qq", *pkgs])
        have = set(run(["tesseract", "--list-langs"]).stdout.split())
        if all(l in have for l in need):
            return True
    print("OCR needs tesseract. Ask the user before installing it:\n"
          "  macOS:   brew install tesseract tesseract-lang\n"
          "  Ubuntu:  sudo apt install tesseract-ocr tesseract-ocr-ita\n"
          "  Windows: winget install UB-Mannheim.TesseractOCR", file=sys.stderr)
    return False


def tsv_text(tsv):
    """Rebuild text from tesseract TSV; return (text, mean confidence weighted by word length, words)."""
    lines, cur, tot, wsum, words = [], None, 0.0, 0, 0
    for row in csv.reader(tsv.splitlines()[1:], delimiter="\t", quoting=csv.QUOTE_NONE):
        if len(row) < 12 or row[0] != "5" or not row[11].strip():
            continue
        key, conf, w = (row[2], row[3], row[4]), float(row[10]), row[11]
        if key != cur:
            if cur and cur[:2] != key[:2]:
                lines.append("")
            lines.append(w)
            cur = key
        else:
            lines[-1] += " " + w
        if conf >= 0:
            tot += conf * len(w); wsum += len(w); words += 1
    return "\n".join(lines), (tot / wsum if wsum else 0.0), words


def ocr(img, lang, tmp):
    """Clean the image two ways, OCR both, keep the one tesseract is more confident about."""
    best = None
    base = ["convert", str(img), "-auto-orient", "-colorspace", "Gray", "-deskew", "40%", "-resize", "2400x2400", "-normalize"]
    for name, extra in (("ocr", []), ("ocr-lat", ["-lat", "50x50-8%"])):
        out = Path(tmp) / f"{Path(img).stem}-{name}.png"
        if run(base + extra + [str(out)]).returncode != 0:
            out = Path(img)  # ImageMagick missing or failed: OCR the original
        r = run(["tesseract", str(out), "stdout", "-l", lang, "--psm", "3", "tsv"])
        text, conf, words = tsv_text(r.stdout)
        cand = (conf / 100 * words, name, text, conf, words)  # expected number of correctly read words
        if best is None or cand[0] > best[0]:
            best = cand
        if conf >= 88 and words >= 40:
            break
    return best[1:]


def office(path, ext):
    if ext in PANDOC and shutil.which("pandoc"):
        r = run(["pandoc", "-f", PANDOC[ext], "-t", "plain", "--wrap=none", str(path)])
        if r.returncode == 0 and r.stdout.strip():
            return [r.stdout]
    if ext == ".pptx":
        try:
            import pptx
        except ImportError:
            run([sys.executable, "-m", "pip", "install", "-q", "python-pptx"]); import pptx
        return ["\n".join(sh.text_frame.text for sh in s.shapes if sh.has_text_frame) for s in pptx.Presentation(str(path)).slides]
    if ext in (".xlsx", ".xlsm"):
        try:
            import openpyxl
        except ImportError:
            run([sys.executable, "-m", "pip", "install", "-q", "openpyxl"]); import openpyxl
        wb = openpyxl.load_workbook(str(path), data_only=True, read_only=True)
        return [f"# {ws.title}\n" + "\n".join("\t".join("" if v is None else str(v) for v in row)
                                             for row in ws.iter_rows(values_only=True) if any(v is not None for v in row))
                for ws in wb.worksheets]
    raise RuntimeError(f"no converter for {ext}")


def exif_time(p):
    try:
        from PIL import Image
        return Image.open(p).getexif().get_ifd(0x8769).get(36867) or ""
    except Exception:
        return ""


def clean(t):
    t = t.replace("\r", "").replace("­", "")
    t = re.sub(r"(\w)[-‐]\n([a-zà-öø-ÿ])", r"\1\2", t)  # re-join words split at line ends
    t = re.sub(r"([^\s.:;!?»\"”)])[ \t]*\n\s*\n(?=[a-zà-öø-ÿ0-9(,])", r"\1\n", t)  # OCR split a sentence into two paragraphs
    out = []
    for line in [l.strip() for l in t.split("\n")]:
        if out and out[-1] and line and not re.search(r"[.:;!?»\"”)]$", out[-1]) and re.match(r"[a-zà-öø-ÿ0-9(,]", line):
            out[-1] += " " + line  # same sentence continues on the next line
        else:
            out.append(line)
    t = "\n".join(out)
    t = re.sub(r"[ \t]+", " ", t)
    return re.sub(r"\n{3,}", "\n\n", t).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--lang", default="ita+eng")
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    files = []
    for s in a.src:
        p = Path(s)
        files += sorted((f for f in p.rglob("*") if f.is_file()), key=natural) if p.is_dir() else [p]
    imgs = [f for f in files if f.suffix.lower() in IMG]
    if imgs and all(exif_time(f) for f in imgs):  # phone photos: shooting order is page order
        order = {f: i for i, f in enumerate(sorted(imgs, key=lambda f: (exif_time(f), natural(f))))}
        files = [f for f in files if f not in order] + sorted(imgs, key=order.get)

    jobs, tmp = [], tempfile.mkdtemp()
    need_ocr = any(f.suffix.lower() in IMG for f in files)
    for f in files:
        ext = f.suffix.lower()
        if ext == ".pdf":
            r = run(["pdftotext", "-enc", "UTF-8", str(f), "-"])
            if r.returncode == 127:
                print("pdftotext not found: install poppler-utils (apt) or poppler (brew)", file=sys.stderr)
            pages = r.stdout.split("\f")
            if pages and not pages[-1].strip():
                pages.pop()
            for i, pg in enumerate(pages or [""], 1):
                if len(re.findall(r"\w", pg)) >= 60:
                    jobs.append(dict(file=f, page=i, method="text", text=pg, conf=100.0))
                else:
                    need_ocr = True
                    jobs.append(dict(file=f, page=i, method="pdf-scan"))
        elif ext in IMG:
            jobs.append(dict(file=f, page=1, method="image"))
        elif ext in (".txt", ".md"):
            jobs.append(dict(file=f, page=1, method="text", text=f.read_text(errors="replace"), conf=100.0))
        else:
            try:
                for i, t in enumerate(office(f, ext), 1):
                    jobs.append(dict(file=f, page=i, method="convert", text=t, conf=100.0))
            except Exception as e:
                print(f"skipped {f}: {e}", file=sys.stderr)
    ocr_ok = not need_ocr or ensure_tesseract(a.lang)
    if not ocr_ok:
        print("No OCR: photos and scanned pages are flagged LOOK, with small copies in look/ to view instead.", file=sys.stderr)

    def do(j):
        if j["method"] == "pdf-scan":
            pre = Path(tmp) / f"{j['file'].stem}-{j['page']}"
            run(["pdftoppm", "-r", "300", "-gray", "-png", "-f", str(j["page"]), "-l", str(j["page"]), str(j["file"]), str(pre)])
            img = next(iter(sorted(Path(tmp).glob(pre.name + "*.png"))), None)
            j["img"] = img
            j["method"], j["text"], j["conf"], j["words"] = ocr(img, a.lang, tmp) if img and ocr_ok else ("ocr-none", "", 0.0, 0)
        elif j["method"] == "image":
            j["img"] = j["file"]
            j["method"], j["text"], j["conf"], j["words"] = ocr(j["file"], a.lang, tmp) if ocr_ok else ("ocr-none", "", 0.0, 0)
        return j

    with cf.ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as ex:
        jobs = list(ex.map(do, jobs))

    # running headers and footers: edge lines that repeat, nearly the same, on many pages (digits and OCR noise ignored)
    from collections import Counter, defaultdict
    from difflib import SequenceMatcher
    key = lambda l: re.sub(r"[^a-zà-öø-ÿ#]+", "", re.sub(r"\d+", "#", l.lower()))
    edge = lambda t: [l for l in t.split("\n") if l.strip()][:2] + [l for l in t.split("\n") if l.strip()][-2:]
    group = lambda j: "photos" if j["file"].suffix.lower() in IMG else str(j["file"])  # one book per PDF; all photos together
    size, pages_of = Counter(group(j) for j in jobs), defaultdict(set)
    for i, j in enumerate(jobs):
        for k in {key(l) for l in edge(j["text"])}:
            if len(k) >= 4 and k != "#":
                pages_of[(group(j), k)].add(i)
    rep, ks = set(), list(pages_of)
    for g, k in ks:
        hits = set().union(*(pages_of[(g2, k2)] for g2, k2 in ks if g2 == g and (k2 == k or (
            abs(len(k2) - len(k)) <= 0.2 * len(k) and SequenceMatcher(None, k, k2).ratio() >= 0.85))))
        if size[g] >= 3 and len(hits) >= max(3, 0.4 * size[g]):
            rep.add((g, k))
    rows, seen, kept = [], [], 0
    for j in jobs:
        lines, printed = j["text"].split("\n"), ""
        nonempty = [i for i, l in enumerate(lines) if l.strip()]
        for i in nonempty[:2] + nonempty[-2:]:
            l = lines[i].strip()
            m = re.fullmatch(r"[-–—|·\s]*(\d{1,4})[-–—|·\s]*", l)
            if m and not printed:
                printed, lines[i] = m.group(1), ""
            elif (group(j), key(l)) in rep:
                lines[i] = ""
        text = clean("\n".join(lines))
        words = set(re.findall(r"\w{3,}", text.lower()))
        dup = next((r["n"] for r, w in seen if words and len(words & w) / max(1, len(words | w)) >= 0.9), None)
        flag = "DUPLICATE" if dup else ""
        if dup and printed:  # the other shot of this page may show the number the kept one missed
            kept_row = next(r for r, w in seen if r["n"] == dup)
            kept_row["printed"] = kept_row["printed"] or printed
        if not dup and j["method"].startswith("ocr"):
            nw = len(text.split())
            flag = "LOOK" if j["conf"] < 60 or nw < 25 else ("check" if j["conf"] < 75 else "")
        n = "" if dup else f"{kept + 1:03d}"
        row = dict(n=n, file=j["file"].name, page=j["page"], method=j["method"], conf=round(j.get("conf", 0)),
                   words=len(text.split()), printed=printed, flag=flag + (f" of {dup}" if dup else ""))
        rows.append(row)
        if dup:
            continue
        kept += 1
        (out / f"p{n}.txt").write_text(text + "\n", encoding="utf-8")
        seen.append((row, words))
        if flag == "LOOK" and j.get("img"):
            (out / "look").mkdir(exist_ok=True)
            if run(["convert", str(j["img"]), "-auto-orient", "-colorspace", "Gray", "-resize", "1200x1200>", "-quality", "60",
                    str(out / "look" / f"p{n}.jpg")]).returncode != 0:  # no ImageMagick: shrink with Pillow, else copy
                try:
                    from PIL import Image, ImageOps
                    im = ImageOps.exif_transpose(Image.open(j["img"])).convert("L"); im.thumbnail((1200, 1200))
                    im.save(out / "look" / f"p{n}.jpg", quality=60)
                except Exception:
                    shutil.copy(j["img"], out / "look" / f"p{n}{Path(j['img']).suffix.lower()}")

    with open(out / "all.md", "w", encoding="utf-8") as fh:
        for r in rows:
            if r["n"]:
                fh.write(f"## [{r['n']}] {r['file']}" + (f" · p. {r['printed']}" if r["printed"] else "")
                         + "\n\n" + (out / f"p{r['n']}.txt").read_text(encoding="utf-8") + "\n")
    with open(out / "report.tsv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]) if rows else ["n"], delimiter="\t"); w.writeheader(); w.writerows(rows)

    nums = sorted({int(r["printed"]) for r in rows if r["printed"] and r["n"]})
    gaps = [str(x) for a_, b_ in zip(nums, nums[1:]) if 1 < b_ - a_ <= 6 for x in range(a_ + 1, b_)]
    chars = sum(len((out / f"p{r['n']}.txt").read_text()) for r in rows if r["n"])
    meth = Counter(r["method"] for r in rows if r["n"])
    print(f"{kept} pages from {len(files)} files → {out}/all.md · ≈{chars // 4:,} tokens to read · "
          + ", ".join(f"{k} {v}" for k, v in meth.items()))
    for r in rows:
        if r["flag"]:
            print(f"  {r['flag']:<10} [{r['n'] or '-'}] {r['file']} p.{r['page']} conf {r['conf']} words {r['words']}")
    if gaps:
        print("  printed page numbers missing between the pages: " + ", ".join(gaps))
    if not any(r["flag"] for r in rows) and not gaps:
        print("  all pages read cleanly")


if __name__ == "__main__":
    main()
