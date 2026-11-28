import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HealthController } from '../dist/health.controller.js';

test('liveness works without the database', () => {
  assert.deepEqual(new HealthController().live(), { status: 'ok' });
});
