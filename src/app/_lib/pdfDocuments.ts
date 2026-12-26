import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { Binary } from 'mongodb';
import { DB, DB_INFO } from '../_utils/Database';
import { documentId, ValidationError } from '../_security/validation';
import type { PdfDocument, PdfDocumentOption } from './_types';

// Keep PDF + preview + multipart framing below Vercel's default 4.5 MB limit.
export const MAX_PDF_BYTES = 3 * 1024 * 1024;
interface StoredPdfDocument extends PdfDocument {
  data: Binary;
  preview?: Binary;
  previewMime?: 'image/webp';
  lockOwner?: string;
  lockUntil?: Date;
}
const documents = DB.collection<StoredPdfDocument>(DB_INFO.collections.PDF);
let digestIndex: Promise<string> | undefined;

export function validPdf(bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_PDF_BYTES || !bytes.subarray(0, 8).toString('latin1').startsWith('%PDF-') || !bytes.subarray(-2048).toString('latin1').includes('%%EOF')) throw new ValidationError('Choose a valid PDF under 3 MB');
}
export async function savePdf(bytes: Buffer, filename: string, preview?: Buffer) {
  validPdf(bytes);
  const safeName = filename.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
  if (!safeName.toLowerCase().endsWith('.pdf')) throw new ValidationError('PDF filename is required');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (!digestIndex) digestIndex = documents.createIndex({ sha256: 1 }, { unique: true }).catch(error => { digestIndex = undefined; throw error; });
  await digestIndex;
  if (preview && (preview.length > 1024 * 1024 || preview.subarray(0, 3).toString('hex') !== 'ffd8ff')) throw new ValidationError('Invalid JPEG preview');
  const previewBytes = preview ? await import('sharp').then(({ default: sharp }) => sharp(preview, { limitInputPixels: 12_000_000 }).resize({ width: 900, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()) : undefined;
  const existing = await documents.findOne({ sha256 }, { projection: { _id: 1 } });
  if (existing) {
    if (previewBytes) await documents.updateOne({ _id: existing._id, preview: { $exists: false } }, { $set: { preview: new Binary(previewBytes), previewMime: 'image/webp' } });
    return existing._id;
  }
  const _id = randomUUID();
  try { await documents.insertOne({ _id, filename: safeName, mimeType: 'application/pdf', size: bytes.length, sha256, data: new Binary(bytes), ...(previewBytes ? { preview: new Binary(previewBytes), previewMime: 'image/webp' as const } : {}), createdAt: new Date() }); }
  catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error;
    const match = await documents.findOne({ sha256 }, { projection: { _id: 1 } });
    if (!match) throw error;
    return match._id;
  }
  return _id;
}
export async function getPdf(id: string) { return documents.findOne({ _id: documentId(id) }, { projection: { preview: 0, previewMime: 0 } }); }
export async function getPdfPreview(id: string) { return documents.findOne({ _id: documentId(id) }, { projection: { preview: 1, previewMime: 1 } }); }
export async function pdfExists(id: string) { return Boolean(await documents.findOne({ _id: documentId(id) }, { projection: { _id: 1 } })); }
// All operations that attach or delete a PDF take the same database-backed lock.
// This also works with standalone development MongoDB, where transactions do not.
export async function withPdfReference<T>(id: string, action: (owner: string) => Promise<T>): Promise<T> {
  const _id = documentId(id);
  const owner = randomUUID();
  let acquired = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    const now = new Date();
    const result = await documents.findOneAndUpdate(
      { _id, $or: [{ lockOwner: { $exists: false } }, { lockUntil: { $lt: now } }] },
      { $set: { lockOwner: owner, lockUntil: new Date(now.getTime() + 300_000) } },
      { projection: { _id: 1 }, returnDocument: 'after' },
    );
    if (result) { acquired = true; break; }
    if (!await pdfExists(_id)) throw new ValidationError('Selected PDF does not exist');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!acquired) throw new ValidationError('PDF is busy; try again');
  try { return await action(owner); }
  finally { await documents.updateOne({ _id, lockOwner: owner }, { $unset: { lockOwner: '', lockUntil: '' } }); }
}
export async function renamePdf(id: string, filename: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
  if (!safeName.toLowerCase().endsWith('.pdf') || safeName.length < 5) throw new ValidationError('Enter a PDF filename');
  return documents.updateOne({ _id: documentId(id) }, { $set: { filename: safeName } });
}
export async function listPdfs(): Promise<PdfDocumentOption[]> {
  const items = await documents.find({}, { projection: { _id: 1, filename: 1, size: 1, createdAt: 1 } }).sort({ createdAt: -1 }).toArray();
  return items.map(item => ({ _id: item._id, filename: item.filename, size: item.size, createdAt: item.createdAt.toISOString() }));
}
export async function deletePdf(id: string) {
  const _id = documentId(id);
  if (!await pdfExists(_id)) return { deletedCount: 0 };
  return withPdfReference(_id, async owner => {
    const [resume, cert, project] = await Promise.all([
      DB.collection(DB_INFO.collections.RES).findOne({ document: _id }, { projection: { _id: 1 } }),
      DB.collection(DB_INFO.collections.CERT).findOne({ document: _id }, { projection: { _id: 1 } }),
      DB.collection(DB_INFO.collections.PROJ).findOne({ document: _id }, { projection: { _id: 1 } }),
    ]);
    if (resume || cert || project) throw new ValidationError('This PDF is linked to a resource');
    return documents.deleteOne({ _id, lockOwner: owner });
  });
}
