import { FamilyStore } from '../types/family';

export interface BackupBundle {
  format: 'human-connect-backup';
  version: 2;
  exportedAt: string;
  store: FamilyStore;
}

export function downloadBackupFile(store: FamilyStore): void {
  const bundle: BackupBundle = {
    format: 'human-connect-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    store,
  };
  const jsonText =
    store.people.length > 500
      ? JSON.stringify(bundle)
      : JSON.stringify(bundle, null, 2);
  const blob = new Blob([jsonText], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (store.familyName || 'human_connect')
    .toLowerCase()
    .replace(/\s+/g, '_');
  a.href = url;
  a.download = `${slug}_backup_${new Date().toISOString().slice(0, 10)}.hcbackup.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function parseBackupFile(rawText: string): FamilyStore {
  const parsed = JSON.parse(rawText);
  const candidate: FamilyStore =
    parsed?.format === 'human-connect-backup' && parsed?.store
      ? parsed.store
      : parsed;

  if (
    !candidate ||
    !Array.isArray(candidate.people) ||
    !Array.isArray(candidate.parentLinks) ||
    !Array.isArray(candidate.spouseLinks)
  ) {
    throw new Error('Invalid Human Connect backup file');
  }

  return {
    familyName: typeof candidate.familyName === 'string' ? candidate.familyName : 'Restored Family',
    themeId: candidate.themeId ?? 'emerald',
    backgroundImage: candidate.backgroundImage ?? null,
    backgroundOpacity:
      typeof candidate.backgroundOpacity === 'number' && !Number.isNaN(candidate.backgroundOpacity)
        ? candidate.backgroundOpacity
        : 0.25,
    people: candidate.people.map((p, idx) => ({
      ...p,
      id: Number(p.id),
      name: String(p.name || 'Unnamed'),
      gender: p.gender === 'F' ? 'F' : 'M',
      passedAway: Boolean(p.passedAway),
      sortOrder: typeof p.sortOrder === 'number' ? p.sortOrder : idx + 1,
    })),
    parentLinks: candidate.parentLinks.map((l) => ({
      parentId: Number(l.parentId),
      childId: Number(l.childId),
    })),
    spouseLinks: candidate.spouseLinks.map((s) => ({
      personA: Number(s.personA),
      personB: Number(s.personB),
      divorced: Boolean(s.divorced),
    })),
    collectionLinks: Array.isArray(candidate.collectionLinks) ? candidate.collectionLinks : [],
    pendingSubmissions: Array.isArray(candidate.pendingSubmissions)
      ? candidate.pendingSubmissions
      : [],
  };
}
