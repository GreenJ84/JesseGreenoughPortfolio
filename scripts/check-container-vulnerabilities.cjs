const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

// CI retains the full scan artifact and blocks any high or critical finding
// in the shipped image, including findings without a published fix.
const report = JSON.parse(readFileSync(process.env.CONTAINER_SCAN_REPORT || 'test-results/container-vulnerabilities.json', 'utf8'));
assert.ok(Array.isArray(report.Results) && report.Results.length, 'Container scan has no results');
const findings = report.Results.flatMap(result => result.Vulnerabilities || []);
const severe = findings.filter(item => item.Severity === 'HIGH' || item.Severity === 'CRITICAL');
console.log(`Container scan: ${findings.length} findings, ${severe.length} high/critical`);
for (const item of severe) console.error(`${item.VulnerabilityID} ${item.PkgName} ${item.Severity} ${item.FixedVersion ? `(fixed in ${item.FixedVersion})` : '(no fix)'}`);
assert.equal(severe.length, 0, 'Remediate high or critical container vulnerabilities before release');
