// Integration checks for the disposable seeder. Run only against the CI MongoDB
// service or the container owned by run-cypress-local.cjs.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { MongoClient } = require('mongodb');
const sharp = require('sharp');
const fixtureDatabase = require('./fixture-database.cjs');

if (process.env.PORTFOLIO_CI_FIXTURE !== '1') throw new Error('Fixture integration checks require PORTFOLIO_CI_FIXTURE=1');
const uri = process.env.DB_CONN_STRING || '';
const port = process.env.PORTFOLIO_CI_MONGO_PORT || '27017';
fixtureDatabase(uri, process.env.PORTFOLIO_DB_NAME || '', port, process.env.GITHUB_ACTIONS === 'true');
if (process.env.GITHUB_ACTIONS !== 'true' && process.env.PORTFOLIO_LOCAL_FIXTURE !== '1') throw new Error('Local fixture integration checks require PORTFOLIO_LOCAL_FIXTURE=1');
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
const names = [];
const testName = suffix => `PortfolioFixture_${randomUUID().replaceAll('-', '').slice(0, 16)}_${suffix}`;
const testUri = name => { const parsed = new URL(uri); parsed.pathname = `/${name}`; return parsed.href; };
function seed(name, uriName = name) {
  return spawnSync(process.execPath, ['scripts/seed-ci-portfolio.cjs'], {
    cwd: require('node:path').resolve(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, PORTFOLIO_DB_NAME: name, DB_CONN_STRING: testUri(uriName) },
  });
}
function rejected(result, message) {
  assert.notEqual(result.status, 0, 'Seeder unexpectedly accepted an unsafe target');
  assert.match(result.stderr, message);
}

(async () => {
  try {
    await client.connect();
    const hello = await client.db('admin').command({ hello: 1 });
    assert.ok(!hello.setName && hello.msg !== 'isdbgrid', 'Fixture checks require standalone MongoDB');

    const unrelated = testName('unrelated');
    names.push(unrelated);
    await client.db(unrelated).collection('unrelated').insertOne({ keep: true });
    rejected(seed(unrelated), /non-empty fixture database/);
    assert.equal(await client.db(unrelated).collection('unrelated').countDocuments({ keep: true }), 1);
    assert.equal(await client.db(unrelated).collection('project').countDocuments(), 0);

    const partial = testName('partial');
    names.push(partial);
    await client.db(partial).collection('project').insertOne({ keep: true });
    rejected(seed(partial), /non-empty fixture database/);
    assert.equal(await client.db(partial).collection('project').countDocuments(), 1);

    const repeated = testName('repeat');
    names.push(repeated);
    const mismatch = testName('mismatch');
    rejected(seed(repeated, mismatch), /database name must match/);
    assert.equal((await client.db(repeated).listCollections({}, { nameOnly: true }).toArray()).length, 0);
    assert.equal(seed(repeated).status, 0, 'First seed must succeed');
    const stored = await client.db(repeated).collection('pdfData').findOne({});
    assert.ok(stored?.data && stored?.preview, 'Synthetic PDF and preview must be seeded');
    assert.ok(stored.size > 1000, 'Synthetic PDF must meet the deployment smoke fixture size check');
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = getDocument({ data: new Uint8Array(stored.data.buffer), useSystemFonts: true });
    const document = await loadingTask.promise;
    assert.equal(document.numPages, 1);
    const page = await document.getPage(1);
    const text = await page.getTextContent();
    assert.match(text.items.map(item => item.str ?? '').join(' '), /Synthetic browser test resume/);
    await loadingTask.destroy();
    assert.equal((await sharp(stored.preview.buffer).metadata()).format, 'webp');
    rejected(seed(repeated), /non-empty fixture database/);
    assert.equal(await client.db(repeated).collection('project').countDocuments(), 3);
    console.log('Fixture rejects mismatched, unrelated, partial, and repeated seeds without changing existing records');
  } finally {
    for (const name of names) await client.db(name).dropDatabase();
    await client.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
