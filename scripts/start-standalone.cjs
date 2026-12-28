const { spawn } = require('node:child_process');
const { cpSync, existsSync, readdirSync, rmSync } = require('node:fs');
const path = require('node:path');

// A source checkout needs these assets beside Next's generated standalone server.
// A host deploying only .next/standalone can run its server.js directly instead.
const root = path.resolve(__dirname, '..');
const standalone = path.join(root, '.next', 'standalone');
const server = path.join(standalone, 'server.js');
if (!existsSync(server)) {
  console.error('Standalone server not found. Run npm run build before npm run start.');
  process.exit(1);
}

for (const [source, destination] of [
  [path.join(root, 'public'), path.join(standalone, 'public')],
  [path.join(root, '.next', 'static'), path.join(standalone, '.next', 'static')],
]) {
  if (existsSync(source)) cpSync(source, destination, { recursive: true, force: true });
}

// The runtime receives configuration from its process environment. Do not
// carry build-machine .env files into the server that is about to start.
for (const entry of readdirSync(standalone, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.startsWith('.env')) rmSync(path.join(standalone, entry.name));
}

const child = spawn(process.execPath, [server], { cwd: standalone, env: process.env, stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('error', error => { console.error(error); process.exitCode = 1; });
child.on('exit', (code, signal) => { process.exitCode = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1); });
