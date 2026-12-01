import { getPdf } from '@/app/_lib/pdfDocuments';
import { documentId } from '@/app/_security/validation';

export const runtime = 'nodejs';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let id: string;
  try { id = documentId((await params).id); } catch { return new Response(null, { status: 400 }); }
  const pdf = await getPdf(id);
  if (!pdf) return new Response(null, { status: 404 });
  const download = new URL(request.url).searchParams.get('download') === '1';
  return new Response(new Uint8Array(pdf.data.buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(pdf.size),
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${pdf.filename}"`,
      'Cache-Control': 'public, max-age=3600, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
