window.addEventListener('keydown', (e) => {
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
  if (e.code === 'Space' && hostView?.classList.contains('is-active')) {
    e.preventDefault();
    window.GameHost?.primarySpace?.();
  }
});