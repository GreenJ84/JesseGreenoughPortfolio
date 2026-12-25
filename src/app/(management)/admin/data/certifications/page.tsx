import { requireAdmin } from '@/app/_security/session';
import { listPdfs } from '@/app/_lib/pdfDocuments';
import CertificationsClient from './CertificationsClient';

export default async function CertificationsPage() {
  await requireAdmin();
  const pdfDocuments = await listPdfs();
  return <CertificationsClient pdfDocuments={pdfDocuments} />;
}
