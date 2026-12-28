/** @format */

import { offsetInput, filterInput } from "../../_security/validation";

import { unstable_cache } from "next/cache";
import { WithId } from "mongodb";
import type { Resume } from '@/app/_lib/_types';

import { DB, DB_INFO } from "../../_utils/Database";

const resumeDatabase = DB.collection<Resume>(DB_INFO.collections.RES);
const cacheScope = [DB_INFO.name, DB_INFO.collections.RES, 'model-v2'];

const getResumeItems = async (offset: number, filterOptions?: object, limit = 5) => {
  return (
    await resumeDatabase
      .find(filterOptions ?? {})
      .sort({ _id: -1 })
      .skip(offsetInput(offset))
      .limit(limit)
      .toArray()
  ).map((resume: WithId<Resume>) => {
    const { _id, ...rest } = resume;
    return { id: _id.toString(),...rest } as Resume;
  });
}

export const getResumeCount = unstable_cache(
  async (): Promise<number> => {
    return await resumeDatabase.countDocuments();
  },
  ['totalResumes', ...cacheScope],
  { revalidate: 60, tags: ['totalResumes'] }
);

export const getResumes = unstable_cache(
  async (
    offset: number = 0
  ): Promise<Resume[]> => {
    return await getResumeItems(offset);
  },
  ['resumes', ...cacheScope],
  { revalidate: 60, tags: ['resumes'] }
);

export const getTopResumes = unstable_cache(
  async (offset: number = 0): Promise<Resume[]> => offset >= 10 ? [] : getResumeItems(offset, undefined, Math.min(5, 10 - offset)),
  ['topResumes', ...cacheScope],
  { revalidate: 60, tags: ['resumes'] }
);

export const getResumeFilterOptions =  unstable_cache(
  async (): Promise<string> => {
    const counts = await resumeDatabase.aggregate<{ _id: string; count: number }>([
      { $unwind: '$categories' },
      { $group: { _id: '$categories', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray();
    return JSON.stringify(counts.map(item => [item._id, item.count]));
  },
  ['resumeFilterOptions', ...cacheScope],
  { revalidate: 60, tags: ['resumeFilterOptions'] }
);


export const getResumesByCategory = unstable_cache(
  async (category: string, offset: number = 0) => {
    return await getResumeItems(offset, {
      categories: filterInput(category),
    });
  },
  ['resumesByCategory', ...cacheScope],
  { revalidate: 60, tags: ['resumes'] }
);
