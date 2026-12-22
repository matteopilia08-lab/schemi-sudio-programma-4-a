# My Pages

Static site for GitHub Pages: a public **Scuola superiore** section (files in `school/<materia>/`, no encryption) and a private, encrypted **Personal** section.

Live at: https://matteopilia08-lab.github.io/schemi-sudio-programma-4-a/

## First-time setup
1. Create a fine-grained token: GitHub → Settings → Developer settings → Fine-grained tokens → only this repo → **Contents: Read and write**.
2. Open `admin.html` on the site and fill in the setup code, the token and your new admin password.
3. Admin → Passkeys: paste classmates' names to generate their keys.

## Classmates
- The homepage *is* the classmate page: passkey box, then the guides. "🔐 Accesso admin" is at the bottom.
- **Remember this PC** (admin login checkbox): only the computer where you tick it skips the admin password and the passkey. "Log out & forget this PC" undoes it.
- Send each classmate their **personal link** (Admin → Passkeys → 🔗 Copy link). Tapping it logs them in and the device remembers them.
- Or they open the homepage and type/paste their passkey once. Old `accesso.html` links still work.
- They stay logged in, even when you deactivate someone else. Only "Esci" or deactivating *their* passkey logs them out.
- Tip for iPhone: "Aggiungi alla schermata Home" makes it an app and stops Safari from forgetting the login.

## Blocking & free code
- **Block (shadowban)**: Admin → Classmates → Blocked names. They're never told: they get logged out and the right password just says "Password sbagliata", even with another name on the same device. Unblock to let them back.
- **Free code**: Admin → Classmates → Free code. Always valid, no name or class password needed, unaffected by password changes and blocks. Share the link it gives you (`accesso.html?c=CODE`) or type the code in the password box. Change/remove it to cut those people off.

## Access log
- Each login/visit is **encrypted** (ECDH P-256 + AES-GCM) with a public key from `data/site.json`; only Admin holds the private key.
- It is sent to two channels: a **Google Form** (answers go to a Google Sheet, kept forever) and **ntfy.sh** (kept 12 h; blocked on some networks). Admin reads both, drops duplicates and saves everything encrypted in `data/accessi.bin`.
- Set up Google once: Admin → Classmates → "📡 Collega il registro a Google" (steps are on the page). The sheet only contains ciphertext.
- The published sheet updates about every 5 minutes. Anyone could still post junk: Admin ignores what it can't decrypt, checks every field, drops future-dated entries and adds at most 300 new entries per load (the log keeps the latest 3000).
- "🧪 Prova registro" sends a test through each channel and reads it back.

## Look
- `assets/style.css`: shared style (white paper, pen blue, correction-pencil red; fonts Gabarito and Figtree in `assets/fonts/`).
- `assets/subjects.js`: colour and cover drawing of each subject. The home page draws every guide as an exercise book; the viewer bar takes the same colour. A subject not listed there gets a generic cover.

## Security limits (read this)
- The class login is a **soft gate**: it runs in the browser, and the guides in `school/` are public files that anyone with the direct link can open.
- The class password and free code hashes are public in `data/site.json`: use **at least 8 characters, not only numbers** (Admin enforces it). A short PIN is found in seconds.

## How it works
- **Personal** files are public.
- **High school** files are encrypted (AES-256) in the browser before upload. Only a valid passkey can decrypt them; the raw files and titles on GitHub are unreadable.
- **Passkeys**: one per classmate, plus a one-tap login link. Names are stored encrypted, format `ID-XXXX-XXXX-XXXX-XXXX` (first block = their unique ID). Deactivate, reactivate or delete each one. Deactivating re-encrypts all school files so a saved key stops working.
- **Turn it off**: Settings → Passkey protection (school becomes public) or Show section (hides it entirely).
- **Admin**: your password unlocks the GitHub token stored encrypted in `data/site.json`. Without the password nobody can upload.

Changes go live about 1 minute after upload (GitHub Pages rebuild).

If you forget the admin password, edit `data/site.json` on GitHub and set `"admin": null`, `"check": null`, `"passkeys": []`, delete school files, then run setup again.
