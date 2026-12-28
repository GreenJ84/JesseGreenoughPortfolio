const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource, sourcePath } = require('./security-harness.cjs');

test('operational status reports missing configuration and stale scheduled checks', async () => {
  let run = null;
  const collection = { findOne: async () => run, updateOne: async (_filter, change) => { run = change.$set; } };
  const operations = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } },
    { USER_EMAIL: 'sender@example.com', USER_PASS: 'password', CONTACT_EMAIL: 'recipient@example.com', CRON_SECRET: 'a'.repeat(16) })('src/app/_observability/operations.ts');
  assert.equal((await operations.operationalChecks()).integrityRecent, false);
  assert.equal((await operations.operationalChecks()).contact, true);
  assert.equal((await operations.operationalChecks()).media, false);
  await operations.recordIntegrityRun(true, 0);
  assert.equal((await operations.operationalChecks()).integrityRecent, true);
  assert.equal((await operations.operationalChecks()).integrityOk, true);
  const invalidMail = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } },
    { USER_EMAIL: 'sender@example.com', USER_PASS: 'password', CONTACT_EMAIL: 'recipient@example.com', SMTP_HOST: 'bad host' })('src/app/_observability/operations.ts');
  assert.equal((await invalidMail.operationalChecks()).contact, false);
});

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

test('failed operational alert email is visible in stored alert state', async () => {
  let stored;
  const collection = {
    findOneAndUpdate: async (filter, update) => { stored = { _id: filter._id, kind: 'document-integrity', count: 1, ...update.$set }; return stored; },
    updateOne: async (_filter, update) => { Object.assign(stored, update.$set); },
  };
  const alerts = loadSource({
    [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } },
    nodemailer: { createTransport: () => ({ sendMail: async () => { throw new Error('SMTP down'); }, close() {} }) },
  }, { ADMIN_ALERT_EMAIL: 'owner@example.com', USER_EMAIL: 'sender@example.com', USER_PASS: 'secret' })('src/app/_observability/alerts.ts');
  await alerts.recordAlert('document-integrity', 1);
  assert.ok(stored.deliveryFailedAt instanceof Date);
});

test('alert transport setup failures are visible in stored alert state', async () => {
  let stored;
  const collection = {
    findOneAndUpdate: async (filter) => { stored = { _id: filter._id, count: 1 }; return stored; },
    updateOne: async (_filter, update) => { Object.assign(stored, update.$set); },
  };
  const alerts = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } },
    { ADMIN_ALERT_EMAIL: 'owner@example.com', USER_EMAIL: 'sender@example.com', USER_PASS: 'secret', SMTP_HOST: 'bad host' })('src/app/_observability/alerts.ts');
  await alerts.recordAlert('document-integrity', 1);
  assert.ok(stored.deliveryFailedAt instanceof Date);
});

test('invalid alert address is recorded as a delivery failure', async () => {
  let stored;
  const collection = {
    findOneAndUpdate: async (filter) => { stored = { _id: filter._id, count: 1 }; return stored; },
    updateOne: async (_filter, update) => { Object.assign(stored, update.$set); },
  };
  const alerts = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: { collection: () => collection } } },
    { ADMIN_ALERT_EMAIL: 'invalid', USER_EMAIL: 'sender@example.com', USER_PASS: 'secret' })('src/app/_observability/alerts.ts');
  await alerts.recordAlert('document-integrity', 1);
  assert.ok(stored.deliveryFailedAt instanceof Date);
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

test('document integrity checks every linked resource and preview', async () => {
  const rows = {
    resume: [{ _id: 'r1', document: 'good', previewImage: '/api/documents/good/preview' }, { _id: 'r2', document: 'missing' }],
    certification: [{ _id: 'c1', document: 'good', verificationUrl: 'https://example.com' }],
    project: [{ _id: 'p1', document: 'missing', github_url: 'javascript:invalid' }],
    pdfData: [{ _id: 'good', hasPreview: false }],
  };
  const integrity = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB_INFO: { collections: { RES: 'resume', CERT: 'certification', PROJ: 'project', PDF: 'pdfData' } }, DB: { collection: name => ({ find: () => ({ toArray: async () => rows[name] }), aggregate: () => ({ toArray: async () => rows[name] }) }) } } })('src/app/_observability/integrity.ts');
  const result = await integrity.checkDocumentIntegrity();
  assert.equal(result.ok, false);
  assert.equal(result.checked.resumes, 2);
  assert.equal(result.issues.length, 4);
  assert.ok(result.issues.some(issue => issue.includes('r2')));
  assert.ok(result.issues.some(issue => issue.includes('p1')));
  assert.ok(result.issues.some(issue => issue.includes('preview')));
  assert.ok(result.issues.some(issue => issue.includes('GitHub URL')));
});

test('document integrity accepts existing safe internal project links', async () => {
  const rows = { resume: [], certification: [], project: [{ _id: 'p1', github_url: '/projects' }], pdfData: [] };
  const integrity = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB_INFO: { collections: { RES: 'resume', CERT: 'certification', PROJ: 'project', PDF: 'pdfData' } }, DB: { collection: name => ({ find: () => ({ toArray: async () => rows[name] }), aggregate: () => ({ toArray: async () => rows[name] }) }) } } })('src/app/_observability/integrity.ts');
  assert.equal((await integrity.checkDocumentIntegrity()).ok, true);
});
