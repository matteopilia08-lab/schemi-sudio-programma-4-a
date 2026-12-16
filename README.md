# My Pages

Static site for GitHub Pages: public **Personal** projects and a passkey-protected **High School** section.

Live at: https://matteopilia08-lab.github.io/schemi-sudio-programma-4-a/

## First-time setup
1. Create a fine-grained token: GitHub → Settings → Developer settings → Fine-grained tokens → only this repo → **Contents: Read and write**.
2. Open `admin.html` on the site and fill in the setup code, the token and your new admin password.
3. Admin → Passkeys: paste classmates' names to generate their keys.

## Classmates
- Send each classmate their **personal link** (Admin → Passkeys → 🔗 Copy link). Tapping it logs them in and the device remembers them.
- Or they open `accesso.html` and type/paste their passkey once.
- They stay logged in, even when you deactivate someone else. Only "Esci" or deactivating *their* passkey logs them out.
- Tip for iPhone: "Aggiungi alla schermata Home" makes it an app and stops Safari from forgetting the login.

## How it works
- **Personal** files are public.
- **High school** files are encrypted (AES-256) in the browser before upload. Only a valid passkey can decrypt them; the raw files and titles on GitHub are unreadable.
- **Passkeys**: one per classmate, plus a one-tap login link. Names are stored encrypted, format `ID-XXXX-XXXX-XXXX-XXXX` (first block = their unique ID). Deactivate, reactivate or delete each one. Deactivating re-encrypts all school files so a saved key stops working.
- **Turn it off**: Settings → Passkey protection (school becomes public) or Show section (hides it entirely).
- **Admin**: your password unlocks the GitHub token stored encrypted in `data/site.json`. Without the password nobody can upload.

Changes go live about 1 minute after upload (GitHub Pages rebuild).

If you forget the admin password, edit `data/site.json` on GitHub and set `"admin": null`, `"check": null`, `"passkeys": []`, delete school files, then run setup again.
