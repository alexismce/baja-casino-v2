// Blackjack Classic — Single-Deck VC Demo Cartridge
// Safe DOM only, demoOnly=true, VC-only.

export function mount({ stage, dock, manifest, gateway }) {
  if (!stage) {
    throw new Error('Missing stage container for blackjack-classic');
  }

  let balanceVC = 1000;
  let lastResult = 'Ready to play (Demo VC)';

  const wrapper = document.createElement('div');
  wrapper.className = 'demo-cartridge-wrap';
  wrapper.dataset.gameId = manifest?.id || 'blackjack-classic';

  const heading = document.createElement('h2');
  heading.className = 'demo-cartridge-title';
  heading.textContent = manifest?.title || 'Blackjack Classic';

  const badge = document.createElement('div');
  badge.className = 'demo-cartridge-badge';
  badge.textContent = 'VIRTUAL CREDITS ONLY · DEMO TABLE';

  const statusEl = document.createElement('div');
  statusEl.className = 'demo-cartridge-status';
  statusEl.textContent = lastResult;

  const balanceEl = document.createElement('div');
  balanceEl.className = 'muted-note';
  balanceEl.textContent = `Demo Balance: ${balanceVC.toLocaleString()} VC`;

  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.className = 'demo-cartridge-btn';
  actionBtn.textContent = 'Deal Demo Hand (10 VC)';

  const runDeal = (payload = {}) => {
    const bet = Number.isInteger(payload?.bet) && payload.bet > 0 ? payload.bet : 10;
    if (balanceVC < bet) {
      balanceVC = 1000;
    }
    const player = 12 + Math.floor(Math.random() * 10);
    const dealer = 15 + Math.floor(Math.random() * 7);

    if (player > 21) {
      balanceVC -= bet;
      lastResult = `Player ${player} vs Dealer ${dealer} — Bust (-${bet} VC)`;
    } else if (dealer > 21 || player > dealer) {
      balanceVC += bet;
      lastResult = `Player ${player} vs Dealer ${dealer} — Win (+${bet} VC)`;
    } else if (player === dealer) {
      lastResult = `Player ${player} vs Dealer ${dealer} — Push (0 VC)`;
    } else {
      balanceVC -= bet;
      lastResult = `Player ${player} vs Dealer ${dealer} — Dealer Wins (-${bet} VC)`;
    }

    actionBtn.textContent = `Deal Demo Hand (${bet} VC)`;
    statusEl.textContent = lastResult;
    balanceEl.textContent = `Demo Balance: ${balanceVC.toLocaleString()} VC`;
    gateway?.emitUI?.('demo:action', { gameId: 'blackjack-classic', balanceVC, lastResult });
  };

  const onClick = () => runDeal();
  actionBtn.addEventListener('click', onClick);
  wrapper.append(heading, badge, statusEl, balanceEl, actionBtn);
  stage.appendChild(wrapper);

  let hintEl = null;
  if (dock) {
    hintEl = document.createElement('span');
    hintEl.className = 'muted-note';
    hintEl.textContent = 'Press Space or click Deal to play (demo)';
    dock.appendChild(hintEl);
  }

  return {
    onAction(action, payload) {
      if (action === 'deal' || action === 'primary' || action === 'primaryAction') {
        runDeal(payload?.payload || payload);
      }
    },
    destroy() {
      actionBtn.removeEventListener('click', onClick);
      wrapper.remove();
      hintEl?.remove();
    },
  };
}
