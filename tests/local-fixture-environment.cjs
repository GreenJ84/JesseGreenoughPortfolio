const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const localFixtureEnvironment = require('../scripts/local-fixture-environment.cjs');

test('fixture children cannot inherit exported or Next-loaded local credentials', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'portfolio-env-'));
  try {
    writeFileSync(path.join(root, '.env'), 'PORTFOLIO_SOURCE_URI=source-from-file\nCLOUDINARY_API_KEY=key-from-file\n');
    writeFileSync(path.join(root, '.env.local'), 'CLOUDINARY_API_SECRET=secret-from-file\nUSER_PASS=mail-from-file\nNEXT_PUBLIC_CANARY=public-from-file\n');
    writeFileSync(path.join(root, '.env.production.local'), 'CRON_SECRET=cron-from-file\n');
    const fixture = { DB_CONN_STRING: 'mongodb://127.0.0.1:27019/PortfolioFixture_testcase', JWT_SECRET: 'fixture-secret' };
    const env = localFixtureEnvironment(root, fixture, {
      PATH: process.env.PATH, HOME: process.env.HOME,
      PORTFOLIO_SOURCE_URI: 'source-from-shell', CLOUDINARY_API_KEY: 'key-from-shell',
      EXTRA_PRODUCTION_CREDENTIAL: 'other-from-shell', NODE_OPTIONS: '--require unsafe-module',
    });
    assert.equal(env.EXTRA_PRODUCTION_CREDENTIAL, undefined);
    assert.equal(env.NODE_OPTIONS, undefined);
    assert.equal(env.DB_CONN_STRING, fixture.DB_CONN_STRING);
    assert.equal(env.NODE_ENV, 'production');

    // Use Next's own loader to verify that even its .env.local and production
    // files cannot refill the blank keys during a real build.
    const code = `const {loadEnvConfig}=require(${JSON.stringify(require.resolve('@next/env'))});loadEnvConfig(process.argv[1]);process.stdout.write(JSON.stringify({source:process.env.PORTFOLIO_SOURCE_URI,key:process.env.CLOUDINARY_API_KEY,secret:process.env.CLOUDINARY_API_SECRET,mail:process.env.USER_PASS,cron:process.env.CRON_SECRET,public:process.env.NEXT_PUBLIC_CANARY,db:process.env.DB_CONN_STRING}))`;
    const child = spawnSync(process.execPath, ['-e', code, root], { env, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(JSON.parse(child.stdout), { source: '', key: '', secret: '', mail: '', cron: '', public: '', db: fixture.DB_CONN_STRING });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
