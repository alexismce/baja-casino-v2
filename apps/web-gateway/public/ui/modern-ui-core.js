/* ==========================================================================
   Baja Casino v2 — Modern UI Core
   ========================================================================== */

import { loadGameCatalog } from '../core/GameCatalog.js';
import { createGameRegistry } from '../core/GameRegistry.js';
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
    this.balance = 1000;
    this.isSocialOpen = false;
    this.isGameStageOpen = false;
    this.isSoundMuted = false;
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

    const requestedGame = new URLSearchParams(window.location.search).get('game');
    if (requestedGame) {
      void this.mountGame(requestedGame);
    }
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
      btnTryDemo: document.getElementById('btn-try-demo'),
      btnGameSound: document.getElementById('btn-game-sound'),
      btnGameHelp: document.getElementById('btn-game-help'),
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
    this.el.categoryPills?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cat]');
      if (!btn) return;
      this.activeFilter = btn.dataset.cat;
      for (const el of this.el.categoryPills.querySelectorAll('[data-cat]')) {
        el.classList.toggle('active', el === btn);
      }
      this.renderGames();
    });

    this.el.gameSearch?.addEventListener('input', () => {
      this.searchTerm = this.el.gameSearch.value.trim().toLowerCase();
      this.renderGames();
    });

    if (this.el.btnSocial && this.el.btnSocial.dataset.bound !== 'pageShell') {
      this.el.btnSocial.addEventListener('click', () => this.toggleSocial());
    }
    this.el.btnCloseSocial?.addEventListener('click', () => this.closeSocial());
    this.el.btnTryDemo?.addEventListener('click', () => void this.mountGame('sun-stone'));

    this.el.btnGameSound?.addEventListener('click', () => {
      this.isSoundMuted = !this.isSoundMuted;
      this.el.btnGameSound.setAttribute('aria-pressed', String(this.isSoundMuted));
      this.showToast(this.isSoundMuted ? 'Sound muted' : 'Sound enabled', 'info');
    });

    this.el.btnGameHelp?.addEventListener('click', () => {
      this.showToast('Virtual Credits demo mode — select a bet and press play.', 'info');
    });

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

    this.el.btnChatSend?.addEventListener('click', () => this.sendChatMessage());
    this.el.chatInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.sendChatMessage();
    });

    this.el.btnBackToLobby?.addEventListener('click', () => void this.closeGameStage());

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (this.isSocialOpen) {
        this.closeSocial();
      } else if (this.isGameStageOpen) {
        void this.closeGameStage();
      }
    });
  }

  async loadCatalog() {
    try {
      const registry = await loadGameCatalog({
        fetchFn: (url, opts) => fetch(url, { ...opts, credentials: 'same-origin' }),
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
        { id: 'sun-stone', title: 'Tenochtitlan: Sun Stone', category: 'slots', demoOnly: true },
        { id: 'candy-cluster', title: 'Candy Cluster', category: 'match3', demoOnly: true },
        { id: 'poker', title: "Baja Hold'em (Local Demo)", category: 'table', demoOnly: true },
        { id: 'lucky-slots', title: 'Lucky Slots', category: 'slots', demoOnly: true },
        { id: 'jungle-temple', title: 'Jungle Temple', category: 'slots', demoOnly: true },
        { id: 'solar-temple', title: 'Solar Temple', category: 'slots', demoOnly: true },
        { id: 'asgard-thunder', title: 'Asgard Thunder', category: 'slots', demoOnly: true },
        { id: 'neon-royale', title: 'Neon Royale', category: 'slots', demoOnly: true },
        { id: 'high-roller-cards', title: 'High Roller Cards', category: 'tables', demoOnly: true },
        { id: 'vault-777', title: 'Lounge Vault 777', category: 'slots', demoOnly: true },
        { id: 'blackjack-classic', title: 'Blackjack Classic', category: 'tables', demoOnly: true },
      ];
      this.updateStats();
    }
  }

  updateStats() {
    if (this.el.statTotal) this.el.statTotal.textContent = String(this.games.length);
    if (this.el.gameCount) this.el.gameCount.textContent = `${this.games.length} games`;
  }
}