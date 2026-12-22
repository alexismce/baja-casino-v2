export class WalletStore {
  #balance = 0;

  constructor(bus) {
    this.bus = bus;
  }

  getBalance() {
    return this.#balance;
  }

  sync({ newBalance, roundId = null, deltaVC = 0 }) {
    if (!Number.isSafeInteger(newBalance) || newBalance < 0) {
      throw new Error('Invalid wallet balance');
    }

    this.#balance = newBalance;

    const el = document.getElementById('vc-balance');
    if (el) {
      el.textContent = newBalance.toLocaleString('en-US');
    }

    this.bus?.emit('wallet:sync', {
      balance: newBalance,
      deltaVC,
      roundId
    });
  }
}
