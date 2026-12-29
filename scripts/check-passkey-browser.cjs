// Exercise the complete owner passkey ceremony only in the disposable CI database.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const requireDisposableBrowser = require('./require-disposable-browser.cjs');
const verifyFixtureApp = require('./verify-fixture-app.cjs');
const base = process.env.SMOKE_BASE_URL || 'http://localhost:3000';
requireDisposableBrowser(base);
(async () => {
  await verifyFixtureApp(base);
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ baseURL: base });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await page.goto('/admin/login');
    await page.getByLabel('Username').fill(process.env.ADMIN_USERNAME);
    await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await page.waitForURL('**/admin/dashboard');
    await page.goto('/admin/settings');
    await page.getByRole('button', { name: 'Add a passkey' }).click();
    await page.getByRole('status').getByText('Passkey enrolled. Use it for your next sign-in.').waitFor();
    await page.getByRole('button', { name: 'Logout' }).click();
    await page.waitForURL('**/admin/login');
    await page.getByRole('button', { name: 'Sign in with passkey' }).click();
    await page.waitForURL('**/admin/dashboard');
    assert.equal((await context.request.get('/api/admin/documents')).status(), 200);
  } finally { await browser.close(); }
  console.log('Owner passkey registration, logout, and login passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
