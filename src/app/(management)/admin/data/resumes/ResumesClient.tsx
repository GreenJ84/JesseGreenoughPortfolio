'use client';
import type { Resume, PdfDocumentOption } from '@/app/_lib/_types';
import { getAllResumes, deleteResume } from '@/app/_actions/resumeAdminService';
import DataStatus from '../_components/DataStatus';
import useDataManager from '../_components/useDataManager';
import FormModal from '../_components/FormModal';
import PortfolioDataList from '../_components/PortfolioDataList';
import ResumeForm from './ResumeForm';
import css from '../_components/DataPage.module.css';

export default function ResumesClient({ pdfDocuments }: { pdfDocuments: PdfDocumentOption[] }) {
  const { loading, error, refresh, afterMutation, items, selected, showModal, openModal, closeModal } = useDataManager<Resume>(getAllResumes);
  return <main className={css.dataPageWrap}>
    <div className={css.dataHeader}><div><p className={css.eyebrow}>Portfolio data</p><h1>Resumes <span>{items.length}</span></h1><p>Manage downloads, previews, and the versions visitors can choose.</p></div><button type="button" className={css.newBtn} disabled={loading} onClick={() => openModal()}>+ New resume</button></div>
    <DataStatus loading={loading} error={error} refresh={refresh} />
    <PortfolioDataList items={items} openModal={openModal} itemLabel={item => item.title} searchText={item => [item.title, item.brief, ...item.categories].join(' ')} onDelete={async item => { if (item.id) { await deleteResume(item.id); await afterMutation(); } }} itemDisplay={item => <><strong>{item.title}</strong><div className={css.dataBrief}>{item.categories.join(', ')}</div></>} />
    {showModal && <FormModal title={selected ? 'Edit Resume' : 'New Resume'} onClose={closeModal}><ResumeForm initial={selected} pdfDocuments={pdfDocuments} onClose={closeModal} onSaved={afterMutation} /></FormModal>}
  </main>;
}
