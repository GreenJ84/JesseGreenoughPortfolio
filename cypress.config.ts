import { defineConfig } from 'cypress';
import { readFileSync } from 'node:fs';
const fixtureDatabase = require('./scripts/fixture-database.cjs') as (uri: string, name: string, port: string, isCi: boolean) => string;

const baseUrl = process.env.CYPRESS_BASE_URL || 'http://localhost:3000';
const target = new URL(baseUrl);
const uri = process.env.DB_CONN_STRING || '';
const mongoPort = /^mongodb:\/\/(?:localhost|127\.0\.0\.1):(\d{4,5})(?:\/|\?|$)/.exec(uri)?.[1];
const dbName = fixtureDatabase(uri, process.env.PORTFOLIO_DB_NAME || '', process.env.PORTFOLIO_CI_MONGO_PORT || '27017', process.env.GITHUB_ACTIONS === 'true');
const { marker, dbName: seededName } = JSON.parse(readFileSync('test-results/cypress/fixture.json', 'utf8')) as { marker: string; dbName: string };
if (!/^[0-9a-f-]{36}$/.test(marker)) throw new Error('Cypress fixture marker is missing or invalid');
if (seededName !== dbName) throw new Error('Cypress fixture marker belongs to another database');

// These tests exercise owner writes. Never point the runner at a remote site or DB.
if (process.env.PORTFOLIO_CI_FIXTURE !== '1' || target.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(target.hostname) || !mongoPort) {
  throw new Error('Cypress requires a loopback app and disposable MongoDB fixture');
}
if (process.env.GITHUB_ACTIONS !== 'true' && (process.env.PORTFOLIO_LOCAL_FIXTURE !== '1' || mongoPort === '27017')) {
  throw new Error('Local Cypress runs require PORTFOLIO_LOCAL_FIXTURE=1 and a nondefault MongoDB port');
}

export default defineConfig({
  defaultCommandTimeout: 10000,
  pageLoadTimeout: 15000,
  video: process.env.PORTFOLIO_CYPRESS_VIDEO === '1',
  videosFolder: 'test-results/cypress/videos',
  screenshotsFolder: 'test-results/cypress/screenshots',
  e2e: {
    baseUrl,
    specPattern: 'src/cypress/e2e/**/*.cy.ts',
    supportFile: 'src/cypress/support/e2e.ts',
    testIsolation: true,
    setupNodeEvents() {},
  },
});
