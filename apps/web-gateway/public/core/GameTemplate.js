export class GameTemplate {
  constructor(manifest) {
    this.manifest = manifest;
    this.container = null;
    this.ctx = null;
    this._cleanups = [];
    this._mounted = false;
  }

  addCleanup(fn) {
    if (typeof fn === 'function') {
      this._cleanups.push(fn);
    }
  }

  async mount(container, ctx = {}) {
    this.container = container;
    this.ctx = ctx;
    this._mounted = true;
    if (container && typeof container.replaceChildren === 'function') {
      container.replaceChildren();
    } else if (container) {
      container.textContent = '';
    }
    await this.onMount(container, ctx);
  }

  async onMount(_container, _ctx) {}

  onEvent(_name, _payload) {}

  async unmount() {
    if (!this._mounted && this._cleanups.length === 0) return;
    this._mounted = false;
    try {
      await this.onUnmount();
    } finally {
      while (this._cleanups.length > 0) {
        const fn = this._cleanups.pop();
        try {
          fn();
        } catch {
          // Keep teardown resilient
        }
      }
      if (this.container && typeof this.container.replaceChildren === 'function') {
        this.container.replaceChildren();
      } else if (this.container) {
        this.container.textContent = '';
      }
      this.container = null;
      this.ctx = null;
    }
  }

  async onUnmount() {}
}
