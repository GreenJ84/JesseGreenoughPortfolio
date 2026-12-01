// Canonical resource/document migration. Run with DB_CONN_STRING pointing to the
// target database: npm run documents:plan, documents:apply, documents:verify.
// A plan checks every source file before writes. Apply is idempotent; neither
// this script nor the app deletes any legacy collection or local fixture.
// Production apply keeps old fields for the currently deployed app. After a
// healthy release, --finalize removes those fields. It does not drop collections.
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const { MongoClient, Binary } = require('mongodb');
const sharp = require('sharp');
require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const mode = process.argv[2];
if (!['--plan', '--apply', '--verify', '--finalize'].includes(mode)) throw Error('Use --plan, --apply, --verify, or --finalize');
const uri = process.env.DB_CONN_STRING;
if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) throw Error('DB_CONN_STRING must name the target MongoDB database');
const name = decodeURIComponent(new URL(uri).pathname.slice(1)) || 'PersonalPortfolio';
if (!/^PersonalPortfolio(?:Dev_[0-9]{8}_[a-f0-9]{8})?$/.test(name)) throw Error('Unsupported database name');
const preserveOld = name === 'PersonalPortfolio' && mode === '--apply';
const assets = path.join(__dirname, 'assets');
const readPdf = file => {
  const bytes = readFileSync(file);
  assert.ok(bytes.length <= 3 * 1024 * 1024 && bytes.subarray(0, 8).toString().startsWith('%PDF-') && bytes.subarray(-2048).toString().includes('%%EOF'), `Invalid PDF: ${path.basename(file)}`);
  return bytes;
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const basename = url => decodeURIComponent(new URL(url).pathname.split('/').pop());
function previewForResume(row) {
  const file = path.join(assets, 'resumes', basename(row.image_url));
  assert.ok(existsSync(file), `Missing preview for ${row._id}`);
  return file;
}
async function renderPreview(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { createCanvas } = require('@napi-rs/canvas');
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), disableFontFace: true });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const initial = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 900 / initial.height });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    return await sharp(canvas.toBuffer('image/png')).webp({ quality: 78 }).toBuffer();
  } finally { await task.destroy(); }
}
async function run() {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(name);
    const docs = db.collection('pdfData');
    if (mode === '--apply') await docs.createIndex({ sha256: 1 }, { unique: true });
    const [resumes, certifications, projects, education, work, skills] = await Promise.all(['resume','certification','project','education','work','skill'].map(n => db.collection(n).find().toArray()));
    for (const [n, rows] of Object.entries({ resumes, certifications, projects, education, work, skills })) assert.ok(rows.length, `Missing ${n} records`);
    const files = new Map();
    for (const row of resumes) {
      if (row.document) continue;
      const filename = basename(row.download);
      const filepath = path.join(assets, 'resumes', filename);
      assert.ok(existsSync(filepath), `Missing resume PDF ${filename}`);
      files.set(filename, readPdf(filepath));
      previewForResume(row);
    }
    for (const row of certifications) {
      if (row.document || !/\.pdf(?:[?#]|$)/i.test(row.url || '')) continue;
      const filename = basename(row.url);
      const filepath = path.join(assets, 'certifications', filename);
      assert.ok(existsSync(filepath), `Missing certificate PDF ${filename}`);
      files.set(filename, readPdf(filepath));
    }
    // Store every bundled PDF, including certificates not linked by a record.
    for (const filename of require('node:fs').readdirSync(path.join(assets, 'resumes')).filter(n => n.endsWith('.pdf'))) files.set(filename, readPdf(path.join(assets, 'resumes', filename)));
    for (const filename of require('node:fs').readdirSync(path.join(assets, 'certifications')).filter(n => n.endsWith('.pdf'))) files.set(filename, readPdf(path.join(assets, 'certifications', filename)));
    const existing = await docs.find({}, { projection: { _id: 1, sha256: 1, previewMime: 1 } }).toArray();
    const ids = new Map(existing.map(row => [row.sha256, row._id]));
    const previews = new Set(existing.filter(row => row.previewMime).map(row => row.sha256));
    const expected = [...files.values()].map(sha);
    const output = { database: name, mode, collections: { resume: resumes.length, certification: certifications.length, project: projects.length, education: education.length, work: work.length, skill: skills.length }, pdfFiles: files.size, documentLinks: { resumes: resumes.filter(r => r.document).length, certifications: certifications.filter(r => r.document).length }, missingPdfs: expected.filter(hash => !ids.has(hash)).length, missingPreviews: expected.filter(hash => !previews.has(hash)).length, oldFields: { resume: resumes.filter(r => r.image_url || r.download).length, certification: certifications.filter(r => r.image_url || r.url !== undefined).length, other: [...projects,...education,...work,...skills].filter(r => r.image_url !== undefined).length } };
    if (mode === '--plan') {
      // Render all first pages before any write, including currently linked
      // files, so a future production apply cannot fail halfway on a bad PDF.
      for (const filename of files.keys()) {
        const file = path.join(assets, filename.startsWith('JesseGreenough.React.Resume_') ? 'resumes' : 'certifications', filename);
        assert.ok((await renderPreview(file)).length > 0, `Unrenderable PDF: ${filename}`);
      }
      console.log(JSON.stringify({ ...output, previewRenderChecks: files.size }, null, 2)); return;
    }
    if (mode === '--verify' || mode === '--finalize') {
      assert.equal(output.missingPdfs, 0, 'PDFs missing from pdfData');
      assert.equal(output.missingPreviews, 0, 'PDF previews missing from pdfData');
      assert.equal(output.documentLinks.resumes, resumes.length, 'Resume PDF link missing');
      assert.ok(output.documentLinks.certifications >= 6, 'Historical certificate PDF links missing');
      if (name !== 'PersonalPortfolio' || mode === '--verify' && process.env.PORTFOLIO_REQUIRE_FINALIZED === '1') assert.deepEqual(output.oldFields, { resume: 0, certification: 0, other: 0 }, 'Legacy fields remain');
      for (const row of resumes) assert.ok(row.document && await docs.findOne({ _id: row.document }), `Resume PDF missing: ${row._id}`);
      for (const row of certifications) if (row.document) assert.ok(await docs.findOne({ _id: row.document }), `Certificate PDF missing: ${row._id}`);
      for (const row of projects) assert.ok(row.image && row.github_url, `Project media/link missing: ${row._id}`);
      for (const row of skills) assert.ok(row.iconKey && row.title, `Skill icon missing: ${row._id}`);
      for (const row of education) assert.ok(row.start_date instanceof Date, `Education date missing: ${row._id}`);
      for (const row of work) assert.ok(/^\d{4}-\d{2}$/.test(row.start_date), `Work date invalid: ${row._id}`);
      if (mode === '--verify') { console.log(JSON.stringify({ ...output, verified: true }, null, 2)); return; }
      for (const n of ['resume','certification','project','education','work','skill']) await db.collection(n).updateMany({}, { $unset: { image_url: '', ...(n === 'resume' ? { download: '' } : {}), ...(n === 'certification' ? { url: '' } : {}) } });
      await db.collection('resume').updateMany({ brief: /^https?:\/\//i }, { $set: { brief: '' } });
      console.log(JSON.stringify({ ...output, finalized: true }, null, 2)); return;
    }
    for (const [filename, bytes] of files) {
      const hash = sha(bytes);
      const file = path.join(assets, filename.startsWith('JesseGreenough.React.Resume_') ? 'resumes' : 'certifications', filename);
      const preview = previews.has(hash) ? undefined : await renderPreview(file);
      if (ids.has(hash)) {
        if (preview) await docs.updateOne({ _id: ids.get(hash) }, { $set: { preview: new Binary(preview), previewMime: 'image/webp' } });
      } else {
        const _id = randomUUID();
        await docs.insertOne({ _id, filename, mimeType: 'application/pdf', size: bytes.length, sha256: hash, data: new Binary(bytes), preview: new Binary(preview), previewMime: 'image/webp', createdAt: new Date() });
        ids.set(hash, _id);
      }
    }
    const bulk = async (name, rows, map) => {
      const operations = rows.map(row => ({ updateOne: { filter: { _id: row._id }, update: map(row) } }));
      if (operations.length) await db.collection(name).bulkWrite(operations, { ordered: true });
    };
    await bulk('resume', resumes, row => {
      if (row.document) return { $set: { previewImage: `/api/documents/${row.document}/preview` }, ...(preserveOld ? {} : { $unset: { image_url: '', download: '' } }) };
      const bytes = files.get(basename(row.download));
      const document = ids.get(sha(bytes));
      return { $set: { ...(preserveOld ? {} : { brief: '' }), document, previewImage: `/api/documents/${document}/preview` }, ...(preserveOld ? {} : { $unset: { image_url: '', download: '' } }) };
    });
    await bulk('certification', certifications, row => {
      const set = { verificationUrl: row.verificationUrl ?? (/\.pdf(?:[?#]|$)/i.test(row.url || '') ? '' : row.url || '') };
      if (row.image_url && !row.image) set.image = row.image_url;
      if (!row.document && /\.pdf(?:[?#]|$)/i.test(row.url || '')) set.document = ids.get(sha(files.get(basename(row.url))));
      return { $set: set, ...(preserveOld ? {} : { $unset: { image_url: '', url: '' } }) };
    });
    for (const [name, field] of [['project','image'],['education','logo'],['work','logo'],['skill','iconKey']]) await bulk(name, { project: projects, education, work, skill: skills }[name], row => row.image_url !== undefined ? { $set: { [field]: row.image_url }, ...(preserveOld ? {} : { $unset: { image_url: '' } }) } : { $set: { [field]: row[field] } });
    console.log(JSON.stringify({ ...output, applied: true }, null, 2));
  } finally { await client.close(); }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
