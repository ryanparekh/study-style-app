# Agile Space

Where students run a group project together: a **Board** (To do, In progress, Review, Done) and a **Huddle** (meetings, ideas, notes, files). Part of StudyStyle; it uses the shared StudyStyle sign-in and the shared Supabase project.

Stack: Vite, React 19, plain CSS, `@supabase/supabase-js`. Fonts (Bricolage Grotesque, Caveat) are bundled with the app, not loaded from Google.

## Run it on your computer

```sh
cd apps/agile-space-main
npm install
npm run dev            # http://localhost:5178
```

- **Preview with sample data:** open <http://localhost:5178/?mock>. This shows the design's sample project ("Rightmove pitch"). Nothing is saved, and "today" is fixed at Mon 11 Jan 2027 so the sample looks as designed. `?mock` only exists on the dev server, never in the built site.
- **Open a particular screen:** add `&view=` with `board`, `huddle`, `task`, `note`, `file` or `people`. These match the six frames in `design/`.
- **Real data:** copy `.env.example` to `.env.local` and fill in the values from Supabase (Project Settings → API). `.env.local` is git-ignored. Only the URL and the anon key reach the browser.
- **Sign-in:** signed-out visitors go to the shared StudyStyle sign-in page (`/signin/`) and come straight back. On the dev server, build that page once first: `npm --prefix ../studystyle run build`.

## On the whole site

From the repo root: `npm run apps:build`, then `npm run start:site`. Agile Space is at `/apps/agile-space/`.

## Where things are

| Path | What |
| --- | --- |
| `design/` | The finished design (source for each frame). The spec: match it, don't redesign it. |
| `src/components/` | Screens and parts: `Workspace`, `TopBar`, `PeopleMenu`, `Board`, `TaskPanel`, `Huddle`, `NoteEditor`, forms, `Dialog`, `Toast` |
| `src/lib/` | Everything that isn't drawing: dates, people, note content, sign-in. Database calls live here too, never in components. |
| `src/lib/mock/` | The `?mock` sample project (dev only) |
| `src/styles/app.css` | All styles, with the design's exact values |

Database files are kept with the other StudyStyle migrations in `apps/interncrawl-main/supabase/migrations` (the `agile_` ones), so there is one ordered list.
