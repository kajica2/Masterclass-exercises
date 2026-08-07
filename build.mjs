#!/usr/bin/env node
// build.mjs — Scan a directory and emit files.json for the index hub.
// Usage:
//   node build.mjs                 # scan current dir
//   node build.mjs ./public        # scan a specific dir
//   node build.mjs --out=manifest.json ./public
//
// What it does:
//   - Walks the target dir recursively.
//   - Skips node_modules, .git, dotfiles, and the indexer's own files.
//   - For each file: name, relative path, size, mtime, extension, mime, and
//     (for HTML/MD) a parsed <title> or first H1.
//   - Writes a pretty-printed manifest with a generated-at timestamp.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const DEFAULT_EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.github',
  '.vercel',
  '.next',
  'dist',
  'build',
  '__pycache__',
  'venv',
  '.venv',
]);

// The indexer's own files. Keep them out of the manifest.
const SELF_FILES = new Set([
  'index.html',
  'app.js',
  'styles.css',
  'build.mjs',
  'package.json',
  'package-lock.json',
  'README.md',
  'files.json',
  'manifest.json',
  '.gitignore',
]);

const EXT_ICON = {
  html: '🌐', htm: '🌐',
  md: '📝', markdown: '📝', txt: '📄',
  pdf: '📕',
  json: '🧾', yaml: '🧾', yml: '🧾', toml: '🧾',
  js: '⚙️', mjs: '⚙️', cjs: '⚙️', ts: '⚙️', tsx: '⚙️', jsx: '⚙️',
  py: '🐍', rb: '💎', go: '🦫', rs: '🦀', sh: '🐚', zsh: '🐚',
  css: '🎨', scss: '🎨',
  png: '🖼️', jpg: '🖼️', jpeg: '🖼️', gif: '🖼️', webp: '🖼️', svg: '🖼️', ico: '🖼️',
  mp3: '🎵', wav: '🎵', ogg: '🎵', flac: '🎵', m4a: '🎵', aac: '🎵',
  mp4: '🎬', mov: '🎬', webm: '🎬', mkv: '🎬',
  zip: '🗜️', tar: '🗜️', gz: '🗜️', '7z': '🗜️', rar: '🗜️',
  csv: '📊', xls: '📊', xlsx: '📊',
  doc: '📘', docx: '📘',
};

const MIME = {
  html: 'text/html', htm: 'text/html',
  md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain',
  pdf: 'application/pdf',
  json: 'application/json', yaml: 'application/x-yaml', yml: 'application/x-yaml', toml: 'application/toml',
  js: 'text/javascript', mjs: 'text/javascript', cjs: 'text/javascript',
  ts: 'text/typescript', tsx: 'text/typescript', jsx: 'text/javascript',
  css: 'text/css', scss: 'text/x-scss',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  zip: 'application/zip', gz: 'application/gzip',
};

function parseArgs(argv) {
  const args = { target: '.', out: 'files.json', extraExclude: [] };
  for (const a of argv.slice(2)) {
    if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a.startsWith('--exclude=')) args.extraExclude.push(a.slice('--exclude='.length).toLowerCase());
    else if (!a.startsWith('--')) args.target = a;
  }
  return args;
}

function shouldExcludeDir(name) {
  if (name.startsWith('.')) return true;
  return DEFAULT_EXCLUDE_DIRS.has(name.toLowerCase());
}

async function* walk(root) {
  // BFS-ish walk that yields {absPath, relPath, name, isDir} for everything.
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      // Unreadable dir (perm, broken symlink). Skip and keep going.
      continue;
    }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      const rel = path.relative(root, abs);
      if (e.isDirectory()) {
        if (shouldExcludeDir(e.name)) continue;
        stack.push(abs);
        continue;
      }
      if (e.isFile()) {
        yield { absPath: abs, relPath: rel, name: e.name };
      }
    }
  }
}

async function extractTitle(absPath) {
  try {
    const stat = await fs.stat(absPath);
    if (stat.size > 2 * 1024 * 1024) return null; // 2MB cap; don't slurp huge files
    let buf = await fs.readFile(absPath, 'utf8');
    // Strip HTML comments first — they often contain placeholder <title> mentions
    // that would otherwise hijack the regex. Same for <script>/<style> blocks.
    buf = buf
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '');
    // First <title>...</title> (case-insensitive, allow attributes on the tag)
    const titleMatch = buf.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
      const t = decode(titleMatch[1]).trim();
      // Sanity: if it's absurdly long, it probably matched the wrong thing.
      if (t && t.length < 300) return t;
    }
    // First <h1>...</h1>
    const h1Match = buf.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) {
      const t = stripTags(h1Match[1]).replace(/\s+/g, ' ').trim();
      if (t && t.length < 300) return t;
    }
    // YAML front matter (markdown)
    const fm = buf.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (fm) {
      const t = fm[1].match(/^title:\s*['"]?(.+?)['"]?\s*$/m);
      if (t) return decode(t[1]).trim();
    }
    // Markdown first ATX heading
    const mdH = buf.match(/^#\s+(.+)$/m);
    if (mdH) return mdH[1].trim();
    return null;
  } catch {
    return null;
  }
}

function stripTags(s) {
  return s.replace(/<[^>]+>/g, '');
}

function decode(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function extOf(name) {
  const i = name.lastIndexOf('.');
  if (i <= 0) return '';
  return name.slice(i + 1).toLowerCase();
}

function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function fmtMtime(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

async function build({ target, out, extraExclude }) {
  const root = path.resolve(target);
  const stat = await fs.stat(root);
  if (!stat.isDirectory()) {
    throw new Error(`Target is not a directory: ${root}`);
  }
  const extra = new Set(extraExclude.map((s) => s.toLowerCase()));
  const files = [];
  for await (const entry of walk(root)) {
    if (SELF_FILES.has(entry.name)) continue;
    const lower = entry.name.toLowerCase();
    if (extra.has(lower)) continue;
    if (lower.startsWith('.')) continue;
    const ext = extOf(entry.name);
    const s = await fs.stat(entry.absPath);
    const item = {
      name: entry.name,
      path: entry.relPath.split(path.sep).join('/'), // web-friendly
      url: encodeURI(entry.relPath.split(path.sep).join('/')),
      ext,
      icon: EXT_ICON[ext] || '📦',
      mime: MIME[ext] || 'application/octet-stream',
      size: s.size,
      sizeLabel: fmtSize(s.size),
      mtime: s.mtimeMs,
      mtimeLabel: fmtMtime(s.mtimeMs),
    };
    if (ext === 'html' || ext === 'htm' || ext === 'md' || ext === 'markdown') {
      item.title = await extractTitle(entry.absPath);
    }
    files.push(item);
  }
  // Sort: directories-of-roots first, then by name. We only have files here
  // (we don't recurse into group names), so just sort by mtime desc.
  files.sort((a, b) => b.mtime - a.mtime);

  const manifest = {
    generatedAt: new Date().toISOString(),
    root: path.basename(root),
    count: files.length,
    files,
  };

  const outPath = path.resolve(out);
  await fs.writeFile(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { outPath, count: files.length };
}

const args = parseArgs(process.argv);
try {
  const { outPath, count } = await build(args);
  console.log(`✓ Wrote ${count} entries to ${outPath}`);
} catch (err) {
  console.error(`✗ build.mjs failed: ${err.message}`);
  process.exit(1);
}
