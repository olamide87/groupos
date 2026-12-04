import { randomBytes, randomUUID } from 'node:crypto';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { readFile } from 'node:fs/promises';

import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { localProvider } from '../src/recommendation-provider.js';

const require = createRequire(import.meta.url);
const raw = process.env.TEST_DATABASE_URL ?? '';
const control = new URL(raw);
if (!['postgres:', 'postgresql:'].includes(control.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(control.hostname) || control.pathname !== '/groupos_test' || control.search || control.hash) throw new Error('Dashboard tests require a loopback /groupos_test control database');
const port = (value: string | undefined, fallback: number) => {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < 1024 || Number(value) > 65535) throw new Error('Invalid dashboard test port');
  return Number(value);
};
const apiPort = port(process.env.GROUPOS_TEST_API_PORT, 4100);
const webPort = port(process.env.GROUPOS_TEST_WEB_PORT, 3000);
if (apiPort === webPort) throw new Error('Dashboard test ports must differ');
const testOrigin = `http://localhost:${webPort}`;
const name = `groupos_test_${randomUUID().replaceAll('-', '')}`;
const root = fileURLToPath(new URL('../../../', import.meta.url));
const admin = new pg.Client({ connectionString: raw });
let created = false; let db: PrismaClient | undefined; let api: ReturnType<ReturnType<typeof createApp>['listen']> | undefined; let web: ChildProcess | undefined;
try {
  const manifest = JSON.parse(await readFile(new URL('../../web/.next/routes-manifest.json', import.meta.url), 'utf8'));
  const rewrites = Array.isArray(manifest.rewrites) ? manifest.rewrites : [...(manifest.rewrites?.beforeFiles ?? []), ...(manifest.rewrites?.afterFiles ?? []), ...(manifest.rewrites?.fallback ?? [])];
  if (!rewrites.some((r: { source: string; destination: string }) => r.source === '/api/v1/:path*' && r.destination === `http://127.0.0.1:${apiPort}/api/v1/:path*`)) throw new Error('Build web with GROUPOS_API_ORIGIN matching GROUPOS_TEST_API_PORT before browser tests');
  await admin.connect(); await admin.query(`CREATE DATABASE "${name}"`); created = true;
  const url = new URL(control); url.pathname = `/${name}`;
  const env = { ...process.env, DATABASE_URL: url.toString(), GROUPOS_TEST_DATABASE: name, GROUPOS_TEST_WEB_PORT: String(webPort) };
  const migrated = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { cwd: fileURLToPath(new URL('../', import.meta.url)), env, stdio: 'inherit', windowsHide: true });
  if (migrated.status !== 0) throw new Error('Dashboard test migration failed');
  db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  // Synthetic local settings only. No recovery delivery worker or external service runs.
  api = createApp({ recommendationProvider: () => localProvider, database: () => db!, settings: () => ({ origin: testOrigin, secureCookies: false, recoveryKey: randomBytes(32) }) }).listen(apiPort, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { api!.once('listening', resolve); api!.once('error', reject); });
  web = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(webPort)], { cwd: fileURLToPath(new URL('../../web/', import.meta.url)), env: { ...env, NODE_ENV: 'production' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise<void>((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Test frontend readiness timeout')), 30000); web!.stdout!.on('data', data => { if (String(data).includes('Ready')) { clearTimeout(timer); resolve(); } }); web!.once('exit', () => { clearTimeout(timer); reject(new Error('Test frontend failed to start; check that the selected test port is unused')); }); });
  const result = await new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve('@playwright/test/cli'), 'test', '--config', 'apps/web/playwright.config.ts'], { cwd: root, env, stdio: 'inherit', windowsHide: true });
    child.once('error', reject); child.once('exit', code => resolve(code ?? 1));
  });
  if (result !== 0) throw new Error(`Dashboard browser tests exited ${result}`);
} finally {
  if (web?.pid && web.exitCode === null && web.signalCode === null) {
    // Register before signaling: a fast exit must not race the waiter.
    const stopped = new Promise<void>(resolve => web!.once('exit', () => resolve()));
    web.kill(); await stopped;
  }
  if (api) await new Promise<void>(resolve => api!.close(() => resolve()));
  await db?.$disconnect();
  try { if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); } finally { await admin.end(); }
  console.log('Dashboard disposable database and owned servers cleaned up');
}
