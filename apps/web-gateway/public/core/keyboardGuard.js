export function installSpaceKeyGuard(getHost = () => window.GameHost) {
  const onKeyDown = (e) => {
    const target = e.target;

    if (
      target instanceof HTMLElement &&
      (
        target.matches('input, textarea, select, button') ||
        target.isContentEditable
      )
    ) {
      return;
    }

    if (e.repeat) return;

    const helpModal = document.getElementById('help-modal');
    if (helpModal?.classList.contains('is-open')) {
      return;
    }

    const hostView = document.getElementById('host-view');
    const stageOverlay = document.getElementById('game-stage-overlay');
    const isHostActive =
      Boolean(hostView?.classList.contains('is-active')) ||
      Boolean(stageOverlay && !stageOverlay.classList.contains('hidden'));
    if (e.code === 'Space' && isHostActive) {
      e.preventDefault();
      getHost()?.primarySpace?.();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
