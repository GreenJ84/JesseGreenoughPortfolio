// These checks create and delete content. Refuse remote applications or databases.
const fixtureDatabase = require('./fixture-database.cjs');
module.exports = function requireDisposableBrowser(base) {
  if (process.env.PORTFOLIO_CI_FIXTURE !== '1') throw new Error('Browser mutation checks require a disposable fixture');
  const target = new URL(base);
  if (target.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(target.hostname)) throw new Error('Browser mutation checks require a loopback application');
  const port = process.env.PORTFOLIO_CI_MONGO_PORT || '27017';
  fixtureDatabase(process.env.DB_CONN_STRING || '', process.env.PORTFOLIO_DB_NAME || '', port, process.env.GITHUB_ACTIONS === 'true');
  if (process.env.GITHUB_ACTIONS !== 'true' && process.env.PORTFOLIO_LOCAL_FIXTURE !== '1') {
    throw new Error('Local browser mutation checks require an isolated nondefault MongoDB port');
  }
};
