// These checks create and delete content. Refuse remote applications or databases.
module.exports = function requireDisposableBrowser(base) {
  if (process.env.PORTFOLIO_CI_FIXTURE !== '1') throw new Error('Browser mutation checks require a disposable fixture');
  const target = new URL(base);
  if (target.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(target.hostname)) throw new Error('Browser mutation checks require a loopback application');
  const uri = process.env.DB_CONN_STRING || '';
  const match = /^mongodb:\/\/(?:localhost|127\.0\.0\.1):(\d{4,5})(?:\/|\?|$)/.exec(uri);
  if (!match) throw new Error('Browser mutation checks require loopback MongoDB');
  if (process.env.GITHUB_ACTIONS !== 'true' && (process.env.PORTFOLIO_LOCAL_FIXTURE !== '1' || match[1] === '27017')) {
    throw new Error('Local browser mutation checks require an isolated nondefault MongoDB port');
  }
};
