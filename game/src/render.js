// The world painter. Everything here draws state it is handed and never changes it, in one pass
// from the far sky to the near dust, so a frame is a function of the rig and nothing else.

import { PALETTE, WORLD, CAMERA, PARTS } from './config.js';
import { clamp, lerp, rgba, mix, loadColour, sagLine, earthTile, brickTile, woodTile, graniteTile, radial } from './util.js';

export class Renderer {
  constructor(canvas, rig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rig = rig;
    this.camera = { ...CAMERA };
    this.shake = 0;
    this.zoom = 1;
    this.buildTextures();
  }

  /** Tiles are made once from the rig's own seed, so the ground looks the same every run. */
  buildTextures() {
    const next = this.rig.random;
    this.earth = this.ctx.createPattern(earthTile(next), 'repeat');
    this.granite = this.ctx.createPattern(graniteTile(next), 'repeat');
    this.wood = this.ctx.createPattern(woodTile(next), 'repeat');
    this.brick = [];
    for (let i = 0; i < 4; i++) this.brick.push(this.ctx.createPattern(brickTile(next, i % 2 ? PALETTE.brick : PALETTE.brickAlt), 'repeat'));
    this.dustSprite = radial('rgba(226,205,175,0.55)', 128);
    this.glow = radial('rgba(255,205,140,0.5)', 128);
  }

  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.dpr = dpr;
    this.view = { width, height };
  }

  /** Fit the stage into the window, centred, with a little air around it. */
  begin(shake = 0) {
    const { ctx, view } = this;
    const scale = Math.min(view.width / this.camera.width, view.height / this.camera.height) * this.zoom;
    const ox = (view.width - this.camera.width * scale) / 2 - this.camera.x * scale;
    const oy = (view.height - this.camera.height * scale) / 2 - this.camera.y * scale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (shake > 0.01) {
      const jitter = shake * 9;
      ctx.translate(Math.sin(this.rig.time * 91) * jitter, Math.cos(this.rig.time * 77) * jitter);
    }
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    this.scale = scale;
    this.ox = ox;
    this.oy = oy;
    return scale;
  }

  /** Screen pixels back to stage coordinates, for the builder's pointer. */
  worldFromScreen(x, y) {
    return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale };
  }

  // ------------------------------------------------------------------ sky and land

  drawSky() {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, -40, 0, 700);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.30, PALETTE.skyMid);
    g.addColorStop(0.62, PALETTE.skyLow);
    g.addColorStop(1, '#eaa870');
    ctx.fillStyle = g;
    ctx.fillRect(this.camera.x - 40, this.camera.y - 60, this.camera.width + 80, this.camera.height + 120);

    // the sun, low and hot behind the far mesas, with a wide glare across the horizon
    const sx = 1010;
    const sy = 322;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(this.glow, sx - 340, sy - 340, 680, 680);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this.glow, sx - 150, sy - 150, 300, 300);
    ctx.restore();
    ctx.fillStyle = '#ffe2b0';
    ctx.beginPath();
    ctx.arc(sx, sy, 46, 0, Math.PI * 2);
    ctx.fill();


    // haze bands
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#f0b078';
    for (let i = 0; i < 4; i++) {
      const y = 300 + i * 34;
      ctx.fillRect(this.camera.x - 40, y, this.camera.width + 80, 10 + i * 3);
    }
    ctx.restore();
  }

  /** Three ridges of mesas, each paler than the one in front. */
  drawMesas() {
    const { ctx } = this;
    const ridges = [
      { y: 420, amp: 74, tone: '#4a4058', seed: 1.7, alpha: 0.75 },
      { y: 470, amp: 96, tone: '#5a4757', seed: 3.1, alpha: 0.85 },
      { y: 520, amp: 70, tone: '#6b4f52', seed: 5.3, alpha: 0.9 },
    ];
    for (const r of ridges) {
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.fillStyle = r.tone;
      ctx.beginPath();
      ctx.moveTo(-60, 900);
      for (let x = -60; x <= 1900; x += 40) {
        const h = Math.sin(x / 190 + r.seed) * r.amp + Math.sin(x / 61 + r.seed * 2) * r.amp * 0.35;
        const step = Math.round(Math.sin(x / 260 + r.seed) * 3) * 12;
        ctx.lineTo(x, r.y + step - h);
      }
      ctx.lineTo(1900, 900);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** The two banks and the gorge between them, cut from earth and layered rock. */
  drawGround() {
    const { ctx } = this;
    const { from, to, floor } = WORLD.gorge;

    // the rock the gorge is cut into, filled first so nothing pale shows through the gap. The
    // gradient runs from warm at the lip to near black at the bottom: that is what gives the
    // gorge its depth without drawing a single rock.
    const depth = ctx.createLinearGradient(0, WORLD.westTop, 0, floor + 30);
    depth.addColorStop(0, '#3d2a20');
    depth.addColorStop(0.45, '#241a15');
    depth.addColorStop(1, '#120c0a');
    ctx.fillStyle = depth;
    ctx.fillRect(from - 20, WORLD.westTop - 20, to - from + 60, 1240);

    // west bank
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-80, WORLD.westTop);
    ctx.lineTo(from, WORLD.westTop);
    ctx.lineTo(from - 6, floor);
    ctx.lineTo(from - 6, 1240);
    ctx.lineTo(-80, 1240);
    ctx.closePath();
    ctx.fillStyle = this.earth;
    ctx.fill();
    // a lip of dry grass along the top
    ctx.fillStyle = '#7d6a44';
    ctx.fillRect(-80, WORLD.westTop - 6, from - 6 + 86, 8);
    ctx.fillStyle = 'rgba(30,22,16,0.35)';
    ctx.fillRect(-80, WORLD.westTop + 2, from + 6, 5);
    ctx.restore();

    // east bank
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(to + 60, WORLD.eastTop);
    ctx.lineTo(1900, WORLD.eastTop);
    ctx.lineTo(1900, 1240);
    ctx.lineTo(to + 54, 1240);
    ctx.closePath();
    ctx.fillStyle = this.earth;
    ctx.fill();
    ctx.fillStyle = '#7d6a44';
    ctx.fillRect(to + 48, WORLD.eastTop - 6, 1900 - to, 8);
    ctx.fillStyle = 'rgba(30,22,16,0.35)';
    ctx.fillRect(to + 44, WORLD.eastTop + 2, 1900 - to, 5);
    ctx.restore();

    // the cliff faces: strata in horizontal bands, jagged where they break
    for (const side of ['west', 'east']) {
      const x0 = side === 'west' ? from : to + 60;
      const top = side === 'west' ? WORLD.westTop : WORLD.eastTop;
      ctx.save();
      ctx.beginPath();
      if (side === 'west') {
        ctx.moveTo(x0, top);
        for (let y = top; y <= floor; y += 26) {
          const jag = Math.sin(y / 37) * 7 + Math.sin(y / 11) * 3;
          ctx.lineTo(x0 - 6 + jag, y);
        }
        ctx.lineTo(x0 - 6, floor);
      } else {
        ctx.moveTo(x0, top);
        for (let y = top; y <= floor; y += 26) {
          const jag = Math.sin(y / 41 + 2) * 8 + Math.cos(y / 13) * 3;
          ctx.lineTo(x0 + 8 + jag, y);
        }
        ctx.lineTo(x0 + 8, floor);
      }
      ctx.lineTo(x0, floor);
      ctx.closePath();
      ctx.fillStyle = side === 'west' ? '#4a3628' : '#453227';
      ctx.fill();
      ctx.clip();
      for (let y = top + 10; y < floor; y += 22) {
        ctx.fillStyle = `rgba(120,86,60,${0.10 + 0.06 * Math.sin(y)})`;
        ctx.fillRect(x0 - 40, y, 90, 9);
      }
      ctx.restore();
    }

    // the gorge floor, in shadow, with a thread of water catching the light
    ctx.fillStyle = '#241b18';
    ctx.fillRect(from, floor - 22, to - from + 60, 120);
    ctx.fillStyle = 'rgba(210,150,90,0.30)';
    ctx.fillRect(from + 40, floor - 6, to - from - 20, 5);
    ctx.fillStyle = 'rgba(210,150,90,0.14)';
    ctx.fillRect(from + 90, floor + 2, to - from - 90, 3);
  }

  // ------------------------------------------------------------------ structures

  drawBricks() {
    const { ctx } = this;
    for (const b of this.rig.bricks) {
      if (!b.alive) continue;
      const { x, y } = b.body.position;
      const w = b.key === 'gate' ? 16 : b.len;
      const h = b.body.bounds.max.y - b.body.bounds.min.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.body.angle);
      if (b.key === 'gate') {
        ctx.fillStyle = '#6d4a2c';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeStyle = 'rgba(30,20,12,0.55)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-w / 2, -h / 2 + (h * i) / 3);
          ctx.lineTo(w / 2, -h / 2 + (h * i) / 3);
          ctx.stroke();
        }
      } else {
        const damaged = clamp(b.crack ?? 0, 0, 0.95);
        ctx.fillStyle = this.brick[b.idx % this.brick.length];
        ctx.globalAlpha = 0.92 + 0.08 * ((b.id % 7) / 7);
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.globalAlpha = 1;
        // mortar joint
        ctx.strokeStyle = 'rgba(232,214,188,0.30)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-w / 2 + 0.8, -h / 2 + 0.8, w - 1.6, h - 1.6);
        // a shadow along the bottom edge reads as depth
        ctx.fillStyle = 'rgba(70,44,26,0.28)';
        ctx.fillRect(-w / 2, h / 2 - 4, w, 4);
        ctx.fillStyle = 'rgba(255,238,214,0.20)';
        ctx.fillRect(-w / 2, -h / 2, w, 2.4);
        if (damaged > 0.15) {
          ctx.strokeStyle = `rgba(40,26,18,${0.25 + damaged * 0.6})`;
          ctx.lineWidth = 1 + damaged * 1.6;
          ctx.beginPath();
          ctx.moveTo(-w * 0.28, -h * 0.34);
          ctx.lineTo(-w * 0.04, h * 0.06);
          ctx.lineTo(-w * 0.16, h * 0.4);
          ctx.moveTo(w * 0.16, -h * 0.4);
          ctx.lineTo(w * 0.05, -h * 0.02);
          ctx.lineTo(w * 0.26, h * 0.3);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  drawRubble() {
    const { ctx } = this;
    ctx.fillStyle = '#a8794c';
    for (const d of this.rig.debris) {
      const { x, y } = d.position;
      const w = d.bounds.max.x - d.bounds.min.x;
      const h = d.bounds.max.y - d.bounds.min.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(d.angle);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  /** Oak and steel, each drawn as a cut timber: grain, end grain, rivets, and a stress tint. */
  drawPart(part) {
    const { ctx } = this;
    if (!part.alive) return;
    if (part.kind === 'rigid') return this.drawArm(part);
    const w = part.kind === 'beam' ? part.len : part.len;
    const h = part.spec.thick ?? 14;
    const isRound = part.key === 'boulder' || part.key === 'wheel';
    ctx.save();
    ctx.translate(part.body.position.x, part.body.position.y);
    ctx.rotate(part.body.angle);
    this.shadow(-w / 2, h / 2 + 6, w, 10, 0.16);

    if (isRound) {
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
      if (part.key === 'wheel') {
        ctx.fillStyle = '#5a4330';
        ctx.fill();
        ctx.strokeStyle = '#8a6440';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, w / 2 - 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#c9a06a';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (w / 2 - 8), Math.sin(a) * (w / 2 - 8));
          ctx.stroke();
        }
        ctx.fillStyle = '#8a6440';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = this.granite;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        ctx.strokeStyle = 'rgba(50,46,40,0.7)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-w * 0.1, -h * 0.1, w * 0.3, 2.2, 3.6);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (part.key === 'weight') {
      ctx.fillStyle = '#48505c';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#5d6673';
      ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
      ctx.strokeStyle = '#2c333c';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
      // strapping
      ctx.fillStyle = '#8e6a3c';
      for (const bx of [-w * 0.22, w * 0.22]) ctx.fillRect(bx - 4, -h / 2 - 2, 8, h + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, 5);
      ctx.restore();
      return;
    }

    // beams
    const steel = part.key === 'steel';
    const load = part.load ?? 0;
    ctx.fillStyle = steel ? PALETTE.steelDark : PALETTE.woodDark;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    if (steel) {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, '#9aa6b2');
      g.addColorStop(0.35, '#7d8996');
      g.addColorStop(1, '#5a6672');
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(30,36,44,0.5)';
      for (let x = -w / 2 + 10; x < w / 2 - 4; x += 26) {
        ctx.beginPath();
        ctx.arc(x, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-w / 2, -h / 2, w, 2.2);
    } else {
      ctx.save();
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = this.wood;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,236,200,0.18)';
      ctx.fillRect(-w / 2, -h / 2, w, 2);
      ctx.fillStyle = 'rgba(60,36,18,0.35)';
      ctx.fillRect(-w / 2, h / 2 - 3, w, 3);
    }
    // the load: a wash of green through amber to red, and a glow at a joint about to go
    if (load > 0.12) {
      ctx.globalAlpha = clamp(load * 0.75, 0, 0.75);
      ctx.fillStyle = loadColour(clamp(load, 0, 1));
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // end grain
    ctx.fillStyle = steel ? '#3d4650' : '#8a5f30';
    ctx.fillRect(-w / 2, -h / 2, 3, h);
    ctx.fillRect(w / 2 - 3, -h / 2, 3, h);
    ctx.strokeStyle = 'rgba(28,20,14,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /** The arm is one rigid body of two pieces: the beam and its counterweight. */
  drawArm(part) {
    const { ctx } = this;
    if (!part.alive) return;
    ctx.save();
    ctx.translate(part.body.position.x, part.body.position.y);
    ctx.rotate(part.body.angle);
    part.body.parts.slice(1).forEach((piece, i) => {
      const src = part.pieces[i] ?? { w: 40, h: 16 };
      const local = this.toLocal(part.body, piece.position);
      const w = src.w;
      const h = src.h;
      const isWeight = w > 40 && h > 40;
      this.shadow(local.x - w / 2, local.y + h / 2 + 8, w, 12, 0.2);
      if (isWeight) {
        ctx.fillStyle = '#414954';
        ctx.fillRect(local.x - w / 2, local.y - h / 2, w, h);
        ctx.fillStyle = '#59626e';
        ctx.fillRect(local.x - w / 2 + 4, local.y - h / 2 + 4, w - 8, h - 8);
        ctx.strokeStyle = '#2a313a';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(local.x - w / 2 + 4, local.y - h / 2 + 4, w - 8, h - 8);
        ctx.fillStyle = '#8e6a3c';
        ctx.fillRect(local.x - w * 0.22 - 5, local.y - h / 2 - 3, 10, h + 6);
        ctx.fillRect(local.x + w * 0.22 - 5, local.y - h / 2 - 3, 10, h + 6);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(local.x - w / 2 + 4, local.y - h / 2 + 4, w - 8, 6);
      } else {
        const g = ctx.createLinearGradient(0, local.y - h / 2, 0, local.y + h / 2);
        g.addColorStop(0, '#c08a4c');
        g.addColorStop(0.5, '#b57d42');
        g.addColorStop(1, '#8a5c2c');
        ctx.fillStyle = g;
        ctx.fillRect(local.x - w / 2, local.y - h / 2, w, h);
        ctx.strokeStyle = 'rgba(40,26,14,0.5)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(local.x - w / 2, local.y - h / 2, w, h);
        ctx.fillStyle = 'rgba(255,238,206,0.22)';
        ctx.fillRect(local.x - w / 2, local.y - h / 2, w, 2.4);
        ctx.fillStyle = 'rgba(52,32,16,0.35)';
        ctx.fillRect(local.x - w / 2, local.y + h / 2 - 3, w, 3);
      }
    });
    ctx.restore();
  }

  toLocal(body, world) {
    const a = -body.angle;
    const dx = world.x - body.position.x;
    const dy = world.y - body.position.y;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }

  drawJoints() {
    const { ctx } = this;
    for (const j of this.rig.joints) {
      const e = this.rig.ends(j);
      if (j.kind === 'rope') {
        if (!j.alive) continue;
        const sag = Math.max(0, j.length - Math.hypot(e.bx - e.ax, e.by - e.ay)) * 0.5 + 3;
        const pts = sagLine(e.ax, e.ay, e.bx, e.by, sag, 10);
        ctx.strokeStyle = '#8a7448';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        ctx.strokeStyle = '#d8bd8c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
        continue;
      }
      if (!j.alive || j.pin) continue;
      const load = clamp(j.load / j.give, 0, 1);
      const r = 4.2;
      ctx.fillStyle = '#33241a';
      ctx.beginPath();
      ctx.arc((e.ax + e.bx) / 2, (e.ay + e.by) / 2, r, 0, Math.PI * 2);
      ctx.fill();
      if (load > 0.4) {
        ctx.strokeStyle = rgba(loadColour(load), 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc((e.ax + e.bx) / 2, (e.ay + e.by) / 2, r + 2 + load * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(226,206,178,0.8)';
      ctx.beginPath();
      ctx.arc((e.ax + e.bx) / 2 - 1, (e.ay + e.by) / 2 - 1.2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The path the last stone took, dotted, so a shot can be read after it lands. */
  drawTrail() {
    const { ctx } = this;
    // the first few samples are still the stone in its sling; start where it left the arm
    const path = (this.rig.trail ?? []).slice(7);
    if (path.length < 2) return;
    ctx.save();
    // a soft ribbon under the dots, then the dots themselves: the arc reads at any scale
    ctx.strokeStyle = 'rgba(255,214,158,0.20)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.fillStyle = '#ffdcaa';
    for (let i = 0; i < path.length; i += 2) {
      const p = path[i];
      const t = i / path.length;
      ctx.globalAlpha = 0.72 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.4 - t * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawDust() {
    const { ctx } = this;
    for (const d of this.rig.dust) {
      const a = clamp(d.life, 0, 1) * 0.42 * d.tone;
      if (a <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(this.dustSprite, d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
      ctx.restore();
    }
    for (const s of this.rig.sparks) {
      ctx.save();
      ctx.globalAlpha = clamp(s.life, 0, 1);
      ctx.fillStyle = s.colour;
      ctx.fillRect(s.x, s.y, s.size + 1, s.size + 1);
      ctx.restore();
    }
  }

  shadow(x, y, w, h, alpha) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#1c1208';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y, w / 2, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Vignette and a warm grade over the whole stage, so it reads as one photograph. */
  drawGrade() {
    const { ctx } = this;
    const g = ctx.createRadialGradient(800, 430, 380, 800, 430, 1080);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(24,12,4,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(this.camera.x, this.camera.y, this.camera.width, this.camera.height);
    ctx.fillStyle = 'rgba(255,168,92,0.045)';
    ctx.fillRect(this.camera.x, this.camera.y, this.camera.width, this.camera.height);
  }

  /** Wipe the canvas. Kept out of `begin` so the build ghost can re-enter the camera without
   *  erasing the stage it is drawn over. */
  clear() {
    const { ctx, view } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
  }

  /** One frame of the world, no interface. */
  drawWorld() {
    this.clear();
    this.begin(this.shake);
    this.drawSky();
    this.drawMesas();
    this.drawGround();
    this.drawTrail();
    this.drawRubble();
    this.drawBricks();
    for (const p of this.rig.parts) {
      if (p.owner === 'target') continue;
      this.drawPart(p);
    }
    this.drawJoints();
    this.drawDust();
    this.drawGrade();
  }
}

export { PARTS };
