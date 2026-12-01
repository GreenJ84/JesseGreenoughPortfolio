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
    const sample = await DB.collection<{ document?: string }>(DB_INFO.collections.RES).findOne({ document: { $exists: true } }, { projection: { document: 1 } });
    const linkedPdf = sample?.document ? await DB.collection<{ _id: string }>(DB_INFO.collections.PDF).findOne({ _id: sample.document }, { projection: { _id: 1 } }) : null;
    return { ok: missing.length === 0 && (!sample || Boolean(linkedPdf)), databaseMs: Math.round(performance.now() - start), missing, documentLink: !sample || Boolean(linkedPdf) };
  } catch { return { ok: false, databaseMs: Math.round(performance.now() - start), missing: required, documentLink: false }; }
}
