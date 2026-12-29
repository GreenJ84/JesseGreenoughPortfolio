'use client';

import { useState } from 'react';
import type { Skill } from '@/app/_lib/_types';
import { skillCategories, skillIconKeys } from '@/app/_lib/skillCatalog';
import { saveSkill, deleteSkill } from '@/app/_actions/skillService';
import TechnicalSkill from '@/app/(portfolio)/skills/_components/TechnicalSkill';
import { FormActionButtons, useFormMutation } from '../_components/FormModal';
import ResourceJsonImport from '../_components/ResourceJsonImport';
import { skillInput } from '@/app/_security/validation';
import css from '../_components/DataPage.module.css';

export default function SkillForm({ initial, onClose, onSaved }: { initial?: Skill; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Skill>(initial ?? { category: 'languages', title: '', name: '', brief: '', iconKey: 'Rust', rating: 3, sortOrder: 0, visible: true });
  const [ratingDraft, setRatingDraft] = useState(String(form.rating));
  const [orderDraft, setOrderDraft] = useState(String(form.sortOrder));
  const [jsonMode, setJsonMode] = useState(false);
  const mutation = useFormMutation();
  const save = async () => { if (!jsonMode) await mutation.run('save', () => saveSkill(form), onSaved); };
  const remove = async (id: string) => mutation.run('delete', () => deleteSkill(id), onSaved);
  return <form className={css.dataForm} action={save}>
    <ResourceJsonImport value={form} validate={skillInput} onApply={value => { setForm(value); setRatingDraft(String(value.rating)); setOrderDraft(String(value.sortOrder)); }} onModeChange={setJsonMode} />
    <fieldset hidden={jsonMode} disabled={mutation.pending} className={css.formFields}>
      <label className={css.formLabel}>Name*
        <input className={css.formInput} value={form.title} onChange={event => setForm({ ...form, title: event.target.value, name: event.target.value })} required maxLength={100} />
      </label>
      <label className={css.formLabel}>Group*
        <select className={css.formInput} value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{skillCategories.map(category => <option key={category} value={category}>{category.replaceAll('_', ' ')}</option>)}</select>
      </label>
      <label className={css.formLabel}>Rating (1 = have used, 5 = expert)*
        <input className={css.formInput} type="number" min={1} max={5} step={1} value={ratingDraft} onChange={event => { const value = event.target.value; setRatingDraft(value); if (value !== '') setForm(previous => ({ ...previous, rating: Number(value) })); }} required />
      </label>
      <label className={css.formLabel}>Display order*
        <input className={css.formInput} type="number" min={0} max={10000} step={1} value={orderDraft} onChange={event => { const value = event.target.value; setOrderDraft(value); if (value !== '') setForm(previous => ({ ...previous, sortOrder: Number(value) })); }} required />
      </label>
      <label className={css.formLabel}>Icon*
        <select className={css.formInput} value={form.iconKey} onChange={event => setForm({ ...form, iconKey: event.target.value })}>{skillIconKeys.map(key => <option key={key} value={key}>{key}</option>)}</select>
      </label>
      <label className={css.formLabel}>Visibility
        <select className={css.formInput} value={String(form.visible)} onChange={event => setForm({ ...form, visible: event.target.value === 'true' })}><option value="true">Visible publicly</option><option value="false">Hidden</option></select>
      </label>
      {form.title && <div className={css.wideField} aria-label="Public skill preview"><p>Public preview</p><ul className={css.skillPreviewList}><TechnicalSkill {...form} /></ul></div>}
      <FormActionButtons id={form.id} onClose={onClose} onDelete={remove} />
    </fieldset>
  </form>;
}
