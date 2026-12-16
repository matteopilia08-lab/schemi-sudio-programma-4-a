#!/usr/bin/env python3
"""Send a finished study guide to the student's website, encrypted and filed under its subject.

Does exactly what the site's Admin -> Upload tab does (school category), so the guide shows up in
the right subject folder with the right "studio / ripasso" tag and reading time:

  python3 publish_site.py out/ph-3artistico.it.html            # title, subject, use come from the file
  python3 publish_site.py guide.html --subject Storia --use ripasso --icon 📜 --desc "4ª liceo"

Needs: the repo (owner/name) and the ADMIN PASSWORD of the site. The GitHub token and the school key
are stored encrypted on the site and unlocked with that password, so nothing else is needed.

  Setup once:   python3 publish_site.py --setup          (asks repo and password, saves them locally)
  or env vars:  STUDY_SITE_REPO=owner/name  STUDY_SITE_PASSWORD=...

The password is the master secret of the site: it is only saved if you answer yes in --setup,
in ~/.just-study-guide.json (mode 600), and it is never printed or sent anywhere except to unlock keys here.
Re-publishing a guide with the same title replaces it (same link) instead of adding a duplicate.
Exit codes: 0 published, 2 not configured, 3 could not reach/unlock the site (send the file by hand instead).
"""
import argparse, base64, getpass, hashlib, html, json, os, re, secrets, sys, time, urllib.error, urllib.request
from pathlib import Path

API = os.environ.get("STUDY_SITE_API", "https://api.github.com")  # override only for tests
CONF = Path.home() / ".just-study-guide.json"
ALPH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # same unambiguous alphabet as the site (lowercased for ids)


def aes():
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        return AESGCM
    except ImportError:
        os.system(f'"{sys.executable}" -m pip install -q cryptography')
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        return AESGCM


def seal(key, data):  # 12-byte IV + ciphertext||tag, like assets/lib.js
    iv = secrets.token_bytes(12)
    return iv + aes()(key).encrypt(iv, data, None)


def unseal(key, data):
    return aes()(key).decrypt(data[:12], data[12:], None)


b64 = lambda b: base64.b64encode(b).decode()
unb64 = lambda s: base64.b64decode(s)


class SiteError(Exception):
    pass


def gh(repo, path, token=None, method="GET", body=None, raw=False):
    req = urllib.request.Request(f"{API}/repos/{repo}/{path}", method=method,
                                 data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Accept", "application/vnd.github.raw" if raw else "application/vnd.github+json")
    req.add_header("User-Agent", "just-study-guide")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
            return data if raw else json.loads(data or b"{}")
    except urllib.error.HTTPError as e:
        raise SiteError(f"GitHub {e.code}: {e.read()[:160].decode('utf-8', 'replace')}") from e
    except OSError as e:
        raise SiteError(f"cannot reach GitHub ({e})") from e


def get_site(repo, token=None):
    return json.loads(gh(repo, "contents/data/site.json?ref=main", token, raw=True))


def put_file(repo, token, path, data, message, retries=4):
    for i in range(retries):
        try:
            try:
                sha = gh(repo, f"contents/{path}", token).get("sha")
            except SiteError as e:
                if "404" not in str(e):
                    raise
                sha = None
            body = {"message": message, "content": b64(data), **({"sha": sha} if sha else {})}
            return gh(repo, f"contents/{path}", token, "PUT", body)
        except SiteError as e:
            if i < retries - 1 and ("409" in str(e) or "422" in str(e)):
                time.sleep(1 + i); continue
            raise


def load_conf():
    c = {}
    if CONF.exists():
        try:
            c = json.loads(CONF.read_text())
        except ValueError:
            pass
    return {"repo": os.environ.get("STUDY_SITE_REPO") or c.get("repo"),
            "password": os.environ.get("STUDY_SITE_PASSWORD") or c.get("password")}


def setup():
    repo = input("Repo del sito (owner/nome, es. matteopilia08-lab/schemi-sudio-programma-4-a): ").strip()
    conf = {"repo": repo}
    if input("Salvare anche la password admin su questo computer? [s/N] ").strip().lower() in ("s", "si", "y", "yes"):
        conf["password"] = getpass.getpass("Password admin (non si vede mentre scrivi): ")
    CONF.write_text(json.dumps(conf)); CONF.chmod(0o600)
    print(f"Salvato in {CONF}")


def unlock(site, password):
    if not site.get("admin"):
        raise SiteError("the site has no admin yet: finish the setup on admin.html first")
    if site["admin"].get("next"):
        raise SiteError("a key rotation was interrupted: open admin.html, log in once, then retry")
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), unb64(site["admin"]["salt"]), 600000, 32)
    try:
        token = unseal(key, unb64(site["admin"]["token"])).decode()
        master = unseal(key, unb64(site["admin"]["master"]))
    except Exception:
        raise SiteError("wrong admin password")
    return token, master


def words_in(page):
    t = re.sub(r"(?is)<(script|style|svg|noscript).*?</\1>", " ", page)
    t = re.sub(r"(?s)<[^>]+>", " ", t)
    return len(html.unescape(t).split())


def guess_meta(page, name):
    g = lambda rx: html.unescape(m.group(1)).strip() if (m := re.search(rx, page, re.S)) else ""
    title = g(r"<title>(.*?)</title>") or Path(name).stem
    kicker = g(r'class="kicker">(.*?)</p>')
    subject, _, klass = kicker.partition(" · ")
    mode = g(r'<body class="[^"]*\bm-(quick|study|long)')
    w = words_in(page)
    return dict(title=title, subject=subject.strip() or "Altro", desc=klass.strip() or kicker,
                use="ripasso" if mode == "quick" else "studio",
                min=max(5, round(w / 180 / 5) * 5) if w > 300 else None)


def cleanup(repo, pw, a):
    """Pair guide + interactive site inside the given subjects, by writing meta.variantOf. Ambiguous cases are listed, never guessed."""
    try:
        token, master = unlock(get_site(repo), pw)
        site = get_site(repo, token)
        metas = {}
        for p in site["projects"]:
            if p.get("category") == "school" and p.get("meta"):
                try:
                    metas[p["id"]] = json.loads(unseal(master, unb64(p["meta"])))
                except Exception:
                    pass
        is_site = lambda i: re.search(r"sito|interattiv", i + " " + metas[i].get("title", ""), re.I)
        stem = lambda i: i.split("-")[0]
        todo, ask = {}, []
        for subj in a.cleanup:
            ids = [i for i, m in metas.items() if m.get("subject", "").lower() == subj.lower() and not m.get("variantOf")]
            if not ids:
                ask.append(f"{subj}: cartella vuota o non trovata"); continue
            if a.interactive:
                pick = next((i for i in ids if metas[i].get("title", "").lower() == a.interactive.lower()), None)
                rest = [i for i in ids if i != pick]
                if pick and len(rest) == 1:
                    todo[pick] = rest[0]; continue
            sites = [i for i in ids if is_site(i)]
            for i in sites:
                base = [j for j in ids if j != i and not is_site(j) and stem(j) == stem(i)]
                if len(base) == 1:
                    todo[i] = base[0]
            left = [i for i in ids if i not in todo and i not in todo.values()]
            if len(left) > 1 and not any(i in todo for i in ids):
                ask.append(f"{subj}: non so quale è la versione interattiva fra: " + " | ".join(metas[i].get("title", i) for i in left))
        for i, base in todo.items():
            print(f"PAIR «{metas[i].get('title')}» → versione interattiva di «{metas[base].get('title')}»")
        if todo and not a.dry_run:
            site = get_site(repo, token)
            for p in site["projects"]:
                if p["id"] in todo:
                    m = {**metas[p["id"]], "variantOf": todo[p["id"]]}
                    p["meta"] = b64(seal(master, json.dumps(m, ensure_ascii=False).encode()))
            put_file(repo, token, "data/site.json", (json.dumps(site, indent=2, ensure_ascii=False) + "\n").encode(), "Pair interactive versions")
    except SiteError as e:
        print(f"CLEANUP FAILED: {e}", file=sys.stderr); return 3
    for q in ask:
        print("ASK:", q)
    print("Fatto." if not ask else "Chiedi all'utente le righe ASK, poi rilancia con --interactive \"<titolo>\".")
    return 4 if ask and not todo else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", nargs="?")
    ap.add_argument("--setup", action="store_true")
    ap.add_argument("--repo"); ap.add_argument("--title"); ap.add_argument("--subject"); ap.add_argument("--desc")
    ap.add_argument("--use", choices=["studio", "ripasso"]); ap.add_argument("--icon", default="📄")
    ap.add_argument("--variant-of", metavar="TITLE", help="this is the INTERACTIVE version of the guide with that title: they show as one card with a switch button")
    ap.add_argument("--cleanup", nargs="+", metavar="SUBJECT", help="tidy these subject folders: pair each guide with its interactive site (one card, one switch button). No file needed")
    ap.add_argument("--interactive", metavar="TITLE", help="with --cleanup: title of the guide that is the interactive one, when names do not say it")
    ap.add_argument("--dry-run", action="store_true", help="unlock and show what would happen, upload nothing")
    a = ap.parse_args()
    if a.setup:
        return setup()
    if not a.file and not a.cleanup:
        ap.error("give the guide .html file (or --cleanup SUBJECT)")
    conf = load_conf()
    repo = a.repo or conf["repo"]
    if not repo:
        print("NOT CONFIGURED: run  python3 publish_site.py --setup  (or set STUDY_SITE_REPO)", file=sys.stderr); return 2
    pw = conf["password"] or (getpass.getpass("Password admin del sito: ") if sys.stdin.isatty() else None)
    if not pw:
        print("NOT CONFIGURED: no admin password (set STUDY_SITE_PASSWORD or run --setup)", file=sys.stderr); return 2

    if a.cleanup:
        return cleanup(repo, pw, a)
    path = Path(a.file)
    data = path.read_bytes()
    m = guess_meta(data.decode("utf-8", "replace"), path.name)
    for k in ("title", "subject", "desc", "use"):
        if getattr(a, k):
            m[k] = getattr(a, k)
    m = {k: v for k, v in m.items() if v is not None}
    try:
        token, master = unlock(get_site(repo), pw)
        site = get_site(repo, token)  # fresh copy through the API (the public one can be cached)
        projects = site.setdefault("projects", [])
        existing = base = None
        metas = {}
        for p in projects:
            if p.get("category") == "school" and p.get("meta"):
                try:
                    metas[p["id"]] = json.loads(unseal(master, unb64(p["meta"])))
                except Exception:
                    pass
        if a.variant_of:
            base = next((i for i, o in metas.items() if o.get("title", "").lower() == a.variant_of.lower() and not o.get("variantOf")), None)
            if not base:
                raise SiteError(f"no guide titled «{a.variant_of}» on the site: publish the simple one first")
            m["subject"], m["desc"] = metas[base].get("subject", m["subject"]), metas[base].get("desc", m["desc"])
            m["variantOf"] = base
        for p in projects:
            if p.get("category") != "school" or not p.get("meta"):
                continue
            try:
                old = json.loads(unseal(master, unb64(p["meta"])))
            except Exception:
                continue
            if old.get("title") == m["title"] and old.get("subject") == m["subject"] and old.get("variantOf") == base:
                existing = p; m.setdefault("icon", old.get("icon")); break
        m.setdefault("icon", a.icon)
        if a.dry_run:
            print(("REPLACE " + existing["id"] if existing else "NEW"), json.dumps(m, ensure_ascii=False)); return 0
        meta = b64(seal(master, json.dumps({**m, "name": path.name, "type": "text/html"}, ensure_ascii=False).encode()))
        if existing:
            pid, fpath = existing["id"], existing["path"]
        else:
            pid = "".join(secrets.choice(ALPH) for _ in range(8)).lower(); fpath = f"school/{pid}.bin"
        put_file(repo, token, fpath, seal(master, data), "Upload school file")
        site = get_site(repo, token)  # re-read right before writing: never overwrite a change made meanwhile
        projects = site["projects"]
        if existing:
            e = next(p for p in projects if p["id"] == pid); e["v"] = (e.get("v") or 1) + 1; e["meta"] = meta
        else:
            projects.append({"id": pid, "category": "school", "path": fpath, "v": 1, "meta": meta})
        put_file(repo, token, "data/site.json", (json.dumps(site, indent=2, ensure_ascii=False) + "\n").encode(),
                 "Add 1 file(s)" if not existing else "Update 1 file(s)")
    except SiteError as e:
        print(f"PUBLISH FAILED: {e}", file=sys.stderr); return 3
    print(f"PUBLISHED {'(replaced) ' if existing else ''}→ cartella «{m['subject']}» · {m['title']} · "
          f"{'⚡ ripasso' if m['use'] == 'ripasso' else '📖 studio'}{' · ~%d min' % m['min'] if m.get('min') else ''}")
    print("Online tra circa un minuto (GitHub Pages).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
