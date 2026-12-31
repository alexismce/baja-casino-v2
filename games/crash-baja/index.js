export function mount(container) {
  const root = document.createElement('div');
  root.className = 'game-root';

  const heading = document.createElement('h2');
  heading.textContent = 'Crash Multiplier';

  const note = document.createElement('p');
  note.textContent = 'Demo mode ready.';

  root.append(heading, note);
  container.replaceChildren(root);
}
