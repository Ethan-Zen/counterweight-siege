// The interface: the wordmark and the readouts along the top, the build palette down the left,
// the contract card on the right, and the result sheet that closes a shot. All of it is drawn in
// screen space at the canvas's own resolution, so type stays sharp at any window size.

import { PARTS, ORDER, LEVELS, PALETTE } from './config.js';
import { clamp, rgba } from './util.js';

const DISPLAY = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const UI = 'system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const MONO = '"SF Mono", ui-monospace, "Cascadia Mono", Menlo, monospace';

export class Hud {
  constructor() {
    this.tiles = [];
    this.buttons = [];
  }

  /** Screen-space frame: sets the identity transform at the canvas's device scale. */
  begin(ctx, width, height, dpr) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
  }

  panel(ctx, x, y, w, h, opts = {}) {
    const r = opts.radius ?? 10;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = opts.fill ?? 'rgba(13,17,25,0.80)';
    ctx.fill();
    if (opts.stroke !== false) {
      ctx.strokeStyle = opts.strokeColor ?? 'rgba(242,225,200,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (opts.glow) {
      ctx.strokeStyle = rgba(PALETTE.accent, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  label(ctx, text, x, y, size, colour, opts = {}) {
    ctx.save();
    ctx.font = `${opts.weight ?? 500} ${size}px ${opts.font ?? UI}`;
    ctx.fillStyle = colour;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = opts.baseline ?? 'alphabetic';
    if (opts.spacing != null) ctx.letterSpacing = `${opts.spacing}px`;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // ------------------------------------------------------------------ chrome

  drawChrome(ctx, state) {
    const { width } = this;
    // a scrim so the type holds over a bright sky
    const g = ctx.createLinearGradient(0, 0, 0, 116);
    g.addColorStop(0, 'rgba(10,13,20,0.82)');
    g.addColorStop(1, 'rgba(10,13,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, 116);

    ctx.save();
    ctx.font = `600 18px ${DISPLAY}`;
    ctx.letterSpacing = '3.4px';
    ctx.fillStyle = '#f6ecdd';
    ctx.fillText('COUNTERWEIGHT', 24, 40);
    ctx.letterSpacing = '0px';
    ctx.font = `400 11px ${UI}`;
    ctx.fillStyle = 'rgba(240,220,190,0.62)';
    ctx.fillText('SIEGE PHYSICS SANDBOX', 26, 56);
    ctx.restore();

    // rule and level name
    ctx.fillStyle = 'rgba(242,225,200,0.22)';
    ctx.fillRect(252, 16, 1, 40);
    this.label(ctx, state.level.name.toUpperCase(), 268, 32, 11.5, 'rgba(246,236,221,0.92)', { spacing: 2.2 });
    this.label(ctx, state.level.subtitle, 268, 50, 12.5, 'rgba(228,208,184,0.6)');

    // the three contracts, as small numbered tabs
    LEVELS.forEach((l, i) => {
      const active = l.id === state.level.id;
      const x = 268 + i * 26;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + 9, 66, 9, 0, Math.PI * 2);
      ctx.fillStyle = active ? rgba(PALETTE.accentDeep, 0.9) : 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.font = `600 10px ${UI}`;
      ctx.fillStyle = active ? '#241505' : 'rgba(240,220,190,0.6)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), x + 9, 66.5);
      ctx.restore();
    });

    this.drawStats(ctx, state);
  }

  drawStats(ctx, state) {
    const chips = [
      { k: 'MODE', v: state.mode === 'build' ? 'BUILD' : 'LIVE', tone: state.mode === 'build' ? '#f0d6ac' : PALETTE.accent },
      { k: 'BUDGET', v: `$${Math.max(0, state.rig.remaining)}`, tone: state.rig.remaining < 60 ? PALETTE.bad : '#f2e6d4' },
      { k: 'SPENT', v: `$${state.rig.spent}`, tone: 'rgba(240,226,206,0.72)' },
      { k: 'BLOCKS', v: `${state.stats.toppled}/${state.stats.bricks}`, tone: '#f2e6d4' },
      { k: 'RANGE', v: state.stats.range ? `${state.stats.range.toFixed(0)} m` : '—', tone: '#f2e6d4' },
    ];
    let x = this.width - 20;
    for (let i = chips.length - 1; i >= 0; i--) {
      const c = chips[i];
      ctx.save();
      ctx.font = `500 9.5px ${UI}`;
      const vw = ctx.measureText(c.v).width;
      const w = Math.max(74, vw + 34);
      x -= w;
      this.panel(ctx, x, 14, w, 44, { radius: 8, fill: 'rgba(12,16,23,0.66)' });
      this.label(ctx, c.k, x + 10, 29, 8.5, 'rgba(234,214,190,0.52)', { spacing: 1.4 });
      this.label(ctx, c.v, x + 10, 46, 15, c.tone, { font: MONO, weight: 600 });
      x -= 8;
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ palette

  drawToolbar(ctx, state) {
    const x = 18;
    const top = 92;
    this.tiles = [];
    this.panel(ctx, x, top, 92, 412, { radius: 12, fill: 'rgba(12,16,23,0.78)' });
    this.label(ctx, 'PARTS', x + 12, top + 20, 8.5, 'rgba(234,214,190,0.55)', { spacing: 2 });

    ORDER.forEach((key, i) => {
      const spec = PARTS[key];
      const ty = top + 28 + i * 52;
      const active = state.part === key;
      this.tiles.push({ key, x, y: ty, w: 92, h: 50 });
      if (active) {
        this.panel(ctx, x + 5, ty, 82, 48, { radius: 8, fill: 'rgba(240,165,94,0.20)', glow: true });
      }
      this.partIcon(ctx, key, x + 24, ty + 25, 13, active);
      this.label(ctx, spec.short, x + 44, ty + 22, 9.5, active ? '#fff0dc' : 'rgba(238,222,200,0.78)', { spacing: 1 });
      this.label(ctx, `$${spec.cost}`, x + 44, ty + 37, 10.5, active ? PALETTE.accent : 'rgba(220,198,170,0.55)', { font: MONO });
    });

    // fire and clear
    const fy = top + 24 + 6 * 52;
    this.buttons = [];
    this.buttons.push({ id: 'fire', x: x + 6, y: fy, w: 80, h: 48 });
    const canFire = !state.rig.fired && state.rig.parts.some((p) => p.owner === 'engine');
    this.panel(ctx, x + 6, fy, 80, 48, {
      radius: 9,
      fill: canFire ? 'rgba(240,165,94,0.92)' : 'rgba(240,165,94,0.22)',
      stroke: false,
    });
    this.label(ctx, 'FIRE', x + 46, fy + 29, 13, canFire ? '#2a1706' : 'rgba(42,23,6,0.65)', {
      font: DISPLAY, weight: 700, align: 'center', spacing: 2.4,
    });
    this.label(ctx, 'space', x + 46, fy + 41, 8.5, canFire ? 'rgba(42,23,6,0.7)' : 'rgba(42,23,6,0.5)', { align: 'center' });
  }

  partIcon(ctx, key, cx, cy, s, active) {
    ctx.save();
    ctx.translate(cx, cy);
    const stroke = active ? '#ffe6c8' : 'rgba(236,220,198,0.75)';
    ctx.strokeStyle = stroke;
    ctx.fillStyle = active ? 'rgba(255,214,170,0.28)' : 'rgba(236,220,198,0.14)';
    ctx.lineWidth = 1.4;
    if (key === 'wood' || key === 'steel') {
      ctx.beginPath();
      ctx.rect(-s, -s * 0.34, s * 2, s * 0.68);
      ctx.fill();
      ctx.stroke();
      if (key === 'steel') {
        ctx.beginPath();
        ctx.moveTo(-s + 2, -s * 0.16);
        ctx.lineTo(s - 2, -s * 0.16);
        ctx.moveTo(-s + 2, s * 0.16);
        ctx.lineTo(s - 2, s * 0.16);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-s + 3, -s * 0.08);
        ctx.lineTo(s - 3, -s * 0.08);
        ctx.moveTo(-s + 3, s * 0.1);
        ctx.lineTo(s - 3, s * 0.1);
        ctx.stroke();
      }
    } else if (key === 'rope') {
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.5);
      ctx.bezierCurveTo(-s * 0.4, s * 0.6, s * 0.4, -s * 0.6, s, s * 0.5);
      ctx.stroke();
    } else if (key === 'weight') {
      ctx.beginPath();
      ctx.rect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, -s * 0.2);
      ctx.lineTo(s * 0.7, -s * 0.2);
      ctx.stroke();
    } else if (key === 'boulder') {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (key === 'wheel') {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.78);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Which palette tile, if any, is under a screen point. */
  tileAt(x, y) {
    for (const t of this.tiles) if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t.key;
    for (const b of this.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    return null;
  }

  // ------------------------------------------------------------------ contract card

  drawContract(ctx, state) {
    const w = 216;
    const x = this.width - w - 18;
    const y = 92;
    const h = 152;
    this.panel(ctx, x, y, w, h, { radius: 12 });
    this.label(ctx, 'CONTRACT', x + 14, y + 22, 8.5, 'rgba(234,214,190,0.55)', { spacing: 2 });
    this.label(ctx, state.level.name, x + 14, y + 45, 17, '#f7eddd', { font: DISPLAY, weight: 600 });
    this.wrap(ctx, state.level.brief, x + 14, y + 64, w - 28, 13.5, 'rgba(228,208,184,0.66)', 3);

    const par = state.level.par;
    const met = state.stats.toppled >= par;
    ctx.fillStyle = 'rgba(242,225,200,0.10)';
    ctx.fillRect(x + 14, y + h - 34, w - 28, 1);
    this.label(ctx, 'PAR', x + 14, y + h - 16, 9, 'rgba(234,214,190,0.5)', { spacing: 1.4 });
    this.label(ctx, `${par} blocks`, x + 52, y + h - 16, 11, 'rgba(240,226,206,0.85)', { font: MONO });
    this.label(ctx, met ? 'MET' : 'NOT YET', x + w - 16, y + h - 16, 9.5, met ? PALETTE.good : 'rgba(230,150,120,0.85)', {
      align: 'right', weight: 700, spacing: 1.2,
    });
    // a thin progress bar for the contract
    const pct = clamp(state.stats.toppled / par, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x + 14, y + h - 30, w - 28, 3);
    ctx.fillStyle = met ? PALETTE.good : PALETTE.accent;
    ctx.fillRect(x + 14, y + h - 30, (w - 28) * pct, 3);
  }

  drawLegend(ctx, state) {
    const w = 216;
    const x = this.width - w - 18;
    const y = 256;
    this.panel(ctx, x, y, w, 66, { radius: 10, fill: 'rgba(12,16,23,0.62)' });
    this.label(ctx, 'JOINT LOAD', x + 14, y + 20, 8.5, 'rgba(234,214,190,0.55)', { spacing: 2 });
    const grad = ctx.createLinearGradient(x + 14, 0, x + w - 14, 0);
    grad.addColorStop(0, '#8fc98a');
    grad.addColorStop(0.5, '#e7c368');
    grad.addColorStop(1, '#e0554a');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 14, y + 28, w - 28, 6);
    this.label(ctx, 'holding', x + 14, y + 52, 9, 'rgba(214,196,172,0.55)');
    this.label(ctx, 'tearing', x + w - 14, y + 52, 9, 'rgba(214,196,172,0.55)', { align: 'right' });
  }

  wrap(ctx, text, x, y, maxW, size, colour, maxLines = 3) {
    ctx.save();
    ctx.font = `400 ${size}px ${UI}`;
    ctx.fillStyle = colour;
    const words = String(text).split(' ');
    let line = '';
    let n = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y + n * (size + 4));
        n++;
        line = word;
        if (n >= maxLines) break;
      } else line = test;
    }
    if (n < maxLines && line) ctx.fillText(line, x, y + n * (size + 4));
    ctx.restore();
  }

  // ------------------------------------------------------------------ live readouts

  drawBuildHelp(ctx, state) {
    if (state.mode !== 'build') return;
    const text = state.hovering ? 'drag between joints to cut a beam  ·  click to set a block  ·  right-click to pull a part' : 'drag between joints to cut a beam  ·  1-6 picks a part  ·  space fires';
    this.label(ctx, text, 20, this.height - 18, 11.5, 'rgba(240,226,206,0.55)');
  }

  drawShotClock(ctx, state) {
    if (state.mode !== 'test') return;
    const t = state.rig.time;
    const w = 168;
    const x = this.width / 2 - w / 2;
    this.panel(ctx, x, 90, w, 30, { radius: 15, fill: 'rgba(12,16,23,0.7)' });
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + 18, 105, 4, 0, Math.PI * 2);
    ctx.fillStyle = state.rig.done ? 'rgba(200,190,175,0.5)' : PALETTE.bad;
    ctx.fill();
    ctx.restore();
    this.label(ctx, state.rig.done ? 'SHOT COMPLETE' : `IN FLIGHT  ${t.toFixed(1)}s`, x + 30, 109.5, 10.5, 'rgba(240,226,206,0.85)', { spacing: 1.2 });
  }

  /** The toast that names what just happened. */
  drawToast(ctx, state) {
    if (!state.toast) return;
    const age = state.rig.time - state.toast.at;
    if (age > 3.4) return;
    const alpha = age < 2.6 ? 1 : 1 - (age - 2.6) / 0.8;
    const y = 150;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const text = state.toast.text;
    ctx.font = `600 26px ${DISPLAY}`;
    const w = ctx.measureText(text).width + 56;
    this.panel(ctx, this.width / 2 - w / 2, y, w, 54, { radius: 10, fill: 'rgba(13,17,25,0.86)', glow: true });
    this.label(ctx, text, this.width / 2, y + 35, 26, '#ffe9cd', { font: DISPLAY, weight: 600, align: 'center', spacing: 1.6 });
    ctx.restore();
  }

  /** The result sheet: what the shot did, and whether the contract was met. */
  drawResult(ctx, state) {
    if (!state.resultOpen) return;
    // The sheet sits to the left of the stage on purpose: the wreck the shot made stays in
    // frame beside it, which is the whole point of showing a result at all.
    const w = 520;
    const h = 336;
    const x = 40;
    const y = Math.max(96, this.height / 2 - h / 2 - 6);
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,15,0.55)';
    ctx.fillRect(0, 0, this.width, this.height);
    this.panel(ctx, x, y, w, h, { radius: 16, fill: 'rgba(15,19,27,0.96)', strokeColor: 'rgba(242,225,200,0.22)' });

    const s = state.stats;
    const met = s.toppled >= state.level.par;
    this.label(ctx, met ? 'CONTRACT MET' : 'CONTRACT MISSED', x + 32, y + 38, 10.5, met ? PALETTE.good : '#e28a72', { spacing: 3.2, weight: 700 });
    this.label(ctx, state.level.name, x + 32, y + 72, 26, '#fbf1e2', { font: DISPLAY, weight: 600 });

    const rows = [
      ['BLOCKS BROKEN', `${s.toppled}`, `of ${s.bricks}`],
      ['RANGE', s.range ? `${s.range.toFixed(0)} m` : 'short', 'engine to impact'],
      ['ENGINE', `${Math.round(s.integrity * 100)}%`, 'parts still bolted'],
      ['BUDGET', `$${state.rig.spent}`, `of $${state.rig.budget}`],
    ];
    rows.forEach((r, i) => {
      const ry = y + 102 + i * 52;
      ctx.fillStyle = 'rgba(242,225,200,0.08)';
      ctx.fillRect(x + 32, ry + 10, w - 64, 1);
      // the caption carries its own unit, so a short figure never crowds a stray label
      this.label(ctx, `${r[0]}  ·  ${r[2]}`, x + 32, ry, 9.5, 'rgba(234,214,190,0.5)', { spacing: 1.6 });
      this.label(ctx, r[1], x + 32, ry + 32, 23, '#f7eddd', { font: DISPLAY, weight: 600 });
    });

    // stars: how much of the contract the shot delivered
    const stars = s.toppled >= state.level.par ? (s.integrity > 0.95 ? 3 : 2) : s.toppled > state.level.par / 2 ? 1 : 0;
    for (let i = 0; i < 3; i++) {
      this.star(ctx, x + w - 44 - i * 34, y + h - 30, 13, i < stars);
    }
    this.label(ctx, 'R  reset the bench      SPACE  fire again', x + 32, y + h - 24, 10.5, 'rgba(226,206,182,0.6)');
    ctx.restore();
  }

  star(ctx, cx, cy, r, filled) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.44;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      to(i === 0 ? 'moveTo' : 'lineTo', Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = '#f6c172';
      ctx.fill();
    }
    ctx.strokeStyle = filled ? '#f6c172' : 'rgba(240,226,206,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    function to(fn, x, y) {
      ctx[fn](x, y);
    }
  }
}
