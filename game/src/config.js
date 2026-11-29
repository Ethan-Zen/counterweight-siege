// Every number that shapes the game lives here: the playfield, the palette, the parts you can
// build with, and the three siege problems the sandbox ships with. Nothing below depends on the
// window size: the world is a fixed 1600x900 stage and the renderer scales it.

export const WORLD = {
  width: 1800,
  height: 900,
  /** Top of the west plateau the engine stands on. */
  westTop: 690,
  /** Top of the east plateau the wall stands on. */
  eastTop: 655,
  /** The gorge the shot has to cross. */
  gorge: { from: 640, to: 1150, floor: 905 },
  /** Where distance is measured from, in metres (10 px to the metre). */
  rangeOrigin: 500,
  pxPerMetre: 10,
};

/** The simulation's fixed step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PALETTE = {
  skyTop: '#171e33',
  skyMid: '#3a3251',
  skyLow: '#8d5a4c',
  horizon: '#e0a06a',
  sun: '#f6c078',
  mesaFar: '#4b4258',
  mesaNear: '#5d4c58',
  haze: '#7a5f68',
  earthTop: '#8a6244',
  earth: '#6a4732',
  earthDeep: '#3d2a21',
  rock: '#4a372c',
  wood: '#b57d42',
  woodLight: '#d09a5c',
  woodDark: '#7a5028',
  grain: '#8d5f2f',
  steel: '#7d8996',
  steelLight: '#a8b3bf',
  steelDark: '#49525e',
  rope: '#cbb083',
  granite: '#a8a49b',
  graniteDark: '#6f6c66',
  brick: '#c08a56',
  brickAlt: '#b47f4d',
  brickDark: '#96663c',
  mortar: '#e6d8c0',
  dust: '#d9c3a2',
  hud: 'rgba(13,17,25,0.84)',
  hudSoft: 'rgba(13,17,25,0.62)',
  hudLine: 'rgba(242,225,200,0.16)',
  text: '#f4ece0',
  muted: '#b9ab99',
  accent: '#f0a55e',
  accentDeep: '#c97a3c',
  good: '#83c37c',
  warn: '#e7b455',
  bad: '#e0665a',
  ink: '#221a14',
};

/**
 * The build palette. `len`/`thick` are pixels, `density` is Matter's (mass per px²),
 * `cost` is drawn from the level budget, `give` is how far a joint may stretch before it tears.
 */
export const PARTS = {
  wood: {
    key: 'wood', label: 'Oak beam', short: 'OAK', cost: 18, len: 150, thick: 14,
    density: 0.0016, friction: 0.7, give: 70, strength: 1, shape: 'beam',
    hint: 'Cheap and light. Sags and splinters under load.',
  },
  steel: {
    key: 'steel', label: 'Steel beam', short: 'STEEL', cost: 42, len: 170, thick: 12,
    density: 0.0034, friction: 0.6, give: 150, strength: 2.6, shape: 'beam',
    hint: 'Four times the load of oak for twice the money.',
  },
  rope: {
    key: 'rope', label: 'Rope', short: 'ROPE', cost: 10, len: 180, thick: 5,
    density: 0.0004, friction: 0.4, give: 60, strength: 0.55, shape: 'rope',
    hint: 'Holds in tension only, never in compression.',
  },
  weight: {
    key: 'weight', label: 'Counterweight', short: 'WEIGHT', cost: 55, len: 84, thick: 84,
    density: 0.0075, friction: 0.8, give: 90, strength: 1.6, shape: 'block',
    hint: 'Lead and scrap iron. The muscle of a siege engine.',
  },
  boulder: {
    key: 'boulder', label: 'Boulder', short: 'STONE', cost: 14, len: 40, thick: 40,
    density: 0.0042, friction: 0.5, give: 70, strength: 1.2, shape: 'round',
    hint: 'Ammunition. Heavy, round, and happy to be thrown.',
  },
  wheel: {
    key: 'wheel', label: 'Wheel', short: 'WHEEL', cost: 28, len: 54, thick: 54,
    density: 0.0018, friction: 0.95, give: 70, strength: 1.2, shape: 'wheel',
    hint: 'Lets a rig roll. High friction on the rim.',
  },
};

export const ORDER = ['wood', 'steel', 'rope', 'weight', 'boulder', 'wheel'];

/** Grid the builder snaps to, in pixels. 20 px is 2 m on the site plan. */
export const GRID = 20;

/** The longest beam a single drag may span, in grid steps. */
export const MAX_SPAN = 9;

/**
 * Levels. Each names its target structure and the engine it starts you with; the blueprint is
 * written in level.js with the same calls the builder makes, so a player can edit it part by part.
 */
export const LEVELS = [
  {
    id: 'keep',
    name: 'Topple the keep',
    subtitle: 'Bring down the sandstone tower across the gorge',
    brief: 'A counterweight engine stands ready on the west bank. Trim it, load the sling, and put the keep on the ground.',
    target: 'keep',
    budget: 620,
    par: 24,
  },
  {
    id: 'gate',
    name: 'Crush the gate',
    subtitle: 'Break the gatehouse and its two piers',
    brief: 'The gate is braced with steel. A single stone will not do it: build a heavier engine and land two hits in the same place.',
    target: 'gate',
    budget: 780,
    par: 20,
  },
  {
    id: 'wall',
    name: 'Breach the curtain',
    subtitle: 'Bring the curtain wall down',
    brief: 'A slab of curtain wall, three blocks thick and twelve courses high, stands on the east bank with a buttress at its foot. Knock the buttress out and the whole face follows.',
    target: 'wall',
    budget: 700,
    par: 26,
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];

/** Camera: the shot view the game frames itself with. */
export const CAMERA = {
  x: 210,
  y: 34,
  width: 1560,
  height: 878,
};

/** How many fixed steps of simulation each test runs at most before it is called done. */
export const TEST_STEPS = 60 * 14;

/** Physics tuning that the game and its level blueprints share. */
export const PHYS = {
  gravityY: 1,
  jointStiffness: 0.92,
  ropeStiffness: 0.22,
  iterations: 10,
  slingLength: 26,
  /** The arm angle the sling would let go at, if the stone's heading never got there first. */
  releaseRad: 4.06,
  /** The heading, in degrees above the horizon, at which the sling lets the stone go. */
  launchDeg: 38,
  breakDamping: 0.35,
};
