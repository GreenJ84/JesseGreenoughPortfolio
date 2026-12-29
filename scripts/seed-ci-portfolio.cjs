// Seed canonical resources only in a disposable loopback MongoDB instance.
// Manual resource migration is separate; local runs need an isolated port.
const { MongoClient, ObjectId, Binary } = require('mongodb');
const { mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const sharp = require('sharp');
const fixtureDatabase = require('./fixture-database.cjs');

if (process.env.PORTFOLIO_CI_FIXTURE !== '1') throw new Error('The portfolio fixture requires PORTFOLIO_CI_FIXTURE=1');
const uri = process.env.DB_CONN_STRING || '';
const port = process.env.PORTFOLIO_CI_MONGO_PORT || '27017';
if (process.env.GITHUB_ACTIONS !== 'true' && (process.env.PORTFOLIO_LOCAL_FIXTURE !== '1' || port === '27017')) {
  throw new Error('Local fixture seeding requires PORTFOLIO_LOCAL_FIXTURE=1 and a nondefault MongoDB port');
}
const dbName = fixtureDatabase(uri, process.env.PORTFOLIO_DB_NAME || '', port, process.env.GITHUB_ACTIONS === 'true');
const id = suffix => new ObjectId(`0000000000000000000000${suffix}`);
const markerFile = path.resolve('test-results/cypress/fixture.json');
// A stale marker must never authorize browser writes after a failed seed.
rmSync(markerFile, { force: true });
const marker = randomUUID();
function syntheticPdf() {
  const stream = [
    'BT /F1 18 Tf 72 720 Td',
    ...Array.from({ length: 18 }, (_, index) => `(Synthetic browser test resume line ${index + 1}) Tj 0 -24 Td`),
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startXref = Buffer.byteLength(output);
  output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  return Buffer.from(output);
}
const project = (suffix, title, technology) => ({
  _id: id(suffix), title, brief: `${technology} backend project with accessible interfaces and secure service boundaries.`,
  description: `Implementation details for ${title}: validation, reliability, and deployment decisions.`,
  image: '/projectImages/myPortfolio.png', priority: Number(suffix), date: '2026',
  deployed_url: 'https://example.com', github_url: 'https://github.com/example', categories: ['Backend'], key_techs: [technology],
});
(async () => {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    // Atlas and sharded clusters are never valid fixture targets, even through a local tunnel.
    const hello = await client.db('admin').command({ hello: 1 });
    if (hello.setName || hello.msg === 'isdbgrid') throw new Error('Fixture requires a standalone MongoDB instance');
    const db = client.db(dbName);
    if ((await db.listCollections({}, { nameOnly: true }).toArray()).length) throw new Error('Refusing to seed a non-empty fixture database');
    await db.collection('project').insertMany([
      { ...project('01', 'Rust Service', 'Rust'), fixtureMarker: marker }, project('02', 'TypeScript Platform', 'TypeScript'), project('03', 'Python Automation', 'Python'),
    ]);
    await db.collection('certification').insertOne({ _id: id('04'), title: 'SecurityX', brief: 'CompTIA', image: '/assets/load_icon.svg', description: 'Advanced security', priority: 1, date: '2026', verificationUrl: 'https://example.com', techs: ['Security'] });
    await db.collection('education').insertOne({ _id: id('05'), title: 'M.S. Cybersecurity', brief: 'WGU', logo: '/assets/load_icon.svg', description: 'Cybersecurity and Information Assurance', url: 'https://example.com', start_date: new Date('2025-01-01T00:00:00Z'), end_date: new Date('2025-10-31T00:00:00Z'), details: ['Security'] });
    await db.collection('work').insertOne({ _id: id('06'), title: 'Backend Engineer', brief: 'Example', logo: '/assets/load_icon.svg', primary: true, location: 'Remote', start_date: '2025-01', details: ['Rust services'] });
    const pdf = syntheticPdf();
    const preview = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#dce8de' } }).webp({ quality: 78 }).toBuffer();
    const pdfId = '11111111-1111-4111-8111-111111111111';
    await db.collection('pdfData').insertOne({ _id: pdfId, filename: 'fixture.pdf', mimeType: 'application/pdf', size: pdf.length, sha256: createHash('sha256').update(pdf).digest('hex'), data: new Binary(pdf), preview: new Binary(preview), previewMime: 'image/webp', createdAt: new Date() });
    await db.collection('resume').insertOne({ _id: id('07'), title: 'Backend Resume', brief: 'Backend engineering resume', previewImage: `/api/documents/${pdfId}/preview`, document: pdfId, categories: ['Backend'] });
    await db.collection('skill').insertMany([
      { _id: id('08'), title: 'Rust', name: 'Rust', brief: '', iconKey: 'Rust', category: 'languages', rating: 4, sortOrder: 0, visible: true, normalizedName: 'rust' },
      { _id: id('09'), title: 'TypeScript', name: 'TypeScript', brief: '', iconKey: 'TypeScript', category: 'languages', rating: 5, sortOrder: 1, visible: true, normalizedName: 'typescript' },
    ]);
    mkdirSync(path.dirname(markerFile), { recursive: true });
    writeFileSync(markerFile, JSON.stringify({ marker, dbName }), { mode: 0o600 });
    console.log('Seeded disposable CI portfolio fixture');
  } finally { await client.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
