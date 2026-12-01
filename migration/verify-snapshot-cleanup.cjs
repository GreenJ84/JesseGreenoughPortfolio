// Manual release gate. Run `npm run data:audit` after documents:verify; inspect
// the report, then `npm run data:snapshot`. A snapshot captures canonical and
// legacy collections under the gitignored dump/ directory as BSON + SHA-256.
// Only after the new deployment is confirmed inactive on legacy collections,
// run `node migration/verify-snapshot-cleanup.cjs --drop-legacy <snapshot-dir>`.
// Drop checks the archive against the live data before removing old collections.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { BSON, MongoClient } = require('mongodb');
require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const uri = process.env.DB_CONN_STRING;
if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) throw Error('Set DB_CONN_STRING to the target database');
const dbName = decodeURIComponent(new URL(uri).pathname.slice(1)) || 'PersonalPortfolio';
if (!/^PersonalPortfolio(?:Dev_[0-9]{8}_[a-f0-9]{8})?$/.test(dbName)) throw Error('Unsupported database name');
const mode = process.argv[2];
if (!['--audit','--snapshot','--drop-legacy'].includes(mode)) throw Error('Use --audit, --snapshot, or --drop-legacy');
const canonical = ['project','certification','education','work','resume','skill','pdfData'];
const legacy = ['projects','certifications','degrees','workExperience','secondaryExperience','resumes'];
const validUrl = value => typeof value === 'string' && (value.startsWith('/') && !value.startsWith('//') || (() => { try { const parsed = new URL(value); return ['https:','http:'].includes(parsed.protocol) && !parsed.username && !parsed.password; } catch { return false; } })());
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function assertRecords(name, rows, documents, allowOldFields = false) {
  for (const row of rows) {
    const label = `${name}:${row._id}`;
    assert.ok(typeof row.title === 'string' && row.title.trim(), `${label}: title`);
    assert.ok(typeof row.brief === 'string', `${label}: brief`);
    if (name === 'project') assert.ok(validUrl(row.image) && validUrl(row.github_url) && (row.deployed_url === '' || validUrl(row.deployed_url)) && Array.isArray(row.key_techs) && Array.isArray(row.categories), `${label}: project media or links`);
    if (name === 'certification') assert.ok((!row.image || validUrl(row.image)) && typeof row.verificationUrl === 'string' && (!row.verificationUrl || validUrl(row.verificationUrl)) && (!row.document || documents.has(row.document)) && Array.isArray(row.techs) && (allowOldFields || !('url' in row)), `${label}: certificate media or links`);
    if (name === 'education') assert.ok((!row.logo || validUrl(row.logo)) && row.start_date instanceof Date && Number.isFinite(row.start_date.getTime()) && (!row.end_date || row.end_date instanceof Date && Number.isFinite(row.end_date.getTime()) && row.end_date >= row.start_date) && Array.isArray(row.details), `${label}: education date/logo`);
    if (name === 'work') assert.ok((!row.logo || validUrl(row.logo)) && /^\d{4}-(0[1-9]|1[0-2])$/.test(row.start_date) && (!row.end_date || /^\d{4}-(0[1-9]|1[0-2])$/.test(row.end_date) && row.end_date >= row.start_date) && Array.isArray(row.details), `${label}: work date/logo`);
    if (name === 'skill') assert.ok(typeof row.iconKey === 'string' && row.iconKey && Number.isInteger(row.rating) && row.rating >= 1 && row.rating <= 5 && typeof row.visible === 'boolean', `${label}: skill icon/rating`);
    if (name === 'resume') assert.ok(documents.has(row.document) && validUrl(row.previewImage) && Array.isArray(row.categories) && (allowOldFields || !('download' in row) && !/^https?:\/\//.test(row.brief)), `${label}: resume PDF/preview`);
    assert.ok(allowOldFields || !('image_url' in row), `${label}: old image field`);
  }
}
async function readAll(db, name) { return db.collection(name).find().sort({ _id: 1 }).toArray(); }
async function run() {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
    const rows = {};
    for (const name of [...canonical,...legacy]) if (names.has(name)) rows[name] = await readAll(db, name);
    for (const name of canonical) assert.ok(rows[name]?.length, `${name}: missing or empty`);
    const documents = new Map(rows.pdfData.map(row => [row._id, row]));
    for (const doc of documents.values()) assert.ok(typeof doc._id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(doc._id) && doc.mimeType === 'application/pdf' && doc.size === doc.data.length() && sha(doc.data.buffer) === doc.sha256 && doc.preview && doc.previewMime === 'image/webp' && doc.preview.buffer.subarray(0,4).toString() === 'RIFF' && doc.preview.buffer.subarray(8,12).toString() === 'WEBP', `Invalid PDF ${doc._id}`);
    const allowOldFields = mode === '--snapshot' && dbName === 'PersonalPortfolio';
    for (const name of canonical.filter(name => name !== 'pdfData')) assertRecords(name, rows[name], documents, allowOldFields);
    const counts = Object.fromEntries(Object.entries(rows).map(([name, value]) => [name, value.length]));
    if (mode === '--audit') { console.log(JSON.stringify({ database: dbName, counts, valid: true }, null, 2)); return; }
    const archive = mode === '--snapshot' ? path.join(__dirname, '..', 'dump', `${dbName}-${new Date().toISOString().replace(/[:.]/g,'-')}`) : path.resolve(process.argv[3] || '');
    if (mode === '--snapshot') {
      fs.mkdirSync(archive, { recursive: true, mode: 0o700 });
      const hashes = {};
      for (const [name, data] of Object.entries(rows)) {
        const bytes = Buffer.concat(data.map(row => BSON.serialize(row)));
        fs.writeFileSync(path.join(archive, `${name}.bson`), bytes, { mode: 0o600 });
        hashes[name] = sha(bytes);
      }
      fs.writeFileSync(path.join(archive, 'manifest.json'), JSON.stringify({ database: dbName, counts, hashes, createdAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
      console.log(JSON.stringify({ archive, counts, verified: true }, null, 2)); return;
    }
    assert.ok(archive.startsWith(path.join(__dirname, '..', 'dump') + path.sep), 'Snapshot must be inside dump/');
    const manifest = JSON.parse(fs.readFileSync(path.join(archive, 'manifest.json'), 'utf8'));
    assert.equal(manifest.database, dbName, 'Snapshot targets another database');
    assert.deepEqual(manifest.counts, counts, 'Database changed since snapshot; take another snapshot');
    for (const [name, hash] of Object.entries(manifest.hashes)) {
      assert.equal(sha(fs.readFileSync(path.join(archive, `${name}.bson`))), hash, `Snapshot damaged: ${name}`);
      assert.equal(sha(Buffer.concat(rows[name].map(row => BSON.serialize(row)))), hash, `Database changed since snapshot: ${name}`);
    }
    const old = legacy.filter(name => names.has(name));
    for (const name of old) await db.collection(name).drop();
    console.log(JSON.stringify({ database: dbName, dropped: old, snapshot: archive }, null, 2));
  } finally { await client.close(); }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
