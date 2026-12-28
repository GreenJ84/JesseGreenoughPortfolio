import Link from 'next/link';
import { requireOwnerPage } from '@/app/_security/ownerPage';
import { recentVisits, recentAdminEvents, publicRoutes } from '@/app/_observability/metrics';
import { recentAlerts } from '@/app/_observability/alerts';
import { ownerPasskeys } from '@/app/_security/passkeys';
import { checkHealth } from '@/app/_observability/health';
import { checkDocumentIntegrity } from '@/app/_observability/integrity';
import { operationalChecks } from '@/app/_observability/operations';
import Navigation from '../_components/Navigation';
import styles from './Analytics.module.css';

export default async function AnalyticsPage() {
  await requireOwnerPage();
  const [visits, events, operationalAlerts, health, integrity, keys, operations] = await Promise.all([
    recentVisits().catch(() => []),
    recentAdminEvents().catch(() => []),
    recentAlerts().catch(() => []),
    checkHealth(),
    checkDocumentIntegrity().catch(() => ({ ok: false, checked: null, issues: ['Document integrity check unavailable'] })),
    ownerPasskeys().then(value => value.length).catch(() => 0),
    operationalChecks(),
  ]);
  const total = visits.reduce((sum, item) => sum + item.views, 0);
  const unique = visits.filter(item => item.route === '*').reduce((sum, item) => sum + (item.uniqueVisitors ?? 0), 0);
  const alerts = [
    ...(!health.ok ? [`Availability check failed${health.missing.length ? `: ${health.missing.join(', ')}` : ''}`] : []),
    ...integrity.issues,
    ...(!operations.contact ? ['Contact email is not configured'] : []),
    ...(!operations.media ? ['Cloudinary media management is not configured'] : []),
    ...(!operations.alerts ? ['Alert email is not configured'] : []),
    ...(!operations.cron ? ['Scheduled integrity check is not configured'] : []),
    ...(!operations.integrityRecent ? ['Scheduled integrity check has not completed in the last 36 hours'] : []),
    ...(operations.integrityRecent && !operations.integrityOk ? ['Last scheduled integrity check failed'] : []),
    ...(keys < 2 ? ['Add a second owner passkey for recovery'] : []),
    ...operationalAlerts.map(alert => `${alert.kind}: ${alert.count} event(s) at ${alert.lastAt.toISOString()}${alert.deliveryFailedAt ? ' · alert email delivery failed' : ''}`),
  ];
  return <><Navigation /><main className={styles.page}>
    <header className={styles.header}><h1>Site metrics and alerts</h1>
      <p>Last seven UTC days: {total.toLocaleString()} page views and approximately {unique.toLocaleString()} daily unique visits. Counts exclude browsers with Do Not Track. A signed visitor cookie resets daily; no IP address or fingerprint is stored.</p>
    </header>
    <div className={styles.grid}>
    <section className={styles.panel} aria-labelledby="healthHeading"><h2 id="healthHeading">System health</h2><p>{health.ok ? 'Healthy' : 'Needs attention'} · Database checks: {health.databaseMs} ms</p><p>Document integrity: {integrity.ok ? 'valid' : 'needs attention'}</p><p>Scheduled check: {operations.integrityCheckedAt ? new Date(operations.integrityCheckedAt).toISOString() : 'never completed'} · {operations.integrityIssues ?? 'unknown'} issue(s)</p>{integrity.checked && <p>{integrity.checked.resumes} resumes · {integrity.checked.certifications} certifications · {integrity.checked.pdfs} PDFs checked</p>}</section>
    <section className={styles.panel} aria-labelledby="routesHeading"><h2 id="routesHeading">Views by page</h2><ul className={styles.list}>
      {publicRoutes.map(route => <li key={route}><Link href={route}>{route}</Link>: {visits.filter(item => item.route === route).reduce((sum, item) => sum + item.views, 0).toLocaleString()} views · {visits.filter(item => item.route === route).reduce((sum, item) => sum + (item.uniqueVisitors ?? 0), 0).toLocaleString()} daily unique</li>)}
    </ul></section>
    <section className={styles.panel} aria-labelledby="alertsHeading"><h2 id="alertsHeading">Current alerts</h2>
      {alerts.length ? <ul className={styles.list}>{alerts.map(alert => <li key={alert}>{alert}</li>)}</ul> : <p className={styles.muted}>All configured checks are healthy.</p>}
    </section>
    <section className={`${styles.panel} ${styles.wide}`} aria-labelledby="eventsHeading"><h2 id="eventsHeading">Recent content changes</h2>
      {events.length ? <ol className={styles.list}>{events.map((event, index) => <li key={`${event.at.toISOString()}-${index}`}>{event.at.toISOString()}: {event.action} {event.entity}{event.recordId ? ` (${event.recordId})` : ''}</li>)}</ol> : <p className={styles.muted}>No recorded changes yet.</p>}
    </section>
    </div>
  </main></>;
}
