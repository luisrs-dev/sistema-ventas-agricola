import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { getDatabase } from '../apps/backend/dist/access/database.js';
import { hashPassword } from '../apps/backend/dist/access/credentials.js';

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

test('login, refresh reuse, password changes and role enforcement against MySQL', async (context) => {
  const db = getDatabase();
  const fixture = randomUUID();
  const adminEmail = `admin-${fixture}@example.invalid`;
  const operatorEmail = `operator-${fixture}@example.invalid`;
  const workerName = `Worker-${fixture}`;
  const productName = `Product-${fixture}`;
  const password = randomUUID();
  const operatorPassword = 'abcde';
  const replacement = 'fghij';
  context.after(async () => {
    try {
      await db.$transaction([
        db.paymentItem.deleteMany({
          where: { payment: { creator: { email: adminEmail } } },
        }),
        db.payment.deleteMany({ where: { creator: { email: adminEmail } } }),
        db.auditEvent.deleteMany({
          where: { actor: { email: { in: [adminEmail, operatorEmail] } } },
        }),
        db.idempotencyRequest.deleteMany({
          where: { actor: { email: { in: [adminEmail, operatorEmail] } } },
        }),
        db.productionRecord.deleteMany({
          where: { creator: { email: { in: [adminEmail, operatorEmail] } } },
        }),
        db.worker.deleteMany({ where: { firstNames: workerName } }),
        db.product.deleteMany({ where: { name: productName } }),
        db.session.deleteMany({
          where: { user: { email: { in: [adminEmail, operatorEmail] } } },
        }),
        db.user.deleteMany({
          where: { email: { in: [adminEmail, operatorEmail] } },
        }),
      ]);
    } finally {
      await db.$disconnect();
    }
  });
  await db.user.create({
    data: {
      email: adminEmail,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
    },
  });

  const port = process.env.ACCESS_TEST_PORT ?? '3101';
  const server = spawn(process.execPath, ['apps/backend/dist/main.js'], {
    env: { ...process.env, PORT: port },
    stdio: 'inherit',
  });
  context.after(async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exit = once(server, 'exit');
    server.kill();
    await exit;
  });

  const origin = process.env.AUTH_ORIGIN || 'http://localhost:4200';
  function request(
    path,
    { method = 'GET', body, token, cookie, csrf = true, key } = {},
  ) {
    const headers = new Headers({ Origin: origin });
    if (csrf) headers.set('X-CSRF', '1');
    if (body) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', 'Bearer ' + token);
    if (cookie) headers.set('Cookie', cookie);
    if (key) headers.set('Idempotency-Key', key);
    return fetch(`http://127.0.0.1:${port}/api/v1/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const cookieFrom = (response) =>
    response.headers.get('Set-Cookie').split(';')[0];
  async function login(email, password) {
    const response = await request('auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get('Set-Cookie'),
      /HttpOnly; SameSite=Strict/,
    );
    return { ...(await response.json()), cookie: cookieFrom(response) };
  }

  let health;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    health = await request('health').catch(() => null);
    if (health?.ok || server.exitCode !== null) break;
    await setTimeout(200);
  }
  assert.equal(health?.status, 200);
  assert.equal((await request('users')).status, 401);
  assert.equal(
    (
      await request('auth/login', {
        method: 'POST',
        csrf: false,
        body: { email: adminEmail, password },
      })
    ).status,
    403,
  );
  const admin = await login(adminEmail, password);
  const tooShort = await request('users', {
    method: 'POST',
    token: admin.accessToken,
    body: { email: operatorEmail, password: 'abcd', role: 'SUPERVISOR' },
  });
  assert.equal(tooShort.status, 400);
  const create = await request('users', {
    method: 'POST',
    token: admin.accessToken,
    body: {
      email: operatorEmail,
      password: operatorPassword,
      role: 'SUPERVISOR',
    },
  });
  assert.equal(create.status, 201);
  const operatorId = (await create.json()).id;
  const operator = await login(operatorEmail, operatorPassword);
  assert.equal(
    (await request('users', { token: operator.accessToken })).status,
    403,
  );

  await context.test(
    'catalog permissions, edits, search and deactivation',
    async () => {
      const supervisorToken = operator.accessToken;
      const adminToken = admin.accessToken;
      assert.equal((await request('workers')).status, 401);
      const workerData = {
        firstNames: workerName,
        lastNames: 'Test',
        joinedOn: '2026-11-28',
      };
      const worker = await request('workers', {
        method: 'POST',
        token: supervisorToken,
        body: workerData,
      });
      assert.equal(worker.status, 201);
      const { id, rut, joinedOn } = await worker.json();
      assert.equal(rut, null);
      assert.equal(joinedOn, workerData.joinedOn);
      const workerPath = 'workers/' + id;
      assert.equal(
        (
          await request(workerPath, {
            method: 'PATCH',
            token: supervisorToken,
            body: { joinedOn: '2026-02-30' },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request(workerPath, {
            method: 'PATCH',
            token: supervisorToken,
            body: { rut: '12345678-0' },
          })
        ).status,
        400,
      );
      const changedWorker = await request(workerPath, {
        method: 'PATCH',
        token: supervisorToken,
        body: { notes: 'Synthetic fixture' },
      });
      assert.equal(changedWorker.status, 200);
      assert.equal((await changedWorker.json()).notes, 'Synthetic fixture');
      const workerQuery = 'workers?q=' + encodeURIComponent(workerName);
      const results = await (
        await request(workerQuery, { token: supervisorToken })
      ).json();
      assert.equal(results.totalCount, 1);
      assert.equal(results.items[0].id, id);
      assert.equal('notes' in results.items[0], false);
      assert.equal(
        (
          await request(workerPath, {
            method: 'PATCH',
            token: supervisorToken,
            body: { active: false },
          })
        ).status,
        200,
      );
      assert.equal(
        (await (await request(workerQuery, { token: supervisorToken })).json())
          .totalCount,
        0,
      );
      assert.equal(
        (
          await (
            await request(workerQuery + '&status=inactive', {
              token: supervisorToken,
            })
          ).json()
        ).items[0].id,
        id,
      );
      assert.equal(
        (await request(workerPath, { token: supervisorToken })).status,
        200,
      );

      const productData = { name: productName, category: 'FRUIT' };
      assert.equal(
        (
          await request('products', {
            method: 'POST',
            token: supervisorToken,
            body: productData,
          })
        ).status,
        403,
      );
      const product = await request('products', {
        method: 'POST',
        token: adminToken,
        body: productData,
      });
      assert.equal(product.status, 201);
      const created = await product.json();
      assert.equal(created.unitCode, 'KG');
      assert.equal(created.suggestedPricePerKg, null);
      assert.equal(
        (
          await request('products', {
            method: 'POST',
            token: adminToken,
            body: productData,
          })
        ).status,
        409,
      );
      const productPath = 'products/' + created.id;
      const updated = await request(productPath, {
        method: 'PATCH',
        token: adminToken,
        body: { category: 'VEGETABLE', active: false },
      });
      assert.equal(updated.status, 200);
      assert.equal((await updated.json()).category, 'VEGETABLE');
      const products = await request(
        'products?status=inactive&q=' + encodeURIComponent(productName),
        { token: supervisorToken },
      );
      assert.equal(products.status, 200);
      assert.equal((await products.json()).items[0].id, created.id);
    },
  );

  await context.test(
    'production rounding, replays, corrections and audit trail',
    async () => {
      const worker = await db.worker.findFirstOrThrow({
        where: { firstNames: workerName },
      });
      const product = await db.product.findUniqueOrThrow({
        where: { name: productName },
      });
      await db.worker.update({
        where: { id: worker.id },
        data: { active: true },
      });
      await db.product.update({
        where: { id: product.id },
        data: { active: true },
      });
      const body = {
        workerId: String(worker.id),
        productId: String(product.id),
        productionDate: new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'America/Santiago',
        }).format(new Date()),
        quantity: '0.005',
        appliedRate: '100',
      };
      const token = operator.accessToken;
      const pricePath = 'products/' + product.id;
      const configurePrice = (
        suggestedPricePerKg,
        accessToken = admin.accessToken,
      ) =>
        request(pricePath, {
          method: 'PATCH',
          token: accessToken,
          body: { suggestedPricePerKg },
        });
      assert.equal((await configurePrice('150.50', token)).status, 403);
      assert.equal((await configurePrice('0')).status, 400);
      assert.equal((await configurePrice('150.501')).status, 400);
      const configured = await configurePrice('150.50');
      assert.equal(configured.status, 200);
      assert.equal((await configured.json()).suggestedPricePerKg, '150.50');
      const productQuery = 'products?q=' + encodeURIComponent(productName);
      const productFromList = async () => {
        const response = await request(productQuery, { token });
        assert.equal(response.status, 200);
        return (await response.json()).items[0];
      };
      assert.equal((await productFromList()).suggestedPricePerKg, '150.50');
      const key = randomUUID();
      const createDelivery = (body, key) =>
        request('production-records', { method: 'POST', token, body, key });
      assert.equal(
        (
          await createDelivery(
            { ...body, productionDate: '2000-01-01' },
            randomUUID(),
          )
        ).status,
        403,
      );
      assert.equal(
        (await createDelivery({ ...body, quantity: '0.0051' }, randomUUID()))
          .status,
        400,
      );
      const firstWrite = await createDelivery(body, key);
      assert.equal(firstWrite.status, 201);
      // Discard the first HTTP body to model a lost confirmation.
      await firstWrite.body.cancel();
      const responses = await Promise.all([
        createDelivery({ ...body, appliedRate: '100.00' }, key),
        createDelivery(body, key),
      ]);
      assert.deepEqual(
        responses.map((response) => response.status),
        [201, 201],
      );
      const [first, replay] = await Promise.all(
        responses.map((response) => response.json()),
      );
      assert.deepEqual(first, replay);
      assert.equal(first.generatedAmount, '1');
      assert.equal(first.appliedRate, '100.00');
      assert.equal((await configurePrice('180')).status, 200);
      assert.equal((await productFromList()).suggestedPricePerKg, '180.00');
      assert.equal(
        (await createDelivery({ ...body, appliedRate: '200' }, key)).status,
        409,
      );
      const independent = await createDelivery(body, randomUUID());
      assert.equal(independent.status, 201);
      assert.notEqual((await independent.json()).id, first.id);
      const changedPrice = await createDelivery(
        { ...body, appliedRate: '200' },
        randomUUID(),
      );
      assert.equal(changedPrice.status, 201);
      const latest = await changedPrice.json();
      assert.equal(latest.appliedRate, '200.00');
      const currentPrice = async () =>
        (await productFromList()).latestPricePerKg;
      assert.equal(await currentPrice(), '200.00');
      assert.equal(
        (
          await request('production-records/' + latest.id + '/void', {
            method: 'POST',
            token: admin.accessToken,
            body: { version: 1, reason: 'Synthetic duplicate' },
          })
        ).status,
        200,
      );
      assert.equal(await currentPrice(), '100.00');
      const path = 'production-records/' + first.id;
      const correction = {
        method: 'PATCH',
        token: admin.accessToken,
        body: { version: 1, quantity: '125.500' },
      };
      assert.equal((await request(path, { ...correction, token })).status, 403);
      const corrected = await Promise.all([
        request(path, correction),
        request(path, correction),
      ]);
      assert.deepEqual(
        corrected.map((response) => response.status).sort(),
        [200, 409],
      );
      const result = await corrected.find((response) => response.ok).json();
      assert.equal(result.appliedRate, '100.00');
      assert.equal(result.generatedAmount, '12550');
      assert.equal(result.version, 2);
      assert.deepEqual(await (await createDelivery(body, key)).json(), first);
      const voided = await request(path + '/void', {
        method: 'POST',
        token: admin.accessToken,
        body: { version: 2, reason: 'Synthetic correction' },
      });
      assert.equal(voided.status, 200);
      assert.equal(
        (
          await request(path, {
            ...correction,
            body: { ...correction.body, version: 3 },
          })
        ).status,
        409,
      );
      const list = await request(
        'production-records?status=inactive&workerId=' + body.workerId,
        { token },
      );
      assert.equal(list.status, 200);
      assert.ok(
        (await list.json()).items.some((record) => record.id === first.id),
      );
      const audit = await db.auditEvent.findMany({
        where: { entityType: 'production_record', entityId: BigInt(first.id) },
        orderBy: { id: 'asc' },
      });
      assert.deepEqual(
        audit.map((event) => event.action),
        ['production.created', 'production.updated', 'production.voided'],
      );
      assert.equal(audit[1].before.appliedRate, '100.00');
      assert.equal(audit[2].after.reason, 'Synthetic correction');
    },
  );

  await context.test(
    'worker balance, payment race, replay and historical deliveries',
    async () => {
      const worker = await db.worker.findFirstOrThrow({
        where: { firstNames: workerName },
      });
      const product = await db.product.findUniqueOrThrow({
        where: { name: productName },
      });
      const token = admin.accessToken;
      const workerPath = 'workers/' + worker.id;
      const paidOn = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'America/Santiago',
      }).format(new Date());
      assert.equal(
        (
          await request(workerPath + '/balance', {
            token: operator.accessToken,
          })
        ).status,
        403,
      );
      const balance = async () => {
        const response = await request(workerPath + '/balance', { token });
        assert.equal(response.status, 200);
        return response.json();
      };
      const before = await balance();
      assert.equal(before.items.length, 1);
      const extra = await request('production-records', {
        method: 'POST',
        token: operator.accessToken,
        key: randomUUID(),
        body: {
          workerId: String(worker.id),
          productId: String(product.id),
          productionDate: paidOn,
          quantity: '1.250',
          appliedRate: '350.50',
        },
      });
      assert.equal(extra.status, 201);
      const confirm = (revision, key, method = 'CASH') =>
        request(workerPath + '/payments', {
          method: 'POST',
          token,
          key,
          body: { revision, paidOn, method },
        });
      assert.equal((await confirm(before.revision, randomUUID())).status, 409);
      const reviewed = await balance();
      assert.equal(reviewed.items.length, 2);
      assert.equal(reviewed.total, '439');
      const keys = [randomUUID(), randomUUID()];
      const competing = await Promise.all(
        keys.map((key) => confirm(reviewed.revision, key)),
      );
      assert.deepEqual(
        competing.map((response) => response.status).sort(),
        [201, 409],
      );
      const winner = competing.findIndex((response) => response.ok);
      await competing[winner].body.cancel();
      const replay = await confirm(reviewed.revision, keys[winner]);
      assert.equal(replay.status, 201);
      const payment = await replay.json();
      assert.equal(payment.amountPaid, '439');
      assert.equal(
        (await confirm(reviewed.revision, keys[winner], 'TRANSFER')).status,
        409,
      );
      assert.equal((await balance()).total, '0');
      const history = await (
        await request(workerPath + '/payments', { token })
      ).json();
      assert.equal(history.totalCount, 1);
      assert.equal(history.items[0].id, payment.id);
      const detail = await (
        await request('payments/' + payment.id, { token })
      ).json();
      assert.deepEqual(detail.items, reviewed.items);
      const productionId = detail.items[0].productionId;
      assert.equal(
        (
          await request('production-records/' + productionId, {
            method: 'PATCH',
            token,
            body: { version: 1, quantity: '2' },
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await request('production-records/' + productionId + '/void', {
            method: 'POST',
            token,
            body: { version: 1, reason: 'Synthetic attempt' },
          })
        ).status,
        409,
      );
      assert.equal(
        await db.auditEvent.count({
          where: {
            action: 'payment.confirmed',
            entityType: 'payment',
            entityId: BigInt(payment.id),
          },
        }),
        1,
      );
    },
  );

  const rotation = await request('auth/refresh', {
    method: 'POST',
    cookie: operator.cookie,
  });
  assert.equal(rotation.status, 200);
  const rotated = await rotation.json();
  assert.notEqual(cookieFrom(rotation), operator.cookie);
  assert.equal(
    (await request('auth/refresh', { method: 'POST', cookie: operator.cookie }))
      .status,
    401,
  );
  assert.equal(
    (await request('auth/me', { token: rotated.accessToken })).status,
    401,
  );

  const second = await login(operatorEmail, operatorPassword);
  const changed = await request('auth/change-password', {
    method: 'POST',
    token: second.accessToken,
    body: { currentPassword: operatorPassword, newPassword: replacement },
  });
  assert.equal(changed.status, 204);
  assert.equal(
    (await request('auth/me', { token: second.accessToken })).status,
    401,
  );
  assert.equal(
    (await request('auth/refresh', { method: 'POST', cookie: second.cookie }))
      .status,
    401,
  );
  const third = await login(operatorEmail, replacement);
  assert.equal(
    (
      await request('users/' + operatorId, {
        method: 'PATCH',
        token: admin.accessToken,
        body: { active: false },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request('auth/me', { token: third.accessToken })).status,
    401,
  );

  assert.equal(
    (await request('auth/logout', { method: 'POST', cookie: admin.cookie }))
      .status,
    204,
  );
  assert.equal(
    (await request('auth/me', { token: admin.accessToken })).status,
    401,
  );
});
