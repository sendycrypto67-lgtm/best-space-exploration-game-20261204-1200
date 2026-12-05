// The screenshot scenes behind ?shot=title|survey|discovery|complete. Each one
// plays the real rules forward from a fresh world, steered by a simple
// autopilot (fly to the nearest unsurveyed world, hold still to scan, survey
// it, refuel when low, steer around rocks), so every frame is what a real
// game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import {
  STATUS_COMPLETE, STATUS_OVER, createWorld, nearestPlanet, nearestStation,
  worldStep,
} from './world.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE_STEP = STEP;

/** Steer toward `goal`, arriving slow; steer around any rock too close. */
function autopilotInput(state, goal) {
  const ship = state.ship;
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const d = Math.hypot(dx, dy) || 1;
  let desired = goal.speed;
  if (d < 220) desired = goal.speed * (d / 220);
  if (d < goal.arrive) desired = 0;
  let tx = ((dx / d) * desired - ship.vx) / 200;
  let ty = ((dy / d) * desired - ship.vy) / 200;
  for (const rock of state.asteroids) {
    const rd = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (rd < 180 && rd > 1) {
      const w = ((180 - rd) / 180) * 2.2;
      tx += ((ship.x - rock.x) / rd) * w;
      ty += ((ship.y - rock.y) / rd) * w;
    }
  }
  const len = Math.hypot(tx, ty);
  if (len > 1) { tx /= len; ty /= len; }
  const brake = d < goal.arrive + 40 && Math.hypot(ship.vx, ship.vy) > 60;
  return { tx, ty, brake, boost: false, scanPressed: false, jumpPressed: false };
}

function nearestStationTo(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const s of state.stations) {
    const d = Math.hypot(ship.x - s.x, ship.y - s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

function pickGoal(state, opts, mode) {
  const ship = state.ship;
  if (ship.fuel < opts.fuel || ship.hull < opts.hull) {
    const s = nearestStationTo(state);
    return { x: s.x, y: s.y, speed: opts.speed, arrive: 120, kind: 'station' };
  }
  if (mode === 'discovery' && state.surveyedCount >= 1) {
    // One world surveyed first, so the discovery frame already shows
    // credits, cargo and survey progress — then hunt the hidden signal.
    let best = null;
    let bestD = Infinity;
    for (const a of state.anomalies) {
      if (a.found) continue;
      const d = Math.hypot(ship.x - a.x, ship.y - a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) return { x: best.x, y: best.y, speed: opts.speed, arrive: 120, kind: 'anomaly' };
  }
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = Math.hypot(ship.x - p.x, ship.y - p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return null;
  return { x: best.x, y: best.y, speed: opts.speed, arrive: best.r + 150, kind: 'planet', planet: best };
}

/**
 * One autopilot step. Returns the events raised, so the caller can catch a
 * discovery or a completed survey the moment it happens.
 */
function autoStep(state, opts, mode) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  let input;
  if (state.scan) {
    // Hold still while the scan channel runs.
    input = { tx: 0, ty: 0, brake: speed > 40, boost: false, scanPressed: false, jumpPressed: false };
  } else {
    const near = nearestPlanet(state);
    const docked = nearestStation(state);
    const ready = speed < 90;
    if (near && ready && !near.planet.scanned) {
      input = { tx: 0, ty: 0, brake: true, boost: false, scanPressed: true, jumpPressed: false };
    } else if (near && ready && near.planet.scanned && !near.planet.surveyed) {
      input = { tx: 0, ty: 0, brake: true, boost: false, scanPressed: true, jumpPressed: false };
    } else if (mode === 'discovery' && !near) {
      // Near an unfound anomaly? Press E to investigate it.
      let anom = null;
      for (const a of state.anomalies) {
        if (!a.found && Math.hypot(ship.x - a.x, ship.y - a.y) <= 230) { anom = a; break; }
      }
      if (anom && ready) {
        input = { tx: 0, ty: 0, brake: true, boost: false, scanPressed: true, jumpPressed: false };
      } else {
        const goal = pickGoal(state, opts, mode);
        input = goal ? autopilotInput(state, goal) : { tx: 0, ty: 0, brake: true, boost: false, scanPressed: false, jumpPressed: false };
      }
    } else if (docked && (ship.fuel < 95 || ship.hull < 95 || state.cargo.units > 0)) {
      // Sit at the station until topped up; sell the hold while here.
      input = { tx: 0, ty: 0, brake: speed > 30, boost: false, scanPressed: state.cargo.units > 0, jumpPressed: false };
    } else {
      const goal = pickGoal(state, opts, mode);
      input = goal ? autopilotInput(state, goal) : { tx: 0, ty: 0, brake: true, boost: false, scanPressed: false, jumpPressed: false };
    }
  }
  return worldStep(state, input, SAMPLE_STEP);
}

/** Run the autopilot until `done(state)` is true, or the step cap is hit. */
function runUntil(seed, opts, mode, done, maxSeconds) {
  const world = createWorld(seed);
  const maxSteps = Math.floor(maxSeconds / SAMPLE_STEP);
  let banner = null;
  for (let i = 0; i < maxSteps; i += 1) {
    const events = autoStep(world, opts, mode);
    for (const e of events) {
      if (e.type === 'discovery') {
        banner = {
          title: `DISCOVERY — ${e.anomaly.name}`,
          sub: `${e.anomaly.upgradeName} acquired! ${e.anomaly.upgradeText}`,
        };
      }
    }
    if (done(world)) return { world, banner, ok: true };
    if (world.status === STATUS_OVER) return { world, banner, ok: false };
  }
  return { world, banner, ok: done(world) };
}

const SAFE = [
  { speed: 320, fuel: 35, hull: 50 },
  { speed: 250, fuel: 55, hull: 70 },
];

/**
 * Set the world to the named scene and return the screen to draw over it,
 * plus a banner to show (a discovery, when the scene caught one).
 * Names: title, survey, discovery, complete; anything else is title.
 */
export function stageShot(name, seed) {
  if (name === 'title' || !name) {
    return { world: createWorld(seed), screen: SCREEN_TITLE, banner: null };
  }
  if (name === 'survey') {
    for (const opts of SAFE) {
      // Two worlds surveyed, then hold a scan on the third for a lively frame.
      const run = runUntil(seed, opts, 'survey', (w) => w.surveyedCount >= 2, 150);
      if (!run.ok) continue;
      const world = run.world;
      for (let i = 0; i < 60 / SAMPLE_STEP; i += 1) {
        const events = autoStep(world, opts, 'survey');
        if (world.scan && world.scan.progress > 0.45) break;
        if (world.status === STATUS_OVER) break;
      }
      return { world, screen: SCREEN_PLAY, banner: run.banner };
    }
    const fallback = createWorld(seed);
    return { world: fallback, screen: SCREEN_PLAY, banner: null };
  }
  if (name === 'discovery') {
    for (const opts of SAFE) {
      const run = runUntil(seed, opts, 'discovery', (w) => w.anomaliesFound >= 1, 240);
      if (!run.ok) continue;
      const world = run.world;
      // A few frames for the burst particles to bloom, then fly on toward
      // the nearest world so the frame holds a planet as well as the banner.
      for (let i = 0; i < 12; i += 1) worldStep(world, { tx: 0, ty: 0, brake: false, boost: false, scanPressed: false, jumpPressed: false }, SAMPLE_STEP);
      for (let i = 0; i < 8 / SAMPLE_STEP; i += 1) {
        autoStep(world, opts, 'survey');
        if (world.scan && world.scan.progress > 0.3) break;
        if (world.status === STATUS_OVER) break;
      }
      return { world, screen: SCREEN_PLAY, banner: run.banner };
    }
    const fallback = createWorld(seed);
    return { world: fallback, screen: SCREEN_PLAY, banner: null };
  }
  if (name === 'complete') {
    for (const opts of SAFE) {
      const run = runUntil(seed, opts, 'survey', (w) => w.status === STATUS_COMPLETE, 600);
      if (run.ok && run.world.status === STATUS_COMPLETE) {
        return { world: run.world, screen: SCREEN_COMPLETE, banner: null };
      }
    }
    // Last resort: a fresh world staged at 8 of 9 surveyed is not a real
    // play-through, so report the failure instead of faking the frame.
    throw new Error('complete shot: autopilot could not finish a survey run');
  }
  return { world: createWorld(seed), screen: SCREEN_TITLE, banner: null };
}
