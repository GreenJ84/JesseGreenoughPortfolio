'use client';
import { useEffect, useState } from 'react';
import css from '../_components/DataPage.module.css';

type Item = { _id: string; filename: string; size: number; createdAt: string; previewMime?: string };
export default function DocumentsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function reload() {
    const response = await fetch('/api/admin/documents', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load PDF library');
    setItems(await response.json() as Item[]);
  }
  useEffect(() => { void Promise.resolve().then(() => reload().catch(cause => setError(String(cause)))); }, []);
  async function upload(file: File) {
    setBusy(true); setError('');
    try {
      const { renderPdfPreview } = await import('../_components/pdfPreview');
      const preview = await renderPdfPreview(file);
      const data = new FormData(); data.set('file', file); data.set('preview', preview, 'preview.jpg');
      const response = await fetch('/api/admin/documents', { method: 'POST', body: data });
      if (!response.ok) throw new Error((await response.json() as { error?: string }).error || 'Upload failed');
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Upload failed'); }
    finally { setBusy(false); }
  }
  async function rename(item: Item) {
    const filename = window.prompt('PDF filename', item.filename);
    if (!filename || filename === item.filename) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/admin/documents/${item._id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filename }) });
      if (!response.ok) throw new Error((await response.json() as { error?: string }).error || 'Rename failed');
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Rename failed'); }
    finally { setBusy(false); }
  }
  async function remove(item: Item) {
    if (!window.confirm(`Delete ${item.filename}? Linked PDFs cannot be removed.`)) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/admin/documents/${item._id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error((await response.json() as { error?: string }).error || 'Delete failed');
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Delete failed'); }
    finally { setBusy(false); }
  }
  return <main className={css.dataPageWrap}>
    <div className={css.dataHeader}><div><p className={css.eyebrow}>Portfolio data</p><h1>PDF library <span>{items.length}</span></h1><p>Uploaded PDFs are available to resumes and certifications by document ID.</p></div></div>
    <label className={css.formLabel}>Upload a PDF<input className={css.formInput} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file); }} /></label>
    {busy && <p role="status">Updating PDF library…</p>}{error && <p className={css.formError} role="alert">{error}</p>}
    <ul className={css.dataList}>{items.map(item => <li key={item._id} className={css.dataRow}><div className={css.dataCard}><strong>{item.filename}</strong><div className={css.dataBrief}>{Math.ceil(item.size / 1024)} KB · {item.previewMime ? 'Preview ready' : 'No preview'}</div></div><a href={`/api/documents/${item._id}`} target="_blank" rel="noopener noreferrer">Open</a><button type="button" className={css.addBtn} disabled={busy} onClick={() => { void rename(item); }}>Rename</button><button type="button" className={css.rowDelete} disabled={busy} onClick={() => { void remove(item); }}>Delete</button></li>)}</ul>
  </main>;
}
