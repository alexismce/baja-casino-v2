// Lounge Vault 777 — Classic 3-Reel VC Demo Cartridge
// Safe DOM only, demoOnly=true, VC-only.

const SYMBOLS = ['7', '★', '◆', '♠', '♣'];

export function mount({ stage, dock, manifest, gateway }) {
  if (!stage) {
    throw new Error('Missing stage container for vault-777');
  }

  let balanceVC = 1000;
  let lastResult = 'Ready to play (Demo VC)';

  const wrapper = document.createElement('div');
  wrapper.className = 'demo-cartridge-wrap';
  wrapper.dataset.gameId = manifest?.id || 'vault-777';

  const heading = document.createElement('h2');
  heading.className = 'demo-cartridge-title';
  heading.textContent = manifest?.title || 'Lounge Vault 777';

  const badge = document.createElement('div');
  badge.className = 'demo-cartridge-badge';
  badge.textContent = 'VIRTUAL CREDITS ONLY · DEMO SLOT';

  const statusEl = document.createElement('div');
  statusEl.className = 'demo-cartridge-status';
  statusEl.textContent = lastResult;

  const balanceEl = document.createElement('div');
  balanceEl.className = 'muted-note';
  balanceEl.textContent = `Demo Balance: ${balanceVC.toLocaleString()} VC`;

  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.className = 'demo-cartridge-btn';
  actionBtn.textContent = 'Spin Demo (10 VC)';

  const runSpin = (payload = {}) => {
    const bet = Number.isInteger(payload?.bet) && payload.bet > 0 ? payload.bet : 10;
    if (balanceVC < bet) {
      balanceVC = 1000;
    }
    const r1 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
    const r2 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
    const r3 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];

    if (r1 === r2 && r2 === r3) {
      const win = bet * 5;
      balanceVC += win;
      lastResult = `[ ${r1} | ${r2} | ${r3} ] — JACKPOT! (+${win} VC)`;
    } else if (r1 === r2 || r2 === r3 || r1 === r3) {
      balanceVC += bet;
      lastResult = `[ ${r1} | ${r2} | ${r3} ] — Pair! (+${bet} VC)`;
    } else {
      balanceVC -= bet;
      lastResult = `[ ${r1} | ${r2} | ${r3} ] — No match (-${bet} VC)`;
    }

    actionBtn.textContent = `Spin Demo (${bet} VC)`;
    statusEl.textContent = lastResult;
    balanceEl.textContent = `Demo Balance: ${balanceVC.toLocaleString()} VC`;
    gateway?.emitUI?.('demo:action', { gameId: 'vault-777', balanceVC, lastResult });
  };

  const onClick = () => runSpin();
  actionBtn.addEventListener('click', onClick);
  wrapper.append(heading, badge, statusEl, balanceEl, actionBtn);
  stage.appendChild(wrapper);

  let hintEl = null;
  if (dock) {
    hintEl = document.createElement('span');
    hintEl.className = 'muted-note';
    hintEl.textContent = 'Press Space or click Spin to play (demo)';
    dock.appendChild(hintEl);
  }

  return {
    onAction(action, payload) {
      if (action === 'spin' || action === 'primary' || action === 'primaryAction') {
        runSpin(payload?.payload || payload);
      }
    },
    destroy() {
      actionBtn.removeEventListener('click', onClick);
      wrapper.remove();
      hintEl?.remove();
    },
  };
}
