import 'server-only';
import { DB, DB_INFO } from '../_utils/Database';

type Reference = { _id: unknown; document?: string; previewImage?: string; verificationUrl?: string; deployed_url?: string; github_url?: string };
function validPublicUrl(value: string): boolean {
  if (/^\/(?!\/)/.test(value)) return !/[\s\\\u0000-\u001f]/.test(value);
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch { return false; }
}
export async function checkDocumentIntegrity() {
  const [resumes, certifications, projects, pdfs] = await Promise.all([
    DB.collection<Reference>(DB_INFO.collections.RES).find({}, { projection: { document: 1, previewImage: 1 } }).toArray(),
    DB.collection<Reference>(DB_INFO.collections.CERT).find({}, { projection: { document: 1, verificationUrl: 1 } }).toArray(),
    DB.collection<Reference>(DB_INFO.collections.PROJ).find({}, { projection: { document: 1, deployed_url: 1, github_url: 1 } }).toArray(),
    DB.collection(DB_INFO.collections.PDF).aggregate<{ _id: string; hasPreview: boolean }>([
      { $project: { _id: 1, hasPreview: { $ne: [{ $type: '$preview' }, 'missing'] } } },
    ]).toArray(),
  ]);
  const files = new Map(pdfs.map(pdf => [pdf._id, pdf.hasPreview]));
  const issues: string[] = [];
  for (const [kind, rows] of [['resume', resumes], ['certification', certifications], ['project', projects]] as const) {
    for (const row of rows) {
      const label = `${kind} ${String(row._id)}`;
      if (kind === 'resume' && !row.document) issues.push(`${label}: PDF missing`);
      if (row.document && !files.has(row.document)) issues.push(`${label}: PDF reference missing`);
      if (kind === 'resume' && typeof row.previewImage === 'string' && row.previewImage.startsWith('/api/documents/') && row.document && !files.get(row.document)) issues.push(`${label}: PDF preview missing`);
      if (kind === 'resume' && row.previewImage && typeof row.previewImage === 'string' && !row.previewImage.startsWith('/') && !validPublicUrl(row.previewImage)) issues.push(`${label}: preview URL is invalid`);
      if (kind === 'certification' && row.verificationUrl && !validPublicUrl(row.verificationUrl)) issues.push(`${label}: verification URL is invalid`);
      if (kind === 'project' && row.github_url && !validPublicUrl(row.github_url)) issues.push(`${label}: GitHub URL is invalid`);
      if (kind === 'project' && row.deployed_url && !validPublicUrl(row.deployed_url)) issues.push(`${label}: deployed URL is invalid`);
    }
  }
  return { ok: issues.length === 0, checked: { resumes: resumes.length, certifications: certifications.length, projects: projects.length, pdfs: pdfs.length }, issues };
}
