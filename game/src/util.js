// Small shared helpers: seeded randomness (so a screenshot of step 130 is the same picture every
// run), colour arithmetic, geometry, and the canvas textures the renderer paints scenery with.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const lerp = (a, b, t) => a + (b - a) * t;

export const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

export const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

export const angleOf = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

/** Mulberry32: a tiny deterministic generator, one instance per scene. */
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(list, next) {
  return list[Math.floor(next() * list.length) % list.length];
}

/** #rrggbb plus alpha -> rgba(). */
export function rgba(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Blend two #rrggbb colours. */
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`;
}

/** A colour for a 0..1 load, throttled through green, amber and red. */
export function loadColour(load) {
  if (load < 0.45) return mix('#8fc98a', '#e7c368', load / 0.45);
  if (load < 0.78) return mix('#e7c368', '#e08b45', (load - 0.45) / 0.33);
  return mix('#e08b45', '#e0554a', clamp((load - 0.78) / 0.22, 0, 1));
}

/** A fresh offscreen canvas. */
export function canvasOf(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

/**
 * A 256x256 tile of warm earth: speckled grains and a few pebbles, tiled by the renderer as a
 * pattern. Made once at boot, then reused, so the ground costs nothing per frame.
 */
export function earthTile(next) {
  const c = canvasOf(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#6a4732';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = next() * 256;
    const y = next() * 256;
    const r = 0.5 + next() * 1.6;
    const shade = next();
    g.fillStyle = shade < 0.5 ? 'rgba(122,84,56,0.55)' : shade < 0.82 ? 'rgba(58,39,28,0.5)' : 'rgba(158,116,82,0.4)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = next() * 256;
    const y = next() * 256;
    const r = 2 + next() * 4;
    g.fillStyle = 'rgba(88,62,44,0.55)';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.7, next() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/** A 128x128 sandstone brick face with grain, tiled across each block. */
export function brickTile(next, base) {
  const c = canvasOf(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const x = next() * 128;
    const y = next() * 128;
    g.fillStyle = next() < 0.5 ? 'rgba(255,235,205,0.10)' : 'rgba(90,58,34,0.12)';
    g.fillRect(x, y, 1 + next() * 3, 1 + next() * 2);
  }
  g.strokeStyle = 'rgba(90,58,34,0.20)';
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const y = next() * 128;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y + (next() - 0.5) * 6);
    g.stroke();
  }
  return c;
}

/** Oak: a 128x64 tile of grain lines, repeated along a beam. */
export function woodTile(next) {
  const c = canvasOf(128, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#b57d42';
  g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 46; i++) {
    const y = next() * 64;
    g.strokeStyle = next() < 0.55 ? 'rgba(122,80,40,0.34)' : 'rgba(214,168,116,0.26)';
    g.lineWidth = 0.6 + next() * 1.5;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 128; x += 16) {
      g.lineTo(x, y + Math.sin((x / 128) * Math.PI * 2 + next()) * 2.4);
    }
    g.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const x = next() * 128;
    const y = next() * 64;
    g.strokeStyle = 'rgba(96,62,32,0.4)';
    g.beginPath();
    g.ellipse(x, y, 3 + next() * 4, 1.6 + next() * 2, 0, 0, Math.PI * 2);
    g.stroke();
  }
  return c;
}

/** Granite for boulders: mottled grey with darker flecks. */
export function graniteTile(next) {
  const c = canvasOf(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#a8a49b';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 900; i++) {
    const x = next() * 64;
    const y = next() * 64;
    const s = next();
    g.fillStyle = s < 0.4 ? 'rgba(120,116,108,0.5)' : s < 0.75 ? 'rgba(196,192,182,0.5)' : 'rgba(88,86,80,0.4)';
    g.fillRect(x, y, 1 + next() * 2, 1 + next() * 2);
  }
  return c;
}

/** A soft radial blob used for dust puffs and the sun's halo. */
export function radial(fill, size = 128) {
  const c = canvasOf(size, size);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, fill);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Round a value to the build grid. */
export const snap = (v, grid) => Math.round(v / grid) * grid;

/** Points along a rope, sagging under its own weight: used to draw slack lines. */
export function sagLine(ax, ay, bx, by, sag, steps = 14) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(ax, bx, t);
    const y = lerp(ay, by, t) + Math.sin(t * Math.PI) * sag;
    pts.push([x, y]);
  }
  return pts;
}
