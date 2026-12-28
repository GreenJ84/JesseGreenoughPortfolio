import 'server-only';
import { DB } from '../_utils/Database';
import { emailAddress } from '../_security/validation';
import { mailTransportOptions } from '../_lib/mailTransport';

type IntegrityRun = { _id: 'document-integrity'; checkedAt: Date; ok: boolean; issues: number };
const runs = DB.collection<IntegrityRun>('operationalChecks');

export async function recordIntegrityRun(ok: boolean, issues: number) {
  await runs.updateOne({ _id: 'document-integrity' }, { $set: { checkedAt: new Date(), ok, issues } }, { upsert: true });
}

export async function operationalChecks() {
  const configuredEmail = (value: string | undefined) => {
    try { return Boolean(emailAddress(value)); } catch { return false; }
  };
  let mailReady = false;
  if (process.env.USER_EMAIL && process.env.USER_PASS) {
    try { mailTransportOptions(process.env.USER_EMAIL, process.env.USER_PASS); mailReady = true; } catch { /* Invalid SMTP configuration. */ }
  }
  const contact = mailReady && configuredEmail(process.env.USER_EMAIL) && configuredEmail(process.env.CONTACT_EMAIL);
  const media = Boolean(process.env.CLOUDINARY_CLOUD_NAME && /^[a-z0-9_-]+$/i.test(process.env.CLOUDINARY_CLOUD_NAME) && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
  const alerts = contact && configuredEmail(process.env.ADMIN_ALERT_EMAIL);
  const cron = Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16);
  let lastRun: IntegrityRun | null = null;
  try { lastRun = await runs.findOne({ _id: 'document-integrity' }); } catch { /* The readiness check reports database failures. */ }
  const integrityRecent = Boolean(lastRun?.checkedAt && Date.now() - new Date(lastRun.checkedAt).getTime() < 36 * 60 * 60 * 1000);
  return {
    contact, media, alerts, cron,
    integrityRecent, integrityOk: lastRun?.ok ?? false,
    integrityCheckedAt: lastRun?.checkedAt ?? null,
    integrityIssues: lastRun?.issues ?? null,
  };
}
