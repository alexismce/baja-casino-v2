/* Admin Games Console — CSP-safe client controller (zero inline scripts/unsafe DOM sinks) */

const statusEl = document.getElementById('admin-status');
const kpisEl = document.getElementById('admin-kpis');
const accessBannerEl = document.getElementById('admin-access-banner');
const accessTitleEl = document.getElementById('access-title');
const accessCopyEl = document.getElementById('access-copy');
const gamesSectionEl = document.getElementById('games-section');
const auditSectionEl = document.getElementById('audit-section');
const tbody = document.getElementById('games-tbody');
const auditTbody = document.getElementById('audit-tbody');
const consoleEl = document.getElementById('game-console');
const titleEl = document.getElementById('console-title');
const subtitleEl = document.getElementById('console-subtitle');
const openGameBtn = document.getElementById('btn-open-game');
const simOut = document.getElementById('sim-output');
const searchInput = document.getElementById('admin-search');
const storageModeEl = document.getElementById('storage-mode');
const rtpInput = document.getElementById('cfg-rtp');
const rtpPreview = document.getElementById('cfg-rtp-preview');

let games = [];
let selectedId = null;
let statusFilter = 'all';

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function updateRtpPreview() {
  const val = Number(rtpInput.value);
  if (!Number.isFinite(val)) {
    rtpPreview.textContent = '';
    return;
  }
  const rtpPct = (val / 100).toFixed(2);
  const edgePct = ((10000 - val) / 100).toFixed(2);
  rtpPreview.textContent = `RTP ${rtpPct}% · House Edge ${edgePct}%`;
}

function updateKpis() {
  const total = games.length;
  const on = games.filter((g) => g.enabled).length;
  const off = total - on;
  const engine = games.filter((g) => g.authoritativeRegistered).length;
  document.getElementById('kpi-total').textContent = String(total);
  document.getElementById('kpi-on').textContent = String(on);
  document.getElementById('kpi-off').textContent = String(off);
  document.getElementById('kpi-engine').textContent = String(engine);
}

function selectGame(gameId) {
  const g = games.find((item) => item.game_id === gameId);
  if (!g) return;
  selectedId = g.game_id;
  consoleEl.hidden = false;
  titleEl.textContent = `${g.title || g.game_id} (${g.game_id})`;
  subtitleEl.textContent = g.authoritativeRegistered
    ? 'Server engine registered — changes apply live to manifests, bet validation, and round execution.'
    : 'Client-side demo cartridge — power switch, bet limits, maintenance note, and target RTP apply live.';
  openGameBtn.href = `/lobby?game=${encodeURIComponent(g.game_id)}`;

  document.getElementById('cfg-enabled').value = String(Boolean(g.enabled));
  const demoSelect = document.getElementById('cfg-demo');
  demoSelect.value = String(Boolean(g.demo_only));
  demoSelect.disabled = !g.authoritativeRegistered;

  rtpInput.value = String(g.rtp_bps);
  updateRtpPreview();
  document.getElementById('cfg-min').value = String(g.min_bet);
  document.getElementById('cfg-max').value = String(g.max_bet);
  document.getElementById('cfg-msg').value = g.maintenance_msg || '';
  simOut.hidden = true;
  renderTable();
}

function getFilteredGames() {
  const q = (searchInput.value || '').trim().toLowerCase();
  return games.filter((g) => {
    if (statusFilter === 'on' && !g.enabled) return false;
    if (statusFilter === 'off' && g.enabled) return false;
    if (statusFilter === 'engine' && !g.authoritativeRegistered) return false;
    if (!q) return true;
    const hay = `${g.game_id} ${g.title || ''} ${g.category || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

async function quickToggleGame(game) {
  const nextEnabled = !game.enabled;
  const res = await fetch(`/api/admin/games/${encodeURIComponent(game.game_id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      enabled: nextEnabled,
      maintenance_msg: nextEnabled ? null : (game.maintenance_msg || 'Temporarily offline for maintenance.')
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    statusEl.textContent = `Toggle failed for ${game.title}: ${data.error || res.status}`;
    return;
  }
  statusEl.textContent = `${game.title} is now ${nextEnabled ? 'ONLINE' : 'OFFLINE (Maintenance)'} across the lobby.`;
  await loadAll();
}

function renderTable() {
  const filtered = getFilteredGames();
  tbody.replaceChildren();
  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = el('td', 'No games match this filter.');
    td.colSpan = 9;
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  for (const g of filtered) {
    const tr = document.createElement('tr');
    if (g.game_id === selectedId) tr.classList.add('is-selected');
    tr.addEventListener('click', () => selectGame(g.game_id));

    const nameTd = document.createElement('td');
    const wrap = el('div', undefined, 'admin-game-cell');
    wrap.append(el('span', g.title || g.game_id, 'admin-game-title'), el('span', g.game_id, 'admin-game-id'));
    nameTd.appendChild(wrap);
    tr.appendChild(nameTd);

    tr.appendChild(el('td', String(g.category || 'slots').toUpperCase()));

    const powerTd = el('td', g.enabled ? 'Online' : 'Offline', `admin-status-label ${g.enabled ? 'is-on' : 'is-off'}`);
    tr.appendChild(powerTd);

    tr.appendChild(el('td', g.demo_only ? 'demoOnly' : 'authoritative'));
    tr.appendChild(el('td', `${(g.rtp_bps / 100).toFixed(2)}%`));
    tr.appendChild(el('td', `${(g.house_edge_bps / 100).toFixed(2)}%`));
    tr.appendChild(el('td', `${g.min_bet}–${g.max_bet} VC`));
    tr.appendChild(el('td', g.authoritativeRegistered ? 'Server Engine' : 'Client Demo'));

    const actTd = document.createElement('td');
    const toggleBtn = el('button', g.enabled ? 'Disable' : 'Enable', `btn-toggle ${g.enabled ? 'is-on' : 'is-off'}`);
    toggleBtn.type = 'button';
    toggleBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      quickToggleGame(g);
    });
    actTd.appendChild(toggleBtn);
    tr.appendChild(actTd);

    tbody.appendChild(tr);
  }
}

function summarizeChange(entry) {
  const b = entry.before_json || {};
  const a = entry.after_json || {};
  const parts = [];
  if (b.enabled !== a.enabled) parts.push(`power ${a.enabled ? 'ON' : 'OFF'}`);
  if (b.demo_only !== a.demo_only) parts.push(`mode ${a.demo_only ? 'demoOnly' : 'authoritative'}`);
  if (b.rtp_bps !== a.rtp_bps) parts.push(`RTP ${(b.rtp_bps / 100).toFixed(2)}% → ${(a.rtp_bps / 100).toFixed(2)}%`);
  if (b.min_bet !== a.min_bet || b.max_bet !== a.max_bet) parts.push(`bets ${a.min_bet}–${a.max_bet} VC`);
  if (b.maintenance_msg !== a.maintenance_msg && a.maintenance_msg) parts.push(`note updated`);
  return parts.length ? parts.join(' · ') : 'Saved config';
}

function renderAudit(entries) {
  auditTbody.replaceChildren();
  if (!entries.length) {
    const tr = document.createElement('tr');
    const td = el('td', 'No configuration changes recorded yet.');
    td.colSpan = 4;
    tr.appendChild(td);
    auditTbody.appendChild(tr);
    return;
  }
  for (const entry of entries) {
    const tr = document.createElement('tr');
    const ts = entry.created_at ? new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
    tr.append(
      el('td', ts),
      el('td', entry.game_id),
      el('td', entry.changed_by || 'admin'),
      el('td', summarizeChange(entry))
    );
    auditTbody.appendChild(tr);
  }
}

function showAccessError(status) {
  kpisEl.hidden = true;
  gamesSectionEl.hidden = true;
  consoleEl.hidden = true;
  auditSectionEl.hidden = true;
  accessBannerEl.hidden = false;
  if (status === 401) {
    accessTitleEl.textContent = 'Sign In Required';
    accessCopyEl.textContent = 'Sign in with an administrator account to manage live game settings.';
    statusEl.textContent = 'Authentication required (401).';
  } else {
    accessTitleEl.textContent = 'Administrator Access Required';
    accessCopyEl.textContent = 'Your signed-in account does not have admin permissions. Add your email to ADMIN_EMAILS or assign an admin role to manage games.';
    statusEl.textContent = 'Restricted to authorized administrators (403).';
  }
}

async function loadAudit() {
  try {
    const res = await fetch('/api/admin/games/audit?limit=20', { credentials: 'include' });
    if (!res.ok) return;
    const data = await res.json();
    auditSectionEl.hidden = false;
    renderAudit(Array.isArray(data.entries) ? data.entries : []);
  } catch {
    // Non-fatal
  }
}

async function loadAll() {
  try {
    const res = await fetch('/api/admin/games', { credentials: 'include', cache: 'no-store' });
    if (res.status === 401 || res.status === 403) {
      showAccessError(res.status);
      return;
    }
    if (!res.ok) {
      statusEl.textContent = `Admin API returned ${res.status}.`;
      return;
    }
    const data = await res.json();
    accessBannerEl.hidden = true;
    kpisEl.hidden = false;
    gamesSectionEl.hidden = false;
    games = Array.isArray(data.games) ? data.games : [];
    storageModeEl.textContent = data.storageMode === 'postgres'
      ? 'Storage: PostgreSQL (Persistent)'
      : 'Storage: Live Session Memory';
    statusEl.textContent = `Connected to ${games.length} catalog games. Changes apply immediately to players.`;
    updateKpis();
    renderTable();
    if (selectedId && games.some((g) => g.game_id === selectedId)) {
      selectGame(selectedId);
    } else if (!selectedId && games.length > 0) {
      selectGame(games[0].game_id);
    }
    await loadAudit();
  } catch {
    statusEl.textContent = 'Unable to reach /api/admin/games.';
  }
}

function renderSimulation(data) {
  simOut.replaceChildren();
  const grid = el('div', undefined, 'sim-grid');
  const addBox = (label, val) => {
    const box = el('div', undefined, 'sim-box');
    box.append(el('span', label), el('strong', val));
    grid.appendChild(box);
  };
  addBox('Observed RTP', `${data.observedRtpPct}%`);
  addBox('Target RTP', `${(Number(data.targetRtpBps) / 100).toFixed(2)}%`);
  addBox('Win Rate', `${data.winRatePct}%`);
  addBox('Wagered', Number(data.wagered).toLocaleString());
  addBox('Returned', Number(data.returned).toLocaleString());

  const modeLbl = data.mode === 'engine-csprng' ? 'Server Engine CSPRNG' : 'Client Demo RTP Model';
  const note = el('p', `${modeLbl} (${Number(data.rounds).toLocaleString()} rounds) — ${data.note}`, 'sim-note');
  simOut.append(grid, note);
  simOut.hidden = false;
}

document.getElementById('btn-refresh').addEventListener('click', loadAll);
searchInput.addEventListener('input', renderTable);
rtpInput.addEventListener('input', updateRtpPreview);

for (const chip of document.querySelectorAll('.admin-chip')) {
  chip.addEventListener('click', () => {
    statusFilter = chip.dataset.status || 'all';
    for (const c of document.querySelectorAll('.admin-chip')) {
      c.classList.toggle('is-active', c === chip);
    }
    renderTable();
  });
}

document.getElementById('btn-save').addEventListener('click', async () => {
  if (!selectedId) return;
  const payload = {
    enabled: document.getElementById('cfg-enabled').value === 'true',
    demo_only: document.getElementById('cfg-demo').value === 'true',
    rtp_bps: Number(document.getElementById('cfg-rtp').value),
    min_bet: Number(document.getElementById('cfg-min').value),
    max_bet: Number(document.getElementById('cfg-max').value),
    maintenance_msg: document.getElementById('cfg-msg').value.trim() || null
  };
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  statusEl.textContent = res.ok
    ? `Saved live configuration for ${selectedId}.`
    : `Save failed: ${data.error || res.status}`;
  if (res.ok) await loadAll();
});

document.getElementById('btn-reset').addEventListener('click', async () => {
  if (!selectedId) return;
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}/reset`, {
    method: 'POST',
    credentials: 'include'
  });
  const data = await res.json().catch(() => ({}));
  statusEl.textContent = res.ok
    ? `Reset ${selectedId} to catalog defaults.`
    : `Reset failed: ${data.error || res.status}`;
  if (res.ok) await loadAll();
});

document.getElementById('btn-sim').addEventListener('click', async () => {
  if (!selectedId) return;
  const rtp_bps = Number(document.getElementById('cfg-rtp').value);
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}/simulate`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rounds: 10000, rtp_bps })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    statusEl.textContent = `Simulation failed: ${data.error || res.status}`;
    return;
  }
  renderSimulation(data);
});

loadAll();
