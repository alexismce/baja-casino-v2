import { loadGameCatalog } from './core/GameCatalog.js';

const gridEl = document.getElementById('game-grid');
const countEl = document.getElementById('game-count');
const statTotalEl = document.getElementById('stat-total');
const searchEl = document.getElementById('game-search');
const pillsEl = document.getElementById('category-pills');

let allGames = [];
let activeCategory = 'all';
let searchTerm = '';

function render() {
  if (!gridEl) return;
  const filtered = allGames.filter((g) => {
    const cat = String(g.category || g.ui?.category || 'slots').toLowerCase();
    const matchesCat = activeCategory === 'all' || cat === activeCategory;
    const title = String(g.title || g.ui?.title || g.id).toLowerCase();
    const matchesSearch = !searchTerm || title.includes(searchTerm) || g.id.toLowerCase().includes(searchTerm);
    return matchesCat && matchesSearch;
  });

  if (countEl) countEl.textContent = `${filtered.length} games`;
  if (statTotalEl) statTotalEl.textContent = String(allGames.length);

  gridEl.replaceChildren();
  for (const g of filtered) {
    const card = document.createElement('article');
    card.className = 'game-card';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'thumb-wrap';

    const thumbUrl = g.thumb || g.ui?.thumb;
    if (thumbUrl) {
      const img = document.createElement('img');
      img.src = thumbUrl;
      img.alt = g.title || g.ui?.title || g.id;
      img.loading = 'lazy';
      thumbWrap.append(img);
    }

    const badge = document.createElement('span');
    badge.className = g.demoOnly ? 'badge demo' : 'badge';
    badge.textContent = g.demoOnly ? 'VC Demo' : 'Live';
    thumbWrap.append(badge);

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = g.title || g.ui?.title || g.id;

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    const catLabel = document.createElement('span');
    catLabel.textContent = (g.category || g.ui?.category || 'slots').toUpperCase();
    const tagLabel = document.createElement('span');
    tagLabel.textContent = g.ui?.tag || 'Virtual Credits';
    meta.append(catLabel, tagLabel);

    const play = document.createElement('a');
    play.className = 'card-play';
    play.href = `/lobby?game=${encodeURIComponent(g.id)}`;
    play.textContent = 'Play Now';

    body.append(title, meta, play);
    card.append(thumbWrap, body);
    gridEl.append(card);
  }
}

pillsEl?.addEventListener('click', (ev) => {
  const btn = ev.target.closest('button[data-cat]');
  if (!btn) return;
  activeCategory = btn.dataset.cat;
  for (const el of pillsEl.querySelectorAll('button[data-cat]')) {
    el.classList.toggle('active', el === btn);
  }
  render();
});

searchEl?.addEventListener('input', () => {
  searchTerm = searchEl.value.trim().toLowerCase();
  render();
});

(async () => {
  try {
    const registry = await loadGameCatalog({ fetchFn: fetch.bind(window) });
    allGames = typeof registry.list === 'function' ? registry.list() : [];
  } catch {
    allGames = [];
  }
  render();
})();