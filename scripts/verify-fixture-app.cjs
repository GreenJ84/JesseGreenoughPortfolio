const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const requireDisposableBrowser = require('./require-disposable-browser.cjs');

// Mutating Playwright checks must establish the app/DB binding before login.
module.exports = async function verifyFixtureApp(base) {
  requireDisposableBrowser(base);
  const { marker, dbName } = JSON.parse(readFileSync('test-results/cypress/fixture.json', 'utf8'));
  assert.equal(dbName, process.env.PORTFOLIO_DB_NAME, 'Fixture marker belongs to another database');
  assert.match(marker, /^[0-9a-f-]{36}$/);
  const response = await fetch(new URL('/api/projects?type=all', base));
  assert.equal(response.status, 200, 'Fixture preflight must read public projects');
  const projects = await response.json();
  assert.ok(Array.isArray(projects) && projects.some(project => project.fixtureMarker === marker), 'Running app does not use the seeded fixture');
};
