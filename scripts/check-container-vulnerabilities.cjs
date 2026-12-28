const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

// A full scan remains in the CI artifact. Review unfixed findings on each
// image refresh and fail as soon as a fixed package is available. The glibc
// CP1255 finding requires yi_US; the runtime pins C.UTF-8 and does not select
// yi_US. Keep this exception only while Debian has no patched libc6 package.
const reviewedUnfixed = new Set([
  'CVE-2026-107494:libssl3t64',
  'CVE-2026-124709:libssl3t64',
  'CVE-2026-146838:libc6',
]);
const report = JSON.parse(readFileSync(process.env.CONTAINER_SCAN_REPORT || 'test-results/container-vulnerabilities.json', 'utf8'));
assert.ok(Array.isArray(report.Results) && report.Results.length, 'Container scan has no results');
const findings = report.Results.flatMap(result => result.Vulnerabilities || []);
const severe = findings.filter(item => item.Severity === 'HIGH' || item.Severity === 'CRITICAL');
if (severe.some(item => item.VulnerabilityID === 'CVE-2026-146838' && item.PkgName === 'libc6')) {
  const dockerfile = readFileSync('Dockerfile', 'utf8');
  assert.match(dockerfile, /LANG=C\.UTF-8\s*\\\s*\n\s*LC_ALL=C\.UTF-8/, 'The reviewed glibc exception requires a pinned C.UTF-8 runtime locale');
}
const unreviewed = severe.filter(item => item.FixedVersion || !reviewedUnfixed.has(`${item.VulnerabilityID}:${item.PkgName}`));
console.log(`Container scan: ${findings.length} findings, ${severe.length} high/critical, ${unreviewed.length} unreviewed or fixable high/critical`);
for (const item of unreviewed) console.error(`${item.VulnerabilityID} ${item.PkgName} ${item.Severity} ${item.FixedVersion ? `(fixed in ${item.FixedVersion})` : '(no fix)'}`);
assert.equal(unreviewed.length, 0, 'Review or remediate container vulnerabilities before release');
