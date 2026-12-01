import 'server-only';
import { createHash } from 'node:crypto';
import { DB } from '../_utils/Database';
export const publicRoutes = ['/', '/about', '/skills', '/projects', '/education', '/work', '/resumes'] as const;
export type PublicRoute = typeof publicRoutes[number];
interface DailyVisit { _id: string; route: PublicRoute | '*'; day: string; views: number; uniqueVisitors?: number }
interface DailyDedup { _id: string; expiresAt: Date }
interface AdminEvent { at: Date; action: string; entity: string; recordId?: string; owner: string }
const visits = DB.collection<DailyVisit>('visitorDailyViews');
const dedup = DB.collection<DailyDedup>('visitorDailyDedup');
const events = DB.collection<AdminEvent>('adminAuditEvents');
let dedupIndex: Promise<string> | undefined;
export async function recordVisit(route: PublicRoute, visitorToken: string) {
  const day = new Date().toISOString().slice(0, 10);
  await visits.updateOne({ _id: `${day}:${route}` }, { $inc: { views: 1 }, $setOnInsert: { day, route } }, { upsert: true });
  if (!dedupIndex) dedupIndex = dedup.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(error => { dedupIndex = undefined; throw error; });
  await dedupIndex;
  for (const segment of [route, '*'] as const) {
    const hash = createHash('sha256').update(`${day}:${segment}:${visitorToken}:${process.env.JWT_SECRET ?? ''}`).digest('hex');
    const expiresAt = new Date(Date.now() + 3 * 86400000);
    let inserted = false;
    try { inserted = Boolean((await dedup.updateOne({ _id: hash }, { $setOnInsert: { expiresAt } }, { upsert: true })).upsertedCount); }
    catch (error) { if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error; }
    if (inserted) await visits.updateOne({ _id: `${day}:${segment}` }, { $inc: { uniqueVisitors: 1 }, $setOnInsert: { day, route: segment, views: 0 } }, { upsert: true });
  }
}
export async function recentVisits(days = 7) {
  const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  return visits.find({ day: { $gte: since } }).sort({ day: -1 }).toArray();
}
export async function recordAdminEvent(owner: string, action: 'create' | 'update' | 'delete', entity: string, recordId?: string) {
  try { await events.insertOne({ at: new Date(), owner, action, entity, recordId }); }
  catch { console.error('Admin audit event could not be stored'); }
}
export async function recentAdminEvents() {
  return events.find({}, { projection: { _id: 0 } }).sort({ at: -1 }).limit(20).toArray();
}
