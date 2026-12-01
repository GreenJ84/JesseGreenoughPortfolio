import { checkHealth } from '@/app/_observability/health';
export const dynamic = 'force-dynamic';
export async function GET() {
  const health = await checkHealth();
  return new Response(health.ok ? 'ok' : 'unavailable', { status: health.ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
