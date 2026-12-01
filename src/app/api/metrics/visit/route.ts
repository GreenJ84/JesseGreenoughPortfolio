import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { publicRoutes, recordVisit, type PublicRoute } from '@/app/_observability/metrics';
import { rateLimit } from '@/app/_security/rateLimit';
import { boundedJson, BodyTooLargeError, UnsupportedMediaError } from '@/app/_security/request';
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return new Response(null, { status: 403 });
  let route: unknown;
  let visitor: unknown;
  try { ({ route, visitor } = await boundedJson(request, 128) as { route?: unknown; visitor?: unknown }); }
  catch (error) { return new Response(null, { status: error instanceof BodyTooLargeError ? 413 : error instanceof UnsupportedMediaError ? 415 : 400 }); }
  if (typeof route !== 'string' || !publicRoutes.includes(route as PublicRoute)) return new Response(null, { status: 400 });
  try {
    await rateLimit('visitor-metric-global', 'public', 10000, 86400);
    const day = new Date().toISOString().slice(0, 10);
    const old = request.cookies.get('portfolio-visit')?.value;
    const validUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    const oldToken = old?.startsWith(`${day}.`) && validUuid(old.slice(11)) ? old.slice(11) : undefined;
    const visitorToken = validUuid(visitor) ? visitor : oldToken ?? randomUUID();
    await recordVisit(route as PublicRoute, visitorToken);
    const response = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });
    if (oldToken !== visitorToken) response.cookies.set('portfolio-visit', `${day}.${visitorToken}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 86400 });
    return response;
  } catch { return NextResponse.json({ error: 'Metrics unavailable' }, { status: 503 }); }
}
