// Shared persisted fields. Concrete resources make their own stored fields required.
export interface BaseItem {
  id?: string;
  title: string;
  brief: string;
}

// Public reference to a stored PDF. Binary data stays in the server-only model.
export interface PdfDocument {
  _id: string;
  filename: string;
  mimeType: 'application/pdf';
  size: number;
  sha256: string;
  createdAt: Date;
}

export type PdfDocumentOption = Pick<PdfDocument, '_id' | 'filename' | 'size'> & { createdAt: string };

export type PortfolioData = Project | Certification | Education | Work | Skill | Resume;

export interface Resume extends BaseItem {
  document: PdfDocument['_id'];
  previewImage?: string;
  categories: string[];
}

export interface Skill extends BaseItem {
  iconKey: string;
  category: string;
  name: string;
  rating: number;
  sortOrder: number;
  visible: boolean;
}


export interface Project extends BaseItem {
  image: string;
  description: string;
  priority: number;
  date: string;
  deployed_url: string;
  github_url: string;
  categories: string[];
  key_techs: string[];
}

export interface Certification extends BaseItem {
  image?: string;
  verificationUrl: string;
  document?: PdfDocument['_id'];
  description: string;
  priority: number;
  date: string;
  techs: string[];
}

export interface Education extends BaseItem {
  logo?: string;
  description: string;
  url: string;
  start_date: Date;
  end_date?: Date;
  details: string[];
}

export interface Work extends BaseItem {
  logo?: string;
  primary: boolean;
  location: string;
  start_date: string;
  end_date?: string;
  details: string[];
}
// Browser/API dates are UTC date-only strings, while MongoDB keeps BSON Dates.
export type EducationDTO = Omit<Education, 'id' | 'start_date' | 'end_date'> & {
  id: string;
  start_date: string;
  end_date?: string;
};
