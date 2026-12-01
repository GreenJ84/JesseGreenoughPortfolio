import { getPdfPreview } from '@/app/_lib/pdfDocuments';
import { documentId } from '@/app/_security/validation';

export const runtime = 'nodejs';
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let id: string;
  try { id = documentId((await params).id); } catch { return new Response(null, { status: 400 }); }
  const pdf = await getPdfPreview(id);
  if (!pdf?.preview) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(pdf.preview.buffer), { headers: { 'Content-Type': pdf.previewMime ?? 'image/webp', 'Content-Length': String(pdf.preview.length()), 'Cache-Control': 'public, max-age=3600, immutable', 'X-Content-Type-Options': 'nosniff' } });
}
