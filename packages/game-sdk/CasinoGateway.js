export class CasinoGateway {
  constructor({ wallet, bus, audio, session }) {
    this.wallet = wallet; this.bus = bus; this.audio = audio; this.session = session;
  }
  getBalance() { return this.wallet.getBalance(); }
  getSession() { return this.session; }
  emitUI(event, payload) { this.bus.emit(event, payload); }
  playSfx(name) { if (typeof this.audio?.[name] === 'function') this.audio[name](); }
  async placeAction(request) {
    this.bus.emit('dock:action', { gameId: request.gameId, action: request.action, idempotencyKey: request.idempotencyKey });
    const res = await fetch('/api/game/action', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(8000)
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(result.error || 'ACTION_FAILED');
      err.definitive = [400, 401, 403, 404, 415, 422].includes(res.status);
      throw err;
    }
    this.wallet.sync({
      newBalance: result.currentBalance ?? result.newBalance,
      roundId: result.roundId,
      deltaVC: result.replayed ? 0 : result.deltaVC
    });
    this.bus.emit('engine:state', { gameId: request.gameId, roundId: result.roundId, state: result.state });
    return result;
  }
}
