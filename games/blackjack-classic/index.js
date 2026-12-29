// Auto-scaffolded cartridge for Blackjack Classic (blackjack-classic)
// Safe DOM only, demoOnly=true, VC-only.

export function mount({ stage, dock, manifest, gateway }) {
  if (!stage) {
    throw new Error('Missing stage container for blackjack-classic');
  }

  let balanceVC = 1000;
  let lastResult = 'Ready to play (Demo VC)';

  const wrapper = document.createElement('div');
  wrapper.className = 'bc-cartridge-root';
  wrapper.dataset.gameId = manifest?.id || 'blackjack-classic';
  wrapper.style.cssText = [
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:16px',
    'padding:28px',
    'border-radius:16px',
    'background:linear-gradient(145deg,#141625,#0b0d17)',
    'border:1px solid rgba(255,255,255,0.12)',
    'color:#f8fafc',
    'min-height:300px',
    'text-align:center',
    'box-sizing:border-box'
  ].join(';');

  const badge = document.createElement('span');
  badge.textContent = manifest?.demoOnly ? 'DEMO MODE • VC ONLY' : 'VC MODE';
  badge.style.cssText = [
    'font-size:11px',
    'letter-spacing:0.08em',
    'font-weight:700',
    'padding:4px 10px',
    'border-radius:999px',
    'background:rgba(245,158,11,0.15)',
    'color:#10b981',
    'border:1px solid #10b981'
  ].join(';');

  const heading = document.createElement('h2');
  heading.textContent = manifest?.title || 'Blackjack Classic';
  heading.style.cssText = 'margin:0;font-size:26px;font-weight:700;';

  const statusEl = document.createElement('div');
  statusEl.textContent = lastResult;
  statusEl.style.cssText = 'font-size:15px;color:#cbd5e1;min-height:24px;';

  const balanceEl = document.createElement('div');
  balanceEl.textContent = 'Demo Balance: ' + balanceVC + ' VC';
  balanceEl.style.cssText = 'font-size:14px;color:#94a3b8;font-variant-numeric:tabular-nums;';

  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.textContent = 'DEAL (10 VC)';
  actionBtn.style.cssText = [
    'cursor:pointer',
    'padding:12px 28px',
    'font-size:15px',
    'font-weight:700',
    'border-radius:10px',
    'border:none',
    'background:#10b981',
    'color:#0b0d17'
  ].join(';');

  const runPrimaryAction = () => {
    const bet = 10;
    if (balanceVC < bet) {
      lastResult = 'Insufficient Demo VC — resetting to 1000 VC';
      balanceVC = 1000;
    } else if ('tables' === 'tables') {
      const player = 12 + Math.floor(Math.random() * 10);
      const dealer = 15 + Math.floor(Math.random() * 7);
      if (player > 21) {
        balanceVC -= bet;
        lastResult = 'Player ' + player + ' vs Dealer ' + dealer + ' — Bust (-10 VC)';
      } else if (dealer > 21 || player > dealer) {
        balanceVC += bet;
        lastResult = 'Player ' + player + ' vs Dealer ' + dealer + ' — Win (+10 VC)';
      } else if (player === dealer) {
        lastResult = 'Player ' + player + ' vs Dealer ' + dealer + ' — Push (0 VC)';
      } else {
        balanceVC -= bet;
        lastResult = 'Player ' + player + ' vs Dealer ' + dealer + ' — Dealer Wins (-10 VC)';
      }
    } else {
      const symbols = ['7', '★', '◆', '♠', '♣'];
      const r1 = symbols[Math.floor(Math.random() * symbols.length)];
      const r2 = symbols[Math.floor(Math.random() * symbols.length)];
      const r3 = symbols[Math.floor(Math.random() * symbols.length)];
      if (r1 === r2 && r2 === r3) {
        balanceVC += bet * 5;
        lastResult = '[ ' + r1 + ' | ' + r2 + ' | ' + r3 + ' ] — JACKPOT! (+50 VC)';
      } else if (r1 === r2 || r2 === r3 || r1 === r3) {
        balanceVC += bet;
        lastResult = '[ ' + r1 + ' | ' + r2 + ' | ' + r3 + ' ] — Pair! (+10 VC)';
      } else {
        balanceVC -= bet;
        lastResult = '[ ' + r1 + ' | ' + r2 + ' | ' + r3 + ' ] — No match (-10 VC)';
      }
    }

    statusEl.textContent = lastResult;
    balanceEl.textContent = 'Demo Balance: ' + balanceVC + ' VC';
    if (gateway && typeof gateway.emit === 'function') {
      gateway.emit('demo:action', { gameId: 'blackjack-classic', balanceVC, lastResult });
    }
  };

  actionBtn.addEventListener('click', runPrimaryAction);
  wrapper.append(badge, heading, statusEl, balanceEl, actionBtn);
  stage.appendChild(wrapper);

  if (dock) {
    const hint = document.createElement('span');
    hint.textContent = 'Press Space or click button to play (deal)';
    hint.style.cssText = 'font-size:12px;color:#94a3b8;';
    dock.appendChild(hint);
  }

  return {
    onAction(action) {
      if (action === 'deal' || action === 'primary') {
        runPrimaryAction();
      }
    },
    destroy() {
      actionBtn.removeEventListener('click', runPrimaryAction);
      wrapper.remove();
      if (dock) {
        while (dock.firstChild) dock.removeChild(dock.firstChild);
      }
    }
  };
}
