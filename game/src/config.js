// Every tuning number, colour and place name in one place. The game runs on a
// fixed 1280x720 logical screen; the renderer scales it to the window, so no
// rule below depends on the screen size. The sector itself is much larger
// (7200x4800) and the camera follows the ship.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The sector the ship explores, in world units. */
export const SECTOR = { width: 7200, height: 4800 };

export const SHIP = {
  radius: 14,
  accel: 300,
  boostMult: 2.2,
  maxSpeed: 430,
  boostMaxSpeed: 640,
  drag: 0.12,
  brake: 3.2,
  turnRate: 9,
  hull: 100,
  fuel: 100,
  thrustBurn: 0.85,
  boostBurn: 2.1,
  invulnerable: 1.0,
};

export const SCAN = {
  range: 300,
  seconds: 2.5,
  flareSeconds: 5,
};

export const STATION = { dockRange: 230, refuelPerSec: 26, repairPerSec: 2 };

export const GAS_GIANT = { scoopRange: 360, scoopPerSec: 9 };

/** The star the nine worlds orbit, slowly: its corona burns hull. */
export const SUN = { x: 3600, y: 2400, r: 150, corona: 320, hullPerSec: 2 };

/** How far a world drifts from its home point on its slow orbit. Nimbus and
 * Aurelia keep a tighter circle so they never brush a belt or the corona. */
export const ORBIT_R = { default: 200, nimbus: 120, aurelia: 150 };

/** Cargo: surveying a world fills the hold with its resource. Stations buy
 * it — Haven pays the base rate, far-off Relay Outpost pays +25%. Selling is
 * a choice (E while docked), not automatic, so the route matters. */
export const CARGO = { capacity: 16, havenRate: 12, relayRate: 15 };

/** Survey luck, rolled on the seeded random source: a rich vein pays half
 * the world's value again; rough terrain costs 8 hull (never fatal). */
export const SURVEY_EVENT = { richChance: 0.25, roughChance: 0.15, roughHull: 8, minHullForRough: 15 };

export const ANOMALY = { detectRange: 900, interactRange: 230 };

/** Solar flare schedule: first warning at 100 s, then a flare every 110 s. */
export const FLARE = { firstAt: 100, period: 110, warnSeconds: 8, duration: 12, hullPerSec: 0.8 };

/** Asteroid hit damage; the Aegis upgrade halves it. */
export const ASTEROID_HIT = 10;

/** Credits for surveying every planet, plus the time bonus at completion. */
export const COMPLETE_TIME_BONUS = 600;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';

/** The survey vessel and the sector: all original names. */
export const SHIP_NAME = 'SS Kestrel';
export const SECTOR_NAME = 'Halcyon Reach';

/**
 * The nine worlds worth reaching. `kind` drives how the renderer paints the
 * surface; `resource` and `value` are what a scan reveals and a survey pays.
 */
export const PLANETS = [
  { id: 'thalassa', name: 'Thalassa', kind: 'ocean', x: 1200, y: 900, r: 96, resource: 'Helium-3', value: 240, c1: '#1d6fb8', c2: '#0a3a66', c3: '#7fd4ff' },
  { id: 'ferrum', name: 'Ferrum', kind: 'rocky', x: 2600, y: 700, r: 82, resource: 'Ferrite Ore', value: 180, c1: '#b5542a', c2: '#5e2410', c3: '#e08a5a' },
  { id: 'verdant', name: 'Verdant', kind: 'jungle', x: 4200, y: 1100, r: 104, resource: 'Bio-Lumens', value: 260, c1: '#2fae5f', c2: '#0d4d2a', c3: '#9fe8b8' },
  { id: 'cinder', name: 'Cinder', kind: 'volcanic', x: 5800, y: 900, r: 88, resource: 'Magma Crystals', value: 220, c1: '#d83a1e', c2: '#4a0d02', c3: '#ffb347' },
  { id: 'glacies', name: 'Glacies', kind: 'ice', x: 900, y: 2600, r: 92, resource: 'Cryo Ice', value: 160, c1: '#cfe9f7', c2: '#5f93b8', c3: '#ffffff' },
  { id: 'aurelia', name: 'Aurelia', kind: 'desert', x: 3000, y: 2400, r: 98, resource: 'Aurum Dust', value: 200, c1: '#d9a441', c2: '#7a5410', c3: '#ffe9a8' },
  { id: 'umbra', name: 'Umbra', kind: 'shadow', x: 5200, y: 2700, r: 86, resource: 'Dark Matter Traces', value: 320, c1: '#5a4a8a', c2: '#160f2e', c3: '#b9a7ff' },
  { id: 'zephyr', name: 'Zephyr', kind: 'gas', x: 6500, y: 3000, r: 150, resource: 'Storm Cells', value: 280, c1: '#e8b06a', c2: '#8a5a2a', c3: '#f7dc9e' },
  { id: 'nimbus', name: 'Nimbus', kind: 'cloud', x: 1800, y: 3900, r: 100, resource: 'Sky Spores', value: 190, c1: '#8fb8d9', c2: '#3a5a7a', c3: '#eaf6ff' },
];

export const STATIONS = [
  { id: 'haven', name: 'Haven Station', x: 3600, y: 1800, r: 46 },
  { id: 'relay', name: 'Relay Outpost', x: 5900, y: 4100, r: 40 },
];

/** Hidden sites. Each one grants a permanent upgrade that changes the next move. */
export const ANOMALIES = [
  { id: 'beacon', name: 'The Silent Beacon', upgrade: 'jump', upgradeName: 'Jump Drive', upgradeText: 'Press J to jump to your nav target (15 fuel).', x: 1500, y: 1800 },
  { id: 'vault', name: "The Cartographer's Vault", upgrade: 'scanner', upgradeName: 'Deep Scanner', upgradeText: 'Every planet now shows its resource at a glance.', x: 4700, y: 3800 },
  { id: 'aegis', name: 'The Aegis Wreck', upgrade: 'shield', upgradeName: 'Ablative Shield', upgradeText: 'Asteroid hits now deal half damage.', x: 3300, y: 3300 },
];

/** Two drifting rock belts the pilot has to thread or go around. */
export const BELTS = [
  { x: 2100, y: 3200, r: 520, count: 26 },
  { x: 5400, y: 1700, r: 460, count: 22 },
];

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5e',
  text: '#eef1f5',
  muted: '#93a1bd',
  accent: '#4fc3f7',
  gold: '#f2c94c',
  fuel: '#37d67a',
  hull: '#ff6b5e',
  danger: '#ff5347',
  scan: '#7fe7ff',
  log: '#b9c6de',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
