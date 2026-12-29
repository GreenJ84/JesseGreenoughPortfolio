const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

// Next loads project-root .env files during production builds. Supplying an
// empty process value for every file key prevents local credentials from being
// loaded while the fixture's explicit values still take precedence.
module.exports = function localFixtureEnvironment(root, fixture, host = process.env) {
  const env = {};
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isFile() || !/^\.env(?:\.(?:local|production|development|test)(?:\.local)?)?$/.test(entry.name)) continue;
    for (const key of Object.keys(dotenv.parse(readFileSync(path.join(root, entry.name))))) env[key] = '';
  }

  // Keep only process facilities needed by npm, Node, Chrome, and diagnostics.
  for (const key of ['PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'SystemRoot', 'WINDIR', 'LANG', 'LC_ALL', 'TERM',
    'BROWSER_CHANNEL', 'PERF_CHROME_PATH', 'PORTFOLIO_CYPRESS_VIDEO']) {
    if (host[key] !== undefined) env[key] = host[key];
  }
  return { ...env, NODE_ENV: 'production', ...fixture };
};
