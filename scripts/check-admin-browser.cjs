// Runs only against CI's disposable MongoDB fixture and verifies owner-only PDF CRUD.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const requireDisposableBrowser = require('./require-disposable-browser.cjs');
const verifyFixtureApp = require('./verify-fixture-app.cjs');
const { syntheticPdf, syntheticPreview } = require('./synthetic-documents.cjs');

const base = process.env.SMOKE_BASE_URL || 'http://localhost:3000';
requireDisposableBrowser(base);
(async () => {
  await verifyFixtureApp(base);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ baseURL: base });
  const page = await context.newPage();
  page.on('dialog', dialog => { void dialog.accept(); });
  page.on('response', response => {
    if (response.url().includes('/api/admin/documents') && response.request().method() === 'POST' && response.status() !== 201) {
      console.error(`PDF upload returned ${response.status()} (${response.headers()['content-type'] || 'no content type'})`);
    }
  });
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

    const file = syntheticPdf(randomUUID());
    const preview = await syntheticPreview('jpeg');

    // A list refresh started before an upload must not erase the new selection.
    let releaseRefresh;
    let refreshReady;
    const refreshStarted = new Promise(resolve => { refreshReady = resolve; });
    const heldRefresh = new Promise(resolve => { releaseRefresh = resolve; });
    const delayList = async route => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      refreshReady();
      await heldRefresh;
      await route.fulfill({ response });
    };
    await page.goto('/admin/data/resumes');
    await page.route('**/api/admin/documents', delayList);
    await page.getByRole('button', { name: '+ New resume' }).click();
    await refreshStarted;
    const raceForm = page.getByRole('dialog');
    await raceForm.getByLabel('Upload PDF').setInputFiles({ name: 'ci-race.pdf', mimeType: 'application/pdf', buffer: syntheticPdf(randomUUID()) });
    const raceSelect = raceForm.getByLabel('Choose an uploaded PDF');
    try { await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] select')].some(select => select.value && [...select.options].some(option => option.value === select.value)), undefined, { timeout: 15000 }); }
    catch { throw new Error(`PDF picker upload did not select a file: ${(await raceForm.locator('[role="alert"]').allTextContents()).join('; ')}`); }
    const raceId = await raceSelect.inputValue();
    const refreshFinished = page.waitForResponse(response => response.url().endsWith('/api/admin/documents') && response.request().method() === 'GET');
    releaseRefresh();
    await refreshFinished;
    assert.equal(await raceSelect.locator(`option[value="${raceId}"]`).count(), 1);
    await raceForm.getByRole('button', { name: 'Delete unlinked PDF' }).click();
    await raceForm.getByRole('button', { name: 'Cancel' }).click();
    await page.unroute('**/api/admin/documents', delayList);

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
      file: { name: 'ci-replacement.pdf', mimeType: 'application/pdf', buffer: syntheticPdf(randomUUID()) },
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
