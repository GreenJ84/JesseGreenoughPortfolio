'use server';
import { recordAdminEvent } from '../_observability/metrics';

import { requireAdmin } from "../_security/session";
import { certificationInput, objectId, offsetInput, filterInput } from "../_security/validation";


import { revalidatePath, updateTag, unstable_cache } from "next/cache";
import { ObjectId, SortDirection, WithId } from "mongodb";

import { Certification } from "../_lib/_types";
import { DB, DB_INFO } from "../_utils/Database";
import { withPdfReference } from '../_lib/pdfDocuments';

const certificationDatabase = DB.collection<Certification>(DB_INFO.collections.CERT);
const cacheScope = [DB_INFO.name, DB_INFO.collections.CERT, 'model-v2'];

export const getCertificationCount = unstable_cache(
  async (): Promise<number> => {
    return await certificationDatabase.countDocuments();
  },
  ['totalCertifications', ...cacheScope],
  { revalidate: 3600, tags: ['totalCertifications'] }
);

const getCertificationsBase = async (
  offset: number = 0,
  sortOption?: object,
  filterOptions?: object,
): Promise<Certification[]> => {
  let sortBase: { [key: string]: SortDirection } = {
    title: 1,
    _id: -1,
  };
  if (sortOption) {
    sortBase = {
      ...sortOption,
      ...sortBase,
    };
  }
  return (await certificationDatabase
    .find(filterOptions ?? {})
    .sort(sortBase)
    .skip(offsetInput(offset))
    .limit(10)
    .toArray())
    .map((cert: WithId<Certification>) => {
      const { _id, ...rest } = cert;
      return { id: _id.toString(), ...rest };
    });
};

export const getTopCertifications = unstable_cache(
  async (): Promise<Certification[]> => {
    return await getCertificationsBase(0, { priority: 1, date: -1 });
  },
  ['topCertifications', ...cacheScope],
  { revalidate: 3600, tags: ['topCertifications'] }
);

export const getAllCertifications = unstable_cache(
  async (offset: number): Promise<Certification[]> => {
    return await getCertificationsBase(offset);
  },
  ['allCertifications', ...cacheScope],
  { revalidate: 3600, tags: ['allCertifications'] }
);

export const getFullAllCertifications = async (): Promise<Certification[]> => {
  await requireAdmin();
  return (await certificationDatabase
    .find({})
    .sort({ priority: 1, date: -1, title: 1 })
    .toArray())
    .map((cert: WithId<Certification>) => {
      const { _id, ...rest } = cert;
      return { id: _id.toString(), ...rest };
    });
};

export const getCertificationFilterOptions = unstable_cache(
  async (): Promise<[string, string]> => {
    const res: {
      brief: string;
      techs: string[];
    }[] = await certificationDatabase
      .find()
      .project<{ brief: string; techs: string[] }>({
        brief: 1,
        techs: 1,
        _id: 0,
      })
      .toArray();

    const issuerMap = new Map<string, number>();
    const techMap = new Map<string, number>();
    res.map((item) => {
      if (issuerMap.has(item.brief)) {
        issuerMap.set(item.brief, issuerMap.get(item.brief)! + 1);
      } else {
        issuerMap.set(item.brief, 1);
      }
      item.techs.forEach((tech) => {
        if (techMap.has(tech)) {
          techMap.set(tech, techMap.get(tech)! + 1);
        } else {
          techMap.set(tech, 1);
        }
      });
    });

    return [
      JSON.stringify(Array.from(issuerMap.entries())),
      JSON.stringify(Array.from(techMap.entries())),
    ];
  },
  ['certificationFilters', ...cacheScope],
  { revalidate: 3600, tags: ['certificationFilters'] }
);

export const getCertificationsByTech = unstable_cache(
  async (tech: string, offset: number = 0): Promise<Certification[]> => {
    return await getCertificationsBase(
      offset,
      { priority: 1, date: -1, title: 1 },
      { techs: filterInput(tech) }
    );
  },
  ['certificationsByTech', ...cacheScope],
  { revalidate: 3600, tags: ['certificationsByTech'] }
);

export const getCertificationsByIssuer = unstable_cache(
  async (issuer: string, offset: number = 0): Promise<Certification[]> => {
    return await getCertificationsBase(
      offset,
      { priority: 1, date: -1, title: 1 },
      { brief: filterInput(issuer) }
    );
  },
  ['certificationsByIssuer', ...cacheScope],
  { revalidate: 3600, tags: ['certificationsByIssuer'] }
);

export const getCertificationsByIssuerAndTech = unstable_cache(
  async (issuer: string, tech: string, offset: number = 0): Promise<Certification[]> =>
    getCertificationsBase(offset, { priority: 1, date: -1, title: 1 }, { brief: filterInput(issuer), techs: filterInput(tech) }),
  ['certificationsByIssuerAndTech', ...cacheScope],
  { revalidate: 3600, tags: ['certificationsByIssuer', 'certificationsByTech'] }
);

export const saveCertification = async (input: unknown) => {
  const admin = await requireAdmin();
  const { id, ...data } = certificationInput(input);
  const write = async () => {
    if (id) {
      const result = await certificationDatabase.updateOne(
        { _id: new ObjectId(id) },
        { $set: data, $unset: { ...(data.document ? {} : { document: '' }), ...(data.image ? {} : { image: '' }) } }
      );
      if (!result.matchedCount) throw new Error('Record not found');
    } else {
      await certificationDatabase.insertOne(data);
    }
  };
  if (data.document) await withPdfReference(data.document, write);
  else await write();
  await recordAdminEvent(admin.username, id ? 'update' : 'create', 'certification', id);
  updateTag('totalCertifications');
  updateTag('allCertifications');
  updateTag('topCertifications');
  updateTag('certificationFilters');
  updateTag('certificationsByTech');
  updateTag('certificationsByIssuer');
};

export const deleteCertification = async (inputId: unknown) => {
  const admin = await requireAdmin();
  const id = objectId(inputId);
  try {
    const result = await certificationDatabase.deleteOne({ _id: new ObjectId(id) });
    if (!result.deletedCount) throw new Error('Record not found');
    revalidatePath('/(management)/admin/data/certifications');
  } catch (error) {
    console.error('Delete certification error:', error);
    throw new Error('Failed to delete certification');
  }
  await recordAdminEvent(admin.username, 'delete', 'certification', id);
  updateTag('totalCertifications');
  updateTag('allCertifications');
  updateTag('topCertifications');
  updateTag('certificationFilters');
  updateTag('certificationsByTech');
  updateTag('certificationsByIssuer');
};
