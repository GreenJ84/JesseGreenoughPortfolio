// Own the test database and app process so Cypress cannot attach to a developer server.
const { spawn, execFileSync } = require('node:child_process');
const { createServer } = require('node:net');
const { randomUUID } = require('node:crypto');
const { mkdirSync, readFileSync, existsSync, createWriteStream } = require('node:fs');
const path = require('node:path');
const localFixtureEnvironment = require('./local-fixture-environment.cjs');

if (process.env.GITHUB_ACTIONS === 'true') throw new Error('Use the dedicated Cypress workflow job in CI');
const root = path.resolve(__dirname, '..');
const name = `portfolio-cypress-${randomUUID().slice(0, 8)}`;
let app;
let activeChild;
let containerStarted = false;
let interrupted = false;
const logFile = path.join(root, 'test-results/cypress/local-server.log');
const docker = args => execFileSync('docker', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function cleanup() {
  app?.kill('SIGTERM');
  if (containerStarted) {
    containerStarted = false;
    try { docker(['rm', '-f', name]); }
    catch (error) { console.error('Could not remove disposable MongoDB container:', error); }
  }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  interrupted = true;
  activeChild?.kill(signal);
  cleanup();
  process.exitCode = signal === 'SIGINT' ? 130 : 143;
});

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
    activeChild = child;
    child.once('error', reject);
    child.once('exit', code => {
      activeChild = undefined;
      code === 0 && !interrupted ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited ${code}`));
    });
  });
}

async function main() {
  try {
    docker(['run', '-d', '--rm', '--name', name, '-p', '127.0.0.1::27017', 'mongo:8.0']);
    containerStarted = true;
    const mongoPort = Number(docker(['port', name, '27017/tcp']).match(/127\.0\.0\.1:(\d+)/)?.[1]);
    if (!Number.isInteger(mongoPort) || mongoPort === 27017) throw new Error('Docker did not assign a disposable MongoDB port');
    const appPort = await freePort();
    const dbName = `PortfolioFixture_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const env = localFixtureEnvironment(root, {
      PORTFOLIO_CI_FIXTURE: '1', PORTFOLIO_LOCAL_FIXTURE: '1',
      PORTFOLIO_CI_MONGO_PORT: String(mongoPort),
      DB_CONN_STRING: `mongodb://127.0.0.1:${mongoPort}/${dbName}?serverSelectionTimeoutMS=2000`,
      PORTFOLIO_DB_NAME: dbName,
      CYPRESS_BASE_URL: `http://127.0.0.1:${appPort}`,
      JWT_SECRET: 'ci-only-fixture-key-at-least-thirty-two-bytes-long',
      ADMIN_USERNAME: 'ci-admin', ADMIN_PASSWORD: 'ci-only-fixture-password',
      NEXT_TELEMETRY_DISABLED: '1', PORT: String(appPort), HOSTNAME: '127.0.0.1',
    });
    const full = process.argv.includes('--full');
    const ownerBase = `http://localhost:${appPort}`;
    for (let attempt = 0; attempt < 30; attempt++) {
      if (interrupted) throw new Error('Interrupted');
      try { if (docker(['exec', name, 'mongosh', '--quiet', '--eval', 'db.adminCommand({ping:1}).ok']) === '1') break; }
      catch { /* MongoDB is still starting. */ }
      if (attempt === 29) throw new Error('Disposable MongoDB did not become ready');
      await delay(500);
    }
    if (full) {
      await run('npm', ['run', 'typecheck'], env);
      await run('npm', ['run', 'lint'], env);
      await run('npm', ['test'], env);
    }
    await run('npm', ['run', 'build'], env);
    await run('node', ['scripts/check-fixture-seeding.cjs'], env);
    await run('node', ['scripts/seed-ci-portfolio.cjs'], env);
    mkdirSync(path.dirname(logFile), { recursive: true });
    const log = createWriteStream(logFile);
    // Production-mode Next permits HTTP passkeys only for the CI fixture.
    // This process is still bound to the container and random local app port.
    const serverEnv = full ? { ...env, GITHUB_ACTIONS: 'true', ADMIN_PASSKEY_ORIGIN: ownerBase, ADMIN_PASSKEY_RP_ID: 'localhost' } : env;
    app = spawn('node', ['scripts/start-standalone.cjs'], { cwd: root, env: serverEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    app.stdout.pipe(log);
    app.stderr.pipe(log);
    for (let attempt = 0; attempt < 60; attempt++) {
      if (interrupted) throw new Error('Interrupted');
      if (app.exitCode !== null) throw new Error('The fixture app exited before it became ready');
      try { if ((await fetch(`${env.CYPRESS_BASE_URL}/api/health`)).ok) break; }
      catch { /* The app is still starting. */ }
      if (attempt === 59) throw new Error('The fixture app did not become ready');
      await delay(500);
    }
    await run('node', ['scripts/smoke-deployment.cjs'], { ...env, SMOKE_BASE_URL: env.CYPRESS_BASE_URL });
    if (full) {
      for (const script of ['scripts/check-seo.cjs', 'scripts/check-accessibility.cjs', 'scripts/check-portfolio-browser.cjs']) {
        await run('node', [script], { ...env, SMOKE_BASE_URL: env.CYPRESS_BASE_URL });
      }
    }
    if (!process.argv.includes('--owner-only')) await run('npm', ['run', 'cypress'], env);
    if (full || process.argv.includes('--owner') || process.argv.includes('--owner-only')) {
      await run('node', ['scripts/check-admin-browser.cjs'], { ...env, SMOKE_BASE_URL: ownerBase });
    }
    if (full) {
      await run('node', ['scripts/check-passkey-browser.cjs'], { ...env, GITHUB_ACTIONS: 'true', SMOKE_BASE_URL: ownerBase, ADMIN_PASSKEY_ORIGIN: ownerBase, ADMIN_PASSKEY_RP_ID: 'localhost' });
      await run('npm', ['run', 'perf:browser'], { ...env, PERF_BASE_URL: env.CYPRESS_BASE_URL, PERF_RUNS: '3', PERF_ROUTES: '/,/skills,/projects', PERF_OUTPUT: 'test-results/performance.json' });
      await run('node', ['scripts/compare-performance.cjs'], env);
      await run('node', ['scripts/measure-db-queries.cjs'], env);
    }
  } catch (error) {
    if (app && existsSync(logFile)) console.error(readFileSync(logFile, 'utf8').slice(-4000));
    throw error;
  } finally {
    cleanup();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
