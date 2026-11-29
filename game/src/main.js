// Boot and the run loop: one bench, one engine, one stone. The scene is rebuilt from the level
// data whenever it is reset, so a shot always starts from exactly the same bench.

import { LEVELS, levelById, PARTS, GRID, STEP, WORLD } from './config.js';
import { Rig, gridSnap } from './world.js';
import { buildEngine, TARGETS } from './level.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { stageShot } from './shots.js';
import { distance, clamp } from './util.js';

/** The still frame every screenshot is taken at: 1280 by 720, the size the entry ships. */
const SHOT_SIZE = { width: 1280, height: 720 };

const M = globalThis.Matter;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.hud = new Hud();
    this.levelIndex = 0;
    this.level = LEVELS[0];
    this.part = 'wood';
    this.mode = 'build';
    this.drag = null;
    this.pointer = { x: 0, y: 0, world: { x: 0, y: 0 } };
    this.resultOpen = false;
    this.toast = null;
    this.hovering = false;
    this.build();
    this.bindInput();
  }

  /** Rebuild the bench: the target wall, the engine, a fresh engine, empty scoreboard. */
  build(levelId) {
    this.level = levelId ? levelById(levelId) : this.level;
    this.rig = new Rig(M, this.level, { seed: 11 });
    TARGETS[this.level.target](this.rig);
    buildEngine(this.rig, {});
    this.seed = this.rig.seed;
    this.renderer = new Renderer(this.canvas, this.rig);
    this.renderer.resize(window.innerWidth, window.innerHeight);
    this.mode = 'build';
    this.drag = null;
    this.resultOpen = false;
    this.toast = null;
    this.stats = this.rig.stats();
    this.rig.watchCrumbles = (n) => {
      if (n === 1) this.showToast(this.level.target === 'wall' ? 'THE WALL BREAKS' : 'THE STONE LANDS');
    };
  }

  showToast(text) {
    this.toast = { text, at: this.rig.time };
  }

  // ------------------------------------------------------------------ input

  bindInput() {
    const toWorld = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const screen = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
      return { screen, world: this.renderer.worldFromScreen(screen.x, screen.y) };
    };

    this.canvas.addEventListener('mousemove', (ev) => {
      const p = toWorld(ev);
      this.pointer = p;
      this.hovering = true;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.hovering = false;
    });

    this.canvas.addEventListener('mousedown', (ev) => {
      const p = toWorld(ev);
      const tile = this.hud.tileAt(p.screen.x, p.screen.y);
      if (tile === 'fire') return this.fire();
      if (tile) {
        this.part = tile;
        return;
      }
      if (this.mode !== 'build') return;
      if (ev.button === 2) {
        const hit = this.rig.partAt(p.world.x, p.world.y, 8);
        if (hit && hit.owner === 'player') {
          this.rig.remove(hit);
          this.rig.spent -= hit.spec?.cost ?? 0;
        }
        return;
      }
      const snap = this.snapPoint(p.world);
      if (PARTS[this.part].shape === 'beam') this.drag = { from: snap, to: snap };
      else this.placeBlock(this.part, snap);
    });

    this.canvas.addEventListener('mousemove', () => {
      if (!this.drag) return;
      this.drag.to = this.snapPoint(this.pointer.world);
    });

    window.addEventListener('mouseup', () => {
      if (!this.drag) return;
      const { from, to } = this.drag;
      this.drag = null;
      if (distance(from.x, from.y, to.x, to.y) < 30) return;
      const cost = this.costOf(this.part, from, to);
      if (cost > this.rig.remaining) {
        this.showToast('NOT ENOUGH BUDGET');
        return;
      }
      this.rig.addBeam(from, to, this.part, { owner: 'player' });
    });

    this.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    window.addEventListener('keydown', (ev) => {
      const key = ev.key.toLowerCase();
      if (key === ' ') {
        ev.preventDefault();
        this.fire();
      } else if (key === 'r') {
        this.build(this.level.id);
      } else if (key >= '1' && key <= '6') {
        this.part = ['wood', 'steel', 'rope', 'weight', 'boulder', 'wheel'][Number(key) - 1];
      } else if (key === 'b') {
        this.mode = 'build';
        this.build(this.level.id);
      } else if (key === 'n') {
        this.levelIndex = (this.levelIndex + 1) % LEVELS.length;
        this.build(LEVELS[this.levelIndex].id);
      }
    });
  }

  /** Snap to an existing joint if one is close, otherwise to the 20 px grid. */
  snapPoint(world) {
    const near = this.rig.nearestPoint(world.x, world.y, 22);
    if (near) return { x: near.x, y: near.y };
    return { x: gridSnap(world.x), y: gridSnap(world.y) };
  }

  costOf(key, from, to) {
    const spec = PARTS[key];
    const len = distance(from.x, from.y, to.x, to.y);
    return Math.round((spec.cost * len) / spec.len);
  }

  placeBlock(key, at) {
    const spec = PARTS[key];
    if (spec.cost > this.rig.remaining) return this.showToast('NOT ENOUGH BUDGET');
    this.rig.addBlock(at.x, at.y, key, { owner: 'player' });
  }

  fire() {
    if (this.mode === 'test' && !this.rig.fired) {
      this.rig.fire();
      this.showToast('RELEASE');
      return;
    }
    if (this.rig.fired) return;
    this.mode = 'test';
    this.rig.fire();
    this.showToast('RELEASE');
  }

  // ------------------------------------------------------------------ frame

  update() {
    if (this.mode === 'test') {
      this.rig.step();
      if (!this.resultOpen && this.rig.done) {
        this.resultOpen = true;
        this.stats = this.rig.stats();
      }
    }
    this.stats = this.rig.stats();
    if (this.rig.dust.length > 60) this.renderer.shake = clamp(this.rig.dust.length / 400, 0, 0.5);
    else this.renderer.shake *= 0.9;
  }

  draw() {
    const { renderer, hud } = this;
    renderer.drawWorld();
    hud.begin(renderer.ctx, renderer.view.width, renderer.view.height, renderer.dpr);
    // the build ghost is drawn in world space, so it goes back through the camera transform
    this.drawGhost(renderer);
    hud.begin(renderer.ctx, renderer.view.width, renderer.view.height, renderer.dpr);
    hud.drawChrome(renderer.ctx, this);
    hud.drawToolbar(renderer.ctx, this);
    hud.drawContract(renderer.ctx, this);
    hud.drawLegend(renderer.ctx, this);
    hud.drawShotClock(renderer.ctx, this);
    hud.drawBuildHelp(renderer.ctx, this);
    hud.drawToast(renderer.ctx, this);
    hud.drawResult(renderer.ctx, this);
  }

  /** The beam you are about to cut, and the joint reticle. */
  drawGhost(renderer) {
    if (this.mode !== 'build') return;
    const { ctx } = renderer;
    const scale = renderer.begin(0);
    const p = this.snapPoint(this.pointer.world);
    if (this.hovering) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,226,180,0.55)';
      ctx.lineWidth = 1.4 / scale;
      ctx.setLineDash([6 / scale, 6 / scale]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9 / scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (this.drag) {
      const { from, to } = this.drag;
      const len = distance(from.x, from.y, to.x, to.y);
      const cost = this.costOf(this.part, from, to);
      const ok = cost <= this.rig.remaining && len <= PARTS[this.part].len * 1.35;
      ctx.save();
      ctx.strokeStyle = ok ? 'rgba(255,214,160,0.9)' : 'rgba(230,110,90,0.9)';
      ctx.lineWidth = (this.part === 'steel' ? 10 : 12) / scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(40,26,14,0.5)';
      ctx.lineWidth = 1.4 / scale;
      ctx.stroke();
      ctx.restore();
      if (len > 20) {
        ctx.save();
        ctx.font = `600 ${13 / scale}px system-ui, sans-serif`;
        ctx.fillStyle = ok ? '#ffe9c9' : '#ffb4a0';
        ctx.textAlign = 'center';
        ctx.fillText(`$${cost}`, (from.x + to.x) / 2, (from.y + to.y) / 2 - 12 / scale);
        ctx.restore();
      }
    }
  }
}

/** Boot: size the canvas to the window and start the loop. */
export function boot() {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  const fit = () => game.renderer.resize(window.innerWidth, window.innerHeight);
  fit();
  window.addEventListener('resize', fit);

  // A shot in the URL stages one frame for a screenshot: deterministic, no animation loop.
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    // A still is always staged at the entry's own size, whatever the window happens to be, so
    // the frame is the same picture on any machine that takes it.
    game.renderer.resize(SHOT_SIZE.width, SHOT_SIZE.height);
    stageShot(game, shot, params.get('level'));
    game.draw();
    // A still page for the screenshot: the frame goes up as an image, so a headless capture
    // never races the canvas' own paint.
    const still = new Image();
    still.src = canvas.toDataURL('image/png');
    still.style.cssText = `position:fixed;left:0;top:0;width:${SHOT_SIZE.width}px;height:${SHOT_SIZE.height}px;z-index:9`;
    still.onload = () => {
      document.body.dataset.ready = '1';
    };
    document.body.appendChild(still);
    if (params.has('debug')) {
      const p = game.rig.ammo.body.position;
      document.title = JSON.stringify({
        stone: [Math.round(p.x), Math.round(p.y)],
        scale: +game.renderer.scale.toFixed(4),
        ox: Math.round(game.renderer.ox),
        oy: Math.round(game.renderer.oy),
        t: +game.rig.time.toFixed(2),
      });
    }
    return game;
  }

  let acc = 0;
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(now - last, 120);
    last = now;
    acc += dt / 1000;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      acc -= STEP;
      game.update();
      steps++;
    }
    game.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return game;
}

// The page loads this module once, with the canvas already in the document.
boot();
