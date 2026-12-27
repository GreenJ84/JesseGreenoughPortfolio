import { timingSafeEqual } from 'node:crypto';
import { checkDocumentIntegrity } from '@/app/_observability/integrity';
import { recordAlert } from '@/app/_observability/alerts';
import { recordIntegrityRun } from '@/app/_observability/operations';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!secret || secret.length < 16 || !token || Buffer.byteLength(token) !== Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(token), Buffer.from(secret))) return new Response(null, { status: 401 });
  try {
    const result = await checkDocumentIntegrity();
    await recordIntegrityRun(result.ok, result.issues.length);
    if (!result.ok) await recordAlert('document-integrity', 1);
    return Response.json({ ok: result.ok, issues: result.issues.length }, { status: result.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    try { await recordIntegrityRun(false, -1); } catch { /* Database failure is already reflected by the response. */ }
    await recordAlert('document-integrity', 1);
    return Response.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
