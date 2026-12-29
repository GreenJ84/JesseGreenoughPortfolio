const assert = require('node:assert/strict');
const { test } = require('node:test');
const requireDisposableBrowser = require('../scripts/require-disposable-browser.cjs');

test('mutating browser checks refuse remote or default local databases', () => {
  const original = { ...process.env };
  try {
    process.env.PORTFOLIO_CI_FIXTURE = '1';
    process.env.PORTFOLIO_LOCAL_FIXTURE = '1';
    delete process.env.GITHUB_ACTIONS;
    process.env.PORTFOLIO_CI_MONGO_PORT = '27019';
    process.env.PORTFOLIO_DB_NAME = 'PortfolioFixture_browserguard';
    process.env.DB_CONN_STRING = 'mongodb://127.0.0.1:27019/PortfolioFixture_browserguard';
    assert.doesNotThrow(() => requireDisposableBrowser('http://localhost:3010'));
    assert.throws(() => requireDisposableBrowser('https://portfolio.example.com'));
    process.env.DB_CONN_STRING = 'mongodb://127.0.0.1:27017/PortfolioFixture_browserguard';
    assert.throws(() => requireDisposableBrowser('http://localhost:3010'));
    process.env.DB_CONN_STRING = 'mongodb+srv://cluster.example.com';
    assert.throws(() => requireDisposableBrowser('http://localhost:3010'));
    process.env.DB_CONN_STRING = 'mongodb://127.0.0.1:27019/PersonalPortfolio';
    assert.throws(() => requireDisposableBrowser('http://localhost:3010'));
    process.env.DB_CONN_STRING = 'mongodb://127.0.0.1:27019/PortfolioFixture_browserguard';
    process.env.PORTFOLIO_DB_NAME = 'PortfolioFixture_othername';
    assert.throws(() => requireDisposableBrowser('http://localhost:3010'));
  } finally {
    for (const key of ['PORTFOLIO_CI_FIXTURE', 'PORTFOLIO_LOCAL_FIXTURE', 'GITHUB_ACTIONS', 'DB_CONN_STRING', 'PORTFOLIO_CI_MONGO_PORT', 'PORTFOLIO_DB_NAME']) {
      if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key];
    }
  }
});
