# Masterclass-exercises

Live site: **https://kajica2.github.io/Masterclass-exercises/**

A zero-dependency static file browser. Drop it on GitHub Pages and it renders every file in the directory as a card.

```
music aps/
├── build.mjs        # scan + emit files.json
├── index.html       # the hub page
├── app.js           # render + search + filter + theme
├── styles.css
├── files.json       # generated; re-run build to refresh
└── …your files
```

## Run locally

```bash
node build.mjs                 # scan current dir → files.json
python3 -m http.server 8000    # or any static server
# open http://localhost:8000/
```

## Deploy to GitHub Pages

### Option A — GitHub Actions (recommended)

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

### Option B — Manual deploy

1. In GitHub: **Settings → Pages → Source: Deploy from a branch**, branch `main`, folder `/`.
2. Push. Pages will serve `index.html` from root.

## Features

- **Search** — `/` focuses search, `Esc` clears it
- **Type filters** — `All / HTML / Docs / Code / Media`
- **Dark mode** — toggle with button or press `t`
- **File icons** — emoji per extension
- **Responsive** — single column on phones

## License

MIT
