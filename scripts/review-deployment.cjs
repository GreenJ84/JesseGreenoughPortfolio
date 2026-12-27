// Read-only release probe. Supply a Vercel preview or production origin;
// this script never signs in, sends contact mail, or changes portfolio data.
const assert = require('node:assert/strict');
const { writeFileSync, mkdirSync } = require('node:fs');

const origin = process.argv[2];
if (!origin) throw new Error('Usage: node scripts/review-deployment.cjs https://deployment.example');
const base = new URL(origin);
if (base.protocol !== 'https:' || base.origin !== origin || base.username || base.password) throw new Error('Provide a bare HTTPS origin');
const checks = [
  ['home', '/', 200], ['about', '/about', 200], ['skills', '/skills', 200],
  ['projects', '/projects', 200], ['education', '/education', 200],
  ['work', '/work', 200], ['resumes', '/resumes', 200],
  ['health', '/api/health', 200], ['projects API', '/api/projects', 200],
  ['resumes API', '/api/resumes', 200], ['owner gate', '/admin/data', 307],
];

(async () => {
  const results = [];
  for (const [name, path, expected] of checks) {
    try {
      const response = await fetch(new URL(path, base), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
      const contentType = response.headers.get('content-type') || '';
      const csp = response.headers.get('content-security-policy') || '';
      const ok = response.status === expected && response.headers.get('x-content-type-options') === 'nosniff'
        && (path.startsWith('/api/') || (csp.includes('nonce-') && !csp.includes('unsafe-inline')))
        && (path.startsWith('/api/') || response.status === 307 || contentType.includes('text/html'));
      results.push({ name, path, status: response.status, ok });
    } catch (error) { results.push({ name, path, ok: false, error: String(error) }); }
  }
  mkdirSync('test-results', { recursive: true });
  const report = { origin, checkedAt: new Date().toISOString(), results };
  writeFileSync('test-results/deployment-review.json', JSON.stringify(report, null, 2) + '\n');
  for (const item of results) console.log(`${item.ok ? 'PASS' : 'FAIL'} ${item.name}: ${item.status ?? item.error}`);
  assert.ok(results.every(item => item.ok), 'Deployment review failed; see test-results/deployment-review.json');
})().catch(error => { console.error(error); process.exitCode = 1; });
