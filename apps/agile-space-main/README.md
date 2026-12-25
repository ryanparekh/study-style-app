# Agile Space

Where students run a group project together: a **Board** (To do, In progress, Done) and a **Huddle** (meetings, Ask the group, notes, files). Part of StudyStyle; it uses the shared StudyStyle sign-in and the shared Supabase project.

Stack: Vite, React 19, plain CSS, `@supabase/supabase-js`, and Tiptap (MIT) for writing notes. Fonts (Bricolage Grotesque, Caveat) are bundled with the app, not loaded from Google.

## Run it on your computer

```sh
cd apps/agile-space-main
npm install
npm run dev            # http://localhost:5178
```

- **Preview with sample data:** open <http://localhost:5178/?mock>. This shows the design's sample project ("Rightmove pitch"). Nothing is saved, and "today" is fixed at Mon 11 Jan 2027 so the sample looks as designed. `?mock` only exists on the dev server, never in the built site.
- **Open a particular screen:** add `&view=` with `board`, `huddle`, `task`, `note`, `file` or `people` (the six frames in `design/`), or `start`, `projects`, `details`, `invite`, `ask-states` (every way a poll, idea or request can look), `marks`, `map`, `work`, `hand-in`, `checklist` (the three Board buttons), `meetings` (one that has gone, one that was moved, and a poll for finding a time), `empty` (a project with nothing in it) or `handed-in`. For the invite page use `&invite=` with `ok`, `full`, `expired`, `cancelled` or `unknown`.
- **Be someone else:** add `&as=` with `jas`, `maya`, `tom`, `priya` or `leo` to see the sample as they would. Ryan owns the project, so this is how to check what members can't do.
- **Real data:** <http://localhost:5178> without `?mock`. Settings come from this folder's `.env.local` (copy `.env.example`; it is git-ignored) or, if there isn't one, from `apps/studystyle/.env.local`. Only the Supabase URL and the anon key reach the browser.
- **Addresses:** `?project=<id>` opens a project and `?invite=<code>` opens an invite. Inside a project, `&note=<id>` or `&idea=<id>` opens one, and `&full=1` makes it fill the page. All of them survive signing in.
- **Ask the group:** one column for polls, ideas and requests for help. A poll is decided when everyone has voted, when its day has passed (UK date), or when whoever asked closes it; the rules live in `007_ask_the_group.sql` (and 008 for finding a time, where people tick every time they can do), and `src/lib/ask.js` works out what each card shows. If whoever asked has left, the project's owner can close, reopen and break ties. Finished cards go to the bottom the next time the project loads. An idea with more than plain text (a sketch, a checklist) opens in the note editor instead of the form.
- **The Board buttons:** the brief and Our work are rows in Files with a `kind`, so they show in both places; there is one brief at a time, and a replaced one stays in Files. `src/lib/handin.js` works out the marks map and which lines of the hand-in checklist tick themselves; nothing about that is saved. Anyone in the group can change sections, marks and what's final.
- **Notes** (and those older ideas) save as you type. Until a save arrives the writing is also kept on the device. If a teammate saved first, both versions are shown and nothing is overwritten.
- **Sign-in:** signed-out visitors go to the shared StudyStyle sign-in page (`/signin/`) and come straight back. On the dev server, build that page once first: `npm --prefix ../studystyle run build`.
- **Boards:** a sketch in a note is a board from the Whiteboard app (`../whiteboard-main`), at `/apps/whiteboard/`. Drawing in the note shows that app in a small frame; "Open in Whiteboard" opens it in a new tab. On the dev server, build it once first: `npm --prefix ../whiteboard-main run build`. Agile Space itself never loads the drawing library.

## On the whole site

From the repo root: `npm run apps:build`, then `npm run start:site`. Agile Space is at `/apps/agile-space/`.

## Where things are

| Path | What |
| --- | --- |
| `supabase/migrations/` | The database: tables, permissions, functions, whiteboards and file storage |
| `design/` | The finished design (source for each frame). The spec: match it, don't redesign it. |
| `src/components/` | Screens and parts: `Home` (decides what to show), `StartProject`, `JoinInvite`, `Workspace`, `ProjectMenu`, `ProjectDetails`, `useCardDrag` (dragging), `TopBar`, `PeopleMenu`, `Board`, `TaskPanel`, `Huddle`, `ask/` (Ask the group), `meeting/` (meetings, and the picture steps the pop-ups share), `shelf/` (the three Board buttons), `NoteEditor`, forms, `Dialog`, `Toast` |
| `src/lib/` | Everything that isn't drawing. `db.js` makes every database call, `useProject.js` holds the open project, `address.js` reads the page address, `drafts.js` keeps unsaved writing on the device |
| `src/lib/mock/` | The `?mock` sample project (dev only) |
| `src/styles/app.css` | All styles, with the design's exact values |

## Database

Agile Space and Whiteboard share the StudyStyle Supabase project. The files are in `supabase/migrations` in this folder. They rely on the shared student profiles that InternCrawl's migrations 001 to 004 set up, which are already in place. In Supabase → SQL Editor, paste and run each whole file, in this order. Every file is safe to run again.

1. `001_tables.sql`: the tables, locked until the next file
2. `002_permissions.sql`: who can see and change what
3. `003_functions.sql`: starting a project, invites, joining, names, nudges
4. `004_whiteboards.sql`: boards, and one person editing at a time
5. `005_storage.sql`: private storage (project files up to 25 MB, board pictures up to 4 MB)
6. `006_live_updates.sql`: tells group members when something changes, so it appears without a refresh. Until it has been run, the app checks every half minute instead.
7. `007_ask_the_group.sql`: polls, votes, requests for help, and a section on ideas. The app needs it.
8. `008_board_buttons.sql`: the brief, Our work and the hand-in checklist; sections anyone can change; who marked a task done; meetings that ask again when they move; and polls for finding a time. The app needs it. Links and files behind the old Board buttons move into Files, and nothing is deleted.

If you ever run 002, 003 or 007 again, run 007 and 008 again after it, because they replace some of the same rules.

Then check the rules, from this folder:

```sh
node tests/check_handin.mjs            # the marks map and hand-in checklist rules; needs no database
python3 tests/check_permissions.py
node tests/check_live_updates.mjs      # after 006 to 008
```

Each makes temporary students and projects, tries what they should and shouldn't be able to do, prints PASS or FAIL, and removes everything it made.
