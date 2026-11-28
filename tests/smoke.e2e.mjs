import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

test('frontend bundle, API and migrated MySQL are available', async (context) => {
  const port = process.env.SMOKE_PORT ?? '3100';
  const backend = spawn(process.execPath, ['apps/backend/dist/main.js'], {
    env: { ...process.env, PORT: port },
    stdio: 'inherit',
  });
  context.after(async () => {
    if (backend.exitCode !== null || backend.signalCode !== null) return;
    const exited = once(backend, 'exit');
    backend.kill();
    await exited;
  });

  const base = 'http://127.0.0.1:' + port + '/api/v1';
  let status;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    status = await fetch(base + '/health').catch(() => null);
    if (status?.ok || backend.exitCode !== null) break;
    await setTimeout(200);
  }
  assert.equal(status?.status, 200);
  assert.equal((await fetch(base + '/health/ready')).status, 200);
  assert.equal((await fetch(base + '/docs-json')).status, 200);
  const html = await readFile('apps/frontend/dist/browser/index.html', 'utf8');
  assert.ok(html.includes('<app-root></app-root>'));
});
