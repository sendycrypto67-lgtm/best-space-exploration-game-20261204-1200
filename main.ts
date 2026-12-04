// Starlight Survey — the hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program copies game/ and screenshots/ from beside
// this file to /output and writes /output/dossier.json, the summary the judge
// reads, with the vendored make.fun library.
//
// Serve the game locally with any static server, for example:
//   cd game && python3 -m http.server 8080
// then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DossierError, buildDossier, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (from the kit's RULES.txt): the game tree holds at
// most 993 files and directories and 48 MiB, index.html at most 1 MiB, and
// screenshots/ at most 4 images of 256 KiB each. buildDossier refuses an
// entry that breaks any of them; the grader keeps a run's output, so a local
// run is where that is read before submitting.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  const gameFiles = countFiles(join(out, 'game'));
  console.log(`dossier.json written: ${shots.length} screenshot(s) [${shots.join(', ')}], ${gameFiles} file(s) under game/.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(`game/ holds ${countFiles(join(out, 'game'))} file(s); screenshots/ holds ${listShots(out)}`);
  process.exitCode = 1;
}

function countFiles(dir: string): number {
  let n = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (lstatSync(path).isFile()) n += 1;
    }
  }
  return n;
}

function listShots(dir: string): string {
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) return 'no screenshots/ directory';
  return readdirSync(shotsDir)
    .filter((n) => !n.startsWith('.'))
    .map((n) => `${n} (${lstatSync(join(shotsDir, n)).size} bytes)`)
    .join(', ');
}
