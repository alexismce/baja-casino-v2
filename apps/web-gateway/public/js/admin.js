/* Admin Games Console — CSP-safe client controller (zero inline scripts/unsafe DOM sinks) */

const MIN_RTP_BPS = 7500;
const MAX_RTP_BPS = 9950;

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
const rtpPctInput = document.getElementById('cfg-rtp-pct');
const rtpSlider = document.getElementById('cfg-rtp-slider');
const rtpPreview = document.getElementById('cfg-rtp-preview');
const rtpPermNote = document.getElementById('cfg-rtp-perm-note');
const applyRtpBtn = document.getElementById('btn-apply-rtp');
const defaultRtpBtn = document.getElementById('btn-rtp-default');
const consoleFeedbackEl = document.getElementById('console-feedback');

let games = [];
let selectedId = null;
let statusFilter = 'all';
let adminPermissions = null;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function clampRtpBps(bps) {
  const n = Math.round(Number(bps));
  if (!Number.isFinite(n)) return null;
  return Math.max(MIN_RTP_BPS, Math.min(MAX_RTP_BPS, n));
}

function getSelectedGame() {
  return games.find((item) => item.game_id === selectedId) || null;
}

function setConsoleFeedback(message, isError = false) {
  if (!message) {
    consoleFeedbackEl.hidden = true;
    consoleFeedbackEl.textContent = '';
    consoleFeedbackEl.classList.remove('is-error');
    return;
  }
  consoleFeedbackEl.hidden = false;
  consoleFeedbackEl.textContent = message;
  consoleFeedbackEl.classList.toggle('is-error', Boolean(isError));
}

function syncRtpControls(bpsValue, source = 'programmatic') {
  const rawNum = Number(bpsValue);
  if (!Number.isFinite(rawNum)) {
    rtpPreview.textContent = 'Enter an RTP between 75.00% and 99.50%.';
    return;
  }
  const roundedBps = Math.round(rawNum);
  const clampedBps = clampRtpBps(roundedBps);

  if (source !== 'bps') {
    rtpInput.value = String(clampedBps);
  }
  if (source !== 'pct') {
    rtpPctInput.value = (clampedBps / 100).toFixed(2);
  }
  if (source !== 'slider') {
    rtpSlider.value = String(clampedBps);
  }

  const displayBps = source === 'bps' ? roundedBps : clampedBps;
  const rtpPct = (displayBps / 100).toFixed(2);
  const edgePct = ((10000 - displayBps) / 100).toFixed(2);
  const activeGame = getSelectedGame();
  const defBps = activeGame?.default_rtp_bps ?? activeGame?.rtp_bps ?? displayBps;
  const defPct = (defBps / 100).toFixed(2);
  const isDirty = activeGame && displayBps !== activeGame.rtp_bps;

  let summary = `RTP ${rtpPct}% (${displayBps} bps) · House Edge ${edgePct}% · Default ${defPct}%`;
  if (displayBps < MIN_RTP_BPS || displayBps > MAX_RTP_BPS) {
    summary += ' · Out of allowed range (75.00%–99.50%)';
  } else if (isDirty) {
    summary += ' · Unsaved change';
  }
  rtpPreview.textContent = summary;

  for (const btn of document.querySelectorAll('.rtp-preset-btn[data-rtp-bps]')) {
    const presetVal = Number(btn.dataset.rtpBps);
    btn.classList.toggle('is-active', presetVal === displayBps);
  }
  defaultRtpBtn.classList.toggle('is-active', displayBps === defBps);
}

function applyPermissionLocks() {
  const canRtp = adminPermissions ? Boolean(adminPermissions['games:rtp']) : true;
  rtpInput.disabled = !canRtp;
  rtpPctInput.disabled = !canRtp;
  rtpSlider.disabled = !canRtp;
  applyRtpBtn.disabled = !canRtp;
  defaultRtpBtn.disabled = !canRtp;
  for (const btn of document.querySelectorAll('.rtp-preset-btn')) {
    btn.disabled = !canRtp;
  }
  if (!canRtp) {
    rtpPermNote.hidden = false;
    rtpPermNote.textContent = 'Read-only: your role lacks games:rtp permission.';
  } else {
    rtpPermNote.hidden = true;
    rtpPermNote.textContent = '';
  }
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

function selectGame(gameId, options = {}) {
  const g = games.find((item) => item.game_id === gameId);
  if (!g) return;
  selectedId = g.game_id;
  consoleEl.hidden = false;
  titleEl.textContent = `${g.title || g.game_id} (${g.game_id})`;
  subtitleEl.textContent = g.authoritativeRegistered
    ? 'Server engine registered — RTP, bet limits, and power state apply live to manifests and authoritative rounds.'
    : 'Client-side demo cartridge — power switch, bet limits, maintenance note, and target RTP apply live to manifests.';
  openGameBtn.href = `/lobby?game=${encodeURIComponent(g.game_id)}`;

  document.getElementById('cfg-enabled').value = String(Boolean(g.enabled));
  const demoSelect = document.getElementById('cfg-demo');
  demoSelect.value = String(Boolean(g.demo_only));
  demoSelect.disabled = !g.authoritativeRegistered;

  defaultRtpBtn.dataset.defaultBps = String(g.default_rtp_bps ?? g.rtp_bps);
  defaultRtpBtn.textContent = `Default (${((g.default_rtp_bps ?? g.rtp_bps) / 100).toFixed(2)}%)`;

  syncRtpControls(g.rtp_bps, 'select');
  document.getElementById('cfg-min').value = String(g.min_bet);
  document.getElementById('cfg-max').value = String(g.max_bet);
  document.getElementById('cfg-msg').value = g.maintenance_msg || '';
  simOut.hidden = true;
  if (!options.keepFeedback) {
    setConsoleFeedback('');
  }
  applyPermissionLocks();
  renderTable();

  if (options.focusRtp) {
    consoleEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    rtpPctInput.focus();
    rtpPctInput.select();
  }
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

    const rtpTd = document.createElement('td');
    rtpTd.textContent = `${(g.rtp_bps / 100).toFixed(2)}%`;
    if (g.default_rtp_bps && g.rtp_bps !== g.default_rtp_bps) {
      rtpTd.appendChild(el('span', '(tuned)', 'rtp-custom-tag'));
    }
    tr.appendChild(rtpTd);

    tr.appendChild(el('td', `${(g.house_edge_bps / 100).toFixed(2)}%`));
    tr.appendChild(el('td', `${g.min_bet}–${g.max_bet} VC`));
    tr.appendChild(el('td', g.authoritativeRegistered ? 'Server Engine' : 'Client Demo'));

    const actTd = document.createElement('td');
    const actWrap = el('div', undefined, 'admin-row-actions');

    const tuneBtn = el('button', 'Tune RTP', 'btn-tune');
    tuneBtn.type = 'button';
    tuneBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectGame(g.game_id, { focusRtp: true });
    });

    const toggleBtn = el('button', g.enabled ? 'Disable' : 'Enable', `btn-toggle ${g.enabled ? 'is-on' : 'is-off'}`);
    toggleBtn.type = 'button';
    toggleBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      quickToggleGame(g);
    });

    actWrap.append(tuneBtn, toggleBtn);
    actTd.appendChild(actWrap);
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
  if (b.maintenance_msg !== a.maintenance_msg && a.maintenance_msg) parts.push('note updated');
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

async function loadAll(options = {}) {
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
    adminPermissions = data.permissions && typeof data.permissions === 'object' ? data.permissions : null;
    storageModeEl.textContent = data.storageMode === 'postgres'
      ? 'Storage: PostgreSQL (Persistent)'
      : 'Storage: Live Session Memory';
    statusEl.textContent = `Connected to ${games.length} catalog games. Changes apply immediately to players.`;
    updateKpis();
    renderTable();
    if (selectedId && games.some((g) => g.game_id === selectedId)) {
      selectGame(selectedId, { keepFeedback: Boolean(options.keepFeedback) });
    } else if (!selectedId && games.length > 0) {
      selectGame(games[0].game_id, { keepFeedback: Boolean(options.keepFeedback) });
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

function readValidatedRtpBps() {
  const raw = Math.round(Number(rtpInput.value));
  if (!Number.isSafeInteger(raw) || raw < MIN_RTP_BPS || raw > MAX_RTP_BPS) {
    return null;
  }
  return raw;
}

async function saveConfigPayload(payload, successLabel) {
  if (!selectedId) return;
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = `Save failed: ${data.error || res.status}`;
    statusEl.textContent = msg;
    setConsoleFeedback(msg, true);
    return;
  }
  statusEl.textContent = successLabel;
  setConsoleFeedback(successLabel, false);
  await loadAll({ keepFeedback: true });
}

document.getElementById('btn-refresh').addEventListener('click', () => loadAll());
searchInput.addEventListener('input', renderTable);

rtpInput.addEventListener('input', () => {
  syncRtpControls(rtpInput.value, 'bps');
});

rtpPctInput.addEventListener('input', () => {
  const pct = Number(rtpPctInput.value);
  if (Number.isFinite(pct)) {
    syncRtpControls(Math.round(pct * 100), 'pct');
  }
});

rtpPctInput.addEventListener('blur', () => {
  const pct = Number(rtpPctInput.value);
  const clamped = clampRtpBps(Number.isFinite(pct) ? Math.round(pct * 100) : MIN_RTP_BPS);
  if (clamped !== null) syncRtpControls(clamped, 'blur');
});

rtpSlider.addEventListener('input', () => {
  syncRtpControls(rtpSlider.value, 'slider');
});

for (const btn of document.querySelectorAll('.rtp-preset-btn[data-rtp-bps]')) {
  btn.addEventListener('click', () => {
    syncRtpControls(Number(btn.dataset.rtpBps), 'preset');
  });
}

defaultRtpBtn.addEventListener('click', () => {
  const def = Number(defaultRtpBtn.dataset.defaultBps);
  if (Number.isFinite(def)) {
    syncRtpControls(def, 'preset');
  }
});

applyRtpBtn.addEventListener('click', async () => {
  if (!selectedId) return;
  const rtpBps = readValidatedRtpBps();
  if (rtpBps === null) {
    setConsoleFeedback('RTP must be between 75.00% (7500 bps) and 99.50% (9950 bps).', true);
    return;
  }
  await saveConfigPayload(
    { rtp_bps: rtpBps },
    `Live RTP set to ${(rtpBps / 100).toFixed(2)}% (${rtpBps} bps) for ${selectedId}.`
  );
});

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
  const rtpBps = readValidatedRtpBps();
  if (rtpBps === null) {
    setConsoleFeedback('RTP must be between 75.00% (7500 bps) and 99.50% (9950 bps).', true);
    return;
  }
  const canRtp = adminPermissions ? Boolean(adminPermissions['games:rtp']) : true;
  const payload = {
    enabled: document.getElementById('cfg-enabled').value === 'true',
    demo_only: document.getElementById('cfg-demo').value === 'true',
    min_bet: Number(document.getElementById('cfg-min').value),
    max_bet: Number(document.getElementById('cfg-max').value),
    maintenance_msg: document.getElementById('cfg-msg').value.trim() || null
  };
  if (canRtp) {
    payload.rtp_bps = rtpBps;
  }
  await saveConfigPayload(
    payload,
    `Saved live configuration for ${selectedId} (RTP ${(rtpBps / 100).toFixed(2)}%).`
  );
});

document.getElementById('btn-reset').addEventListener('click', async () => {
  if (!selectedId) return;
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}/reset`, {
    method: 'POST',
    credentials: 'include'
  });
  const data = await res.json().catch(() => ({}));
  const msg = res.ok
    ? `Reset ${selectedId} to catalog defaults.`
    : `Reset failed: ${data.error || res.status}`;
  statusEl.textContent = msg;
  setConsoleFeedback(msg, !res.ok);
  if (res.ok) await loadAll({ keepFeedback: true });
});

document.getElementById('btn-sim').addEventListener('click', async () => {
  if (!selectedId) return;
  const rtpBps = readValidatedRtpBps();
  if (rtpBps === null) {
    setConsoleFeedback('Enter a valid RTP (75.00%–99.50%) before simulating.', true);
    return;
  }
  const res = await fetch(`/api/admin/games/${encodeURIComponent(selectedId)}/simulate`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rounds: 10000, rtp_bps: rtpBps })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = `Simulation failed: ${data.error || res.status}`;
    statusEl.textContent = msg;
    setConsoleFeedback(msg, true);
    return;
  }
  renderSimulation(data);
});

loadAll();
