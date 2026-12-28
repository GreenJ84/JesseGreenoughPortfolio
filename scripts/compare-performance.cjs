const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const current = JSON.parse(fs.readFileSync(process.env.PERF_OUTPUT || 'test-results/performance.json', 'utf8'));
const baseline = JSON.parse(fs.readFileSync('docs/performance/after.json', 'utf8'));
const output = [];
// These are lab guardrails for the disposable CI fixture, not field Core Web Vitals.
const budgets = {
  mobile: { lcpMs: 2500, cls: 0.1, interactionMaxMs: 200, jsTransferredBytes: 400000 },
  tablet: { lcpMs: 2000, cls: 0.1, interactionMaxMs: 200, jsTransferredBytes: 400000 },
  desktop: { lcpMs: 1500, cls: 0.1, interactionMaxMs: 200, jsTransferredBytes: 400000 },
};
for (const sample of current.summary) {
  const previous = baseline.summary.find(row => row.profile === sample.profile && row.route === sample.route);
  const comparison = { profile: sample.profile, route: sample.route, lcpMs: sample.lcpMs, cls: sample.cls, labInpProxyMs: sample.interactionMaxMs, routeJsBytes: sample.jsTransferredBytes };
  if (previous) {
    comparison.baseline = { lcpMs: previous.lcpMs, routeJsBytes: previous.jsTransferredBytes, labInpProxyMs: previous.interactionMaxMs };
    comparison.delta = { lcpMs: sample.lcpMs - previous.lcpMs, routeJsBytes: sample.jsTransferredBytes - previous.jsTransferredBytes };
  }
  const budget = budgets[sample.profile];
  assert.ok(budget, `Unknown profile ${sample.profile}`);
  for (const [name, limit] of Object.entries(budget)) {
    assert.ok(Number.isFinite(sample[name]) && sample[name] <= limit, `${sample.profile} ${sample.route} ${name} ${sample[name]} exceeds ${limit}`);
  }
  output.push(comparison);
}
fs.mkdirSync('test-results', { recursive: true });
fs.writeFileSync(path.resolve('test-results/performance-comparison.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output, null, 2));
console.log('Lab interaction proxy is not field INP; review Speed Insights INP after deployment.');
