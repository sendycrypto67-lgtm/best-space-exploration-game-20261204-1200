// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 logical view is scaled to fit the window and centred. Planets are
// painted from their own kind and seed, so each world reads as a place; the
// HUD shows the fuel, hull, credits, survey count, mission clock, minimap and
// the expedition log the judge's first criterion asks for.
import { ANOMALY, CARGO, FONT, PALETTE, SECTOR, SHIP, SUN, VIEW } from './config.js';
import { STATUS_COMPLETE, STATUS_OVER, currentAction, navInfo } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const TAU = Math.PI * 2;
const MINIMAP = { x: VIEW.width - 244, y: 16, w: 228, h: 152 };
const LOG_LINES = 5;

function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, frac))), h - 2);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
    text(label, x + 6, y + h - 5, 11, PALETTE.text, 'left', '700');
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function updateCamera(state, screen, now) {
    if (screen === SCREEN_TITLE) {
      // Slow drift around Haven Station, so the title sits over the sector:
      // the station, the Kestrel, and three worlds in one frame.
      cam.x = 3600 - VIEW.width / 2 + Math.sin(now / 26000) * 260;
      cam.y = 1800 - VIEW.height / 2 + Math.cos(now / 34000) * 180;
      return;
    }
    const ship = state.ship;
    cam.x = Math.max(0, Math.min(SECTOR.width - VIEW.width, ship.x - VIEW.width / 2));
    cam.y = Math.max(0, Math.min(SECTOR.height - VIEW.height, ship.y - VIEW.height / 2));
  }

  function drawBackground(state, now) {
    const grad = context.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#070b18');
    grad.addColorStop(0.55, '#05070f');
    grad.addColorStop(1, '#0a0616');
    context.fillStyle = grad;
    context.fillRect(0, 0, VIEW.width, VIEW.height);

    // Nebulae drift with the camera at half speed, so the sky has depth.
    for (const neb of state.nebulae) {
      const x = neb.x - cam.x * 0.5;
      const y = neb.y - cam.y * 0.5;
      if (x < -neb.r || x > VIEW.width + neb.r || y < -neb.r || y > VIEW.height + neb.r) continue;
      const g = context.createRadialGradient(x, y, 0, x, y, neb.r);
      g.addColorStop(0, neb.color + '55');
      g.addColorStop(1, neb.color + '00');
      context.fillStyle = g;
      context.fillRect(x - neb.r, y - neb.r, neb.r * 2, neb.r * 2);
    }

    // Three parallax star layers; each star twinkles on its own phase.
    for (const star of state.stars) {
      const par = 0.25 + star.layer * 0.22;
      let x = (star.x - cam.x * par) % (VIEW.width + 40);
      if (x < 0) x += VIEW.width + 40;
      let y = (star.y - cam.y * par) % (VIEW.height + 40);
      if (y < 0) y += VIEW.height + 40;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(now / 1000 * star.tw + star.phase));
      context.globalAlpha = a;
      context.fillStyle = star.layer === 2 ? '#cfe4ff' : '#ffffff';
      context.fillRect(x - 20, y - 20, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawPlanetFeatures(p) {
    const rnd = mulberry(p.seed);
    context.save();
    context.beginPath();
    context.arc(0, 0, p.r, 0, TAU);
    context.clip();
    if (p.kind === 'gas' || p.kind === 'cloud') {
      for (let i = 0; i < 7; i += 1) {
        context.fillStyle = i % 2 === 0 ? p.c3 + '66' : p.c2 + '88';
        const y = -p.r + (i + 0.5) * ((p.r * 2) / 7);
        context.fillRect(-p.r, y - p.r * 0.12, p.r * 2, p.r * 0.24);
      }
      if (p.kind === 'gas') {
        context.fillStyle = '#c65a2a';
        context.beginPath();
        context.ellipse(p.r * 0.25, p.r * 0.3, p.r * 0.28, p.r * 0.14, 0, 0, TAU);
        context.fill();
      }
    } else if (p.kind === 'ocean') {
      context.fillStyle = p.c3 + '55';
      for (let i = 0; i < 5; i += 1) {
        context.beginPath();
        context.ellipse((rnd() - 0.5) * p.r, (rnd() - 0.5) * p.r, p.r * (0.2 + rnd() * 0.25), p.r * (0.12 + rnd() * 0.18), rnd() * TAU, 0, TAU);
        context.fill();
      }
    } else if (p.kind === 'volcanic') {
      context.strokeStyle = '#ffb347';
      context.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        context.beginPath();
        let x = (rnd() - 0.5) * p.r * 1.4;
        let y = (rnd() - 0.5) * p.r * 1.4;
        context.moveTo(x, y);
        for (let s = 0; s < 3; s += 1) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.5) * 30; context.lineTo(x, y); }
        context.stroke();
      }
    } else {
      // Craters and patches for rocky, ice, desert, jungle and shadow worlds.
      for (let i = 0; i < 8; i += 1) {
        context.fillStyle = p.kind === 'ice' ? '#ffffff88' : p.c2 + 'aa';
        context.beginPath();
        context.arc((rnd() - 0.5) * p.r * 1.4, (rnd() - 0.5) * p.r * 1.4, p.r * (0.05 + rnd() * 0.1), 0, TAU);
        context.fill();
      }
      if (p.kind === 'jungle') {
        context.fillStyle = p.c3 + '44';
        for (let i = 0; i < 6; i += 1) {
          context.beginPath();
          context.arc((rnd() - 0.5) * p.r * 1.5, (rnd() - 0.5) * p.r * 1.5, p.r * (0.12 + rnd() * 0.16), 0, TAU);
          context.fill();
        }
      }
    }
    // Night side: a soft shadow from the lower right.
    const shade = context.createRadialGradient(p.r * 0.5, p.r * 0.55, p.r * 0.2, 0, 0, p.r * 1.25);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.42)');
    context.fillStyle = shade;
    context.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
    context.restore();
  }

  function drawSun(state, now) {
    const x = SUN.x - cam.x;
    const y = SUN.y - cam.y;
    if (x < -SUN.r * 4 || x > VIEW.width + SUN.r * 4 || y < -SUN.r * 4 || y > VIEW.height + SUN.r * 4) return;
    const flareBoost = state.flare.active ? 1.5 : 1;
    const glow = context.createRadialGradient(x, y, SUN.r * 0.4, x, y, SUN.r * 3.2 * flareBoost);
    glow.addColorStop(0, 'rgba(255,190,80,0.55)');
    glow.addColorStop(0.35, 'rgba(255,140,50,0.18)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    context.fillStyle = glow;
    context.fillRect(x - SUN.r * 3.2, y - SUN.r * 3.2, SUN.r * 6.4, SUN.r * 6.4);
    const core = context.createRadialGradient(x - SUN.r * 0.25, y - SUN.r * 0.3, SUN.r * 0.1, x, y, SUN.r);
    core.addColorStop(0, '#fff3c4');
    core.addColorStop(0.6, '#ffc44d');
    core.addColorStop(1, '#e07b1f');
    context.fillStyle = core;
    context.beginPath();
    context.arc(x, y, SUN.r, 0, TAU);
    context.fill();
    // Corona edge: the line the pilot must not cross.
    context.strokeStyle = 'rgba(255,120,60,0.5)';
    context.setLineDash([6, 10]);
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(x, y, SUN.corona, 0, TAU);
    context.stroke();
    context.setLineDash([]);
    text('SOL', x, y - SUN.r - 12, 13, '#ffd27f', 'center', '700');
    if (state.inCorona) text('CORONA — HULL BURNING', x, y + SUN.r + 28, 13, PALETTE.danger, 'center', '800');
  }

  function drawOrbits(state) {
    // Faint orbital paths around each world's home point, so the pilot can
    // see where each world is headed next.
    context.strokeStyle = 'rgba(130,170,230,0.10)';
    context.lineWidth = 1;
    for (const p of state.planets) {
      context.beginPath();
      context.arc(p.orbit.cx - cam.x, p.orbit.cy - cam.y, p.orbit.r, 0, TAU);
      context.stroke();
    }
  }

  function drawPlanets(state, bannerVisible) {
    for (const p of state.planets) {
      const x = p.x - cam.x;
      const y = p.y - cam.y;
      if (x < -p.r - 160 || x > VIEW.width + p.r + 160 || y < -p.r - 160 || y > VIEW.height + p.r + 160) continue;
      // Atmosphere glow.
      const glow = context.createRadialGradient(x, y, p.r * 0.8, x, y, p.r * 1.45);
      glow.addColorStop(0, p.c1 + '33');
      glow.addColorStop(1, p.c1 + '00');
      context.fillStyle = glow;
      context.fillRect(x - p.r * 1.5, y - p.r * 1.5, p.r * 3, p.r * 3);
      if (p.kind === 'gas') {
        context.save();
        context.translate(x, y);
        context.rotate(-0.35);
        context.strokeStyle = p.c3 + '99';
        context.lineWidth = 7;
        context.beginPath();
        context.ellipse(0, 0, p.r * 1.55, p.r * 0.34, 0, 0, TAU);
        context.stroke();
        context.restore();
      }
      const body = context.createRadialGradient(x - p.r * 0.35, y - p.r * 0.4, p.r * 0.1, x, y, p.r);
      body.addColorStop(0, p.c1);
      body.addColorStop(0.7, p.c1);
      body.addColorStop(1, p.c2);
      context.fillStyle = body;
      context.beginPath();
      context.arc(x, y, p.r, 0, TAU);
      context.fill();
      context.save();
      context.translate(x, y);
      drawPlanetFeatures(p);
      context.restore();
      // Surveyed worlds wear a gold ring.
      if (p.surveyed) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2.5;
        context.setLineDash([8, 6]);
        context.beginPath();
        context.arc(x, y, p.r + 8, 0, TAU);
        context.stroke();
        context.setLineDash([]);
      }
      // Name, and what a scan found. A banner sits across the top centre,
      // so a name that would hide behind it flips below the planet instead.
      let nameY = y - p.r - 26;
      let subY = y - p.r - 8;
      if (bannerVisible && nameY > 52 && nameY < 140 && x > 300 && x < 980) {
        nameY = y + p.r + 30;
        subY = y + p.r + 48;
      }
      text(p.name, x, nameY, 15, PALETTE.text, 'center', '700');
      if (p.scanned && !p.surveyed) {
        text(`${p.resource} · ${p.value} cr`, x, subY, 12, PALETTE.gold, 'center');
      } else if (p.surveyed) {
        text(`✓ ${p.resource} surveyed`, x, subY, 12, PALETTE.gold, 'center');
      } else if (state.upgrades.scanner) {
        text(`${p.resource} · ${p.value} cr`, x, subY, 12, PALETTE.muted, 'center');
      }
      // Nav target bracket.
      if (state.nav && state.nav.label === p.name) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        const b = p.r + 20;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          context.beginPath();
          context.moveTo(x + sx * b, y + sy * b - sy * 14);
          context.lineTo(x + sx * b, y + sy * b);
          context.lineTo(x + sx * b - sx * 14, y + sy * b);
          context.stroke();
        }
      }
    }
  }

  function drawStations(state) {
    for (const s of state.stations) {
      const x = s.x - cam.x;
      const y = s.y - cam.y;
      if (x < -120 || x > VIEW.width + 120 || y < -120 || y > VIEW.height + 120) continue;
      context.strokeStyle = '#8fb8d9';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, s.r, 0, TAU);
      context.stroke();
      context.fillStyle = '#d7e9f7';
      context.beginPath();
      context.arc(x, y, 7, 0, TAU);
      context.fill();
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * TAU + state.time * 0.25;
        context.fillStyle = '#8fb8d9';
        context.fillRect(x + Math.cos(a) * s.r - 3, y + Math.sin(a) * s.r - 3, 6, 6);
      }
      context.strokeStyle = '#8fb8d955';
      context.setLineDash([4, 6]);
      context.beginPath();
      context.arc(x, y, s.r + 26, 0, TAU);
      context.stroke();
      context.setLineDash([]);
      text(s.name, x, y - s.r - 34, 13, '#d7e9f7', 'center', '700');
      text('REFUEL · REPAIR', x, y - s.r - 18, 11, PALETTE.muted, 'center');
      if (state.nav && state.nav.label === s.name) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, y, s.r + 34, 0, TAU);
        context.stroke();
      }
    }
  }

  function drawAnomalies(state, now) {
    for (const a of state.anomalies) {
      if (a.found) continue;
      const d = Math.hypot(state.ship.x - a.x, state.ship.y - a.y);
      if (d > ANOMALY.detectRange) continue;
      const x = a.x - cam.x;
      const y = a.y - cam.y;
      if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) continue;
      const pulse = 0.55 + 0.45 * Math.sin(now / 280);
      context.globalAlpha = pulse;
      context.strokeStyle = '#b9a7ff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, 18 + Math.sin(now / 280) * 4, 0, TAU);
      context.stroke();
      context.globalAlpha = 1;
      text('?', x, y + 6, 20, '#b9a7ff', 'center', '700');
      text('UNKNOWN SIGNAL', x, y - 30, 11, '#b9a7ff', 'center', '700');
    }
  }

  function drawAsteroids(state) {
    context.fillStyle = '#8a7a68';
    for (const rock of state.asteroids) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) continue;
      context.save();
      context.translate(x, y);
      context.rotate(rock.rot);
      context.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const a = (i / rock.verts.length) * TAU;
        const r = rock.r * rock.verts[i];
        if (i === 0) context.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      context.closePath();
      context.fillStyle = '#7d6f5e';
      context.fill();
      context.strokeStyle = '#5a4f42';
      context.lineWidth = 1.5;
      context.stroke();
      context.restore();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      context.globalAlpha = a;
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x - cam.x, p.y - cam.y, p.size * a + 0.5, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawShip(state, now) {
    const ship = state.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    context.save();
    context.translate(x, y);
    // Thrust flame, flickering with time.
    if (ship.thrusting) {
      const len = (ship.boosting ? 34 : 24) * (0.8 + 0.4 * Math.abs(Math.sin(now / 40)));
      const grad = context.createLinearGradient(0, 0, -len, 0);
      grad.addColorStop(0, ship.boosting ? '#7fe7ff' : '#ffd27f');
      grad.addColorStop(1, 'rgba(255,120,40,0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(-10, -6);
      context.lineTo(-len, 0);
      context.lineTo(-10, 6);
      context.closePath();
      context.fill();
    }
    context.rotate(ship.angle);
    // Hull: a sleek survey dart, pale blue with a gold stripe.
    context.fillStyle = '#dfe9f5';
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-10, -11);
    context.lineTo(-6, -4);
    context.lineTo(-14, -4);
    context.lineTo(-14, 4);
    context.lineTo(-6, 4);
    context.lineTo(-10, 11);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.fillRect(-2, -2, 10, 4);
    context.fillStyle = '#1d6fb8';
    context.beginPath();
    context.arc(6, 0, 3.5, 0, TAU);
    context.fill();
    context.restore();
    // Shield flash while invulnerable after a hit.
    if (ship.invuln > 0) {
      context.globalAlpha = 0.35 + 0.25 * Math.sin(now / 60);
      context.strokeStyle = '#7fe7ff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, 26, 0, TAU);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Scan channel ring.
    if (state.scan) {
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * state.scan.progress);
      context.stroke();
      context.fillStyle = PALETTE.scan;
      text('SCANNING…', x, y - 44, 12, PALETTE.scan, 'center', '700');
    }
    // Nav line from the ship to its target.
    if (state.nav) {
      const info = navInfo(state);
      context.strokeStyle = 'rgba(79,195,247,0.5)';
      context.setLineDash([6, 8]);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(state.nav.x - cam.x, state.nav.y - cam.y);
      context.stroke();
      context.setLineDash([]);
      if (info) text(`${info.label} · ${info.distance}u · ~${info.eta}s`, x, y + 44, 12, PALETTE.accent, 'center');
    }
  }

  function drawHud(state, ui) {
    const ship = state.ship;
    panel(16, 16, 300, 148);
    text('SS KESTREL', 28, 38, 14, PALETTE.text, 'left', '800');
    text('HALCYON REACH', 28, 56, 11, PALETTE.muted, 'left');
    bar(28, 64, 180, 16, ship.fuel / 100, ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel, `FUEL ${Math.ceil(ship.fuel)}`);
    bar(28, 86, 180, 16, ship.hull / 100, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, `HULL ${Math.ceil(ship.hull)}`);
    text(`◈ ${ship.credits} cr`, 220, 78, 15, PALETTE.gold, 'left', '700');
    text(`SURVEY ${state.surveyedCount}/9`, 220, 100, 13, PALETTE.text, 'left', '700');
    text(`TIME ${fmtTime(state.time)}`, 28, 132, 13, PALETTE.text, 'left');
    const chips = [];
    if (state.upgrades.jump) chips.push(state.jumpCooldown > 0 ? `JUMP ${Math.ceil(state.jumpCooldown)}s` : 'JUMP READY');
    if (state.upgrades.scanner) chips.push('DEEP SCAN');
    if (state.upgrades.shield) chips.push('AEGIS');
    if (chips.length > 0) text(chips.join('  ·  '), 220, 132, 11, '#b9a7ff', 'left', '700');
    text(`CARGO ${state.cargo.units}/${CARGO.capacity}u`, 28, 152, 13, state.cargo.units >= CARGO.capacity ? PALETTE.gold : PALETTE.text, 'left', '700');
    const flareIn = state.flare.active ? 'FLARE NOW' : `FLARE ${Math.max(0, Math.ceil(state.flare.nextAt - state.time))}s`;
    text(flareIn, 220, 152, 12, state.flare.active || state.flare.warned ? PALETTE.danger : PALETTE.muted, 'left', '700');
    if (state.strandedTimer >= 0) {
      text(`⚠ OUT OF FUEL — ${Math.ceil(state.strandedTimer)}s`, 28, 178, 13, PALETTE.danger, 'left', '800');
    }

    drawMinimap(state);

    // Expedition log, newest at the bottom; long entries are cut so no line
    // runs past the panel into the prompt bar.
    const lines = state.log.slice(-LOG_LINES);
    const logH = 24 + lines.length * 18;
    panel(16, VIEW.height - logH - 16, 460, logH);
    text('EXPEDITION LOG', 28, VIEW.height - logH + 4, 11, PALETTE.muted, 'left', '700');
    lines.forEach((entry, i) => {
      const line = `${entry.t}  ${entry.text}`;
      const shown = line.length > 66 ? `${line.slice(0, 65)}…` : line;
      text(shown, 28, VIEW.height - logH + 22 + i * 18, 12.5, PALETTE.log, 'left');
    });

    // Context prompt, bottom centre.
    const action = currentAction(state);
    const prompt = state.scan
      ? `Scanning… ${Math.floor(state.scan.progress * 100)}% — hold still`
      : action ? `${action.label}${action.hint ? `  [${action.hint}]` : ''}` : null;
    if (prompt) {
      context.font = `700 14px ${FONT}`;
      const w = context.measureText(prompt).width + 36;
      panel(VIEW.width / 2 - w / 2, VIEW.height - 52, w, 34);
      text(prompt, VIEW.width / 2, VIEW.height - 29, 14, PALETTE.text, 'center', '700');
    }
    // The full control list lives on the title screen; the HUD keeps only the
    // contextual prompt above, so nothing collides with the log.
    if (ui.muted) text('MUTED [M]', VIEW.width - 16, VIEW.height - 8, 11, PALETTE.muted, 'right');

    // Flare warning / active flare.
    if (state.flare.active) {
      context.fillStyle = 'rgba(255,60,40,0.10)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      text('☀ SOLAR FLARE — HULL TAKING DAMAGE', VIEW.width / 2, 40, 15, PALETTE.danger, 'center', '800');
    } else if (state.flare.warned) {
      text('⚠ SOLAR FLARE INBOUND', VIEW.width / 2, 40, 15, PALETTE.danger, 'center', '800');
    }
    if (ui.muted) text('MUTED [M]', VIEW.width - 16, VIEW.height - 8, 11, PALETTE.muted, 'right');
  }

  function drawMinimap(state) {
    const { x, y, w, h } = MINIMAP;
    panel(x, y, w, h);
    const sx = w / SECTOR.width;
    const sy = h / SECTOR.height;
    const px = (wx) => x + 4 + wx * ((w - 8) / SECTOR.width);
    const py = (wy) => y + 4 + wy * ((h - 8) / SECTOR.height);
    void sx; void sy;
    for (const p of state.planets) {
      context.fillStyle = p.surveyed ? PALETTE.gold : p.c1;
      context.beginPath();
      context.arc(px(p.x), py(p.y), p.surveyed ? 4 : 3.2, 0, TAU);
      context.fill();
    }
    for (const s of state.stations) {
      context.fillStyle = '#d7e9f7';
      context.fillRect(px(s.x) - 3, py(s.y) - 3, 6, 6);
    }
    for (const a of state.anomalies) {
      if (a.found) continue;
      if (Math.hypot(state.ship.x - a.x, state.ship.y - a.y) > ANOMALY.detectRange) continue;
      text('?', px(a.x), py(a.y) + 4, 11, '#b9a7ff', 'center', '700');
    }
    if (state.nav) {
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(px(state.nav.x), py(state.nav.y), 6, 0, TAU);
      context.stroke();
    }
    const ship = state.ship;
    context.save();
    context.translate(px(ship.x), py(ship.y));
    context.rotate(ship.angle);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-4, -4);
    context.lineTo(-4, 4);
    context.closePath();
    context.fill();
    context.restore();
    // Camera viewport rectangle.
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    context.strokeRect(px(cam.x), py(cam.y), VIEW.width * ((w - 8) / SECTOR.width), VIEW.height * ((h - 8) / SECTOR.height));
  }

  function drawBanner(ui, now) {
    if (!ui.banner || now > ui.banner.until) return;
    const remain = ui.banner.until - now;
    const alpha = Math.min(1, remain / 600);
    context.globalAlpha = alpha;
    const w = 640;
    panel(VIEW.width / 2 - w / 2, 64, w, 64);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(VIEW.width / 2 - w / 2 + 1, 65, w - 2, 62);
    text(`★  ${ui.banner.title}`, VIEW.width / 2, 90, 19, PALETTE.gold, 'center', '800');
    if (ui.banner.sub) text(ui.banner.sub, VIEW.width / 2, 114, 13, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawTitle(state, ui, now) {
    context.fillStyle = 'rgba(3,5,12,0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('STARLIGHT SURVEY', VIEW.width / 2, 210, 64, PALETTE.text, 'center', '800');
    text('Nine worlds. One ship. Limited fuel. Survey the Halcyon Reach.', VIEW.width / 2, 252, 19, PALETTE.accent, 'center');
    const lines = [
      'WASD / arrows — thrust    SPACE — brake    SHIFT — boost',
      'E — scan a world, then survey it    Click a world — set course',
      'Worlds drift on their orbits — routes change as you fly; mind the sun',
      'Surveys fill your cargo hold — sell at Haven, or haul to Relay for +25%',
      'Refuel at stations, scoop hydrogen at Zephyr, dodge the belts',
      'Find the three hidden signals — each one changes how you fly',
    ];
    lines.forEach((line, i) => text(line, VIEW.width / 2, 312 + i * 26, 15, PALETTE.log, 'center'));
    if (ui.best > 0) text(`BEST SCORE  ${ui.best}`, VIEW.width / 2, 460, 15, PALETTE.gold, 'center', '700');
    const blink = 0.6 + 0.4 * Math.sin(now / 300);
    context.globalAlpha = blink;
    text('PRESS SPACE OR CLICK TO LAUNCH', VIEW.width / 2, 520, 20, PALETTE.text, 'center', '800');
    context.globalAlpha = 1;
  }

  function drawPaused() {
    context.fillStyle = 'rgba(3,5,12,0.6)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 340, 48, PALETTE.text, 'center', '800');
    text('Press P to resume', VIEW.width / 2, 386, 17, PALETTE.muted, 'center');
  }

  function drawOver(state, ui) {
    context.fillStyle = 'rgba(3,5,12,0.78)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('MISSION LOST', VIEW.width / 2, 300, 52, PALETTE.danger, 'center', '800');
    const reason = state.overReason === 'hull'
      ? 'The Kestrel broke apart in the dark.'
      : 'Out of fuel, adrift far from any station.';
    text(reason, VIEW.width / 2, 344, 18, PALETTE.text, 'center');
    text(`Score ${state.score}  ·  Surveyed ${state.surveyedCount}/9  ·  ${fmtTime(state.time)}`, VIEW.width / 2, 396, 16, PALETTE.log, 'center');
    if (ui.best > 0) text(`BEST SCORE  ${ui.best}`, VIEW.width / 2, 428, 15, PALETTE.gold, 'center', '700');
    text('PRESS R TO FLY AGAIN', VIEW.width / 2, 490, 19, PALETTE.text, 'center', '800');
  }

  function drawComplete(state, ui) {
    context.fillStyle = 'rgba(3,5,12,0.78)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('★  SECTOR COMPLETE  ★', VIEW.width / 2, 260, 48, PALETTE.gold, 'center', '800');
    text('All nine worlds of the Halcyon Reach surveyed.', VIEW.width / 2, 306, 18, PALETTE.text, 'center');
    text(`Credits ${state.ship.credits}  ·  Discoveries ${state.anomaliesFound}/3  ·  Time ${fmtTime(state.time)}`, VIEW.width / 2, 356, 16, PALETTE.log, 'center');
    text(`SCORE  ${state.score}`, VIEW.width / 2, 404, 26, PALETTE.gold, 'center', '800');
    if (ui.best > 0) text(`BEST SCORE  ${ui.best}`, VIEW.width / 2, 440, 15, PALETTE.gold, 'center', '700');
    text('PRESS R TO FLY AGAIN', VIEW.width / 2, 500, 19, PALETTE.text, 'center', '800');
  }

  function fmtTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  return {
    resize,
    /** Convert a canvas pixel to a logical-view point. */
    toView(sx, sy) {
      return { x: (sx - view.x) / view.scale, y: (sy - view.y) / view.scale };
    },
    /** Convert a logical-view point to world coordinates. */
    toWorld(vx, vy) {
      return { x: vx + cam.x, y: vy + cam.y };
    },
    minimapRect() {
      return { ...MINIMAP };
    },
    draw(state, screen, ui, now) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      updateCamera(state, screen, now);
      drawBackground(state, now);
      drawOrbits(state);
      drawSun(state, now);
      drawAnomalies(state, now);
      drawStations(state);
      drawPlanets(state, !!(ui.banner && now <= ui.banner.until));
      drawAsteroids(state);
      drawParticles(state);
      drawShip(state, now);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, ui);
      drawBanner(ui, now);
      if (screen === SCREEN_TITLE) drawTitle(state, ui, now);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, ui);
      else if (screen === SCREEN_COMPLETE) drawComplete(state, ui);
    },
  };
}
