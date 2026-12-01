'use client';
import { useEffect, useState } from 'react';
import css from './DataPage.module.css';

type PdfInfo = { _id: string; filename: string; size: number; createdAt: string };
export default function PdfPicker({ value, onChange, onBusyChange, required = false }: { value?: string; onChange: (id: string) => void; onBusyChange?: (busy: boolean) => void; required?: boolean }) {
  const [items, setItems] = useState<PdfInfo[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch('/api/admin/documents', { cache: 'no-store' }).then(async response => { if (!response.ok) throw new Error('Could not load PDFs'); return response.json(); }).then(setItems).catch(cause => setError(String(cause))); }, []);
  async function upload(file: File) {
    setBusy(true); onBusyChange?.(true); setError('');
    try {
      if (file.type !== 'application/pdf' || file.size > 3 * 1024 * 1024) throw new Error('Choose a PDF under 3 MB');
      const { renderPdfPreview } = await import('./pdfPreview');
      const preview = await renderPdfPreview(file);
      const form = new FormData(); form.set('file', file); form.set('preview', preview, 'preview.jpg');
      const response = await fetch('/api/admin/documents', { method: 'POST', body: form });
      const result = await response.json() as { id?: string; error?: string };
      if (!response.ok || !result.id) throw new Error(result.error || 'Upload failed');
      setItems(previous => [{ _id: result.id!, filename: file.name, size: file.size, createdAt: new Date().toISOString() }, ...previous]);
      onChange(result.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Upload failed'); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  async function remove() {
    if (!value || !window.confirm('Delete this PDF?')) return;
    setBusy(true); onBusyChange?.(true); setError('');
    try {
      const response = await fetch(`/api/admin/documents/${value}`, { method: 'DELETE' });
      if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error || 'Delete failed'); }
      setItems(previous => previous.filter(item => item._id !== value)); onChange('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Delete failed'); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <fieldset className={css.formFieldset}><legend className={css.formLegend}>PDF document{required ? '*' : ''}</legend>
    <label className={css.formLabel}>Choose an uploaded PDF
      <select className={css.formInput} value={value ?? ''} required={required} onChange={event => onChange(event.target.value)} disabled={busy}>
        <option value="">No PDF selected</option>{items.map(item => <option key={item._id} value={item._id}>{item.filename} ({Math.ceil(item.size / 1024)} KB)</option>)}
      </select>
    </label>
    <label className={css.formLabel}>Upload PDF<input className={css.formInput} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file); }} /></label>
    {value && <div><a href={`/api/documents/${value}`} target="_blank" rel="noopener noreferrer">Open selected PDF ↗</a> <button type="button" className={css.deleteBtn} disabled={busy} onClick={() => { void remove(); }}>Delete unlinked PDF</button></div>}
    {busy && <p role="status">Working with PDF…</p>}{error && <p className={css.formError} role="alert">{error}</p>}
  </fieldset>;
}
