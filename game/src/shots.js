// The four frames the entry shows: a shot in flight, the bench with a beam being cut, the wall
// coming down, and the result sheet. Each is staged from the same seeds, so a screenshot is the
// same picture every time it is taken.

import { LEVELS, STEP } from './config.js';

function stepTo(game, predicate, limit = 900) {
  for (let i = 0; i < limit; i++) {
    game.rig.step();
    if (predicate(game.rig, i)) return i;
  }
  return -1;
}

function stage(game, levelId, mode) {
  game.build(levelId);
  game.levelIndex = LEVELS.findIndex((l) => l.id === game.level.id);
  game.mode = mode;
  game.resultOpen = false;
  game.toast = null;
}

/** In flight: the stone over the gorge, the engine still swinging. */
function shotCover(game) {
  stage(game, 'keep', 'test');
  game.rig.fire();
  game.toast = null;
  stepTo(game, (rig) => rig.fired && rig.ammo.body.position.x > 1000 && rig.ammo.body.position.y > 260);
}

/** The bench: a steel beam being cut to join the mast to the top of the frame. */
function shotBuild(game) {
  stage(game, 'keep', 'build');
  game.part = 'steel';
  game.hovering = true;
  game.pointer.world = { x: 360, y: 340 };
  game.drag = { from: { x: 500, y: 440 }, to: { x: 360, y: 340 } };
}

/** The wall coming down: a few steps after the blocks start to break. */
function shotCollapse(game) {
  stage(game, 'wall', 'test');
  game.rig.fire();
  // hold until a good part of the face is on its way down, then let the rubble fly a moment
  stepTo(game, (rig) => rig.stats().toppled >= 14, 420);
  stepTo(game, (rig, i) => i > 34, 80);
  game.toast = { text: 'THE CURTAIN BREAKS', at: game.rig.time };
}

/** The result sheet, over the wreck. */
function shotResult(game) {
  stage(game, 'wall', 'test');
  game.rig.fire();
  stepTo(game, (rig) => rig.done);
  game.resultOpen = true;
  game.toast = null;
}

const SHOTS = { cover: shotCover, build: shotBuild, collapse: shotCollapse, result: shotResult };

export function stageShot(game, name, levelId) {
  const fn = SHOTS[name] ?? SHOTS.cover;
  fn(game);
  game.stats = game.rig.stats();
  return name;
}
