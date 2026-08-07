# Hub — Auto-Indexing Static File Browser

A zero-dependency static page that scans a directory and renders every file as
a card. Drop it on GitHub Pages or Vercel and you get a tidy browser for your
HTML, markdown, code, and media files.

```
music aps/                       ← any directory
├── build.mjs        # scan + emit files.json
├── index.html       # the hub page
├── app.js           # render + search + filter + theme
├── styles.css
├── files.json       # generated; re-run build to refresh
└── …your files
```

## How it works

The frontend is a single page that loads `./files.json` (a manifest of every
file in the directory) and renders cards from it. The manifest is **generated
at build time** by `build.mjs` — that's necessary because GitHub Pages (and
most static hosts) won't list directory contents for you.

For HTML and markdown files, `build.mjs` parses the first `<title>` (or
front-matter `title:` / first `# heading`) and uses it as the card title.

## Run it

### Local preview

```bash
node build.mjs                 # scan current dir → files.json
python3 -m http.server 8000    # or any static server
# open http://localhost:8000/
```

### Re-build the manifest

Re-run `node build.mjs` whenever you add, remove, or rename files.

Options:

```bash
node build.mjs                            # scan .
node build.mjs ./public                   # scan a subdirectory
node build.mjs --out=manifest.json        # different output filename
node build.mjs --exclude=draft.md .       # skip a file
```

The build script auto-excludes the indexer itself (`index.html`, `app.js`,
`styles.css`, `build.mjs`, `files.json`, `package.json`, `README.md`,
`.gitignore`) plus `node_modules`, `.git`, `.github`, `dist`, etc.

## Deploy to GitHub Pages

Two options. Pick whichever fits your repo:

### Option A — Pages from a subdirectory (easiest)

1. Commit the indexer files to your repo.
2. In GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**
3. Branch: `main`, folder: `/` (root) **or** `/docs` if you mirror there.
4. Push. Pages will serve `index.html` from the chosen folder.

If your hub lives in a subdirectory and Pages is set to root, GitHub won't
find `index.html` and you'll see a 404. Either move the indexer to root, or
mirror `index.html`, `app.js`, `styles.css`, `files.json` into `/docs`.

### Option B — GitHub Actions build + deploy

If you want the manifest to rebuild on every push:

```yaml
# .github/workflows/deploy.yml
name: Build & deploy hub
on:
  push:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: node build.mjs
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with: { path: '.' }
      - id: deploy
        uses: actions/deploy-pages@v4
```

## Deploy to Vercel

Vercel auto-detects static sites. Two equally good options:

### Option A — Direct import

1. Push to GitHub.
2. **Vercel → New Project → Import** your repo.
3. Framework preset: **Other**.
4. Build command: `node build.mjs` (so the manifest is fresh).
5. Output directory: `.` (root).
6. Deploy.

### Option B — `vercel.json` for explicit control

```json
{
  "buildCommand": "node build.mjs",
  "outputDirectory": ".",
  "cleanUrls": true
}
```

## Features

- **Search** — `/` focuses the search box, `Esc` clears it. Matches name,
  path, and extracted title.
- **Type filters** — `All / HTML / Docs / Code / Media`.
- **Dark mode** — toggle with the button or press `t`. Respects system
  preference by default; choice persists in `localStorage`.
- **File icons** — emoji per extension (`🌐` HTML, `📝` MD, `⚙️` JS, `🎵`
  audio, `🖼️` images, etc.).
- **HTML files** open in the same tab; everything else gets `download` and
  `target="_blank"`.
- **Responsive** — collapses to a single column on phones, with filter tabs
  going full-width.

## Keyboard shortcuts

| Key | Action            |
| --- | ----------------- |
| `/` | Focus search      |
| `t` | Toggle theme      |
| `Esc` | Clear search    |

## Customizing

- **Brand title**: the page title comes from `files.json` → `root` (the
  directory's basename). Change by editing `loadManifest()` in `app.js`.
- **Page chrome**: edit `index.html` (top bar, footer).
- **Styles**: tweak CSS custom properties at the top of `styles.css`.
- **Extra file types / icons**: add to `EXT_ICON` and `MIME` in `build.mjs`.

## License

MIT — do whatever you want.
# Masterclass-exercises
