/* ==========================================================================
   Baja Casino v2 — Modern UI Rendering
   ========================================================================== */

export class ModernUIRender {
  renderGames() {
    if (!this.el.gameGrid) return;

    const filtered = this.games.filter((g) => {
      const cat = String(g.category || g.ui?.category || 'slots').toLowerCase();
      const matchesCat =
        this.activeFilter === 'all' ||
        (this.activeFilter === 'slots' && cat.includes('slot')) ||
        (this.activeFilter === 'tables' && (cat.includes('table') || g.id === 'poker')) ||
        (this.activeFilter === 'instant' && (cat.includes('instant') || cat.includes('match3') || cat.includes('arcade')));
      const title = String(g.title || g.id).toLowerCase();
      const matchesSearch = !this.searchTerm || title.includes(this.searchTerm) || g.id.toLowerCase().includes(this.searchTerm);
      return matchesCat && matchesSearch;
    });

    if (this.el.gameCount) this.el.gameCount.textContent = `${filtered.length} games`;

    this.el.gameGrid.replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'home-empty';
      empty.textContent = 'No games match the current filter.';
      this.el.gameGrid.append(empty);
      return;
    }

    for (const g of filtered) {
      const card = this.buildGameCard(g);
      this.el.gameGrid.append(card);
    }
  }

  buildGameCard(game) {
    const card = document.createElement('article');
    card.className = 'game-card';
    card.dataset.gameId = game.id;

    const thumbUrl = game.thumb || game.ui?.thumb || '/assets/images_webp/lounge_hero_artwork_1796376654223.webp';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'game-card-thumb';

    const img = document.createElement('img');
    img.src = thumbUrl;
    img.alt = game.title || game.id;
    img.loading = 'lazy';
    thumbWrap.append(img);

    const isDisabled = game.enabled === false;
    if (isDisabled) {
      card.classList.add('is-disabled');
      card.setAttribute('aria-disabled', 'true');
      if (game.maintenanceMsg) card.title = game.maintenanceMsg;
    }

    const overlay = document.createElement('div');
    overlay.className = 'game-card-thumb-overlay';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = `btn ${isDisabled ? 'btn-secondary' : 'btn-primary'} btn-sm`;
    playBtn.textContent = isDisabled ? 'Maintenance' : 'Play';
    playBtn.disabled = isDisabled;
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isDisabled) {
        this.showToast?.(game.maintenanceMsg || 'Temporarily offline for maintenance.', 'info');
        return;
      }
      this.mountGame(game.id);
    });
    overlay.append(playBtn);
    thumbWrap.append(overlay);

    const badge = document.createElement('span');
    badge.className = `badge ${isDisabled ? 'badge-maintenance' : (game.demoOnly ? 'badge-demo' : 'badge-live')}`;
    badge.textContent = isDisabled ? 'Maintenance' : (game.demoOnly ? 'VC Demo' : 'Live');
    thumbWrap.append(badge);

    const body = document.createElement('div');
    body.className = 'game-card-body';

    const title = document.createElement('h3');
    title.className = 'game-card-title';
    title.textContent = game.title || game.id;

    const meta = document.createElement('div');
    meta.className = 'game-card-meta';
    const catLabel = document.createElement('span');
    catLabel.textContent = (game.category || game.ui?.category || 'slots').toUpperCase();
    const tagLabel = document.createElement('span');
    tagLabel.textContent = isDisabled
      ? (game.maintenanceMsg || 'Temporarily Unavailable')
      : (game.ui?.tag || 'Virtual Credits');
    meta.append(catLabel, tagLabel);

    body.append(title, meta);

    card.append(thumbWrap, body);

    card.addEventListener('click', () => {
      if (isDisabled) {
        this.showToast?.(game.maintenanceMsg || 'Temporarily offline for maintenance.', 'info');
        return;
      }
      this.mountGame(game.id);
    });

    return card;
  }

  updateWalletDisplay() {
    const formatted = this.balance.toLocaleString('en-US');
    if (this.el.vcBalance) this.el.vcBalance.textContent = formatted;
    if (this.el.gameVcBalance) this.el.gameVcBalance.textContent = formatted;
  }
}
