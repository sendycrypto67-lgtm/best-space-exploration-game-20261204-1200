// The sector and everything in it: the ship's physics, the planets worth
// reaching, the stations and the gas giant that keep it fuelled, the hidden
// anomalies, the asteroid belts, the solar flares, and the expedition log.
// One fixed step at a time; rendering and input live in their own files.
import {
  ANOMALY, ASTEROID_HIT, BELTS, CARGO, COMPLETE_TIME_BONUS, FLARE, GAS_GIANT,
  ORBIT_R, PLANETS, SCAN, SECTOR, SHIP, STATION, STATIONS, SUN, SURVEY_EVENT, ANOMALIES,
} from './config.js';
import { createRandom } from './random.js';

export const STATUS_PLAYING = 'playing';
export const STATUS_COMPLETE = 'complete';
export const STATUS_OVER = 'over';

const TAU = Math.PI * 2;

function fmtTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build a fresh sector from a seed: same seed, same sector. */
export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    seed,
    time: 0,
    status: STATUS_PLAYING,
    overReason: '',
    rng: random,
    ship: {
      x: 3600, y: 1850, vx: 0, vy: 0, angle: -Math.PI / 2,
      hull: SHIP.hull, fuel: SHIP.fuel, credits: 0,
      invuln: 0, thrusting: false, boosting: false,
    },
    cargo: { units: 0, manifest: {} },
    inCorona: false,
    coronaWarned: false,
    upgrades: { jump: false, scanner: false, shield: false },
    jumpCooldown: 0,
    // Worlds drift slowly around their home points, each on its own orbit,
    // so the layout — and the best route — changes as you fly. The circle
    // is small enough that no world ever leaves the sector, brushes a belt,
    // or strands the ship chasing it out of reach.
    planets: PLANETS.map((p) => {
      const r = ORBIT_R[p.id] ?? ORBIT_R.default;
      const angle = random.range(0, TAU);
      return {
        ...p,
        x: p.x + Math.cos(angle) * r,
        y: p.y + Math.sin(angle) * r,
        seed: random.int(1, 1e9),
        scanned: false,
        surveyed: false,
        orbit: { cx: p.x, cy: p.y, r, angle, speed: TAU / (240 + r * 0.3) },
      };
    }),
    stations: STATIONS.map((s) => ({ ...s })),
    anomalies: ANOMALIES.map((a) => ({ ...a, found: false })),
    asteroids: [],
    stars: [],
    nebulae: [],
    log: [],
    scan: null,
    flare: { nextAt: FLARE.firstAt, warned: false, active: false },
    nav: null,
    surveyedCount: 0,
    anomaliesFound: 0,
    score: 0,
    strandedTimer: -1,
    docked: null,
    scooping: false,
    particles: [],
  };

  // Three parallax star layers across the whole sector, plus soft nebulae.
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [420, 260, 140][layer];
    for (let i = 0; i < count; i += 1) {
      state.stars.push({
        x: random.range(0, SECTOR.width), y: random.range(0, SECTOR.height),
        layer, size: random.range(0.6, 1.4 + layer * 0.7),
        tw: random.range(0.4, 1.6), phase: random.range(0, TAU),
      });
    }
  }
  const nebulaColors = ['#1d3a6e', '#3a1d5e', '#0d4a3a', '#5e2a1d', '#1d2a5e', '#4a1d3a'];
  for (let i = 0; i < 7; i += 1) {
    state.nebulae.push({
      x: random.range(400, SECTOR.width - 400), y: random.range(400, SECTOR.height - 400),
      r: random.range(500, 1100), color: nebulaColors[i % nebulaColors.length],
    });
  }

  // Asteroid belts: drifting rocks with their own jagged silhouettes.
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      const a = random.range(0, TAU);
      const d = random.range(0, belt.r);
      const verts = [];
      const n = random.int(7, 10);
      for (let v = 0; v < n; v += 1) verts.push(random.range(0.72, 1.18));
      state.asteroids.push({
        beltX: belt.x, beltY: belt.y, beltR: belt.r,
        x: belt.x + Math.cos(a) * d, y: belt.y + Math.sin(a) * d,
        vx: random.range(-14, 14), vy: random.range(-14, 14),
        r: random.range(14, 38), rot: random.range(0, TAU),
        vr: random.range(-0.4, 0.4), verts,
      });
    }
  }

  addLog(state, 'Expedition launched. Survey all 9 worlds of the Halcyon Reach.');
  addLog(state, 'Haven Station refuels and repairs. Zephyr scoops hydrogen.');
  return state;
}

export function addLog(state, text) {
  state.log.push({ t: fmtTime(state.time), text });
  if (state.log.length > 40) state.log.shift();
}

function spawnParticles(state, x, y, count, color, speed, life, size) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * TAU;
    const s = Math.random() * speed;
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: life * (0.5 + Math.random() * 0.5), maxLife: life,
      size: size * (0.6 + Math.random() * 0.8), color,
    });
  }
}

/** The nearest planet within scan range of the ship, if any. */
export function nearestPlanet(state) {
  const { ship } = state;
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y) - p.r;
    if (d < bestD) { bestD = d; best = p; }
  }
  return bestD <= SCAN.range ? { planet: best, d: bestD } : null;
}

export function nearestStation(state) {
  const { ship } = state;
  let best = null;
  let bestD = Infinity;
  for (const s of state.stations) {
    const d = dist(ship.x, ship.y, s.x, s.y) - s.r;
    if (d < bestD) { bestD = d; best = s; }
  }
  return bestD <= STATION.dockRange ? { station: best, d: bestD } : null;
}

function nearestAnomaly(state) {
  const { ship } = state;
  let best = null;
  let bestD = Infinity;
  for (const a of state.anomalies) {
    if (a.found) continue;
    const d = dist(ship.x, ship.y, a.x, a.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return bestD <= ANOMALY.interactRange ? { anomaly: best, d: bestD } : null;
}

/** What the E key would do right now, for the on-screen prompt. */
export function currentAction(state) {
  if (state.status !== STATUS_PLAYING) return null;
  const near = nearestPlanet(state);
  if (near) {
    if (!near.planet.scanned) return { label: `Scan ${near.planet.name}`, hint: 'E' };
    if (!near.planet.surveyed) return { label: `Survey ${near.planet.name} — ${near.planet.resource}`, hint: 'E' };
  }
  const anom = nearestAnomaly(state);
  if (anom) return { label: `Investigate ${anom.anomaly.name}`, hint: 'E' };
  const dock = nearestStation(state);
  if (dock && state.cargo.units > 0) {
    const rate = dock.station.id === 'relay' ? CARGO.relayRate : CARGO.havenRate;
    return { label: `Sell ${state.cargo.units}u cargo at ${dock.station.name} — ${state.cargo.units * rate} cr`, hint: 'E' };
  }
  if (dock) return { label: `Docked at ${dock.station.name} — refuelling`, hint: '' };
  const zephyr = state.planets.find((p) => p.id === 'zephyr');
  if (zephyr && dist(state.ship.x, state.ship.y, zephyr.x, zephyr.y) - zephyr.r <= GAS_GIANT.scoopRange) {
    return { label: 'Scooping hydrogen from Zephyr', hint: '' };
  }
  return null;
}

/**
 * One fixed step. `input` is { tx, ty, brake, boost, scanPressed, jumpPressed }.
 * Returns the events this step raised (for sound and announcements).
 */
export function worldStep(state, input, dt) {
  const events = [];
  if (state.status !== STATUS_PLAYING) return events;
  const ship = state.ship;
  state.time += dt;
  if (state.jumpCooldown > 0) state.jumpCooldown -= dt;
  if (ship.invuln > 0) ship.invuln -= dt;

  // --- the worlds drift on their orbits, and the sun's corona burns hull ---
  for (const p of state.planets) {
    p.orbit.angle += p.orbit.speed * dt;
    p.x = p.orbit.cx + Math.cos(p.orbit.angle) * p.orbit.r;
    p.y = p.orbit.cy + Math.sin(p.orbit.angle) * p.orbit.r;
  }
  state.inCorona = dist(ship.x, ship.y, SUN.x, SUN.y) < SUN.corona;
  if (state.inCorona) {
    ship.hull -= SUN.hullPerSec * dt;
    if (!state.coronaWarned) {
      state.coronaWarned = true;
      addLog(state, 'Corona warning: too close to the sun — hull burning!');
    }
  } else {
    state.coronaWarned = false;
  }

  // --- solar flare schedule ---
  const flare = state.flare;
  if (!flare.active && !flare.warned && state.time >= flare.nextAt - FLARE.warnSeconds) {
    flare.warned = true;
    events.push({ type: 'flare-warn' });
    addLog(state, 'WARNING: solar flare inbound. Find cover or ride it out.');
  }
  if (!flare.active && state.time >= flare.nextAt) {
    flare.active = true;
    events.push({ type: 'flare-start' });
    addLog(state, 'Solar flare! Hull taking radiation damage.');
  }
  if (flare.active && state.time >= flare.nextAt + FLARE.duration) {
    flare.active = false;
    flare.nextAt += FLARE.period;
    flare.warned = false;
    events.push({ type: 'flare-end' });
    addLog(state, 'Flare passed. Skies clear.');
  }
  if (flare.active) {
    ship.hull -= FLARE.hullPerSec * dt;
  }

  // --- thrust, drift and the ship's heading ---
  const thrusting = (input.tx !== 0 || input.ty !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  ship.boosting = thrusting && input.boost;
  if (thrusting) {
    const len = Math.hypot(input.tx, input.ty) || 1;
    const accel = SHIP.accel * (ship.boosting ? SHIP.boostMult : 1);
    ship.vx += (input.tx / len) * accel * dt;
    ship.vy += (input.ty / len) * accel * dt;
    ship.fuel -= (ship.boosting ? SHIP.boostBurn : SHIP.thrustBurn) * dt;
    if (ship.fuel <= 0) {
      ship.fuel = 0;
      if (state.strandedTimer < 0) state.strandedTimer = 6;
    }
    // Exhaust particles trail behind the thrust, in two streams so the
    // flame reads as a plume, not a single dot.
    const back = Math.atan2(input.ty, input.tx) + Math.PI;
    for (let i = 0; i < 2; i += 1) {
      state.particles.push({
        x: ship.x + Math.cos(back) * 16, y: ship.y + Math.sin(back) * 16,
        vx: Math.cos(back) * (70 + i * 50) + (Math.random() - 0.5) * 50,
        vy: Math.sin(back) * (70 + i * 50) + (Math.random() - 0.5) * 50,
        life: 0.5 + i * 0.15, maxLife: 0.65, size: i === 0 ? 3.5 : 2.5,
        color: ship.boosting ? (i === 0 ? '#7fe7ff' : '#d8f6ff') : (i === 0 ? '#ffb347' : '#ffe9a8'),
      });
    }
  }
  if (input.brake) {
    const damp = Math.max(0, 1 - SHIP.brake * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }
  // Gentle drag keeps the drift readable without ever stopping the ship dead.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const maxSpeed = ship.boosting ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft bounce off the sector edge.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > SECTOR.width - 40) { ship.x = SECTOR.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > SECTOR.height - 40) { ship.y = SECTOR.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
  if (speed > 20) {
    const target = Math.atan2(ship.vy, ship.vx);
    let diff = target - ship.angle;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    ship.angle += Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
  }

  // --- jump drive (anomaly upgrade) ---
  if (input.jumpPressed && state.upgrades.jump && state.jumpCooldown <= 0 && state.nav && ship.fuel >= 15) {
    ship.x = Math.max(60, Math.min(SECTOR.width - 60, state.nav.x));
    ship.y = Math.max(60, Math.min(SECTOR.height - 60, state.nav.y));
    ship.vx = 0;
    ship.vy = 0;
    ship.fuel -= 15;
    state.jumpCooldown = 20;
    spawnParticles(state, ship.x, ship.y, 26, '#b9a7ff', 260, 0.7, 4);
    events.push({ type: 'jump' });
    addLog(state, 'Jump drive fired. Arrived at nav target.');
  }

  // --- stations: refuel, repair, and the stranded rescue ---
  const dock = nearestStation(state);
  state.docked = dock ? dock.station : null;
  if (dock) {
    const wasFuel = ship.fuel;
    ship.fuel = Math.min(SHIP.fuel, ship.fuel + STATION.refuelPerSec * dt);
    ship.hull = Math.min(SHIP.hull, ship.hull + STATION.repairPerSec * dt);
    state.strandedTimer = -1;
    if (wasFuel < SHIP.fuel && wasFuel <= 0.5) {
      addLog(state, `Emergency refuel at ${dock.station.name}.`);
    }
  }

  // --- gas giant scooping ---
  const zephyr = state.planets.find((p) => p.id === 'zephyr');
  state.scooping = false;
  if (zephyr) {
    const d = dist(ship.x, ship.y, zephyr.x, zephyr.y) - zephyr.r;
    if (d <= GAS_GIANT.scoopRange && d > 0) {
      state.scooping = true;
      ship.fuel = Math.min(SHIP.fuel, ship.fuel + GAS_GIANT.scoopPerSec * dt);
      state.strandedTimer = -1;
      // Turbulence pushes the ship around the giant.
      const a = Math.atan2(ship.y - zephyr.y, ship.x - zephyr.x);
      ship.vx += Math.cos(a + Math.PI / 2) * 26 * dt;
      ship.vy += Math.sin(a + Math.PI / 2) * 26 * dt;
    }
  }

  // --- scan channel / survey / anomaly interaction ---
  if (input.scanPressed && !state.scan) {
    const near = nearestPlanet(state);
    const anom = nearestAnomaly(state);
    const dockedNow = nearestStation(state);
    if (dockedNow && state.cargo.units > 0) {
      sellCargo(state, dockedNow.station, events);
    } else if (near && !near.planet.scanned) {
      state.scan = { kind: 'planet', id: near.planet.id, progress: 0, seconds: flare.active ? SCAN.flareSeconds : SCAN.seconds };
      events.push({ type: 'scan-start', planet: near.planet });
    } else if (near && near.planet.scanned && !near.planet.surveyed) {
      surveyPlanet(state, near.planet, events);
    } else if (anom) {
      discoverAnomaly(state, anom.anomaly, events);
    }
  }
  if (state.scan) {
    const planet = state.planets.find((p) => p.id === state.scan.id);
    const stillNear = planet && dist(ship.x, ship.y, planet.x, planet.y) - planet.r <= SCAN.range + 40;
    if (!stillNear) {
      state.scan = null;
      events.push({ type: 'scan-cancel' });
    } else if (thrusting) {
      state.scan = null;
      events.push({ type: 'scan-cancel' });
      addLog(state, 'Scan interrupted — hold still to scan.');
    } else {
      state.scan.progress += dt / state.scan.seconds;
      if (state.scan.progress >= 1) {
        planet.scanned = true;
        state.scan = null;
        events.push({ type: 'scanned', planet });
        addLog(state, `Scanned ${planet.name}: ${planet.resource} — worth ${planet.value} cr.`);
      }
    }
  }

  // --- asteroids drift and hit ---
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.vr * dt;
    const dc = dist(rock.x, rock.y, rock.beltX, rock.beltY);
    if (dc > rock.beltR + 80) {
      const a = Math.atan2(rock.beltY - rock.y, rock.beltX - rock.x);
      rock.vx += Math.cos(a) * 20 * dt;
      rock.vy += Math.sin(a) * 20 * dt;
    }
    const d = dist(rock.x, rock.y, ship.x, ship.y);
    if (d < rock.r + SHIP.radius && ship.invuln <= 0) {
      const damage = state.upgrades.shield ? Math.ceil(ASTEROID_HIT / 2) : ASTEROID_HIT;
      ship.hull -= damage;
      ship.invuln = SHIP.invulnerable;
      const a = Math.atan2(ship.y - rock.y, ship.x - rock.x);
      ship.vx += Math.cos(a) * 260;
      ship.vy += Math.sin(a) * 260;
      spawnParticles(state, ship.x, ship.y, 14, '#ffb347', 220, 0.6, 4);
      events.push({ type: 'hit', damage });
      addLog(state, `Asteroid strike! Hull -${damage}.`);
    }
  }

  // --- stranded countdown ---
  if (ship.fuel <= 0 && state.strandedTimer >= 0) {
    state.strandedTimer -= dt;
    if (state.strandedTimer <= 0) {
      endGame(state, 'stranded', events);
      return events;
    }
  }

  // --- hull failure ---
  if (ship.hull <= 0) {
    ship.hull = 0;
    endGame(state, 'hull', events);
    return events;
  }

  // --- particles age ---
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // The score while playing is credits plus discoveries; the complete and
  // game-over paths set their own final score (with the time bonus), so do
  // not overwrite it here.
  if (state.status === STATUS_PLAYING) state.score = ship.credits + 500 * state.anomaliesFound;
  return events;
}

function surveyPlanet(state, planet, events) {
  planet.surveyed = true;
  state.surveyedCount += 1;
  // Every survey rolls once on the seeded source: a rich vein pays half the
  // world's value again, rough terrain costs hull (never fatal).
  let gained = planet.value;
  let extra = '';
  const roll = state.rng.next();
  if (roll < SURVEY_EVENT.richChance) {
    const bonus = Math.floor(planet.value / 2);
    gained += bonus;
    extra = ` Rich vein! +${bonus} cr bonus.`;
  } else if (roll < SURVEY_EVENT.richChance + SURVEY_EVENT.roughChance && state.ship.hull > SURVEY_EVENT.minHullForRough) {
    state.ship.hull -= SURVEY_EVENT.roughHull;
    extra = ` Rough terrain — drones damaged, hull -${SURVEY_EVENT.roughHull}.`;
  }
  state.ship.credits += gained;
  // The hold fills with the world's resource; sell it at a station.
  const units = Math.round(planet.value / 80);
  let cargoNote = '';
  if (state.cargo.units + units > CARGO.capacity) {
    cargoNote = ' Cargo hold full — load left behind.';
  } else {
    state.cargo.units += units;
    state.cargo.manifest[planet.resource] = (state.cargo.manifest[planet.resource] || 0) + units;
    cargoNote = ` +${units}u cargo.`;
  }
  spawnParticles(state, planet.x, planet.y, 18, '#7fe7ff', 200, 0.8, 4);
  events.push({ type: 'surveyed', planet });
  addLog(state, `Surveyed ${planet.name} — ${planet.resource} secured, +${gained} cr.${cargoNote}${extra}`);
  if (state.surveyedCount >= state.planets.length) {
    state.status = STATUS_COMPLETE;
    const bonus = Math.max(0, COMPLETE_TIME_BONUS - Math.floor(state.time));
    state.score = state.ship.credits + 500 * state.anomaliesFound + bonus;
    events.push({ type: 'complete', bonus });
    addLog(state, `SECTOR COMPLETE — all 9 worlds surveyed. Time bonus +${bonus}.`);
  }
}

/** Sell the whole hold at a station: Haven pays base, Relay pays +25%. */
function sellCargo(state, station, events) {
  const rate = station.id === 'relay' ? CARGO.relayRate : CARGO.havenRate;
  const units = state.cargo.units;
  const total = units * rate;
  state.ship.credits += total;
  state.cargo = { units: 0, manifest: {} };
  spawnParticles(state, state.ship.x, state.ship.y, 12, '#f2c94c', 160, 0.6, 3.5);
  events.push({ type: 'sold', station, units, total });
  addLog(state, `Sold ${units}u cargo at ${station.name} — +${total} cr${station.id === 'relay' ? ' (Relay premium +25%)' : ''}.`);
}

function discoverAnomaly(state, anomaly, events) {
  anomaly.found = true;
  state.anomaliesFound += 1;
  state.upgrades[anomaly.upgrade] = true;
  spawnParticles(state, state.ship.x, state.ship.y, 30, '#b9a7ff', 280, 1, 4.5);
  events.push({ type: 'discovery', anomaly });
  addLog(state, `DISCOVERY: ${anomaly.name} — ${anomaly.upgradeName} acquired! ${anomaly.upgradeText}`);
}

function endGame(state, reason, events) {
  state.status = STATUS_OVER;
  state.overReason = reason;
  state.score = state.ship.credits + 500 * state.anomaliesFound;
  events.push({ type: 'gameover', reason });
  addLog(state, reason === 'hull' ? 'Hull breach. The Kestrel is lost.' : 'Out of fuel, adrift in the dark.');
}

/** Distance and time to the nav target, for the HUD. */
export function navInfo(state) {
  if (!state.nav) return null;
  const d = dist(state.ship.x, state.ship.y, state.nav.x, state.nav.y);
  return { label: state.nav.label, distance: Math.round(d), eta: Math.max(1, Math.round(d / 320)) };
}
