export function appendSafeMessage(container, author, message) {
  if (!container) return;

  const row = document.createElement('div');
  row.className = 'chat-msg';

  const name = document.createElement('strong');
  name.style.color = '#ebd084';
  name.textContent = `${String(author)}: `;

  const content = document.createTextNode(String(message));

  row.append(name, content);
  container.appendChild(row);
  container.scrollTop = container.scrollHeight;
}

export function appendSafeBusEntry(container, eventName, payload = {}) {
  if (!container) return;

  const row = document.createElement('div');
  row.className = 'bus-entry';

  const title = document.createElement('strong');
  title.style.color = '#ebd084';
  title.textContent = String(eventName);

  const time = document.createElement('span');
  time.textContent = ` ${new Date().toLocaleTimeString()}`;

  const details = document.createElement('div');
  let serialized;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    serialized = String(payload);
  }
  details.textContent = serialized;

  row.append(title, time, details);
  container.prepend(row);

  while (container.children.length > 50) {
    container.lastChild.remove();
  }
}
