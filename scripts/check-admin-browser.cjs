// Runs only against CI's disposable MongoDB fixture and verifies owner-only PDF CRUD.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');

if (process.env.PORTFOLIO_CI_FIXTURE !== '1') throw new Error('Admin browser checks require the disposable CI fixture');
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ baseURL: base });
  const page = await context.newPage();
  page.on('dialog', dialog => { void dialog.accept(); });
  const title = `CI Resume ${randomUUID().slice(0, 8)}`;
  const certificateTitle = `CI Certificate ${randomUUID().slice(0, 8)}`;
  let pdfId;
  let replacementId;
  try {
    assert.equal((await context.request.get('/api/admin/documents')).status(), 401);
    await page.goto('/admin/login');
    await page.getByLabel('Username').fill(process.env.ADMIN_USERNAME);
    await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await page.waitForURL('**/admin/dashboard');

    const file = Buffer.concat([readFileSync('migration/assets/resumes/JesseGreenough.React.Resume_03.pdf'), Buffer.from(`\n% CI ${randomUUID()}\n`)]);
    const { default: sharp } = await import('sharp');
    const preview = await sharp(readFileSync('migration/assets/resumes/JesseGreenough.React.Resume_03.png')).resize({ width: 900 }).jpeg({ quality: 70 }).toBuffer();
    const upload = await context.request.post('/api/admin/documents', { headers: { origin: base }, multipart: {
      file: { name: 'ci-admin-check.pdf', mimeType: 'application/pdf', buffer: file },
      preview: { name: 'preview.jpg', mimeType: 'image/jpeg', buffer: preview },
    } });
    assert.equal(upload.status(), 201);
    pdfId = (await upload.json()).id;

    await page.goto('/admin/data/resumes');
    await page.getByRole('button', { name: '+ New resume' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Title*').fill(title);
    await form.getByLabel('Choose an uploaded PDF').selectOption(pdfId);
    await form.getByRole('button', { name: 'Create' }).click();
    await form.waitFor({ state: 'hidden' });
    await page.getByText(title, { exact: true }).waitFor();
    assert.equal((await context.request.delete(`/api/admin/documents/${pdfId}`, { headers: { origin: base } })).status(), 409);

    await page.goto('/admin/data/certifications');
    await page.getByRole('button', { name: '+ New certification' }).click();
    const certification = page.getByRole('dialog');
    await certification.getByLabel('Title*').fill(certificateTitle);
    await certification.getByLabel('Issuer*').fill('CI fixture');
    await certification.getByLabel('Date*').fill('2026-11-30');
    await certification.getByLabel('Description*').fill('PDF reuse check');
    await certification.getByLabel('Choose an uploaded PDF').selectOption(pdfId);
    await certification.getByRole('button', { name: 'Create' }).click();
    await certification.waitFor({ state: 'hidden' });

    const replacement = await context.request.post('/api/admin/documents', { headers: { origin: base }, multipart: {
      file: { name: 'ci-replacement.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([file, Buffer.from(`\n% replacement ${randomUUID()}\n`)]) },
      preview: { name: 'preview.jpg', mimeType: 'image/jpeg', buffer: preview },
    } });
    assert.equal(replacement.status(), 201);
    replacementId = (await replacement.json()).id;
    await page.goto('/admin/data/resumes');
    await page.getByRole('button', { name: `Edit ${title}` }).click();
    const replacementForm = page.getByRole('dialog');
    await replacementForm.getByLabel('Choose an uploaded PDF').selectOption(replacementId);
    await replacementForm.getByRole('button', { name: 'Save', exact: true }).click();
    await replacementForm.waitFor({ state: 'hidden' });

    await page.goto('/admin/data/certifications');
    await page.getByRole('button', { name: `Edit ${certificateTitle}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal((await context.request.delete(`/api/admin/documents/${pdfId}`, { headers: { origin: base } })).status(), 204);
    pdfId = undefined;

    await page.goto('/admin/data/resumes');
    await page.getByRole('button', { name: `Edit ${title}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal((await context.request.delete(`/api/admin/documents/${replacementId}`, { headers: { origin: base } })).status(), 204);
    replacementId = undefined;
  } finally {
    if (pdfId) await context.request.delete(`/api/admin/documents/${pdfId}`, { headers: { origin: base } }).catch(() => {});
    if (replacementId) await context.request.delete(`/api/admin/documents/${replacementId}`, { headers: { origin: base } }).catch(() => {});
    await browser.close();
  }
  console.log('Admin PDF upload, reuse, replacement, protected deletion, and cleanup passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
