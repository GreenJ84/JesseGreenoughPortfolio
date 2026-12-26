const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource, sourcePath } = require('./security-harness.cjs');

test('operational alerts aggregate by hour without sending when no alert address is configured', async () => {
  const records = new Map();
  const collection = {
    findOneAndUpdate: async (filter, update) => {
      const previous = records.get(filter._id);
      const next = { ...(previous || update.$setOnInsert), ...update.$set, count: (previous?.count || 0) + update.$inc.count };
      records.set(filter._id, next);
      return next;
    },
  };
  const alerts = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } })('src/app/_observability/alerts.ts');
  await alerts.recordAlert('login-failures', 2);
  await alerts.recordAlert('login-failures', 2);
  assert.equal(records.size, 1);
  assert.equal([...records.values()][0].count, 2);
});

test('visitor metrics aggregate views and daily unique visits without storing raw tokens', async () => {
  const calls = [];
  const dedupIds = new Set();
  const collection = { createIndex: async () => 'expiry', updateOne: async (...args) => {
    calls.push(args);
    if (!/^[a-f0-9]{64}$/.test(args[0]._id)) return { upsertedCount: 0 };
    const added = !dedupIds.has(args[0]._id); dedupIds.add(args[0]._id);
    return { upsertedCount: added ? 1 : 0 };
  } };
  const metrics = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } })('src/app/_observability/metrics.ts');
  await metrics.recordVisit('/skills', 'random-token');
  await metrics.recordVisit('/skills', 'random-token');
  assert.match(calls[0][0]._id, /^\d{4}-\d{2}-\d{2}:\/skills$/);
  assert.deepEqual(Object.keys(calls[0][1]).sort(), ['$inc', '$setOnInsert']);
  assert.equal(calls[0][1].$inc.views, 1);
  assert.equal(calls.filter(call => call[1].$inc?.uniqueVisitors).length, 2);
  assert.equal(calls.filter(call => call[1].$inc?.views).length, 2);
  assert.equal(JSON.stringify(calls).includes('random-token'), false);
  assert.equal(JSON.stringify(calls).includes('ip'), false);
});

test('visitor identity ignores forged and expired cookies while preserving a signed daily ID', () => {
  const identity = loadSource({}, { JWT_SECRET: 'a-test-only-secret-with-at-least-thirty-two-bytes' })('src/app/_observability/visitorIdentity.ts');
  const first = identity.visitorForDay(undefined, '2026-11-30');
  assert.equal(first.fresh, true);
  const repeat = identity.visitorForDay(first.cookie, '2026-11-30');
  assert.equal(repeat.id, first.id);
  assert.equal(repeat.fresh, false);
  assert.notEqual(identity.visitorForDay(`${first.cookie.slice(0, -1)}${first.cookie.endsWith('0') ? '1' : '0'}`, '2026-11-30').id, first.id);
  assert.notEqual(identity.visitorForDay(first.cookie, '2026-12-01').id, first.id);
});
