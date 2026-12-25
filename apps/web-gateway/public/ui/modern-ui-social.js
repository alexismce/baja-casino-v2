/* ==========================================================================
   Baja Casino v2 — Modern UI Social
   ========================================================================== */

import { appendSafeMessage } from '../core/safeDom.js';

export class ModernUISocial {
  initSocialDrawer() {
    const players = [
      { id: 'player-1', name: 'Alexis', vc: 15230, status: 'active', wins: 42, streak: 5 },
      { id: 'player-2', name: 'Jordan', vc: 8940, status: 'waiting', wins: 31, streak: 2 },
      { id: 'player-3', name: 'Sam', vc: 21500, status: 'active', wins: 58, streak: 12 },
      { id: 'player-4', name: 'Riley', vc: 3420, status: 'afk', wins: 19, streak: 0 },
      { id: 'player-5', name: 'Casey', vc: 11870, status: 'active', wins: 37, streak: 3 },
    ];

    this.renderPlayers(players);
    this.addSystemMessage('Welcome to Baja Casino Lounge — Virtual Credits only');
  }

  renderPlayers(players) {
    if (!this.el.playerList) return;
    this.el.playerList.replaceChildren();
    for (const p of players) {
      const item = document.createElement('div');
      item.className = 'player-item';

      const avatar = document.createElement('div');
      avatar.className = 'player-avatar';
      avatar.textContent = p.name.charAt(0).toUpperCase();

      const info = document.createElement('div');
      info.className = 'player-info';

      const name = document.createElement('div');
      name.className = 'player-name';
      name.textContent = p.name;

      const stats = document.createElement('div');
      stats.className = 'player-stats';
      stats.textContent = `VC ${p.vc.toLocaleString()} · ${p.wins} wins`;

      info.append(name, stats);

      const status = document.createElement('span');
      status.className = `player-status ${p.status}`;
      status.textContent = p.status.charAt(0).toUpperCase() + p.status.slice(1);

      item.append(avatar, info, status);
      this.el.playerList.append(item);
    }
  }

  toggleSocial() {
    this.isSocialOpen = !this.isSocialOpen;
    if (this.el.socialDrawer) {
      this.el.socialDrawer.classList.toggle('open', this.isSocialOpen);
    }
  }

  closeSocial() {
    this.isSocialOpen = false;
    if (this.el.socialDrawer) {
      this.el.socialDrawer.classList.remove('open');
    }
  }

  addSystemMessage(text) {
    if (!this.el.chatMessages) return;
    const row = document.createElement('div');
    row.className = 'chat-message-system';
    row.textContent = text;
    this.el.chatMessages.append(row);
    this.el.chatMessages.scrollTop = this.el.chatMessages.scrollHeight;
  }

  sendChatMessage() {
    const text = this.el.chatInput?.value.trim();
    if (!text || !this.el.chatMessages) return;

    const row = document.createElement('div');
    row.className = 'chat-message author';

    const avatar = document.createElement('div');
    avatar.className = 'chat-message-avatar';
    avatar.textContent = 'Y';

    const content = document.createElement('div');
    content.className = 'chat-message-content';
    content.textContent = text;

    row.append(avatar, content);
    this.el.chatMessages.append(row);
    this.el.chatInput.value = '';
    this.el.chatMessages.scrollTop = this.el.chatMessages.scrollHeight;

    this.eventBus.emit('chat:send', { message: text, timestamp: Date.now() });
  }
}