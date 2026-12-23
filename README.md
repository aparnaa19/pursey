<p align="center"><img src="public/icon-192.png" width="96" alt="Pursey, a smiling pink coin purse"></p>
<h1 align="center">Pursey</h1>
<p align="center"><strong>A cute spending tracker that reads your bank statement on your own phone.</strong><br>No server that sees your money. No tracking. No ads.</p>

![Pursey's opening screen, home screen, savings graph and question screen](docs/screens.png)

> **Status: early.** The app works, but it isn't online yet. The link will be here soon.

Most money apps want your bank login or your SMS messages. Pursey only needs the PDF statement you can already download from your bank, and it never leaves your phone.

I started it for a friend who wanted something simple and nice to look at, not another finance dashboard.

## What it does

- **Reads bank, card and Google Pay statements (PDF).** For banks, it finds the columns by their headings, so it isn't tied to one bank, and checks its reading against the running balance when there is one. Locked PDFs work too.
- **Sorts your spending.** It knows many Indian and US shops. For the rest it asks once and remembers.
- **Opens on last month,** and shows any other month, any range of days, or everything.
- **Shows credited, saved and spent** as separate graphs. Tap one to see what's behind it.
- **Answers questions** such as "Did I get the refund for my 25th November purchase?" This is plain code, not an AI service, so your question stays on the phone.
- **Counts each UPI payment once,** even when it is in both your Google Pay and bank statements.
- **Tracks cash**, refunds and cashback.
- **Lists the files you uploaded.** Delete one and its payments go too, except any that another file also has.
- **Shows ₹ or $.** Reads rupee and US dollar statements and shows everything in the one you choose, at a rate you can change.
- **Moves with you.** Log in with Google on a new phone and everything comes back.
- **Works without internet** and installs on iPhone and Android from the browser.

## Where your data goes

| | |
|---|---|
| Your statement PDF | Read on your device, then forgotten. Never uploaded. Only its file name is kept, so you can delete what came from it. |
| PDF password | Used once in memory. Never saved. |
| Your payments and categories | In your browser's storage (IndexedDB) on your device |
| Backup | One file in **your own** Google Drive, in a folder only this app can open |
| The developer | Receives nothing |

You don't have to take my word for it:

- **The browser enforces it.** A [Content Security Policy](vite.config.ts) blocks the app from contacting anything except its own files and Google.
- **It asks Google for one permission,** [`drive.appdata`](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), which can't open your emails or your other files.
- **The Google key lasts about an hour** and is kept in memory only.

[SECURITY.md](SECURITY.md) lists the weak spots too.

## What isn't done yet

- Excel and CSV statements
- Testing on more real statements. So far it has read one real bank's layout and several made-up ones, including an Indian-style one.
- Adding cash by voice

**Did it misread your statement?** [Open an issue](https://github.com/aparnaa19/pursey/issues) with the bank's name and what went wrong. **Please never attach a real statement.** If you can run the code, `node scripts/pdf-layout.mjs your.pdf` prints the layout with letters and digits masked. Look it over before you share it.

## Run it yourself

You need Node 22.12 or newer.

```sh
npm install
npm run dev
```

Without a Google client ID, the app offers "Try without it for now". To switch on Google login, copy `.env.example` to `.env` and follow the notes inside.

```sh
npm test            # statement reading, sorting, totals, backup
npm run typecheck
npm run build       # finished app in dist/
```

Built with React, TypeScript, Vite, [Dexie](https://dexie.org) and [PDF.js](https://mozilla.github.io/pdf.js/).

---

If Pursey is useful to you, a ⭐ helps other people find it. My other projects are on [my profile](https://github.com/aparnaa19).
