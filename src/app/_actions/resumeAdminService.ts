'use server';
import { ObjectId } from 'mongodb';
import { updateTag } from 'next/cache';
import { requireAdmin } from '../_security/session';
import { objectId, resumeInput, ValidationError } from '../_security/validation';
import { pdfExists } from '../_lib/pdfDocuments';
import type { Resume } from '../_lib/_types';
import { DB, DB_INFO } from '../_utils/Database';
import { recordAdminEvent } from '../_observability/metrics';

const resumes = DB.collection<Resume>(DB_INFO.collections.RES);
export async function getAllResumes(): Promise<Resume[]> {
  await requireAdmin();
  return (await resumes.find().sort({ _id: -1 }).toArray()).map(({ _id, ...rest }) => ({ ...rest, id: _id.toString() }));
}
export async function saveResume(input: unknown) {
  const admin = await requireAdmin();
  const { id, ...data } = resumeInput(input);
  if (!await pdfExists(data.document)) throw new ValidationError('Upload or select an existing PDF');
  if (id) {
    const result = await resumes.updateOne({ _id: new ObjectId(id) }, { $set: data, ...(!data.previewImage ? { $unset: { previewImage: '' } } : {}) });
    if (!result.matchedCount) throw new Error('Resume not found');
  } else await resumes.insertOne(data);
  await recordAdminEvent(admin.username, id ? 'update' : 'create', 'resume', id);
  for (const tag of ['totalResumes', 'resumes', 'resumeFilterOptions', 'resumesByCategory']) updateTag(tag);
}
export async function deleteResume(value: unknown) {
  const admin = await requireAdmin();
  const id = objectId(value);
  if (!(await resumes.deleteOne({ _id: new ObjectId(id) })).deletedCount) throw new Error('Resume not found');
  await recordAdminEvent(admin.username, 'delete', 'resume', id);
  for (const tag of ['totalResumes', 'resumes', 'resumeFilterOptions', 'resumesByCategory']) updateTag(tag);
}
