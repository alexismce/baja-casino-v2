/* ==========================================================================
   Baja Casino v2 — Modern UI Core
   ========================================================================== */

import {
  loadGameCatalog,
} from '../core/GameCatalog.js';
import { createGameRegistry } from '../core/GameRegistry.js';
import { createGameLoader } from '../core/GameLoader.js';
import { createGameHost } from '../core/GameHost.js';
import { WalletStore } from '../core/WalletStore.js';
import { EventBus } from '../core/EventBus.js';

export class ModernUICore {
  constructor() {
    this.eventBus = window.eventBus ?? new EventBus();
    this.walletStore = window.walletStore ?? new WalletStore(this.eventBus);
    this.registry = createGameRegistry();
    this.loader = null;
    this.gameHost = null;
    this.currentGameId = null;
    this.balance = 0;
    this.isSocialOpen = false;
    this.isGameStageOpen = false;
    this.games = [];
    this.activeFilter = 'all';
    this.searchTerm = '';
    this.selectedBet = 10;
  }

  async init() {
    this.bindElements();
    this.bindEvents();
    await this.loadCatalog();
    this.setupWalletSync();
    this.setupGameHost();
    this.initSocialDrawer();
    this.renderGames();
  }

  bindElements() {
    this.el = {
      gameGrid: document.getElementById('game-grid'),
      categoryPills: document.getElementById('category-pills'),
      gameSearch: document.getElementById('game-search'),
      gameCount: document.getElementById('game-count'),
      statTotal: document.getElementById('stat-total'),
      vcBalance: document.getElementById('vc-balance'),
      btnSocial: document.getElementById('btn-social'),
      btnCloseSocial: document.getElementById('btn-close-social'),
      socialDrawer: document.getElementById('social-drawer'),
      tabButtons: document.querySelectorAll('[data-tab]'),
      tabContents: document.querySelectorAll('.social-drawer-content'),
      playerList: document.getElementById('player-list'),
      chatMessages: document.getElementById('chat-messages'),
      chatInput: document.getElementById('chat-input'),
      btnChatSend: document.getElementById('btn-chat-send'),
      gameStageOverlay: document.getElementById('game-stage-overlay'),
      btnBackToLobby: document.getElementById('btn-back-to-lobby'),
      gameContent: document.getElementById('game-content'),
      currentGameTitle: document.getElementById('current-game-title'),
      gameVcBalance: document.getElementById('game-vc-balance'),
      betControl: document.getElementById('bet-control'),
      btnPrimaryAction: document.getElementById('btn-primary-action'),
    };
  }

  bindEvents() {
    this.el.categoryPills.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cat]');
      if (!btn) return;
      this.activeFilter = btn.dataset.cat;
      for (const el of this.el.categoryPills.querySelectorAll('[data-cat]')) {
        el.classList.toggle('active', el === btn);
      }
      this.renderGames();
    });

    this.el.gameSearch.addEventListener('input', () => {
      this.searchTerm = this.el.gameSearch.value.trim().toLowerCase();
      this.renderGames();
    });

    this.el.btnSocial.addEventListener('click', () => this.toggleSocial());
    this.el.btnCloseSocial.addEventListener('click', () => this.closeSocial());

    for (const btn of this.el.tabButtons) {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        for (const b of this.el.tabButtons) {
          b.classList.toggle('active', b === btn);
        }
        for (const content of this.el.tabContents) {
          content.classList.toggle('active', content.id === `tab-${tab}`);
        }
      });
    }

    this.el.btnChatSend.addEventListener('click', () => this.sendChatMessage());
    this.el.chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.sendChatMessage();
    });

    this.el.btnBackToLobby.addEventListener('click', () => this.closeGameStage());
  }

  async loadCatalog() {
    try {
      const registry = await loadGameCatalog({
        fetcher: (url) => fetch(url, { credentials: 'same-origin' }),
      });
      const entries = registry.list();
      for (const entry of entries) {
        this.registry.register(entry, { replace: true });
      }
      this.games = entries;
      this.updateStats();
    } catch (err) {
      console.warn('Catalog load failed, using fallback', err);
      this.games = [
        { id: 'candy-cluster', title: 'Candy Cluster', category: 'match3', demoOnly: true },
        { id: 'poker', title: "Baja Hold'em (Demo)", category: 'table', demoOnly: true },
        { id: 'lucky-slots', title: 'Lucky Slots', category: 'slots', demoOnly: true },
        { id: 'jungle-temple', title: 'Jungle Temple', category: 'slots', demoOnly: true },
        { id: 'solar-temple', title: 'Solar Temple', category: 'slots', demoOnly: true },
        { id: 'asgard-thunder', title: 'Asgard Thunder', category: 'slots', demoOnly: true },
        { id: 'neon-royale', title: 'Neon Royale', category: 'slots', demoOnly: true },
        { id: 'high-roller-cards', title: 'High Roller Cards', category: 'tables', demoOnly: true },
      ];
      this.updateStats();
    }
  }

  updateStats() {
    if (this.el.statTotal) this.el.statTotal.textContent = String(this.games.length);
    if (this.el.gameCount) this.el.gameCount.textContent = `${this.games.length} games`;
  }
}