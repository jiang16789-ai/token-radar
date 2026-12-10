// token-radar-01 — the entry point.
//
// One pass: read the sealed snapshot, rank every pre-token protocol, then write everything the gate
// asks for into the output directory.
//
//   <out>/board.json      the ranked board (the gate's row shape)
//   <out>/data.js         the dashboard's dataset, as one script: window.RADAR = {...}
//   <out>/dashboard/      the static page, copied from this repository
//   <out>/screenshots/    the three images, copied from this repository
//   <out>/dossier.json    what the judge reads, built by the kit's own library
//
// Plain TypeScript with erasable syntax, Node 22.18+, standard library only, no build step. Inside
// the scorer's container the snapshot is at /input/snapshot.json and the output is /output; anywhere
// else, --input and --output (or MAKEFUN_OUTPUT_DIR) say where.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { boardIssue, buildRadar, dataScript, parseSnapshot, SnapshotError } from './lib/model.ts';
import { buildDossier, DossierError } from './vendor/makefun-board.ts';

/** The caps the scorer holds the output to (reference/gate.json). They only refuse; they never shape bytes. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAP = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAP = { max_files: 400, max_bytes: 4_194_304 };
/** A screenshot's file name, as the dossier accepts it. */
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const ROOT = dirname(fileURLToPath(import.meta.url));

/** Stop with one line on stderr; the exit code says which kind of stop it was. */
function die(message: string, code = 1): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** `--name value` or `--name=value` out of the argument list. */
function flag(name: string): string | undefined {
  const spaced = process.argv.indexOf(`--${name}`);
  if (spaced !== -1 && spaced + 1 < process.argv.length) return process.argv[spaced + 1];
  const inline = process.argv.find((a) => a.startsWith(`--${name}=`));
  return inline === undefined ? undefined : inline.slice(name.length + 3);
}

/** Where the snapshot is: a file, a directory holding snapshot.json, or /input. */
function snapshotPath(): string {
  const given = flag('input') ?? '/input';
  return given.endsWith('.json') ? given : join(given, 'snapshot.json');
}

/** Where the output goes: --output, then MAKEFUN_OUTPUT_DIR, then /output. */
function outputPath(): string {
  return flag('output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

/** Copy the regular files of one directory into another, skipping dot files, in name order so two
 *  runs write the same bytes. Returns the names copied. */
function copyFlat(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const done: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    done.push(name);
  }
  return done;
}

function main(): void {
  const input = snapshotPath();
  if (!existsSync(input)) {
    die(`no snapshot at ${input}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
  }
  const out = outputPath();

  // ---- rank ------------------------------------------------------------------
  let snapshot;
  try {
    snapshot = parseSnapshot(readFileSync(input, 'utf8'));
  } catch (err) {
    if (err instanceof SnapshotError) die(`the snapshot is not one this model scores: ${err.message}`, 2);
    throw err;
  }
  const { board, radar } = buildRadar(snapshot);

  // The gate's row rules, checked before anything is written: a board it refuses is a wasted entry.
  const refusal = boardIssue(board, snapshot);
  if (refusal !== null) die(`the board is one the gate refuses: ${refusal}`);

  // ---- write -----------------------------------------------------------------
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(out, 'data.js'), dataScript(radar));

  copyFlat(join(ROOT, 'dashboard'), join(out, 'dashboard'));

  const shots = copyFlat(join(ROOT, 'screenshots'), join(out, 'screenshots'));
  if (shots.length < 3) {
    die(`screenshots/ holds ${shots.length}: hand in 3, the board, a detail view and a filtered view`);
  }
  for (const name of shots) {
    if (!PLAIN_NAME.test(name)) die(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
  }

  // The dossier goes last and is built by the kit's library, so the scorer's copy rebuilds it byte for byte.
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
      text_max_bytes: TEXT_MAX_BYTES,
      screenshots: SCREENSHOT_CAP,
      dashboard: DASHBOARD_CAP,
    }));
  } catch (err) {
    if (err instanceof DossierError) die(`the dossier was refused: ${err.message}`);
    throw err;
  }

  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${radar.board_size} ranked ` +
      `(${radar.watchlist_size} on the watchlist, ${radar.early_size} below the floor, ` +
      `${radar.live_size} already trading)\n` +
      `token radar: wrote board.json, data.js, dashboard/ (3 files), screenshots/ (${shots.length}) ` +
      `and dossier.json to ${out}\n`,
  );
}

main();
