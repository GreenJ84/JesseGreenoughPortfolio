import { requireAdmin } from '@/app/_security/session';
import { listPdfs } from '@/app/_lib/pdfDocuments';
import ResumesClient from './ResumesClient';

export default async function ResumesPage() {
  await requireAdmin();
  const pdfDocuments = await listPdfs();
  return <ResumesClient pdfDocuments={pdfDocuments} />;
}
