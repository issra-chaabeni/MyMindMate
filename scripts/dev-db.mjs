#!/usr/bin/env node
/**
 * Local development PostgreSQL helper.
 *
 * MindMate AI targets PostgreSQL. This script boots a *real* PostgreSQL server
 * (bundled binaries, no Docker, no root, no global install) so that
 * `npm run dev:db` gives you a working database out of the box.
 *
 * Usage:
 *   node scripts/dev-db.mjs start    # initialise (first run) + start + ensure databases
 *   node scripts/dev-db.mjs stop
 *   node scripts/dev-db.mjs status
 *   node scripts/dev-db.mjs reset    # stop, delete the data directory, start again
 *
 * Production deployments should ignore this file entirely and simply point
 * DATABASE_URL at a managed PostgreSQL instance.
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.join(ROOT, '.devdb');
const LOG_FILE = path.join(ROOT, '.devdb', 'postgres.log');
const PORT = Number(process.env.DEV_DB_PORT || 55432);
const USER = 'postgres';
const PASSWORD = 'postgres';
const DATABASES = ['mindmate', 'mindmate_test'];

function fail(message) {
  console.error(`\n  ✖ ${message}\n`);
  process.exit(1);
}

/** Locate the bundled postgres binaries for this platform. */
function resolveBinDir() {
  const scope = path.join(ROOT, 'node_modules', '@embedded-postgres');
  if (!existsSync(scope)) {
    fail(
      'embedded-postgres is not installed.\n' +
        '    Run `npm install` first, or point DATABASE_URL at your own PostgreSQL server.',
    );
  }
  const candidates = readdirSync(scope)
    .filter((name) => name.startsWith(process.platform))
    .map((name) => path.join(scope, name, 'native', 'bin'))
    .filter((dir) => existsSync(path.join(dir, 'pg_ctl')));

  if (candidates.length === 0) {
    fail(
      `No bundled PostgreSQL binaries found for platform "${process.platform}".\n` +
        '    Point DATABASE_URL at your own PostgreSQL server instead (`npm run dev` only).',
    );
  }
  return candidates[0];
}

function run(bin, args, options = {}) {
  return spawnSync(bin, args, { encoding: 'utf8', ...options });
}

function isRunning(binDir, quiet = false) {
  const res = run(path.join(binDir, 'pg_ctl'), ['-D', DATA_DIR, 'status']);
  const output = `${res.stdout || ''}${res.stderr || ''}`;
  const running = /server is running/i.test(output);
  if (!quiet && running) {
    const m = output.match(/PID:\s*(\d+)/);
    console.log(`  ● PostgreSQL is running${m ? ` (pid ${m[1]})` : ''} on port ${PORT}`);
  }
  return running;
}

async function ensureDatabases() {
  const { default: pg } = await import('pg');
  const client = new pg.Client({
    host: '127.0.0.1',
    port: PORT,
    user: USER,
    password: PASSWORD,
    database: 'postgres',
  });
  await client.connect();
  for (const name of DATABASES) {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      // Identifier cannot be parameterised - it is a trusted constant here.
      await client.query(`CREATE DATABASE "${name}"`);
      console.log(`  ● created database "${name}"`);
    }
  }
  await client.end();
}

function connectionString(db = 'mindmate') {
  return `postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${db}?schema=public`;
}

function start(binDir) {
  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.log('  … initialising a fresh PostgreSQL data directory');
    mkdirSync(DATA_DIR, { recursive: true });
    const init = run(path.join(binDir, 'initdb'), [
      '-D',
      DATA_DIR,
      '-U',
      USER,
      '--auth=trust',
      '-E',
      'UTF8',
    ]);
    if (init.status !== 0) fail(`initdb failed:\n${init.stdout}\n${init.stderr}`);
  }

  if (!isRunning(binDir, true)) {
    const res = run(path.join(binDir, 'pg_ctl'), [
      '-D',
      DATA_DIR,
      '-l',
      LOG_FILE,
      '-o',
      `-p ${PORT} -k /tmp -c listen_addresses=127.0.0.1`,
      '-w',
      'start',
    ]);
    if (res.status !== 0) {
      fail(`could not start PostgreSQL:\n${res.stdout}\n${res.stderr}`);
    }
    console.log(`  ● PostgreSQL started on 127.0.0.1:${PORT}`);
  } else {
    console.log(`  ● PostgreSQL already running on 127.0.0.1:${PORT}`);
  }

  ensureDatabases()
    .then(() => {
      console.log('\n  Ready. Add this to your .env:\n');
      console.log(`  DATABASE_URL="${connectionString()}"`);
      console.log(`  TEST_DATABASE_URL="${connectionString('mindmate_test')}"\n`);
    })
    .catch((error) => {
      fail(
        `PostgreSQL is running but the databases could not be prepared: ${error.message}\n` +
          '    (Is the `pg` package installed? Run `npm install`.)',
      );
    });
}

function stop(binDir) {
  if (!isRunning(binDir, true)) {
    console.log('  ○ PostgreSQL is not running');
    return;
  }
  const res = run(path.join(binDir, 'pg_ctl'), ['-D', DATA_DIR, '-m', 'fast', 'stop']);
  if (res.status !== 0) fail(`could not stop PostgreSQL:\n${res.stdout}\n${res.stderr}`);
  console.log('  ● PostgreSQL stopped');
}

const command = (process.argv[2] || 'start').toLowerCase();

if (command === 'reset') {
  const binDir = resolveBinDir();
  if (isRunning(binDir, true)) run(path.join(binDir, 'pg_ctl'), ['-D', DATA_DIR, '-m', 'immediate', 'stop']);
  rmSync(DATA_DIR, { recursive: true, force: true });
  console.log('  ● data directory removed');
  start(binDir);
} else if (command === 'stop') {
  stop(resolveBinDir());
} else if (command === 'status') {
  const binDir = resolveBinDir();
  if (!isRunning(binDir)) console.log('  ○ PostgreSQL is not running');
} else if (command === 'start') {
  start(resolveBinDir());
} else {
  console.error(`Unknown command "${command}". Use start | stop | status | reset.`);
  process.exit(1);
}
