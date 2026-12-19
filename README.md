# StudyStyle app

Local copies of the StudyStyle pages, as plain HTML, CSS and JavaScript (no build step).

| Folder | What it is |
| --- | --- |
| `landing/` | Landing page, Graphite theme |
| `assessment-prep/` | Psychometric / Assessment Prep (numerical, verbal, logical, situational) |
| `module-manager/` | Module Manager grade tracker (readable source in `src/`) |
| `interncrawl/` | InternCrawl dashboard (Harbour) |
| `interncrawl-v1/` | First InternCrawl dashboard |
| `duedash/` | DueDash preview |

## Run in VS Code

These pages load JavaScript modules, so opening the `.html` file directly (`file://`) will not work. Use a local server:

- **Live Server**: install the "Live Server" extension, right-click the root `index.html`, "Open with Live Server".
- **Terminal**: `npm start`, then open http://localhost:5173

## Notes

- `module-manager/` and `assessment-prep/` are hand-written source you can edit directly.
- `landing/`, `interncrawl/`, `interncrawl-v1/` and `duedash/` are compiled bundles (React, minified), exported from the published pages. They run, but are not practical to edit by hand. Their original source project is not in this repo.
- Landing page: the Graphite theme only is included.
