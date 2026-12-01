import { currentAdmin } from '@/app/_security/session';
import { listPdfs, MAX_PDF_BYTES, savePdf } from '@/app/_lib/pdfDocuments';
import { ValidationError } from '@/app/_security/validation';
import { recordAdminEvent } from '@/app/_observability/metrics';

export const runtime = 'nodejs';
const privateHeaders = { 'Cache-Control': 'private, no-store' };
export async function GET() {
  if (!await currentAdmin()) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: privateHeaders });
  return Response.json(await listPdfs(), { headers: privateHeaders });
}
export async function POST(request: Request) {
  const admin = await currentAdmin();
  if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: privateHeaders });
  if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data; boundary=')) return new Response(null, { status: 415 });
  const length = Number(request.headers.get('content-length'));
  if (length && length > MAX_PDF_BYTES + 1024 * 1024 + 32_768) return new Response(null, { status: 413 });
  try {
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > MAX_PDF_BYTES + 1024 * 1024 + 32_768) { await reader.cancel(); return new Response(null, { status: 413 }); } chunks.push(value); } }
    finally { reader.releaseLock(); }
    const body = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)));
    const parsed = new Request(request.url, { method: 'POST', headers: { 'content-type': request.headers.get('content-type')! }, body });
    const fields = await parsed.formData();
    const file = fields.get('file');
    if (!(file instanceof File)) throw new ValidationError('Choose a PDF');
    const preview = fields.get('preview');
    if (preview && (!(preview instanceof File) || preview.size > 1024 * 1024 || preview.type !== 'image/jpeg')) throw new ValidationError('Invalid PDF preview');
    const id = await savePdf(Buffer.from(await file.arrayBuffer()), file.name, preview instanceof File ? Buffer.from(await preview.arrayBuffer()) : undefined);
    await recordAdminEvent(admin.username, 'create', 'pdfData', id);
    return Response.json({ id, url: `/api/documents/${id}` }, { status: 201, headers: privateHeaders });
  } catch (error) { return Response.json({ error: error instanceof ValidationError ? error.message : 'Upload failed' }, { status: error instanceof ValidationError ? 400 : 500, headers: privateHeaders }); }
}
