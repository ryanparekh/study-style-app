# Whiteboard

Boards for drawing and planning, on your own or with a group. Part of StudyStyle; it uses the shared StudyStyle sign-in and the shared Supabase project. Agile Space notes open boards here.

Stack: Vite, React 19, plain CSS, `@supabase/supabase-js`, and the official [`@excalidraw/excalidraw`](https://docs.excalidraw.com) component (MIT; its notice is in `public/licences.txt`). The version is pinned: before upgrading, check the settings used in `src/components/Editor.jsx` and the font file named in `src/lib/starters.js`.

What we change around it, all worth checking on an upgrade:

- **Fonts:** only the ones in `SHIPPED` (`vite.config.js`) are published, and each has its full licence in `public/licences.txt`. Virgil and Liberation Sans are left out on purpose. Add a font's licence before adding the font.
- **Licences:** `public/licences.txt` is published at `/apps/whiteboard/licences.txt`. Nothing in the app links to it; the website footer should.
- **Help:** `src/components/Shortcuts.jsx` replaces the library's Help window.
- **Security policy:** `vite.config.js` adds one to the page, so the browser only talks to this site and Supabase. Links to Excalidraw's website and the web embed tool are hidden in `src/styles/app.css`.

## Run it on your computer

```sh
cd apps/whiteboard-main
npm install
npm run dev            # http://localhost:5179
```

- **Sample boards, nothing saved:** <http://localhost:5179/?mock>. Add `&watching` to see a board while someone else is drawing. Dev server only.
- **Real data:** <http://localhost:5179>. Settings come from this folder's `.env.local` (copy `.env.example`; it is git-ignored) or, without one, from `apps/studystyle/.env.local`. Only the Supabase URL and the anon key reach the browser.
- **Sign-in:** build that page once first: `npm --prefix ../studystyle run build`.
- **On the whole site:** `npm run apps:build`, then `npm run start:site` from the repo root. Whiteboard is at `/apps/whiteboard/`.

`?board=<id>` opens a board. `&back=<path on this site>` makes the way back say "Back to note". With `&tab=1` as well, going back closes the tab, because the note is still open in the one before. `&small` drops the top bar: an Agile Space note uses it to hold a small working drawing area (`src/lib/small.js`).

## How saving works

The tables and rules are in `../agile-space-main/supabase/migrations` (`004_whiteboards.sql`, `005_storage.sql`).

- A board saves about a second after you stop drawing, and at least every four seconds while you carry on. Its picture for cards and notes follows when you pause or leave.
- Until a save arrives, the drawing is also kept on the device, so a dropped connection or a closed tab doesn't lose it.
- One person draws at a time and others watch. After two minutes without drawing, someone else can take over. A save that arrives too late is kept as a separate copy, never on top of someone else's work.
- Pasted pictures are stored as private files beside the board, not inside the drawing.

## Where things are

| Path | What |
| --- | --- |
| `src/components/MyBoards.jsx` | "My boards", new, rename, duplicate, share, delete |
| `src/components/Editor.jsx` | One board: our top bar around the drawing component |
| `src/lib/useBoard.js` | Loading, saving, and whose turn it is |
| `src/lib/db.js` | Every database and storage call |
| `src/lib/drafts.js` | Unsaved work kept on the device |
| `src/lib/starters.js` | Blank board and the four starters |
| `src/lib/mock/` | The `?mock` sample boards (dev only) |
