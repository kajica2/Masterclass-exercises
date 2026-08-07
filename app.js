// app.js — Renders the file grid from files.json.
// Pure ESM, no deps. Runs in any modern browser.

const MANIFEST_URL = './files.json';
const LS_THEME = 'hub.themePref';

const els = {
  grid: document.getElementById('grid'),
  status: document.getElementById('status'),
  empty: document.getElementById('empty'),
  emptyReset: document.getElementById('emptyReset'),
  search: document.getElementById('search'),
  themeBtn: document.getElementById('themeBtn'),
  hubTitle: document.getElementById('hubTitle'),
  hubSub: document.getElementById('hubSub'),
  footerCount: document.getElementById('footerCount'),
  footerUpdated: document.getElementById('footerUpdated'),
  cardTpl: document.getElementById('cardTpl'),
  filterTabs: document.querySelectorAll('.filter-tab'),
};

const state = {
  manifest: null,
  filter: 'all',
  query: '',
};

// ---------- Theme ----------
function initTheme() {
  const stored = localStorage.getItem(LS_THEME);
  const pref = stored === 'light' || stored === 'dark' ? stored : 'auto';
  applyThemePref(pref);
  els.themeBtn.addEventListener('click', () => {
    const cur = document.documentElement.dataset.themePref;
    const next = cur === 'dark' ? 'light' : 'dark';
    localStorage.setItem(LS_THEME, next);
    applyThemePref(next);
  });
  // 't' to toggle
  document.addEventListener('keydown', (e) => {
    if (e.key === 't' && !isTypingTarget(e.target)) {
      els.themeBtn.click();
    }
  });
}

function applyThemePref(pref) {
  document.documentElement.dataset.themePref = pref;
  document.documentElement.dataset.theme =
    pref === 'auto'
      ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : pref;
}

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
}

// Track system theme changes when pref is auto
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (document.documentElement.dataset.themePref === 'auto') {
    document.documentElement.dataset.theme =
      matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
});

// ---------- Render ----------
function classify(ext) {
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'md' || ext === 'markdown' || ext === 'txt' || ext === 'pdf') return 'md';
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'sh', 'zsh', 'json', 'yaml', 'yml', 'toml', 'css', 'scss'].includes(ext)) return 'code';
  if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'mp4', 'mov', 'webm', 'mkv', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico'].includes(ext)) return 'media';
  return 'other';
}

function matchesQuery(file, q) {
  if (!q) return true;
  const haystack = [
    file.name,
    file.path,
    file.title || '',
    file.ext,
  ].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((tok) => haystack.includes(tok));
}

function applyFilters(files) {
  return files.filter((f) => {
    if (state.filter !== 'all' && classify(f.ext) !== state.filter) return false;
    if (!matchesQuery(f, state.query)) return false;
    return true;
  });
}

function render() {
  if (!state.manifest) return;
  const all = state.manifest.files || [];
  const filtered = applyFilters(all);
  els.grid.replaceChildren();
  for (const f of filtered) {
    els.grid.appendChild(buildCard(f));
  }
  // Status line
  const total = all.length;
  const shown = filtered.length;
  const filterNote = state.filter === 'all' ? '' : ` in <span class="pill">${state.filter}</span>`;
  const searchNote = state.query ? ` matching <span class="pill">${escapeHtml(state.query)}</span>` : '';
  if (shown === 0 && total > 0) {
    els.status.innerHTML = `0 of ${total}${filterNote}${searchNote}`;
  } else {
    els.status.innerHTML = `Showing ${shown} of ${total}${filterNote}${searchNote}`;
  }
  els.empty.hidden = shown !== 0;
  // Footer
  els.footerCount.textContent = `${total} file${total === 1 ? '' : 's'}`;
  const at = state.manifest.generatedAt;
  els.footerUpdated.textContent = at
    ? `last built ${new Date(at).toLocaleString()}`
    : 'last built —';
}

function buildCard(f) {
  const node = els.cardTpl.content.firstElementChild.cloneNode(true);
  const title = f.title || prettyName(f.name);
  node.href = f.url;
  node.dataset.ext = f.ext;
  // HTML files stay in the same tab; everything else gets a new tab + download hint
  const isHtml = f.ext === 'html' || f.ext === 'htm';
  if (isHtml) {
    node.removeAttribute('target');
    node.removeAttribute('rel');
  }
  if (!isHtml) node.setAttribute('download', '');
  node.querySelector('.card-icon').textContent = f.icon || '📦';
  node.querySelector('.card-title').textContent = title;
  node.querySelector('.card-name').textContent = f.path;
  node.querySelector('.badge.ext').textContent = f.ext || 'file';
  node.querySelector('.badge.size').textContent = f.sizeLabel;
  node.querySelector('.badge.mtime').textContent = f.mtimeLabel;
  node.setAttribute('aria-label', `${title} (${f.ext || 'file'}, ${f.sizeLabel})`);
  return node;
}

function prettyName(name) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  return base
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Search + filter wiring ----------
function initControls() {
  els.search.addEventListener('input', (e) => {
    state.query = e.target.value;
    render();
  });
  // '/' focuses search, Esc clears
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !isTypingTarget(e.target)) {
      e.preventDefault();
      els.search.focus();
      els.search.select();
    } else if (e.key === 'Escape' && document.activeElement === els.search) {
      els.search.value = '';
      state.query = '';
      render();
      els.search.blur();
    }
  });
  // Filter tabs
  els.filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      els.filterTabs.forEach((t) => {
        t.classList.toggle('is-active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      state.filter = tab.dataset.filter;
      render();
    });
  });
  els.emptyReset.addEventListener('click', () => {
    state.query = '';
    state.filter = 'all';
    els.search.value = '';
    els.filterTabs.forEach((t) => {
      t.classList.toggle('is-active', t.dataset.filter === 'all');
      t.setAttribute('aria-selected', t.dataset.filter === 'all' ? 'true' : 'false');
    });
    render();
    els.search.focus();
  });
}

// ---------- Bootstrap ----------
async function loadManifest() {
  try {
    const res = await fetch(MANIFEST_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.manifest = await res.json();
    // Use manifest.root as the title when set
    if (state.manifest.root) {
      els.hubTitle.textContent = state.manifest.root;
      document.title = `${state.manifest.root} · Hub`;
    }
    if (state.manifest.count != null) {
      els.hubSub.textContent = `${state.manifest.count} indexed file${state.manifest.count === 1 ? '' : 's'}`;
    }
    render();
  } catch (err) {
    els.status.innerHTML = `⚠️ Could not load <code>files.json</code>. Run <code>node build.mjs</code> to generate the manifest.`;
    console.error('[hub] manifest load failed:', err);
  }
}

initTheme();
initControls();
loadManifest();
