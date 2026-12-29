// Shared boundary for CI and local browser fixtures. This is deliberately
// narrower than the application's normal MongoDB configuration.
module.exports = function fixtureDatabase(uri, name, port, isCi) {
  let parsed;
  try { parsed = new URL(uri); } catch { throw new Error('Fixture requires a valid MongoDB URI'); }
  if (parsed.protocol !== 'mongodb:' || !['localhost', '127.0.0.1'].includes(parsed.hostname) ||
      parsed.port !== port || parsed.username || parsed.password ||
      [...parsed.searchParams.keys()].some(key => key !== 'serverSelectionTimeoutMS')) {
    throw new Error('Fixture requires an unauthenticated loopback MongoDB URI on the declared port');
  }
  if (!/^PortfolioFixture_[A-Za-z0-9_-]{8,40}$/.test(name) || decodeURIComponent(parsed.pathname.slice(1)) !== name) {
    throw new Error('Fixture database name must match the dedicated name in DB_CONN_STRING');
  }
  if (!/^\d{4,5}$/.test(port) || (!isCi && port === '27017')) {
    throw new Error('Local fixture requires a nondefault MongoDB port');
  }
  return name;
};
