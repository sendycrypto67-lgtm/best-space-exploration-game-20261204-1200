// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, mission lost and sector complete.
//
// ?seed=N fixes the sector. ?shot=title|survey|discovery|complete (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { STATUS_COMPLETE, STATUS_OVER, createWorld, worldStep } from './world.js';
import { ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const BANNER_MS = 4200;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  renderer.resize();
  const staged = stageShot(name, seed);
  const ui = { best: readBest(), muted: false, banner: staged.banner ? { ...staged.banner, until: performance.now() + 100000 } : null };
  let painted = 0;
  function paint() {
    renderer.draw(staged.world, staged.screen, ui, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let world = createWorld(createRandom(seed).int(1, 1e9));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const ui = { best, muted: false, banner: null };

  function announce(message) {
    status.textContent = message;
  }

  function showBanner(title, sub) {
    ui.banner = { title, sub: sub || '', until: performance.now() + BANNER_MS };
  }

  function startGame() {
    world = createWorld(createRandom(Math.floor(Math.random() * 4294967296)).int(1, 1e9));
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all nine worlds. Watch your fuel.');
  }

  function endRun() {
    if (world.score > best) {
      best = world.score;
      saveBest(best);
      ui.best = best;
    }
  }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'scan-start') audio.scanStart();
      else if (e.type === 'scanned') { audio.scanned(); announce(`Scanned ${e.planet.name}: ${e.planet.resource}.`); }
      else if (e.type === 'surveyed') { audio.surveyed(); announce(`Surveyed ${e.planet.name}. ${world.surveyedCount} of 9.`); }
      else if (e.type === 'sold') { audio.sold(); announce(`Sold ${e.units}u cargo at ${e.station.name} for ${e.total} credits.`); }
      else if (e.type === 'discovery') {
        audio.discovery();
        showBanner(`DISCOVERY — ${e.anomaly.name}`, `${e.anomaly.upgradeName} acquired! ${e.anomaly.upgradeText}`);
        announce(`Discovery: ${e.anomaly.name}. ${e.anomaly.upgradeName} acquired.`);
      } else if (e.type === 'hit') { audio.hit(); announce(`Asteroid strike. Hull ${Math.ceil(world.ship.hull)}.`); }
      else if (e.type === 'jump') audio.jump();
      else if (e.type === 'flare-warn') { audio.flareWarn(); showBanner('SOLAR FLARE INBOUND', 'Hull will take damage — ride it out or dock.'); }
      else if (e.type === 'complete') { audio.complete(); screen = SCREEN_COMPLETE; endRun(); announce(`Sector complete. Score ${world.score}.`); }
      else if (e.type === 'gameover') { audio.gameOver(); screen = SCREEN_OVER; endRun(); announce('Mission lost.'); }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      ui.muted = audio.toggleMute();
      announce(ui.muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) startGame();
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_JUMP) world._jumpQueued = true;
    if (actions & ACTION_SCAN) world._scanQueued = true;
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    audio.unlock();
    if (screen === SCREEN_TITLE) { startGame(); return; }
    if (screen !== SCREEN_PLAY) return;
    const v = renderer.toView(click.x, click.y);
    const mm = renderer.minimapRect();
    if (v.x >= mm.x && v.x <= mm.x + mm.w && v.y >= mm.y && v.y <= mm.y + mm.h) {
      // Click on the minimap: set course to that point in the sector.
      const wx = ((v.x - mm.x - 4) / (mm.w - 8)) * 7200;
      const wy = ((v.y - mm.y - 4) / (mm.h - 8)) * 4800;
      world.nav = { x: Math.max(60, Math.min(7140, wx)), y: Math.max(60, Math.min(4740, wy)), label: 'Waypoint' };
      return;
    }
    const w = renderer.toWorld(v.x, v.y);
    // Click near a world or a station: set course to it by name.
    let bestTarget = null;
    let bestD = Infinity;
    for (const p of world.planets) {
      const d = Math.hypot(w.x - p.x, w.y - p.y) - p.r;
      if (d < bestD) { bestD = d; bestTarget = { x: p.x, y: p.y, label: p.name }; }
    }
    for (const s of world.stations) {
      const d = Math.hypot(w.x - s.x, w.y - s.y) - s.r;
      if (d < bestD) { bestD = d; bestTarget = { x: s.x, y: s.y, label: s.name }; }
    }
    if (bestTarget && bestD < 120) world.nav = bestTarget;
    else world.nav = { x: w.x, y: w.y, label: 'Waypoint' };
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    const events = worldStep(world, {
      tx: dir.x, ty: dir.y,
      brake: input.brake(), boost: input.boost(),
      scanPressed: !!world._scanQueued, jumpPressed: !!world._jumpQueued,
    }, STEP);
    world._scanQueued = false;
    world._jumpQueued = false;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    audio.setThrust(screen === SCREEN_PLAY && world.ship.thrusting, world.ship.boosting);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, ui, now);
  }

  // Leaving the tab pauses a running game rather than letting it drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  window.addEventListener('resize', () => renderer.resize());
  renderer.resize();
  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
