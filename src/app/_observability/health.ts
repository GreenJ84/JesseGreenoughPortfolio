import 'server-only';
import { performance } from 'node:perf_hooks';
import { DB, DB_INFO } from '../_utils/Database';

const required = [...Object.values(DB_INFO.collections)];
export async function checkHealth() {
  const start = performance.now();
  try {
    await DB.command({ ping: 1 });
    const names = new Set((await DB.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
    const missing = required.filter(name => !names.has(name));
    return { ok: missing.length === 0, databaseMs: Math.round(performance.now() - start), missing };
  } catch { return { ok: false, databaseMs: Math.round(performance.now() - start), missing: required }; }
}
