export type Gender = 'M' | 'F';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'O+' | 'O-' | 'AB+' | 'AB-';

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export type ThemeId = 'emerald' | 'royal' | 'ocean' | 'sunset' | 'slate';

export interface Person {
  id: number;
  name: string;
  gender: Gender;
  photo?: string;
  blood?: string;
  house?: string;
  nick?: string;
  phone?: string;
  birthDate?: string;
  deathDate?: string;
  passedAway: boolean;
  sortOrder: number;
  manualX?: number | null;
  manualY?: number | null;
}

export interface ParentLink {
  parentId: number;
  childId: number;
}

export interface SpouseLink {
  personA: number;
  personB: number;
  divorced: boolean;
}

export interface CollectionLink {
  token: string;
  familyName: string;
  branchRootId: number | null;
  branchRootName: string;
  createdAt: string;
}

export interface SubmissionEntry {
  tempId: string;
  name: string;
  gender: Gender;
  blood?: string;
  house?: string;
  nick?: string;
  phone?: string;
  birthDate?: string;
  deathDate?: string;
  passedAway: boolean;
  photo?: string;
  relationType: 'child' | 'spouse' | 'parent' | 'independent';
  relationToExistingId?: number | null;
  relationToTempId?: string | null;
}

export interface PendingSubmission {
  id: string;
  token: string;
  branchRootId: number | null;
  branchRootName: string;
  submittedBy: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  entries: SubmissionEntry[];
}

export interface FamilyStore {
  familyName: string;
  themeId?: ThemeId;
  backgroundImage?: string | null;
  backgroundOpacity?: number;
  people: Person[];
  parentLinks: ParentLink[];
  spouseLinks: SpouseLink[];
  collectionLinks: CollectionLink[];
  pendingSubmissions: PendingSubmission[];
}

export interface ProjectSummary {
  id: string;
  familyName: string;
  memberCount: number;
  themeId: ThemeId;
  updatedAt: string;
}

export interface MultiProjectState {
  activeProjectId: string;
  projects: ProjectSummary[];
}

export type TreeDesignMode = 'normal' | 'circle_design' | 'circle' | 'dream' | 'cosmic' | 'silhouette';

export type PdfQuality = 'medium' | 'high' | 'premium';

export interface ExportPrivacyOptions {
  hideName: boolean;
  hideHouse: boolean;
  hideBlood: boolean;
  hidePhone: boolean;
  hideNick: boolean;
  hidePassedAway: boolean;
  hideLadiesPhotos: boolean;
}

export interface PdfExportConfig extends ExportPrivacyOptions {
  familyName: string;
  singlePage: boolean;
  design: TreeDesignMode;
  bisectedCouples: boolean;
  hideInLaws: boolean;
  quality: PdfQuality;
  scope: 'whole' | 'branch';
  branchRootId: number | null;
  themeId?: ThemeId;
}

export interface ViewerExportConfig extends ExportPrivacyOptions {
  familyName: string;
  scope: 'whole' | 'branch';
  branchRootId: number | null;
}
