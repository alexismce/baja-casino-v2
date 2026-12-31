export function mount(container) {
  const root = document.createElement('div');
  root.className = 'game-root';

  const heading = document.createElement('h2');
  heading.textContent = 'Jacks or Better';

  const note = document.createElement('p');
  note.textContent = 'Demo mode ready.';

  root.append(heading, note);
  container.replaceChildren(root);
}
