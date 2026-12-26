const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { MongoClient, Binary } = require('mongodb');
const { loadSource, sourcePath } = require('./security-harness.cjs');

test('attaching a PDF and deleting it cannot race into a broken reference', { skip: !process.env.DB_CONN_STRING }, async () => {
  const client = new MongoClient(process.env.DB_CONN_STRING, { serverSelectionTimeoutMS: 5000 });
  const databaseName = `PersonalPortfolioDev_20261130_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const db = client.db(databaseName);
  const id = randomUUID();
  try {
    await client.connect();
    await db.collection('pdfData').insertOne({ _id: id, filename: 'test.pdf', mimeType: 'application/pdf', size: 8, sha256: 'test', data: new Binary(Buffer.from('%PDF-1.4')), createdAt: new Date() });
    const pdf = loadSource({ [sourcePath('src/app/_utils/Database.ts')]: { DB: db, DB_INFO: { collections: { PDF: 'pdfData', RES: 'resume', CERT: 'certification', PROJ: 'project' } } } })('src/app/_lib/pdfDocuments.ts');
    let release;
    let locked;
    const ready = new Promise(resolve => { locked = resolve; });
    const hold = new Promise(resolve => { release = resolve; });
    const attach = pdf.withPdfReference(id, async () => {
      locked();
      await hold;
      await db.collection('resume').insertOne({ document: id });
    });
    await ready;
    const deletion = pdf.deletePdf(id);
    release();
    await attach;
    await assert.rejects(deletion, /linked to a resource/);
    assert.ok(await db.collection('pdfData').findOne({ _id: id }));
    await db.collection('resume').deleteMany({ document: id });
    assert.equal((await pdf.deletePdf(id)).deletedCount, 1);
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
