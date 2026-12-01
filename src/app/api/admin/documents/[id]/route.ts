import { currentAdmin } from '@/app/_security/session';
import { deletePdf, renamePdf } from '@/app/_lib/pdfDocuments';
import { ValidationError } from '@/app/_security/validation';
import { recordAdminEvent } from '@/app/_observability/metrics';
import { boundedJson, BodyTooLargeError, UnsupportedMediaError } from '@/app/_security/request';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await currentAdmin();
  if (!admin) return new Response(null, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  try {
    const id = (await params).id;
    const result = await deletePdf(id);
    if (!result.deletedCount) return new Response(null, { status: 404 });
    await recordAdminEvent(admin.username, 'delete', 'pdfData', id);
    return new Response(null, { status: 204 });
  } catch (error) { return Response.json({ error: error instanceof ValidationError ? error.message : 'Delete failed' }, { status: error instanceof ValidationError ? 409 : 500 }); }
}
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await currentAdmin();
  if (!admin) return new Response(null, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  try {
    const input = await boundedJson(request, 1024) as { filename?: unknown };
    if (typeof input.filename !== 'string') throw new ValidationError('Enter a PDF filename');
    const id = (await params).id;
    const result = await renamePdf(id, input.filename);
    if (!result.matchedCount) return new Response(null, { status: 404 });
    await recordAdminEvent(admin.username, 'update', 'pdfData', id);
    return new Response(null, { status: 204 });
  } catch (error) { return Response.json({ error: error instanceof ValidationError ? error.message : 'Update failed' }, { status: error instanceof BodyTooLargeError ? 413 : error instanceof UnsupportedMediaError ? 415 : error instanceof ValidationError ? 400 : 500 }); }
}
