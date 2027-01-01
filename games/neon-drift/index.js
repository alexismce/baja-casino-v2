/* Phantom Duchess — Original Victorian Masquerade Match-3 Quest
 * 100% original artwork, lore, SVG relic emblems, and Web Audio chimes.
 * Strictly CSP-safe & zero unsafe DOM sinks (createElement/createElementNS only).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOARD_SIZE = 7;
const STORAGE_KEY = 'baja:phantom-duchess:v1';

const RELICS = [
  { id: 'rose', label: 'Crimson Rose', color: '#f43f5e', stroke: '#881337', accent: '#fda4af' },
  { id: 'watch', label: 'Pocket Watch', color: '#eab308', stroke: '#713f12', accent: '#fef08a' },
  { id: 'mask', label: 'Silver Mask', color: '#e2e8f0', stroke: '#334155', accent: '#ffffff' },
  { id: 'key', label: 'Skeleton Key', color: '#2dd4bf', stroke: '#115e59', accent: '#99f6e4' },
  { id: 'lantern', label: 'Amber Lantern', color: '#fb923c', stroke: '#7c2d12', accent: '#fed7aa' },
  { id: 'crown', label: 'Amethyst Tiara', color: '#c084fc', stroke: '#581c87', accent: '#f3e8ff' }
];

const LEVELS = [
  {
    id: 0,
    slug: 'foyer',
    name: 'Candlelit Foyer',
    subtitle: 'Chamber I',
    chamber: 'foyer',
    thumb: '/assets/phantom-duchess/foyer.jpg',
    relicCount: 5,
    moves: 22,
    targetScore: 1200,
    starThresholds: [1200, 2100, 3200],
    midnightChime: false,
    intro: 'Break the wax seals in my foyer, guest. Match four for a spectral beam.',
    description: '18 Wax Seals · 1,200 pts',
    waxCoords: [
      [1, 1], [1, 2], [1, 4], [1, 5],
      [2, 2], [2, 3], [2, 4],
      [3, 1], [3, 2], [3, 4], [3, 5],
      [4, 2], [4, 3], [4, 4],
      [5, 1], [5, 2], [5, 4], [5, 5]
    ],
    mirrorCoords: [],
    gearCoords: [],
    goals: [
      { type: 'wax', label: 'Wax Seals', target: 18, color: '#e11d48' },
      { type: 'score', label: 'Score', target: 1200, color: '#d8b36a' }
    ]
  },
  {
    id: 1,
    slug: 'ballroom',
    name: 'Masquerade Ballroom',
    subtitle: 'Chamber II',
    chamber: 'ballroom',
    thumb: '/assets/phantom-duchess/ballroom.jpg',
    relicCount: 6,
    moves: 25,
    targetScore: 2600,
    starThresholds: [2600, 3900, 5400],
    midnightChime: false,
    intro: 'The ballroom remembers every waltz. Crack the gilded mirrors twice and gather the keys.',
    description: '12 Mirrors · 12 Keys · 2,600 pts',
    waxCoords: [],
    mirrorCoords: [
      [1, 2], [1, 4],
      [2, 1], [2, 3], [2, 5],
      [3, 2], [3, 4],
      [4, 1], [4, 3], [4, 5],
      [5, 2], [5, 4]
    ],
    gearCoords: [],
    goals: [
      { type: 'mirror', label: 'Gilded Mirrors', target: 12, color: '#e2e8f0' },
      { type: 'key', label: 'Silver Keys', target: 12, color: '#2dd4bf' },
      { type: 'score', label: 'Score', target: 2600, color: '#d8b36a' }
    ]
  },
  {
    id: 2,
    slug: 'vault',
    name: 'Clocktower Vault',
    subtitle: 'Chamber III',
    chamber: 'vault',
    thumb: '/assets/phantom-duchess/vault.jpg',
    relicCount: 6,
    moves: 28,
    targetScore: 4000,
    starThresholds: [4000, 5800, 7800],
    midnightChime: true,
    intro: 'Every fifth move, midnight chimes. Watch for my 2× blessings—and the frost.',
    description: '4 Gear Locks · 12 Seals · Midnight Chime',
    waxCoords: [
      [1, 3], [2, 2], [2, 3], [2, 4],
      [3, 1], [3, 2], [3, 4], [3, 5],
      [4, 2], [4, 3], [4, 4], [5, 3]
    ],
    mirrorCoords: [],
    gearCoords: [
      [1, 1], [1, 5], [5, 1], [5, 5]
    ],
    goals: [
      { type: 'gear', label: 'Gear Locks', target: 4, color: '#f59e0b' },
      { type: 'wax', label: 'Wax Seals', target: 12, color: '#e11d48' },
      { type: 'score', label: 'Score', target: 4000, color: '#d8b36a' }
    ]
  },
  {
    id: 3,
    slug: 'encore',
    name: 'Spectral Waltz',
    subtitle: 'Endless Encore',
    chamber: 'ballroom',
    thumb: '/assets/phantom-duchess/hero.jpg',
    relicCount: 6,
    moves: 30,
    targetScore: 5000,
    starThresholds: [3000, 6000, 10000],
    midnightChime: true,
    endless: true,
    intro: 'No locks hold you now. Every 2,000 points awards +3 bonus moves.',
    description: 'Endless score chase · +3 Moves milestones',
    waxCoords: [],
    mirrorCoords: [],
    gearCoords: [],
    goals: [
      { type: 'score', label: 'Best Waltz', target: 5000, color: '#d8b36a' }
    ]
  }
];

function svgEl(tag, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(el);
  return el;
}

function createRelicSvg(kind, special = null) {
  const svg = svgEl('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });

  if (special === 'wild') {
    svgEl('circle', { cx: 32, cy: 32, r: 27, fill: '#221332', stroke: '#f3d796', 'stroke-width': 2.5 }, svg);
    svgEl('circle', { cx: 32, cy: 32, r: 20, fill: 'none', stroke: '#5eead4', 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, svg);
    for (let i = 0; i < 6; i++) {
      const ang = (i * 60 * Math.PI) / 180;
      const cx = 32 + Math.cos(ang) * 11;
      const cy = 32 + Math.sin(ang) * 11;
      const colors = ['#f43f5e', '#eab308', '#e2e8f0', '#2dd4bf', '#fb923c', '#c084fc'];
      svgEl('circle', { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 8, fill: colors[i], opacity: 0.92 }, svg);
    }
    svgEl('circle', { cx: 32, cy: 32, r: 7, fill: '#fff7d6', stroke: '#d8b36a', 'stroke-width': 1.5 }, svg);
    return svg;
  }

  switch (kind) {
    case 0: { // Crimson Velvet Rose
      svgEl('path', {
        d: 'M32 54 C20 50 11 40 12 28 C13 18 21 12 32 14 C43 12 51 18 52 28 C53 40 44 50 32 54 Z',
        fill: '#be123c', stroke: '#fecdd3', 'stroke-width': 1.8
      }, svg);
      svgEl('path', {
        d: 'M32 16 C23 16 17 22 18 30 C19 37 25 42 32 42 C39 42 45 37 46 30 C47 22 41 16 32 16 Z',
        fill: '#f43f5e'
      }, svg);
      svgEl('path', {
        d: 'M32 21 C27 21 24 25 25 30 C26 34 29 36 33 35 C37 34 39 30 37 26 C36 24 33 23 31 25 C29 27 30 30 33 30',
        fill: 'none', stroke: '#ffe4e6', 'stroke-width': 2.6, 'stroke-linecap': 'round'
      }, svg);
      svgEl('path', { d: 'M24 49 L18 56 L28 53 Z', fill: '#15803d', stroke: '#86efac', 'stroke-width': 1 }, svg);
      svgEl('path', { d: 'M40 49 L46 56 L36 53 Z', fill: '#15803d', stroke: '#86efac', 'stroke-width': 1 }, svg);
      break;
    }
    case 1: { // Antique Pocket Watch
      svgEl('rect', { x: 27, y: 7, width: 10, height: 6, rx: 2, fill: '#facc15', stroke: '#713f12', 'stroke-width': 1.8 }, svg);
      svgEl('circle', { cx: 32, cy: 10, r: 6.5, fill: 'none', stroke: '#fef08a', 'stroke-width': 2.2 }, svg);
      svgEl('circle', { cx: 32, cy: 35, r: 21, fill: '#ca8a04', stroke: '#fef08a', 'stroke-width': 2.4 }, svg);
      svgEl('circle', { cx: 32, cy: 35, r: 16, fill: '#fffbeb', stroke: '#854d0e', 'stroke-width': 1.6 }, svg);
      svgEl('line', { x1: 32, y1: 35, x2: 32, y2: 24, stroke: '#1e1b24', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, svg);
      svgEl('line', { x1: 32, y1: 35, x2: 41, y2: 39, stroke: '#991b1b', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, svg);
      svgEl('circle', { cx: 32, cy: 35, r: 2.8, fill: '#1e1b24' }, svg);
      svgEl('circle', { cx: 32, cy: 21, r: 1.4, fill: '#713f12' }, svg);
      svgEl('circle', { cx: 46, cy: 35, r: 1.4, fill: '#713f12' }, svg);
      svgEl('circle', { cx: 32, cy: 49, r: 1.4, fill: '#713f12' }, svg);
      svgEl('circle', { cx: 18, cy: 35, r: 1.4, fill: '#713f12' }, svg);
      break;
    }
    case 2: { // Porcelain Masquerade Mask
      svgEl('path', {
        d: 'M8 26 Q18 14 32 22 Q46 14 56 26 Q57 42 44 45 Q36 46 32 39 Q28 46 20 45 Q7 42 8 26 Z',
        fill: '#f1f5f9', stroke: '#475569', 'stroke-width': 2
      }, svg);
      svgEl('path', {
        d: 'M14 29 Q21 24 27 30 Q21 36 14 31 Z',
        fill: '#0f172a', stroke: '#94a3b8', 'stroke-width': 1.2
      }, svg);
      svgEl('path', {
        d: 'M50 29 Q43 24 37 30 Q43 36 50 31 Z',
        fill: '#0f172a', stroke: '#94a3b8', 'stroke-width': 1.2
      }, svg);
      svgEl('path', { d: 'M32 14 L36 22 L32 28 L28 22 Z', fill: '#38bdf8', stroke: '#f8fafc', 'stroke-width': 1.2 }, svg);
      svgEl('path', { d: 'M11 24 Q20 19 26 24', fill: 'none', stroke: '#d8b36a', 'stroke-width': 1.8 }, svg);
      svgEl('path', { d: 'M53 24 Q44 19 38 24', fill: 'none', stroke: '#d8b36a', 'stroke-width': 1.8 }, svg);
      break;
    }
    case 3: { // Spectral Skeleton Key
      svgEl('circle', { cx: 21, cy: 23, r: 12, fill: '#14b8a6', stroke: '#ccfbf1', 'stroke-width': 2.2 }, svg);
      svgEl('circle', { cx: 21, cy: 23, r: 5.5, fill: '#0f172a', stroke: '#5eead4', 'stroke-width': 1.6 }, svg);
      svgEl('path', { d: 'M30 31 L53 54', stroke: '#2dd4bf', 'stroke-width': 7, 'stroke-linecap': 'round' }, svg);
      svgEl('path', { d: 'M30 31 L53 54', stroke: '#ccfbf1', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, svg);
      svgEl('path', { d: 'M46 47 L53 40 M41 42 L46 37', stroke: '#99f6e4', 'stroke-width': 4, 'stroke-linecap': 'round' }, svg);
      break;
    }
    case 4: { // Amber Manor Lantern
      svgEl('path', { d: 'M24 14 Q32 5 40 14', fill: 'none', stroke: '#fed7aa', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, svg);
      svgEl('polygon', { points: '19,18 45,18 41,12 23,12', fill: '#9a3412', stroke: '#fdba74', 'stroke-width': 1.6 }, svg);
      svgEl('polygon', { points: '18,20 46,20 43,49 21,49', fill: '#f97316', stroke: '#ffedd5', 'stroke-width': 2 }, svg);
      svgEl('ellipse', { cx: 32, cy: 35, rx: 8.5, ry: 11, fill: '#fef08a' }, svg);
      svgEl('path', { d: 'M32 27 Q37 33 32 42 Q27 33 32 27 Z', fill: '#ffffff' }, svg);
      svgEl('rect', { x: 18, y: 49, width: 28, height: 6, rx: 2, fill: '#7c2d12', stroke: '#fdba74', 'stroke-width': 1.5 }, svg);
      break;
    }
    case 5:
    default: { // Amethyst Tiara / Crown
      svgEl('path', {
        d: 'M10 46 L14 22 L25 32 L32 13 L39 32 L50 22 L54 46 Z',
        fill: '#9333ea', stroke: '#f3e8ff', 'stroke-width': 2, 'stroke-linejoin': 'round'
      }, svg);
      svgEl('rect', { x: 10, y: 44, width: 44, height: 7, rx: 3, fill: '#6b21a8', stroke: '#e9d5ff', 'stroke-width': 1.6 }, svg);
      svgEl('circle', { cx: 32, cy: 13, r: 3.8, fill: '#f5d0fe', stroke: '#ffffff', 'stroke-width': 1 }, svg);
      svgEl('circle', { cx: 14, cy: 22, r: 3, fill: '#e9d5ff' }, svg);
      svgEl('circle', { cx: 50, cy: 22, r: 3, fill: '#e9d5ff' }, svg);
      svgEl('polygon', { points: '32,27 37,35 32,42 27,35', fill: '#f5d0fe' }, svg);
      break;
    }
  }
  return svg;
}

function createGearSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
  const teeth = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 * Math.PI) / 180;
    const x = 32 + Math.cos(a) * 23;
    const y = 32 + Math.sin(a) * 23;
    teeth.push(svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 6.2, fill: '#b45309', stroke: '#fde68a', 'stroke-width': 1.4 }));
  }
  for (const t of teeth) svg.appendChild(t);
  svgEl('circle', { cx: 32, cy: 32, r: 21, fill: '#92400e', stroke: '#fcd34d', 'stroke-width': 2.6 }, svg);
  svgEl('circle', { cx: 32, cy: 32, r: 10, fill: '#1e1629', stroke: '#fde68a', 'stroke-width': 2 }, svg);
  svgEl('path', { d: 'M32 25 L36 32 L32 39 L28 32 Z', fill: '#f3d796' }, svg);
  return svg;
}

function createStarSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'pd-star' });
  svgEl('polygon', {
    points: '12,2 15.1,8.3 22,9.3 17,14.1 18.2,21 12,17.7 5.8,21 7,14.1 2,9.3 8.9,8.3',
    fill: '#f3d796', stroke: '#a16207', 'stroke-width': 1.2
  }, svg);
  return svg;
}

const PHANTOM_NAMES = [
  'Clockmaker Wraith',
  'Velvet Waltz Ghost',
  'Lantern Keeper',
  'Silver Masquerade',
  'Bell-Tower Shade',
  'Weeping Rose Spirit'
];

function createPhantomSvg(variant = 0, extraClass = '') {
  const svg = svgEl('svg', {
    viewBox: '0 0 64 80',
    'aria-hidden': 'true',
    class: extraClass || undefined
  });
  const tint = variant % 3 === 0 ? '#99f6e4' : variant % 3 === 1 ? '#e9d5ff' : '#fde68a';
  const body = variant % 3 === 0 ? '#1e3a42' : variant % 3 === 1 ? '#2e1d47' : '#2f293c';
  // Translucent Victorian hooded/veiled phantom silhouette
  svgEl('path', {
    d: 'M32 6 C18 6 10 17 11 33 L8 68 Q17 61 23 70 Q32 60 40 70 Q47 61 56 68 L53 33 C54 17 46 6 32 6 Z',
    fill: body, stroke: tint, 'stroke-width': 2.2, opacity: 0.9
  }, svg);
  svgEl('path', {
    d: 'M20 26 Q32 18 44 26 Q40 34 32 31 Q24 34 20 26 Z',
    fill: '#e2e8f0', opacity: 0.85
  }, svg);
  svgEl('ellipse', { cx: 26, cy: 27, rx: 2.6, ry: 3.1, fill: tint }, svg);
  svgEl('ellipse', { cx: 38, cy: 27, rx: 2.6, ry: 3.1, fill: tint }, svg);
  if (variant % 3 === 0) {
    // Tiara veil accent
    svgEl('path', { d: 'M21 15 L26 9 L32 14 L38 9 L43 15', fill: 'none', stroke: '#f3d796', 'stroke-width': 2 }, svg);
  } else if (variant % 3 === 1) {
    // Tiny glowing spirit lantern
    svgEl('circle', { cx: 47, cy: 48, r: 6.5, fill: '#5eead4', opacity: 0.88 }, svg);
    svgEl('circle', { cx: 47, cy: 48, r: 3, fill: '#ffffff' }, svg);
  } else {
    // Spectral rose brooch
    svgEl('circle', { cx: 32, cy: 42, r: 4.5, fill: '#fb7185', stroke: '#fde68a', 'stroke-width': 1.2 }, svg);
  }
  return svg;
}

function createPhantomBadgeSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true', class: 'pd-phantom-badge' });
  svgEl('path', {
    d: 'M14 2 C7.5 2 4 7 4 14 L4 24 Q8 20 11 24 Q14 20 17 24 Q20 20 24 24 L24 14 C24 7 20.5 2 14 2 Z',
    fill: '#0f172a', stroke: '#5eead4', 'stroke-width': 2
  }, svg);
  svgEl('circle', { cx: 10.5, cy: 12, r: 2.1, fill: '#99f6e4' }, svg);
  svgEl('circle', { cx: 17.5, cy: 12, r: 2.1, fill: '#99f6e4' }, svg);
  return svg;
}

class ManorAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, dur = 0.14, type = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.unlock();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  }

  swap() {
    this.tone(280, 0.07, 'sine', 0.045);
    this.tone(360, 0.07, 'sine', 0.03, 0.03);
  }

  invalid() {
    this.tone(175, 0.11, 'triangle', 0.055);
    this.tone(140, 0.14, 'triangle', 0.05, 0.06);
  }

  match(combo = 1) {
    const scale = [392, 466.16, 523.25, 587.33, 698.46, 783.99, 932.33, 1046.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.tone(base, 0.18, 'triangle', 0.07);
    this.tone(base * 1.5, 0.22, 'sine', 0.04, 0.04);
  }

  special() {
    this.tone(220, 0.28, 'sawtooth', 0.04);
    this.tone(440, 0.24, 'triangle', 0.07, 0.02);
    this.tone(659.25, 0.3, 'sine', 0.06, 0.08);
  }

  chime() {
    this.tone(329.63, 0.42, 'sine', 0.07);
    this.tone(493.88, 0.5, 'triangle', 0.05, 0.06);
    this.tone(246.94, 0.6, 'sine', 0.05, 0.12);
  }

  fever() {
    [523.25, 622.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.34, 'triangle', 0.075, i * 0.07);
    });
  }

  victory() {
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      this.tone(f, 0.45, 'triangle', 0.08, i * 0.085);
    });
  }

  defeat() {
    [349.23, 311.13, 277.18, 220].forEach((f, i) => {
      this.tone(f, 0.38, 'sine', 0.065, i * 0.12);
    });
  }
}

export function findMatchClusters(grid) {
  const size = grid.length;
  const hRuns = [];
  const vRuns = [];

  for (let r = 0; r < size; r++) {
    let start = 0;
    while (start < size) {
      const cell = grid[r][start];
      if (!cell || cell.gear || cell.special === 'wild') {
        start++;
        continue;
      }
      let end = start + 1;
      while (
        end < size &&
        grid[r][end] &&
        !grid[r][end].gear &&
        grid[r][end].special !== 'wild' &&
        grid[r][end].kind === cell.kind
      ) {
        end++;
      }
      const len = end - start;
      if (len >= 3) {
        const coords = [];
        for (let c = start; c < end; c++) coords.push([r, c]);
        hRuns.push({ kind: cell.kind, dir: 'h', len, coords });
      }
      start = end;
    }
  }

  for (let c = 0; c < size; c++) {
    let start = 0;
    while (start < size) {
      const cell = grid[start][c];
      if (!cell || cell.gear || cell.special === 'wild') {
        start++;
        continue;
      }
      let end = start + 1;
      while (
        end < size &&
        grid[end][c] &&
        !grid[end][c].gear &&
        grid[end][c].special !== 'wild' &&
        grid[end][c].kind === cell.kind
      ) {
        end++;
      }
      const len = end - start;
      if (len >= 3) {
        const coords = [];
        for (let r = start; r < end; r++) coords.push([r, c]);
        vRuns.push({ kind: cell.kind, dir: 'v', len, coords });
      }
      start = end;
    }
  }

  const allRuns = [...hRuns, ...vRuns];
  if (allRuns.length === 0) return [];

  const visited = new Array(allRuns.length).fill(false);
  const clusters = [];

  for (let i = 0; i < allRuns.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const queue = [allRuns[i]];
    const groupRuns = [allRuns[i]];
    const coordMap = new Map();
    for (const [r, c] of allRuns[i].coords) coordMap.set(`${r},${c}`, [r, c]);

    while (queue.length) {
      const cur = queue.shift();
      for (let j = 0; j < allRuns.length; j++) {
        if (visited[j] || allRuns[j].kind !== cur.kind) continue;
        const overlaps = allRuns[j].coords.some(([r, c]) => coordMap.has(`${r},${c}`));
        if (overlaps) {
          visited[j] = true;
          queue.push(allRuns[j]);
          groupRuns.push(allRuns[j]);
          for (const [r, c] of allRuns[j].coords) coordMap.set(`${r},${c}`, [r, c]);
        }
      }
    }

    const hasH = groupRuns.some((rn) => rn.dir === 'h');
    const hasV = groupRuns.some((rn) => rn.dir === 'v');
    const maxLen = Math.max(...groupRuns.map((rn) => rn.len));
    let spawnSpecial = null;
    if (maxLen >= 5) {
      spawnSpecial = 'wild';
    } else if (hasH && hasV) {
      spawnSpecial = 'bomb';
    } else if (maxLen === 4) {
      const fourRun = groupRuns.find((rn) => rn.len === 4);
      spawnSpecial = fourRun && fourRun.dir === 'h' ? 'beamH' : 'beamV';
    }

    clusters.push({
      kind: groupRuns[0].kind,
      coords: [...coordMap.values()],
      spawnSpecial
    });
  }

  return clusters;
}

export function findValidMoves(grid) {
  const size = grid.length;
  const moves = [];

  const testSwap = (r1, c1, r2, c2) => {
    const a = grid[r1][c1];
    const b = grid[r2][c2];
    if (!a || !b || a.gear || b.gear || a.frosted || b.frosted) return false;
    if (a.special === 'wild' || b.special === 'wild') return true;
    if (a.special && b.special) return true;
    if (a.kind === b.kind) return false;

    grid[r1][c1] = b;
    grid[r2][c2] = a;
    const ok = findMatchClusters(grid).length > 0;
    grid[r1][c1] = a;
    grid[r2][c2] = b;
    return ok;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (c + 1 < size && testSwap(r, c, r, c + 1)) moves.push([[r, c], [r, c + 1]]);
      if (r + 1 < size && testSwap(r, c, r + 1, c)) moves.push([[r, c], [r + 1, c]]);
    }
  }
  return moves;
}

function loadProgress() {
  const fallback = {
    unlockedLevel: 0,
    bestScores: {},
    bestStars: {},
    totalWins: 0,
    muted: false
  };
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      unlockedLevel: Math.max(0, Math.min(LEVELS.length - 1, Number(parsed.unlockedLevel) || 0)),
      bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
      bestStars: parsed.bestStars && typeof parsed.bestStars === 'object' ? parsed.bestStars : {},
      totalWins: Number(parsed.totalWins) || 0,
      muted: Boolean(parsed.muted)
    };
  } catch {
    return fallback;
  }
}

function saveProgress(progress) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {}
}

export default class PhantomDuchessCartridge {
  constructor(manifest) {
    this.manifest = manifest || { id: 'neon-drift', title: 'Phantom Duchess', economy: { defaultBet: 25, availableBets: [10, 25, 50, 100, 250, 500] } };
    this.availableBets = Array.isArray(this.manifest?.economy?.availableBets)
      ? this.manifest.economy.availableBets
      : [10, 25, 50, 100, 250, 500];
    this.bet = this.availableBets.includes(this.manifest?.economy?.defaultBet)
      ? this.manifest.economy.defaultBet
      : 25;
    this.balance = 1000;
    this.gateway = null;
    this.stage = null;
    this.root = null;
    this.unsubs = [];
    this.timers = new Set();
    this.runToken = 0;

    this.audio = new ManorAudio();
    this.progress = loadProgress();
    this.audio.muted = Boolean(this.progress.muted);

    this.screen = 'TITLE_MENU'; // TITLE_MENU | LEVEL_SELECT | HELP | PLAYING | PAUSED | VICTORY | DEFEAT
    this.levelIdx = 0;
    this.level = LEVELS[0];
    this.grid = [];
    this.obstacles = []; // { wax: 0|1, mirror: 0|1|2 }
    this.score = 0;
    this.movesLeft = 0;
    this.movesTaken = 0;
    this.spirit = 0;
    this.feverMoves = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.runStake = 0;
    this.runPayout = 0;
    this.keysCollected = 0;
    this.waxBroken = 0;
    this.mirrorsBroken = 0;
    this.gearsBroken = 0;
    this.phantomsBanished = 0;
    this.nextEncoreBonusAt = 2000;

    this.selected = null;
    this.focusCell = [3, 3];
    this.hintPair = null;
    this.busy = false;
    this.dragStart = null;
    this.idleTimer = null;
    this.rafId = null;
    this.particles = [];
    this.beams = [];
    this.rings = [];
    this.wisps = [];
    this.nextPieceId = 1;
    this.reducedMotion = Boolean(
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  emitUI(eventName, payload) {
    if (typeof this.gateway?.emitUI === 'function') this.gateway.emitUI(eventName, payload);
    else if (typeof this.gateway?.emit === 'function') this.gateway.emit(eventName, payload);
    else if (typeof window !== 'undefined' && window.eventBus?.emit) window.eventBus.emit(eventName, payload);
  }

  schedule(fn, ms) {
    const token = this.runToken;
    const delay = this.reducedMotion ? Math.min(ms, 40) : ms;
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (token === this.runToken) fn();
    }, delay);
    this.timers.add(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  mount(container, ctx = {}) {
    const stage = container && typeof container.replaceChildren === 'function' ? container : container?.stage || null;
    const opts = container && typeof container.replaceChildren === 'function' ? (ctx || {}) : (container || {});
    this.stage = stage;
    this.gateway = opts.gateway || this.gateway || null;
    if (typeof opts.balance === 'number' && Number.isFinite(opts.balance)) this.balance = opts.balance;
    if (!this.stage) return;

    this.buildShell();
    this.setBackdrop('hero');
    this.initLevelState(this.progress.unlockedLevel, false);
    this.renderBoard();
    this.renderHud();
    this.showOverlay('TITLE_MENU');
    this.bindHostListeners();
    this.startFxLoop();
  }

  buildShell() {
    const root = document.createElement('div');
    root.className = 'game-root bc-phantom-duchess';

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'pd-backdrop';
    this.backdropEl.dataset.chamber = 'hero';

    const scrim = document.createElement('div');
    scrim.className = 'pd-backdrop-scrim';

    const shell = document.createElement('div');
    shell.className = 'pd-shell';

    // Top HUD Bar
    const topbar = document.createElement('div');
    topbar.className = 'pd-topbar';

    const brand = document.createElement('div');
    brand.className = 'pd-brand';
    const crest = document.createElement('img');
    crest.className = 'pd-brand-crest';
    crest.src = '/assets/phantom-duchess/crest.jpg';
    crest.alt = 'Phantom Duchess Crest';
    const brandText = document.createElement('div');
    brandText.className = 'pd-brand-text';
    const title = document.createElement('h2');
    title.className = 'pd-title';
    title.textContent = 'Phantom Duchess';
    this.chamberSubEl = document.createElement('span');
    this.chamberSubEl.className = 'pd-subtitle';
    this.chamberSubEl.textContent = 'Ravencrest Manor';
    brandText.append(title, this.chamberSubEl);
    brand.append(crest, brandText);

    const metrics = document.createElement('div');
    metrics.className = 'pd-top-metrics';

    const balMetric = document.createElement('div');
    balMetric.className = 'pd-metric';
    const balLabel = document.createElement('span');
    balLabel.className = 'pd-metric-label';
    balLabel.textContent = 'Balance';
    this.topBalanceEl = document.createElement('span');
    this.topBalanceEl.className = 'pd-metric-value is-gold';
    balMetric.append(balLabel, this.topBalanceEl);

    const winMetric = document.createElement('div');
    winMetric.className = 'pd-metric';
    const winLabel = document.createElement('span');
    winLabel.className = 'pd-metric-label';
    winLabel.textContent = 'Run Payout';
    this.topPayoutEl = document.createElement('span');
    this.topPayoutEl.className = 'pd-metric-value is-teal';
    winMetric.append(winLabel, this.topPayoutEl);

    metrics.append(balMetric, winMetric);

    const topActions = document.createElement('div');
    topActions.className = 'pd-top-actions';
    this.soundBtn = this.makeButton(this.audio.muted ? 'Sound Off' : 'Sound On', 'pd-btn pd-btn--ghost pd-btn--sm', () => this.toggleSound());
    const levelsBtn = this.makeButton('Levels', 'pd-btn pd-btn--ghost pd-btn--sm', () => {
      if (this.screen === 'PLAYING') this.showOverlay('LEVEL_SELECT');
    });
    const helpBtn = this.makeButton('Help', 'pd-btn pd-btn--ghost pd-btn--sm', () => this.showOverlay('HELP'));
    const pauseBtn = this.makeButton('Pause', 'pd-btn pd-btn--ghost pd-btn--sm', () => {
      if (this.screen === 'PLAYING') this.showOverlay('PAUSED');
      else if (this.screen === 'PAUSED') this.resumeGame();
    });
    topActions.append(this.soundBtn, levelsBtn, helpBtn, pauseBtn);

    topbar.append(brand, metrics, topActions);

    // Main 3-Column Workspace
    const workspace = document.createElement('div');
    workspace.className = 'pd-workspace';

    // Left Panel: Duchess Portrait, Moves, Goals, Spirit Meter
    const leftPanel = document.createElement('div');
    leftPanel.className = 'pd-panel';

    const duchessCard = document.createElement('div');
    duchessCard.className = 'pd-duchess-card';
    this.portraitFrameEl = document.createElement('div');
    this.portraitFrameEl.className = 'pd-portrait-frame';
    const portrait = document.createElement('img');
    portrait.className = 'pd-portrait';
    portrait.src = '/assets/phantom-duchess/portrait.jpg';
    portrait.alt = 'The Phantom Duchess';
    this.portraitFrameEl.append(portrait);

    const duchessInfo = document.createElement('div');
    const duchessName = document.createElement('div');
    duchessName.className = 'pd-duchess-name';
    duchessName.textContent = 'Lady Evelyn';
    this.whisperEl = document.createElement('p');
    this.whisperEl.className = 'pd-whisper';
    this.whisperEl.textContent = 'Swap adjacent relics to uncover the manor’s secrets.';
    duchessInfo.append(duchessName, this.whisperEl);
    duchessCard.append(this.portraitFrameEl, duchessInfo);

    const movesBox = document.createElement('div');
    movesBox.className = 'pd-moves-box';
    this.movesLabelEl = document.createElement('span');
    this.movesLabelEl.className = 'pd-moves-label';
    this.movesLabelEl.textContent = 'Moves Left';
    this.movesValEl = document.createElement('span');
    this.movesValEl.className = 'pd-moves-num';
    this.movesValEl.textContent = '22';
    movesBox.append(this.movesLabelEl, this.movesValEl);

    const goalsHeading = document.createElement('h3');
    goalsHeading.className = 'pd-panel-heading';
    goalsHeading.textContent = 'Objectives';
    this.goalsEl = document.createElement('div');
    this.goalsEl.className = 'pd-goals';

    const meterWrap = document.createElement('div');
    meterWrap.className = 'pd-meter-wrap';
    const meterTop = document.createElement('div');
    meterTop.className = 'pd-meter-top';
    const meterLbl = document.createElement('span');
    meterLbl.textContent = 'Midnight Waltz';
    this.meterPctEl = document.createElement('strong');
    this.meterPctEl.textContent = '0%';
    meterTop.append(meterLbl, this.meterPctEl);
    const meterTrack = document.createElement('div');
    meterTrack.className = 'pd-meter-track';
    this.meterFillEl = document.createElement('div');
    this.meterFillEl.className = 'pd-meter-fill';
    meterTrack.append(this.meterFillEl);
    meterWrap.append(meterTop, meterTrack);

    this.phantomStatsEl = document.createElement('div');
    this.phantomStatsEl.className = 'pd-phantom-stats';
    const phLbl = document.createElement('span');
    phLbl.textContent = 'Phantoms Banished';
    this.phantomCountEl = document.createElement('strong');
    this.phantomCountEl.textContent = '0';
    this.phantomStatsEl.append(phLbl, this.phantomCountEl);

    this.chimeBoxEl = document.createElement('div');
    this.chimeBoxEl.className = 'pd-chime-note';
    this.chimeBoxEl.hidden = true;

    leftPanel.append(duchessCard, movesBox, this.phantomStatsEl, goalsHeading, this.goalsEl, meterWrap, this.chimeBoxEl);

    // Center Board Stage
    const boardStage = document.createElement('div');
    boardStage.className = 'pd-board-stage';

    this.feverBannerEl = document.createElement('div');
    this.feverBannerEl.className = 'pd-fever-banner';
    this.feverBannerEl.textContent = 'Midnight Waltz · 2× Multiplier';

    this.boardFrameEl = document.createElement('div');
    this.boardFrameEl.className = 'pd-board-frame';

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'pd-board';
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', 'Phantom Duchess 7 by 7 Relic Board');

    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'pd-fx-canvas';
    this.fxCtx = this.fxCanvas.getContext('2d');

    this.floatLayerEl = document.createElement('div');
    this.floatLayerEl.className = 'pd-float-layer';

    this.boardFrameEl.append(this.boardEl, this.fxCanvas, this.floatLayerEl);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'pd-status-bar';
    this.statusEl.textContent = 'Click or drag two adjacent relics to match 3 or more.';

    boardStage.append(this.feverBannerEl, this.boardFrameEl, this.statusEl);

    // Right Panel: Score, Stars, Wager, Actions
    const rightPanel = document.createElement('div');
    rightPanel.className = 'pd-panel';

    const scoreHeading = document.createElement('h3');
    scoreHeading.className = 'pd-panel-heading';
    scoreHeading.textContent = 'Run Ledger';

    const statList = document.createElement('div');
    statList.className = 'pd-stat-list';
    this.scoreValEl = this.makeStatRow(statList, 'Score', '0', true);
    this.bestScoreValEl = this.makeStatRow(statList, 'Best', '0');
    this.comboValEl = this.makeStatRow(statList, 'Max Combo', '1×');
    this.payoutValEl = this.makeStatRow(statList, 'VC Won', '0');

    this.starRowEl = document.createElement('div');
    this.starRowEl.className = 'pd-star-row';
    this.starEls = [createStarSvg(), createStarSvg(), createStarSvg()];
    this.starRowEl.append(...this.starEls);

    const betHeading = document.createElement('h3');
    betHeading.className = 'pd-panel-heading';
    betHeading.textContent = 'Run Wager (VC)';
    this.sideBetGrid = document.createElement('div');
    this.sideBetGrid.className = 'pd-bet-grid';
    this.renderBetButtons(this.sideBetGrid, true);

    const ctrlStack = document.createElement('div');
    ctrlStack.className = 'pd-control-stack';
    this.hintBtn = this.makeButton('Hint', 'pd-btn pd-btn--sm', () => this.showHint());
    const restartBtn = this.makeButton('Restart', 'pd-btn pd-btn--ghost pd-btn--sm', () => this.startLevel(this.levelIdx));
    ctrlStack.append(this.hintBtn, restartBtn);

    const powerKeyHeading = document.createElement('h3');
    powerKeyHeading.className = 'pd-panel-heading';
    powerKeyHeading.textContent = 'Power-Ups';
    const powerLegend = document.createElement('div');
    powerLegend.style.fontSize = '0.75rem';
    powerLegend.style.lineHeight = '1.45';
    powerLegend.style.color = '#c6bdd4';
    const p1 = document.createElement('div');
    p1.textContent = '4 in a line: Spectral Beam';
    const p2 = document.createElement('div');
    p2.textContent = 'L or T shape: Lantern Bomb';
    const p3 = document.createElement('div');
    p3.textContent = '5 in a line: Wild Rose';
    powerLegend.append(p1, p2, p3);

    rightPanel.append(scoreHeading, statList, this.starRowEl, betHeading, this.sideBetGrid, ctrlStack, powerKeyHeading, powerLegend);

    workspace.append(leftPanel, boardStage, rightPanel);
    shell.append(topbar, workspace);

    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'pd-overlay';
    this.overlayEl.hidden = true;
    this.overlayEl.style.display = 'none';
    this.overlayEl.addEventListener('click', (ev) => {
      if (ev.target !== this.overlayEl) return;
      if (this.screen === 'PAUSED' || ((this.screen === 'HELP' || this.screen === 'LEVEL_SELECT') && this.movesTaken > 0 && this.movesLeft > 0)) {
        this.resumeGame();
      }
    });

    const phantomLayer = document.createElement('div');
    phantomLayer.className = 'pd-phantom-layer';
    phantomLayer.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= 6; i++) {
      const ghost = createPhantomSvg(i - 1, `pd-apparition pd-apparition--${i}`);
      phantomLayer.append(ghost);
    }

    root.append(this.backdropEl, scrim, phantomLayer, shell);
    this.stage.replaceChildren(root);
    this.root = root;
  }

  setOverlayVisible(visible) {
    if (!visible) {
      if (this.overlayEl) {
        this.overlayEl.hidden = true;
        this.overlayEl.classList.remove('is-open');
        this.overlayEl.style.display = 'none';
        this.overlayEl.replaceChildren();
        this.overlayEl.remove();
      }
      if (this.root && typeof this.root.querySelectorAll === 'function') {
        this.root.querySelectorAll('.pd-overlay').forEach((el) => el.remove());
      }
      this.titleBetGrid = null;
      this.titlePlayBtn = null;
      this.titleBetLabelEl = null;
      return;
    }
    if (!this.overlayEl || !this.root) return;
    if (!this.overlayEl.isConnected && typeof this.root.append === 'function') {
      this.root.append(this.overlayEl);
    }
    this.overlayEl.hidden = false;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.style.display = 'flex';
  }

  makeButton(label, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      this.audio.unlock();
      onClick();
    });
    return btn;
  }

  makeStatRow(parent, label, value, isAccent = false) {
    const row = document.createElement('div');
    row.className = 'pd-stat-line';
    const lbl = document.createElement('span');
    lbl.textContent = label;
    const val = document.createElement('strong');
    if (isAccent) val.className = 'is-accent';
    val.textContent = value;
    row.append(lbl, val);
    parent.append(row);
    return val;
  }

  syncBetUI(nextBet) {
    if (typeof nextBet === 'number' && Number.isFinite(nextBet) && nextBet > 0) {
      this.bet = nextBet;
    }
    if (this.sideBetGrid) this.renderBetButtons(this.sideBetGrid, true);
    if (this.titleBetGrid) this.renderBetButtons(this.titleBetGrid, false);
    if (this.titlePlayBtn) this.titlePlayBtn.textContent = `Play (${this.bet} VC)`;
    if (this.titleBetLabelEl) {
      this.titleBetLabelEl.textContent = `Choose Run Wager · Balance: ${this.balance.toLocaleString()} VC`;
    }
  }

  renderBetButtons(container, lockDuringPlay = false) {
    if (!container) return;
    const buttons = this.availableBets.map((amount) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pd-bet-btn' + (amount === this.bet ? ' is-active' : '');
      btn.textContent = String(amount);
      btn.disabled = Boolean(lockDuringPlay && this.screen === 'PLAYING' && this.movesTaken > 0);
      btn.addEventListener('click', () => {
        this.syncBetUI(amount);
        try {
          window.dispatchEvent(new CustomEvent('cartridge:bet', {
            detail: { gameId: this.manifest?.id || 'neon-drift', bet: amount }
          }));
        } catch {}
      });
      return btn;
    });
    container.replaceChildren(...buttons);
  }

  bindHostListeners() {
    const actionHandler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      const incomingBet = typeof ev?.detail?.bet === 'number'
        ? ev.detail.bet
        : ev?.detail?.payload?.bet;
      if (typeof incomingBet === 'number' && incomingBet > 0) {
        this.syncBetUI(incomingBet);
      }
      if (action === 'play' || action === 'spin' || action === 'primaryAction') {
        this.onAction('play', ev?.detail);
      }
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:spin', 'cartridge:bet']) {
      window.addEventListener(evt, actionHandler);
      this.unsubs.push(() => window.removeEventListener(evt, actionHandler));
    }

    const muteHandler = (ev) => {
      if (typeof ev?.detail?.muted === 'boolean') {
        this.audio.muted = ev.detail.muted;
        if (this.soundBtn) this.soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
      }
    };
    window.addEventListener('bc:sound-mute', muteHandler);
    this.unsubs.push(() => window.removeEventListener('bc:sound-mute', muteHandler));

    const keyHandler = (ev) => {
      if (this.screen !== 'PLAYING' || !this.root) return;
      const tag = ev.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const k = ev.key;
      if (k === 'h' || k === 'H') {
        ev.preventDefault();
        this.showHint();
      } else if (k === 'm' || k === 'M') {
        ev.preventDefault();
        this.toggleSound();
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        ev.preventDefault();
        this.showOverlay('PAUSED');
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
        ev.preventDefault();
        const [r, c] = this.focusCell;
        const dr = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
        const dc = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
        const nr = Math.max(0, Math.min(BOARD_SIZE - 1, r + dr));
        const nc = Math.max(0, Math.min(BOARD_SIZE - 1, c + dc));
        if (this.selected && this.selected[0] === r && this.selected[1] === c && (nr !== r || nc !== c)) {
          this.attemptSwap(r, c, nr, nc);
          this.focusCell = [nr, nc];
        } else {
          this.focusCell = [nr, nc];
          const el = this.boardEl?.querySelector(`[data-row="${nr}"][data-col="${nc}"]`);
          el?.focus();
        }
      } else if (k === 'Enter' || k === ' ') {
        if (ev.target?.classList?.contains('pd-cell')) {
          ev.preventDefault();
          this.handleCellClick(this.focusCell[0], this.focusCell[1]);
        }
      }
    };
    window.addEventListener('keydown', keyHandler);
    this.unsubs.push(() => window.removeEventListener('keydown', keyHandler));
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) {
      this.syncBetUI(payload.bet);
    }
    if (action === 'bet') return;
    if (action === 'play' || action === 'spin' || action === 'primaryAction' || action === 'Space') {
      if (this.screen === 'TITLE_MENU' || this.screen === 'VICTORY' || this.screen === 'DEFEAT') {
        this.startLevel(this.levelIdx);
      } else if (this.screen === 'PLAYING') {
        this.showHint();
      } else if (this.screen === 'PAUSED') {
        this.resumeGame();
      }
    }
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      this.onAction(payload?.action || 'play', payload?.payload || payload);
    }
  }

  setBackdrop(chamber) {
    if (this.backdropEl) this.backdropEl.dataset.chamber = chamber || 'foyer';
  }

  toggleSound() {
    this.audio.muted = !this.audio.muted;
    this.progress.muted = this.audio.muted;
    saveProgress(this.progress);
    if (this.soundBtn) this.soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    if (!this.audio.muted) this.audio.swap();
  }

  setWhisper(text, mood = 'neutral') {
    if (this.whisperEl) this.whisperEl.textContent = text;
    if (this.portraitFrameEl) {
      this.portraitFrameEl.classList.toggle('is-ecstatic', mood === 'ecstatic');
      this.portraitFrameEl.classList.toggle('is-warning', mood === 'warning');
    }
  }

  setStatus(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  startLevel(index) {
    this.runToken++;
    this.clearTimers();
    this.levelIdx = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.initLevelState(this.levelIdx, true);
    this.screen = 'PLAYING';
    this.setOverlayVisible(false);
    this.setBackdrop(this.level.chamber);
    this.renderBoard();
    this.renderHud();
    this.renderBetButtons(this.sideBetGrid, true);
    this.resetIdleHint();
    this.audio.chime();
    this.setWhisper(this.level.intro, 'neutral');
    this.setStatus(`${this.level.subtitle}: ${this.level.name} — match glowing Phantom relics for +180 bonus!`);
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'neon-drift' });
  }

  initLevelState(index, chargeStake = false) {
    this.level = LEVELS[index] || LEVELS[0];
    this.score = 0;
    this.movesLeft = this.level.moves;
    this.movesTaken = 0;
    this.spirit = 0;
    this.feverMoves = 0;
    this.combo = 0;
    this.bestCombo = 1;
    this.runPayout = 0;
    this.keysCollected = 0;
    this.waxBroken = 0;
    this.mirrorsBroken = 0;
    this.gearsBroken = 0;
    this.phantomsBanished = 0;
    this.nextEncoreBonusAt = 2000;
    this.selected = null;
    this.hintPair = null;
    this.busy = false;
    this.particles = [];
    this.beams = [];
    this.rings = [];
    this.wisps = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.03 + Math.random() * 0.055,
      vx: (Math.random() - 0.5) * 0.018,
      r: 1.5 + Math.random() * 3,
      alpha: 0.14 + Math.random() * 0.28,
      color: Math.random() > 0.45 ? '#5eead4' : '#e9d5ff'
    }));
    if (this.root) this.root.classList.remove('is-fever');

    if (chargeStake) {
      if (this.balance < this.bet) {
        this.balance = 1000;
        this.setStatus('Demo balance refilled to 1,000 VC.');
      }
      this.runStake = Math.min(this.bet, this.balance);
      this.balance -= this.runStake;
    } else {
      this.runStake = 0;
    }

    this.obstacles = Array.from({ length: BOARD_SIZE }, () =>
      Array.from({ length: BOARD_SIZE }, () => ({ wax: 0, mirror: 0 }))
    );
    for (const [r, c] of this.level.waxCoords) this.obstacles[r][c].wax = 1;
    for (const [r, c] of this.level.mirrorCoords) this.obstacles[r][c].mirror = 2;

    this.buildInitialBoard();
    this.spawnPhantoms(2);
  }

  countActivePhantoms() {
    let n = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.grid[r]?.[c]?.phantom) n++;
      }
    }
    return n;
  }

  spawnPhantoms(count = 1) {
    const candidates = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = this.grid[r]?.[c];
        if (p && !p.gear && !p.phantom && !p.frosted) candidates.push([r, c]);
      }
    }
    for (let i = 0; i < count && candidates.length > 0 && this.countActivePhantoms() < 4; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const [pr, pc] = candidates.splice(idx, 1)[0];
      this.grid[pr][pc].phantom = true;
      this.spawnRing(pr, pc, '#5eead4');
    }
  }

  buildInitialBoard() {
    const relicCount = this.level.relicCount;
    const gearSet = new Set(this.level.gearCoords.map(([r, c]) => `${r},${c}`));

    this.grid = Array.from({ length: BOARD_SIZE }, () => new Array(BOARD_SIZE).fill(null));
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (gearSet.has(`${r},${c}`)) {
          this.grid[r][c] = { id: this.nextPieceId++, gear: true, hp: 3, kind: -1, special: null, frosted: false, blessed: false };
          continue;
        }
        let kind;
        let guard = 0;
        do {
          kind = Math.floor(Math.random() * relicCount);
          guard++;
        } while (
          guard < 25 &&
          ((c >= 2 &&
            this.grid[r][c - 1] && !this.grid[r][c - 1].gear && this.grid[r][c - 1].kind === kind &&
            this.grid[r][c - 2] && !this.grid[r][c - 2].gear && this.grid[r][c - 2].kind === kind) ||
            (r >= 2 &&
              this.grid[r - 1][c] && !this.grid[r - 1][c].gear && this.grid[r - 1][c].kind === kind &&
              this.grid[r - 2][c] && !this.grid[r - 2][c].gear && this.grid[r - 2][c].kind === kind))
        );
        this.grid[r][c] = { id: this.nextPieceId++, kind, gear: false, hp: 0, special: null, frosted: false, blessed: false };
      }
    }

    if (findValidMoves(this.grid).length === 0) {
      this.shuffleBoard(true);
    }
  }

  shuffleBoard(silent = false) {
    const coords = [];
    const kinds = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = this.grid[r][c];
        if (p && !p.gear && !p.special) {
          coords.push([r, c]);
          kinds.push(p.kind);
          p.frosted = false;
        }
      }
    }
    for (let attempt = 0; attempt < 20; attempt++) {
      for (let i = kinds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
      }
      coords.forEach(([r, c], idx) => {
        this.grid[r][c].kind = kinds[idx];
      });
      if (findMatchClusters(this.grid).length === 0 && findValidMoves(this.grid).length > 0) break;
    }
    if (!silent) {
      this.audio.chime();
      this.spawnFloat(3, 3, 'Shuffled!', 'is-combo');
      this.setWhisper('No moves left—I reshuffled the relics for you.', 'neutral');
      this.renderBoard();
    }
  }

  renderBoard(enteringIds = new Set(), poppingCoords = new Set()) {
    if (!this.boardEl) return;
    const hintSet = new Set((this.hintPair || []).map(([r, c]) => `${r},${c}`));
    const cells = [];

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const key = `${r},${c}`;
        const obs = this.obstacles[r][c];
        const piece = this.grid[r][c];

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'pd-cell';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute('role', 'gridcell');

        if (obs.wax > 0) cell.classList.add('obs-wax');
        if (obs.mirror === 1) cell.classList.add('obs-mirror-1');
        if (obs.mirror === 2) cell.classList.add('obs-mirror-2');
        if (this.selected && this.selected[0] === r && this.selected[1] === c) cell.classList.add('is-selected');
        if (hintSet.has(key)) cell.classList.add('is-hint');
        if (piece?.frosted) cell.classList.add('is-frosted');
        if (piece?.blessed) cell.classList.add('is-blessed');
        if (piece?.phantom) cell.classList.add('is-haunted');

        if (piece?.gear) {
          cell.setAttribute('aria-label', `Brass gear lock, ${piece.hp} hits left`);
          const wrap = document.createElement('div');
          wrap.className = 'pd-gear-lock';
          wrap.append(createGearSvg());
          const hp = document.createElement('span');
          hp.className = 'pd-gear-hp';
          hp.textContent = String(piece.hp);
          wrap.append(hp);
          cell.append(wrap);
        } else if (piece) {
          const relicName = piece.special === 'wild' ? 'Wild Rose' : (RELICS[piece.kind]?.label || 'Relic');
          const spLabel = piece.special === 'beamH' ? ' horizontal beam' : piece.special === 'beamV' ? ' vertical beam' : piece.special === 'bomb' ? ' bomb' : '';
          cell.setAttribute('aria-label', `${relicName}${spLabel}${piece.phantom ? ', haunted by phantom' : ''}${piece.frosted ? ', frosted' : ''}`);
          const wrap = document.createElement('div');
          wrap.className = 'pd-piece';
          if (piece.special) wrap.classList.add(`sp-${piece.special}`);
          if (enteringIds.has(piece.id)) wrap.classList.add('is-entering');
          if (poppingCoords.has(key)) wrap.classList.add('is-popping');
          wrap.append(createRelicSvg(piece.kind, piece.special));
          cell.append(wrap);
          if (piece.phantom) cell.append(createPhantomBadgeSvg());
        }

        cell.addEventListener('pointerdown', (ev) => this.onCellPointerDown(ev, r, c));
        cell.addEventListener('pointerup', (ev) => this.onCellPointerUp(ev, r, c));
        cell.addEventListener('pointermove', (ev) => this.onCellPointerMove(ev));
        cells.push(cell);
      }
    }
    this.boardEl.replaceChildren(...cells);
  }

  onCellPointerDown(ev, r, c) {
    if (this.screen !== 'PLAYING' || this.busy) return;
    this.audio.unlock();
    this.focusCell = [r, c];
    this.dragStart = { r, c, x: ev.clientX, y: ev.clientY, swapped: false };
    try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch {}
  }

  onCellPointerMove(ev) {
    if (!this.dragStart || this.dragStart.swapped || this.screen !== 'PLAYING' || this.busy) return;
    const dx = ev.clientX - this.dragStart.x;
    const dy = ev.clientY - this.dragStart.y;
    const threshold = 22;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    let tr = this.dragStart.r;
    let tc = this.dragStart.c;
    if (Math.abs(dx) > Math.abs(dy)) tc += dx > 0 ? 1 : -1;
    else tr += dy > 0 ? 1 : -1;

    this.dragStart.swapped = true;
    if (tr >= 0 && tr < BOARD_SIZE && tc >= 0 && tc < BOARD_SIZE) {
      this.attemptSwap(this.dragStart.r, this.dragStart.c, tr, tc);
    }
  }

  onCellPointerUp(ev, r, c) {
    if (!this.dragStart) return;
    const wasDrag = this.dragStart.swapped;
    this.dragStart = null;
    if (!wasDrag && this.screen === 'PLAYING' && !this.busy) {
      this.handleCellClick(r, c);
    }
  }

  handleCellClick(r, c) {
    const piece = this.grid[r]?.[c];
    if (!piece || piece.gear) return;
    if (piece.frosted) {
      this.audio.invalid();
      this.setWhisper('That relic is frozen! Match relics beside it to thaw.', 'warning');
      return;
    }

    if (!this.selected) {
      this.selected = [r, c];
      this.audio.swap();
      this.renderBoard();
      return;
    }

    const [sr, sc] = this.selected;
    if (sr === r && sc === c) {
      this.selected = null;
      this.renderBoard();
      return;
    }

    if (Math.abs(sr - r) + Math.abs(sc - c) === 1) {
      this.attemptSwap(sr, sc, r, c);
    } else {
      this.selected = [r, c];
      this.audio.swap();
      this.renderBoard();
    }
  }

  resetIdleHint() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.screen !== 'PLAYING' || this.busy) return;
    this.idleTimer = setTimeout(() => {
      if (this.screen === 'PLAYING' && !this.busy && !this.hintPair) {
        const moves = findValidMoves(this.grid);
        if (moves.length > 0) {
          this.hintPair = moves[0];
          this.renderBoard();
        }
      }
    }, 7000);
  }

  showHint() {
    if (this.screen !== 'PLAYING' || this.busy) return;
    const moves = findValidMoves(this.grid);
    if (moves.length === 0) {
      this.shuffleBoard();
      return;
    }
    this.hintPair = moves[Math.floor(Math.random() * moves.length)];
    this.audio.swap();
    this.renderBoard();
    this.setStatus('Glowing pair marks a valid swap.');
  }

  attemptSwap(r1, c1, r2, c2) {
    if (this.busy || this.screen !== 'PLAYING') return;
    const a = this.grid[r1][c1];
    const b = this.grid[r2][c2];
    if (!a || !b || a.gear || b.gear) return;
    if (a.frosted || b.frosted) {
      this.audio.invalid();
      this.setWhisper('Frost holds that relic fast. Match next to it to break free.', 'warning');
      return;
    }

    this.selected = null;
    this.hintPair = null;
    if (this.idleTimer) clearTimeout(this.idleTimer);

    // Swap in grid
    this.grid[r1][c1] = b;
    this.grid[r2][c2] = a;

    // Special + Special or Wild swaps always trigger!
    const isWildSwap = a.special === 'wild' || b.special === 'wild';
    const isDoubleSpecial = Boolean(a.special && b.special);
    const initialClusters = findMatchClusters(this.grid);

    if (!isWildSwap && !isDoubleSpecial && initialClusters.length === 0) {
      // Revert invalid swap
      this.grid[r1][c1] = a;
      this.grid[r2][c2] = b;
      this.audio.invalid();
      this.renderBoard();
      const elA = this.boardEl?.querySelector(`[data-row="${r1}"][data-col="${c1}"] .pd-piece`);
      const elB = this.boardEl?.querySelector(`[data-row="${r2}"][data-col="${c2}"] .pd-piece`);
      elA?.classList.add('is-invalid');
      elB?.classList.add('is-invalid');
      this.setStatus('No match there — try another swap.');
      this.resetIdleHint();
      return;
    }

    this.busy = true;
    this.combo = 0;
    this.movesTaken++;

    const inFever = this.feverMoves > 0;
    if (inFever) {
      this.feverMoves--;
    } else {
      this.movesLeft = Math.max(0, this.movesLeft - 1);
    }

    this.audio.swap();
    this.renderBoard();

    if (isWildSwap || isDoubleSpecial) {
      this.executeSpecialCombo(r1, c1, r2, c2, b, a);
    } else {
      this.resolveCascades(initialClusters, [[r2, c2], [r1, c1]]);
    }
  }

  executeSpecialCombo(r1, c1, r2, c2, p1, p2) {
    const clearSet = new Set([`${r1},${c1}`, `${r2},${c2}`]);
    let label = 'Grand Magic!';
    const s1 = p1.special;
    const s2 = p2.special;

    if (s1 === 'wild' && s2 === 'wild') {
      label = 'Midnight Sweep!';
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (this.grid[r][c] && !this.grid[r][c].gear) clearSet.add(`${r},${c}`);
          else if (this.grid[r][c]?.gear) this.damageGear(r, c);
        }
      }
      this.triggerShake();
    } else if (s1 === 'wild' || s2 === 'wild') {
      const other = s1 === 'wild' ? p2 : p1;
      const targetKind = other.kind;
      const transformTo = other.special && other.special !== 'wild' ? other.special : null;
      label = transformTo ? 'Spectral Tempest!' : 'Wild Rose Burst!';
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const cell = this.grid[r][c];
          if (cell && !cell.gear && cell.kind === targetKind) {
            if (transformTo) cell.special = transformTo;
            clearSet.add(`${r},${c}`);
          }
        }
      }
      this.triggerShake();
    } else if (s1 === 'bomb' && s2 === 'bomb') {
      label = 'Manor Shockwave!';
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r2 + dr;
          const nc = c2 + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) clearSet.add(`${nr},${nc}`);
        }
      }
      this.triggerShake();
    } else if ((s1 === 'bomb' && (s2 === 'beamH' || s2 === 'beamV')) || (s2 === 'bomb' && (s1 === 'beamH' || s1 === 'beamV'))) {
      label = 'Grand Cross!';
      for (let d = -1; d <= 1; d++) {
        const rr = r2 + d;
        const cc = c2 + d;
        if (rr >= 0 && rr < BOARD_SIZE) {
          this.addBeam('h', rr, '#5eead4');
          for (let c = 0; c < BOARD_SIZE; c++) clearSet.add(`${rr},${c}`);
        }
        if (cc >= 0 && cc < BOARD_SIZE) {
          this.addBeam('v', cc, '#f3d796');
          for (let r = 0; r < BOARD_SIZE; r++) clearSet.add(`${r},${cc}`);
        }
      }
      this.triggerShake();
    } else {
      label = 'Cross Beam!';
      this.addBeam('h', r2, '#5eead4');
      this.addBeam('v', c2, '#f3d796');
      for (let i = 0; i < BOARD_SIZE; i++) {
        clearSet.add(`${r2},${i}`);
        clearSet.add(`${i},${c2}`);
      }
    }

    this.combo++;
    this.audio.special();
    this.spawnFloat(r2, c2, label, 'is-big');
    this.setWhisper(`${label} Magnificent play!`, 'ecstatic');
    this.clearCoords(clearSet, []);
  }

  resolveCascades(clusters, preferredCoords = []) {
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);

    const clearSet = new Set();
    const spawns = [];
    const prefSet = new Set(preferredCoords.map(([r, c]) => `${r},${c}`));

    for (const cl of clusters) {
      for (const [r, c] of cl.coords) clearSet.add(`${r},${c}`);
      if (cl.spawnSpecial) {
        let spot = cl.coords.find(([r, c]) => prefSet.has(`${r},${c}`)) || cl.coords[Math.floor(cl.coords.length / 2)];
        spawns.push({ r: spot[0], c: spot[1], kind: cl.kind, special: cl.spawnSpecial });
      }
    }

    this.audio.match(this.combo);
    if (this.combo >= 3) {
      this.setWhisper(`${this.combo}× Cascade! The chandelier trembles.`, 'ecstatic');
    }

    this.clearCoords(clearSet, spawns);
  }

  clearCoords(initialSet, spawns) {
    // Expand any triggered special power-ups recursively
    const clearSet = new Set();
    const queue = [...initialSet];
    const visitedSpecials = new Set();
    let shook = false;

    while (queue.length) {
      const key = queue.shift();
      if (clearSet.has(key)) continue;
      const [r, c] = key.split(',').map(Number);
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
      const piece = this.grid[r][c];
      if (!piece) continue;
      if (piece.gear) {
        this.damageGear(r, c);
        continue;
      }
      clearSet.add(key);

      if (piece.special && !visitedSpecials.has(key)) {
        visitedSpecials.add(key);
        this.audio.special();
        if (piece.special === 'beamH') {
          this.addBeam('h', r, '#5eead4');
          for (let nc = 0; nc < BOARD_SIZE; nc++) queue.push(`${r},${nc}`);
        } else if (piece.special === 'beamV') {
          this.addBeam('v', c, '#5eead4');
          for (let nr = 0; nr < BOARD_SIZE; nr++) queue.push(`${nr},${c}`);
        } else if (piece.special === 'bomb') {
          shook = true;
          this.spawnBurst(r, c, '#facc15', 22);
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) queue.push(`${r + dr},${c + dc}`);
          }
        }
      }
    }

    if (shook) this.triggerShake();

    // Adjacent damage for Gear Locks & Frost thawing
    const adjGears = new Set();
    const adjThaw = new Set();
    for (const key of clearSet) {
      const [r, c] = key.split(',').map(Number);
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
        const neighbor = this.grid[nr][nc];
        if (neighbor?.gear) adjGears.add(`${nr},${nc}`);
        if (neighbor?.frosted) adjThaw.add(`${nr},${nc}`);
      }
    }
    for (const k of adjGears) {
      const [gr, gc] = k.split(',').map(Number);
      this.damageGear(gr, gc);
    }
    for (const k of adjThaw) {
      const [fr, fc] = k.split(',').map(Number);
      if (this.grid[fr][fc]) {
        this.grid[fr][fc].frosted = false;
        this.spawnBurst(fr, fc, '#bae6fd', 10);
      }
    }

    // Visual popping frame
    this.renderBoard(new Set(), clearSet);

    let sumR = 0;
    let sumC = 0;
    let blessedBonus = 1;
    let clearedCount = 0;

    for (const key of clearSet) {
      const [r, c] = key.split(',').map(Number);
      const piece = this.grid[r][c];
      if (!piece || piece.gear) continue;
      sumR += r;
      sumC += c;
      clearedCount++;

      const color = piece.special === 'wild' ? '#f3d796' : (RELICS[piece.kind]?.color || '#f3d796');
      this.spawnBurst(r, c, color, 8);

      if (piece.blessed) blessedBonus = 2;
      if (piece.kind === 3) this.keysCollected++;
      if (piece.phantom) {
        this.phantomsBanished++;
        this.score += 180;
        this.spirit = Math.min(100, this.spirit + 14);
        const name = PHANTOM_NAMES[(this.phantomsBanished - 1) % PHANTOM_NAMES.length];
        this.spawnRing(r, c, '#5eead4');
        this.spawnRisingGhost(r, c, this.phantomsBanished);
        this.spawnBurst(r, c, '#99f6e4', 16);
        this.setWhisper(`${name} banished! +180 spirit bonus.`, 'ecstatic');
      }

      const obs = this.obstacles[r][c];
      if (obs.wax > 0) {
        obs.wax = 0;
        this.waxBroken++;
        this.spawnBurst(r, c, '#fb7185', 10);
      }
      if (obs.mirror > 0) {
        obs.mirror--;
        if (obs.mirror === 0) this.mirrorsBroken++;
        this.spawnBurst(r, c, '#f8fafc', 10);
      }
    }

    const feverMult = this.feverMoves > 0 || this.root?.classList.contains('is-fever') ? 2 : 1;
    const scoreGain = Math.round(clearedCount * 45 * Math.min(6, this.combo) * feverMult * blessedBonus);
    this.score += scoreGain;

    // Incremental VC payout proportional to bet & match quality
    const vcGain = Math.max(0, Math.round((scoreGain / this.level.targetScore) * this.runStake * 0.65));
    if (vcGain > 0 && this.runStake > 0) {
      this.balance += vcGain;
      this.runPayout += vcGain;
    }

    // Charge Spirit Meter (outside active fever)
    if (this.feverMoves === 0 && !this.root?.classList.contains('is-fever')) {
      this.spirit = Math.min(100, this.spirit + clearedCount * 3.8 + (this.combo > 1 ? 6 : 0));
    }

    // Endless Encore +3 moves milestone
    if (this.level.endless && this.score >= this.nextEncoreBonusAt) {
      this.movesLeft += 3;
      this.nextEncoreBonusAt += 2000;
      this.audio.fever();
      this.spawnFloat(2, 3, '+3 Moves!', 'is-big');
      this.setWhisper('Encore! Three more moves granted.', 'ecstatic');
    }

    if (clearedCount > 0) {
      const avgR = sumR / clearedCount;
      const avgC = sumC / clearedCount;
      const text = this.combo >= 2
        ? `${this.combo}× · +${scoreGain}`
        : `+${scoreGain}${blessedBonus > 1 ? ' (2×!)' : ''}`;
      this.spawnFloat(avgR, avgC, text, this.combo >= 2 ? 'is-combo' : '');
    }

    this.renderHud();

    this.schedule(() => {
      // Remove cleared cells
      for (const key of clearSet) {
        const [r, c] = key.split(',').map(Number);
        if (this.grid[r][c] && !this.grid[r][c].gear) this.grid[r][c] = null;
      }

      // Place spawned special power-ups
      for (const sp of spawns) {
        this.grid[sp.r][sp.c] = {
          id: this.nextPieceId++,
          kind: sp.kind,
          gear: false,
          hp: 0,
          special: sp.special,
          frosted: false,
          blessed: false
        };
      }

      // Apply gravity (flowing smoothly past fixed gear locks) & refill
      const enteringIds = new Set();
      for (let c = 0; c < BOARD_SIZE; c++) {
        const freeRows = [];
        for (let r = BOARD_SIZE - 1; r >= 0; r--) {
          if (!this.grid[r][c]?.gear) freeRows.push(r);
        }
        const surviving = [];
        for (const r of freeRows) {
          if (this.grid[r][c]) surviving.push(this.grid[r][c]);
        }
        for (let i = 0; i < freeRows.length; i++) {
          const r = freeRows[i];
          if (i < surviving.length) {
            this.grid[r][c] = surviving[i];
          } else {
            const np = {
              id: this.nextPieceId++,
              kind: Math.floor(Math.random() * this.level.relicCount),
              gear: false,
              hp: 0,
              special: null,
              frosted: false,
              blessed: false
            };
            this.grid[r][c] = np;
            enteringIds.add(np.id);
          }
        }
      }

      this.renderBoard(enteringIds);

      // Check follow-up cascades
      this.schedule(() => {
        const nextClusters = findMatchClusters(this.grid);
        if (nextClusters.length > 0) {
          this.resolveCascades(nextClusters, []);
        } else {
          this.finishTurn();
        }
      }, 175);
    }, 200);
  }

  damageGear(r, c) {
    const p = this.grid[r][c];
    if (!p || !p.gear) return;
    p.hp--;
    this.spawnBurst(r, c, '#f59e0b', 14);
    if (p.hp <= 0) {
      this.gearsBroken++;
      this.grid[r][c] = null;
      this.score += 350;
      this.audio.special();
      this.spawnFloat(r, c, 'Lock Broken! +350', 'is-big');
      this.triggerShake();
    } else {
      this.audio.chime();
    }
  }

  finishTurn() {
    // Trigger Midnight Waltz Fever Mode if Spirit reached 100%
    if (this.spirit >= 100 && !this.root?.classList.contains('is-fever')) {
      this.spirit = 0;
      this.feverMoves = 3;
      this.root?.classList.add('is-fever');
      this.audio.fever();
      this.spawnFloat(3, 3, 'Midnight Waltz! 3 Free Moves', 'is-big');
      this.setWhisper('Dance with me! Three free moves at 2× score!', 'ecstatic');
    } else if (this.feverMoves === 0 && this.root?.classList.contains('is-fever')) {
      this.root.classList.remove('is-fever');
      this.setWhisper('The waltz fades. Back to the mystery.', 'neutral');
    }

    // Midnight Chime modifier on Level 3 & Encore (every 5 moves)
    if (this.level.midnightChime && this.movesTaken > 0 && this.movesTaken % 5 === 0) {
      this.triggerMidnightChime();
    }

    // Wandering phantoms arrive every 3 moves (keeps board haunted & exciting!)
    if (this.movesTaken > 0 && this.movesTaken % 3 === 0) {
      this.spawnPhantoms(1);
    }

    this.busy = false;
    this.renderHud();

    // Check Victory (non-endless levels)
    if (!this.level.endless && this.areAllGoalsComplete()) {
      this.completeLevel(true);
      return;
    }

    // Check Defeat
    if (this.movesLeft <= 0 && this.feverMoves === 0) {
      if (this.level.endless) {
        this.completeLevel(true);
      } else {
        this.completeLevel(false);
      }
      return;
    }

    // Guarantee playable board
    if (findValidMoves(this.grid).length === 0) {
      this.shuffleBoard();
    }

    this.renderBoard();
    this.resetIdleHint();
    if (this.movesLeft <= 4 && this.feverMoves === 0) {
      this.setWhisper('Only a few moves remain. Make every swap count.', 'warning');
    }
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'neon-drift' });
  }

  triggerMidnightChime() {
    this.audio.chime();
    this.triggerShake();
    const candidates = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = this.grid[r][c];
        if (p && !p.gear && !p.special && !p.frosted && !p.blessed) candidates.push([r, c]);
      }
    }
    // Bless 2 random tiles with 2x Gold
    for (let i = 0; i < 2 && candidates.length > 0; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const [br, bc] = candidates.splice(idx, 1)[0];
      this.grid[br][bc].blessed = true;
      this.spawnBurst(br, bc, '#f3d796', 12);
    }
    // Frost 1 tile
    if (candidates.length > 0 && !this.level.endless) {
      const idx = Math.floor(Math.random() * candidates.length);
      const [fr, fc] = candidates[idx];
      this.grid[fr][fc].frosted = true;
      this.spawnBurst(fr, fc, '#bae6fd', 12);
    }
    this.spawnFloat(1, 3, 'Midnight Chime!', 'is-big');
    this.setWhisper('Midnight tolls! Two relics blessed with 2× gold.', 'neutral');
  }

  getGoalProgress(goal) {
    switch (goal.type) {
      case 'wax': return this.waxBroken;
      case 'mirror': return this.mirrorsBroken;
      case 'key': return this.keysCollected;
      case 'gear': return this.gearsBroken;
      case 'score': return this.score;
      default: return 0;
    }
  }

  areAllGoalsComplete() {
    return this.level.goals.every((g) => this.getGoalProgress(g) >= g.target);
  }

  computeStars() {
    const [s1, s2, s3] = this.level.starThresholds;
    if (this.score >= s3) return 3;
    if (this.score >= s2) return 2;
    if (this.score >= s1 || (!this.level.endless && this.areAllGoalsComplete())) return 1;
    return 0;
  }

  completeLevel(won) {
    this.busy = true;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.root?.classList.remove('is-fever');

    let bonusVc = 0;
    const stars = won ? Math.max(1, this.computeStars()) : 0;

    if (won) {
      this.audio.victory();
      if (!this.level.endless) {
        bonusVc = Math.round(this.movesLeft * this.runStake * 0.14 + stars * this.runStake * 0.25);
        this.score += this.movesLeft * 120;
      } else {
        bonusVc = Math.round(stars * this.runStake * 0.35);
      }
      this.balance += bonusVc;
      this.runPayout += bonusVc;
      this.progress.totalWins++;
      if (this.levelIdx >= this.progress.unlockedLevel && this.levelIdx + 1 < LEVELS.length) {
        this.progress.unlockedLevel = this.levelIdx + 1;
      }
      this.progress.bestStars[this.level.slug] = Math.max(this.progress.bestStars[this.level.slug] || 0, stars);
    } else {
      this.audio.defeat();
    }

    this.progress.bestScores[this.level.slug] = Math.max(this.progress.bestScores[this.level.slug] || 0, this.score);
    saveProgress(this.progress);

    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'neon-drift' });
    this.emitUI('vip:round', {
      gameId: this.manifest?.id || 'neon-drift',
      bet: this.runStake,
      payout: this.runPayout
    });

    this.renderHud();
    this.showOverlay(won ? 'VICTORY' : 'DEFEAT', { stars, bonusVc });
  }

  renderHud() {
    if (!this.root) return;
    if (this.chamberSubEl) this.chamberSubEl.textContent = `${this.level.subtitle} · ${this.level.name}`;
    if (this.topBalanceEl) this.topBalanceEl.textContent = `${this.balance.toLocaleString()} VC`;
    if (this.topPayoutEl) this.topPayoutEl.textContent = `+${this.runPayout.toLocaleString()} VC`;

    if (this.feverMoves > 0) {
      if (this.movesLabelEl) this.movesLabelEl.textContent = 'Free Waltz';
      if (this.movesValEl) {
        this.movesValEl.textContent = String(this.feverMoves);
        this.movesValEl.className = 'pd-moves-num is-fever';
      }
      this.feverBannerEl?.classList.add('is-visible');
      if (this.feverBannerEl) this.feverBannerEl.textContent = `Midnight Waltz · ${this.feverMoves} Free Moves · 2× Score`;
    } else {
      if (this.movesLabelEl) this.movesLabelEl.textContent = 'Moves Left';
      if (this.movesValEl) {
        this.movesValEl.textContent = String(this.movesLeft);
        this.movesValEl.className = 'pd-moves-num' + (this.movesLeft <= 5 ? ' is-low' : '');
      }
      this.feverBannerEl?.classList.remove('is-visible');
    }

    if (this.goalsEl) {
      const rows = this.level.goals.map((g) => {
        const cur = Math.min(g.target, this.getGoalProgress(g));
        const done = this.getGoalProgress(g) >= g.target;
        const row = document.createElement('div');
        row.className = 'pd-goal-row' + (done ? ' is-done' : '');

        const left = document.createElement('span');
        left.className = 'pd-goal-name';
        const swatch = document.createElement('span');
        swatch.className = 'pd-goal-swatch';
        swatch.style.background = g.color;
        const txt = document.createElement('span');
        txt.textContent = g.label;
        left.append(swatch, txt);

        const prog = document.createElement('span');
        prog.className = 'pd-goal-progress';
        prog.textContent = done ? 'Done' : `${cur}/${g.target}`;
        row.append(left, prog);
        return row;
      });
      this.goalsEl.replaceChildren(...rows);
    }

    const pct = this.feverMoves > 0 ? 100 : Math.min(100, Math.round(this.spirit));
    if (this.meterPctEl) this.meterPctEl.textContent = this.feverMoves > 0 ? 'Active' : `${pct}%`;
    if (this.meterFillEl) this.meterFillEl.style.width = `${pct}%`;

    if (this.chimeBoxEl) {
      if (this.level.midnightChime) {
        const until = 5 - (this.movesTaken % 5);
        this.chimeBoxEl.hidden = false;
        this.chimeBoxEl.textContent = `Midnight Chime in ${until} move${until === 1 ? '' : 's'}`;
      } else {
        this.chimeBoxEl.hidden = true;
      }
    }

    if (this.phantomCountEl) {
      this.phantomCountEl.textContent = String(this.phantomsBanished);
    }

    if (this.scoreValEl) this.scoreValEl.textContent = this.score.toLocaleString();
    if (this.bestScoreValEl) this.bestScoreValEl.textContent = (this.progress.bestScores[this.level.slug] || 0).toLocaleString();
    if (this.comboValEl) this.comboValEl.textContent = `${this.bestCombo}×`;
    if (this.payoutValEl) this.payoutValEl.textContent = `+${this.runPayout.toLocaleString()}`;

    const lit = this.computeStars();
    if (this.starEls) {
      this.starEls.forEach((el, idx) => el.classList.toggle('is-lit', idx < lit));
    }
  }

  resumeGame() {
    this.screen = 'PLAYING';
    this.setOverlayVisible(false);
    this.resetIdleHint();
  }

  showOverlay(type, meta = {}) {
    this.screen = type;
    if (!this.overlayEl) return;
    if (this.idleTimer) clearTimeout(this.idleTimer);

    const card = document.createElement('div');
    card.className = 'pd-overlay-card';

    if (type === 'TITLE_MENU') {
      const art = document.createElement('img');
      art.className = 'pd-overlay-art';
      art.src = '/assets/phantom-duchess/crest.jpg';
      art.alt = 'Phantom Duchess Heirloom Crest';

      const h = document.createElement('h3');
      h.className = 'pd-overlay-title';
      h.textContent = 'Phantom Duchess';

      const kicker = document.createElement('p');
      kicker.className = 'pd-overlay-kicker';
      kicker.textContent = 'Ravencrest Manor · Match-3 Quest';

      const copy = document.createElement('p');
      copy.className = 'pd-overlay-copy';
      copy.textContent = 'Match Victorian relics across three haunted chambers, unleash spectral beams and lantern bombs, and trigger the Midnight Waltz fever round for 2× rewards.';

      const betWrap = document.createElement('div');
      betWrap.className = 'pd-title-bet';
      this.titleBetLabelEl = document.createElement('span');
      this.titleBetLabelEl.className = 'pd-title-bet-label';
      this.titleBetLabelEl.textContent = `Choose Run Wager · Balance: ${this.balance.toLocaleString()} VC`;
      this.titleBetGrid = document.createElement('div');
      this.titleBetGrid.className = 'pd-bet-grid';
      this.titleBetGrid.style.width = '100%';
      this.renderBetButtons(this.titleBetGrid, false);
      betWrap.append(this.titleBetLabelEl, this.titleBetGrid);

      const actions = document.createElement('div');
      actions.className = 'pd-overlay-actions';
      this.titlePlayBtn = this.makeButton(`Play (${this.bet} VC)`, 'pd-btn pd-btn--primary', () => this.startLevel(this.progress.unlockedLevel));
      actions.append(
        this.titlePlayBtn,
        this.makeButton('Levels', 'pd-btn', () => this.showOverlay('LEVEL_SELECT')),
        this.makeButton('How to Play', 'pd-btn pd-btn--ghost', () => this.showOverlay('HELP'))
      );

      card.append(art, h, kicker, copy, betWrap, actions);
    } else if (type === 'LEVEL_SELECT') {
      const h = document.createElement('h3');
      h.className = 'pd-overlay-title';
      h.textContent = 'Choose Chamber';
      const grid = document.createElement('div');
      grid.className = 'pd-level-grid';

      LEVELS.forEach((lv, idx) => {
        const unlocked = idx <= this.progress.unlockedLevel;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pd-level-card';
        btn.disabled = !unlocked;
        const img = document.createElement('img');
        img.className = 'pd-level-thumb';
        img.src = lv.thumb;
        img.alt = lv.name;
        const metaWrap = document.createElement('div');
        metaWrap.className = 'pd-level-meta';
        const name = document.createElement('div');
        name.className = 'pd-level-name';
        name.textContent = `${lv.subtitle}: ${lv.name}`;
        const desc = document.createElement('div');
        desc.className = 'pd-level-desc';
        desc.textContent = unlocked ? lv.description : 'Complete the previous chamber to unlock';
        const best = document.createElement('div');
        best.className = 'pd-level-best';
        const bs = this.progress.bestScores[lv.slug] || 0;
        const st = this.progress.bestStars[lv.slug] || 0;
        best.textContent = bs > 0 ? `Best ${bs.toLocaleString()} · ${'★'.repeat(st)}${'☆'.repeat(3 - st)}` : (unlocked ? `${lv.moves} moves` : 'Locked');
        metaWrap.append(name, desc, best);
        btn.append(img, metaWrap);
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.startLevel(idx);
        });
        grid.append(btn);
      });

      const actions = document.createElement('div');
      actions.className = 'pd-overlay-actions';
      actions.append(this.makeButton('Back', 'pd-btn pd-btn--ghost', () => {
        if (this.movesTaken > 0 && this.movesLeft > 0) this.resumeGame();
        else this.showOverlay('TITLE_MENU');
      }));
      card.append(h, grid, actions);
    } else if (type === 'HELP') {
      const h = document.createElement('h3');
      h.className = 'pd-overlay-title';
      h.textContent = 'How to Play';
      const grid = document.createElement('div');
      grid.className = 'pd-help-grid';
      const tips = [
        ['Match & Cascade', 'Swap two adjacent relics by clicking or dragging to line up 3 or more of a kind.'],
        ['Power-Ups', 'Match 4 for a Spectral Beam, L/T for a Lantern Bomb, or 5 for a Wild Rose. Swap two specials together for mega combos!'],
        ['Midnight Waltz', 'Fill the Spirit Meter to earn 3 free moves with a 2× score multiplier.'],
        ['Controls', 'Mouse/touch click or drag. Keyboard: Arrow keys + Enter, H for Hint, P for Pause, M for Sound.']
      ];
      for (const [t, d] of tips) {
        const box = document.createElement('div');
        box.className = 'pd-help-item';
        const st = document.createElement('strong');
        st.textContent = t;
        box.append(st, document.createTextNode(d));
        grid.append(box);
      }
      const actions = document.createElement('div');
      actions.className = 'pd-overlay-actions';
      actions.append(this.makeButton('Back', 'pd-btn pd-btn--primary', () => {
        if (this.movesTaken > 0 && this.movesLeft > 0) this.resumeGame();
        else this.showOverlay('TITLE_MENU');
      }));
      card.append(h, grid, actions);
    } else if (type === 'PAUSED') {
      const h = document.createElement('h3');
      h.className = 'pd-overlay-title';
      h.textContent = 'Paused';
      const copy = document.createElement('p');
      copy.className = 'pd-overlay-copy';
      copy.textContent = `${this.level.subtitle}: ${this.level.name} — ${this.movesLeft} moves remaining.`;
      const actions = document.createElement('div');
      actions.className = 'pd-overlay-actions';
      actions.append(
        this.makeButton('Resume', 'pd-btn pd-btn--primary', () => this.resumeGame()),
        this.makeButton('Restart', 'pd-btn', () => this.startLevel(this.levelIdx)),
        this.makeButton('Levels', 'pd-btn pd-btn--ghost', () => this.showOverlay('LEVEL_SELECT'))
      );
      card.append(h, copy, actions);
    } else if (type === 'VICTORY' || type === 'DEFEAT') {
      const won = type === 'VICTORY';
      const art = document.createElement('img');
      art.className = 'pd-overlay-art';
      art.src = won ? '/assets/phantom-duchess/portrait.jpg' : '/assets/phantom-duchess/crest.jpg';
      art.alt = won ? 'Victory' : 'Run Complete';

      const h = document.createElement('h3');
      h.className = 'pd-overlay-title';
      h.textContent = won ? (this.level.endless ? 'Waltz Complete' : 'Chamber Cleared') : 'Out of Moves';

      const stars = meta.stars || 0;
      const starRow = document.createElement('div');
      starRow.className = 'pd-star-row';
      for (let i = 0; i < 3; i++) {
        const s = createStarSvg();
        if (i < stars) s.classList.add('is-lit');
        starRow.append(s);
      }

      const summary = document.createElement('div');
      summary.className = 'pd-summary-grid';
      const addBox = (lbl, val, teal = false) => {
        const b = document.createElement('div');
        b.className = 'pd-summary-box';
        const l = document.createElement('span');
        l.className = 'pd-summary-label';
        l.textContent = lbl;
        const v = document.createElement('span');
        v.className = 'pd-summary-val' + (teal ? ' is-teal' : '');
        v.textContent = val;
        b.append(l, v);
        summary.append(b);
      };
      addBox('Score', this.score.toLocaleString());
      addBox('Max Combo', `${this.bestCombo}×`);
      addBox('VC Payout', `+${this.runPayout.toLocaleString()}`, true);

      const copy = document.createElement('p');
      copy.className = 'pd-overlay-copy';
      copy.textContent = won
        ? (meta.bonusVc > 0 ? `Bonus awarded: +${meta.bonusVc.toLocaleString()} VC. The next chamber awaits.` : 'Splendidly played!')
        : 'Close run! Try matching four or five relics early to clear obstacles faster.';

      const actions = document.createElement('div');
      actions.className = 'pd-overlay-actions';
      if (won && this.levelIdx + 1 < LEVELS.length) {
        actions.append(this.makeButton('Next Level', 'pd-btn pd-btn--primary', () => this.startLevel(this.levelIdx + 1)));
        actions.append(this.makeButton('Replay', 'pd-btn', () => this.startLevel(this.levelIdx)));
      } else {
        actions.append(this.makeButton('Play Again', 'pd-btn pd-btn--primary', () => this.startLevel(this.levelIdx)));
      }
      actions.append(this.makeButton('Levels', 'pd-btn pd-btn--ghost', () => this.showOverlay('LEVEL_SELECT')));

      card.append(art, h, starRow, summary, copy, actions);
    }

    this.overlayEl.replaceChildren(card);
    this.setOverlayVisible(true);
  }

  triggerShake() {
    if (this.reducedMotion || !this.boardFrameEl) return;
    this.boardFrameEl.classList.remove('is-shaking');
    void this.boardFrameEl.offsetWidth;
    this.boardFrameEl.classList.add('is-shaking');
  }

  spawnFloat(row, col, text, extraClass = '') {
    if (!this.floatLayerEl) return;
    const el = document.createElement('div');
    el.className = `pd-float-text ${extraClass}`.trim();
    el.textContent = text;
    el.style.left = `${((col + 0.5) / BOARD_SIZE) * 100}%`;
    el.style.top = `${((row + 0.5) / BOARD_SIZE) * 100}%`;
    this.floatLayerEl.append(el);
    setTimeout(() => el.remove(), 980);
  }

  spawnRisingGhost(row, col, variant = 0) {
    if (!this.floatLayerEl || this.reducedMotion) return;
    const ghost = createPhantomSvg(variant, 'pd-rising-ghost');
    ghost.style.left = `${((col + 0.5) / BOARD_SIZE) * 100}%`;
    ghost.style.top = `${((row + 0.5) / BOARD_SIZE) * 100}%`;
    this.floatLayerEl.append(ghost);
    setTimeout(() => ghost.remove(), 1180);
  }

  spawnRing(row, col, color = '#5eead4') {
    if (this.reducedMotion || !this.fxCanvas) return;
    this.rings.push({
      x: (col + 0.5) / BOARD_SIZE,
      y: (row + 0.5) / BOARD_SIZE,
      r: 0.02,
      life: 1,
      color
    });
  }

  spawnBurst(row, col, color, count = 10) {
    if (this.reducedMotion || !this.fxCanvas) return;
    const cx = (col + 0.5) / BOARD_SIZE;
    const cy = (row + 0.5) / BOARD_SIZE;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.16 + Math.random() * 0.42;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.08,
        r: 2 + Math.random() * 3.2,
        life: 1,
        color
      });
    }
  }

  addBeam(dir, index, color) {
    if (this.reducedMotion || !this.fxCanvas) return;
    this.beams.push({ dir, index, color, life: 1 });
  }

  startFxLoop() {
    if (!this.fxCanvas || !this.fxCtx || typeof window === 'undefined' || !window.requestAnimationFrame) return;
    let last = performance.now();

    const tick = (now) => {
      if (!this.root) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const rect = this.fxCanvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (this.fxCanvas.width !== w || this.fxCanvas.height !== h) {
        this.fxCanvas.width = w;
        this.fxCanvas.height = h;
      }

      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, w, h);

      // Ambient drifting spectral wisps
      if (!this.reducedMotion && this.wisps) {
        for (const ws of this.wisps) {
          ws.y -= ws.vy * dt;
          ws.x += ws.vx * dt;
          if (ws.y < -0.05) {
            ws.y = 1.05;
            ws.x = Math.random();
          }
          if (ws.x < -0.04) ws.x = 1.04;
          if (ws.x > 1.04) ws.x = -0.04;
          ctx.save();
          ctx.globalAlpha = ws.alpha;
          ctx.fillStyle = ws.color;
          ctx.beginPath();
          ctx.arc(ws.x * w, ws.y * h, ws.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Expanding phantom shockwave rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.life -= dt * 1.9;
        rg.r += dt * 0.28;
        if (rg.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, rg.life * 0.85);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3 * rg.life;
        ctx.beginPath();
        ctx.arc(rg.x * w, rg.y * h, rg.r * Math.min(w, h), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw spectral beams
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt * 3.6;
        if (b.life <= 0) {
          this.beams.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.life);
        ctx.fillStyle = b.color;
        if (b.dir === 'h') {
          const y = ((b.index + 0.5) / BOARD_SIZE) * h;
          const bh = 16 * b.life;
          ctx.fillRect(0, y - bh / 2, w, bh);
        } else {
          const x = ((b.index + 0.5) / BOARD_SIZE) * w;
          const bw = 16 * b.life;
          ctx.fillRect(x - bw / 2, 0, bw, h);
        }
        ctx.restore();
      }

      // Draw spark particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt * 2.1;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.55 * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  unmount() {
    this.destroy();
  }

  destroy() {
    this.runToken++;
    this.clearTimers();
    if (this.rafId && typeof window !== 'undefined' && window.cancelAnimationFrame) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new PhantomDuchessCartridge(manifest);
}