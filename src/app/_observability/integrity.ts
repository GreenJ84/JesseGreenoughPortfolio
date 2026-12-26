import 'server-only';
import { DB, DB_INFO } from '../_utils/Database';

type Reference = { _id: unknown; document?: string; previewImage?: string; verificationUrl?: string };
export async function checkDocumentIntegrity() {
  const [resumes, certifications, projects, pdfs] = await Promise.all([
    DB.collection<Reference>(DB_INFO.collections.RES).find({}, { projection: { document: 1, previewImage: 1 } }).toArray(),
    DB.collection<Reference>(DB_INFO.collections.CERT).find({}, { projection: { document: 1, verificationUrl: 1 } }).toArray(),
    DB.collection<Reference>(DB_INFO.collections.PROJ).find({}, { projection: { document: 1 } }).toArray(),
    DB.collection<{ _id: string; preview?: unknown }>(DB_INFO.collections.PDF).find({}, { projection: { _id: 1, preview: 1 } }).toArray(),
  ]);
  const files = new Map(pdfs.map(pdf => [pdf._id, Boolean(pdf.preview)]));
  const issues: string[] = [];
  for (const [kind, rows] of [['resume', resumes], ['certification', certifications], ['project', projects]] as const) {
    for (const row of rows) {
      const label = `${kind} ${String(row._id)}`;
      if (kind === 'resume' && !row.document) issues.push(`${label}: PDF missing`);
      if (row.document && !files.has(row.document)) issues.push(`${label}: PDF reference missing`);
      if (kind === 'resume' && row.previewImage?.startsWith('/api/documents/') && row.document && !files.get(row.document)) issues.push(`${label}: PDF preview missing`);
      if (kind === 'certification' && row.verificationUrl) {
        try { if (!['http:', 'https:'].includes(new URL(row.verificationUrl).protocol)) issues.push(`${label}: verification URL scheme is invalid`); }
        catch { issues.push(`${label}: verification URL is invalid`); }
      }
    }
  }
  return { ok: issues.length === 0, checked: { resumes: resumes.length, certifications: certifications.length, projects: projects.length, pdfs: pdfs.length }, issues };
}
