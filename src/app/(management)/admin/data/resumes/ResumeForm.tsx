'use client';
import { useState } from 'react';
import type { Resume, PdfDocumentOption } from '@/app/_lib/_types';
import { resumeInput } from '@/app/_security/validation';
import { saveResume, deleteResume } from '@/app/_actions/resumeAdminService';
import { FormActionButtons, useFormMutation } from '../_components/FormModal';
import ResourceJsonImport from '../_components/ResourceJsonImport';
import PdfPicker from '../_components/PdfPicker';
import MediaPicker from '../_components/MediaPicker';
import TagPicker from '../_components/TagPicker';
import css from '../_components/DataPage.module.css';

export default function ResumeForm({ initial, pdfDocuments, onClose, onSaved }: { initial?: Resume; pdfDocuments: PdfDocumentOption[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Resume>(initial ?? { title: '', brief: '', document: '', categories: [] });
  const [pdfBusy, setPdfBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [jsonMode, setJsonMode] = useState(false);
  const mutation = useFormMutation();
  return <form className={css.dataForm} action={async () => { if (!pdfBusy && !imageBusy && !jsonMode) await mutation.run('save', () => saveResume(form), onSaved); }}>
    <ResourceJsonImport value={form} validate={resumeInput} onApply={setForm} onModeChange={setJsonMode} />
    <fieldset hidden={jsonMode} disabled={mutation.pending} className={css.formFields}>
      <label className={css.formLabel}>Title*<input className={css.formInput} value={form.title} onChange={event => setForm(previous => ({ ...previous, title: event.target.value }))} required /></label>
      <label className={css.formLabel}>Summary<textarea className={css.formTextarea} value={form.brief} onChange={event => setForm(previous => ({ ...previous, brief: event.target.value }))} rows={3} /></label>
      <PdfPicker initialItems={pdfDocuments} value={form.document} onChange={document => setForm(previous => ({ ...previous, document, previewImage: !previous.previewImage || previous.previewImage.startsWith('/api/documents/') ? document ? `/api/documents/${document}/preview` : '' : previous.previewImage }))} onBusyChange={setPdfBusy} required />
      <MediaPicker label="Resume preview image" value={form.previewImage ?? ''} onChange={previewImage => setForm(previous => ({ ...previous, previewImage }))} onBusyChange={setImageBusy} />
      <TagPicker label="Categories" values={form.categories} options={[]} onChange={categories => setForm(previous => ({ ...previous, categories }))} />
      <FormActionButtons id={form.id} onClose={onClose} onDelete={async id => { await mutation.run('delete', () => deleteResume(id), onSaved); }} blocked={pdfBusy || imageBusy} />
    </fieldset>
  </form>;
}
