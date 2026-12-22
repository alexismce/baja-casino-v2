export class EventBus {
  #subs = new Map();

  on(event, fn) {
    if (!this.#subs.has(event)) this.#subs.set(event, new Set());
    this.#subs.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    this.#subs.get(event)?.delete(fn);
  }

  emit(event, payload = {}) {
    for (const fn of this.#subs.get(event) || []) {
      try { fn(payload); } catch (e) { console.error('EventBus error', event, e); }
    }
  }
}