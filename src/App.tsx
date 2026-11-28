import { useCallback, useEffect, useState } from 'react';
import { createSeedFamilyStore } from './data/seedFamily';
import {
  FamilyStore,
  MultiProjectState,
  Person,
  ProjectSummary,
  SubmissionEntry,
  ThemeId,
  TreeDesignMode,
} from './types/family';
import { reorderPerson } from './utils/familyLogic';
import { DirectoryView } from './components/DirectoryView';
import { ExportBackupModal } from './components/ExportBackupModal';
import { FamilyFactsView } from './components/FamilyFactsView';
import { PersonFormModal } from './components/PersonFormModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { PublicCollectForm } from './components/PublicCollectForm';
import { RelationshipFinderView } from './components/RelationshipFinderView';
import { RelativeCollectView } from './components/RelativeCollectView';
import { ActiveTab, TopNav } from './components/TopNav';
import { BottomToolbox } from './components/BottomToolbox';
import { TreeCanvasView } from './components/TreeCanvasView';

const LOCAL_CACHE_KEY = 'human_connect_store_v3';
const TREE_DESIGN_CACHE_KEY = 'human_connect_tree_design_v1';
const VALID_TREE_DESIGNS: TreeDesignMode[] = [
  'normal',
  'circle_design',
  'circle',
  'dream',
  'cosmic',
  'silhouette',
];

function safeReadTreeDesign(): TreeDesignMode {
  try {
    const raw = localStorage.getItem(TREE_DESIGN_CACHE_KEY);
    if (raw && VALID_TREE_DESIGNS.includes(raw as TreeDesignMode)) {
      return raw as TreeDesignMode;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'normal';
}

function safeWriteTreeDesign(design: TreeDesignMode): void {
  try {
    localStorage.setItem(TREE_DESIGN_CACHE_KEY, design);
  } catch {
    // Ignore storage quota or third-party iframe SecurityError
  }
}

function normalizeClientStore(raw: unknown): FamilyStore {
  const seed = createSeedFamilyStore();
  if (!raw || typeof raw !== 'object') return seed;
  const obj = raw as Partial<FamilyStore>;
  return {
    familyName: typeof obj.familyName === 'string' && obj.familyName.trim() ? obj.familyName : seed.familyName,
    themeId: obj.themeId ?? 'emerald',
    backgroundImage: obj.backgroundImage ?? null,
    backgroundOpacity:
      typeof obj.backgroundOpacity === 'number' && !Number.isNaN(obj.backgroundOpacity)
        ? obj.backgroundOpacity
        : 0.25,
    people: Array.isArray(obj.people) ? obj.people : [],
    parentLinks: Array.isArray(obj.parentLinks) ? obj.parentLinks : [],
    spouseLinks: Array.isArray(obj.spouseLinks) ? obj.spouseLinks : [],
    collectionLinks: Array.isArray(obj.collectionLinks) ? obj.collectionLinks : [],
    pendingSubmissions: Array.isArray(obj.pendingSubmissions) ? obj.pendingSubmissions : [],
  };
}

function safeReadLocalCache(): FamilyStore | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeClientStore(parsed);
  } catch {
    return null;
  }
}

function safeWriteLocalCache(data: FamilyStore): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or third-party iframe SecurityError
  }
}

export default function App() {
  const urlToken = new URLSearchParams(window.location.search).get('collect');

  const [store, setStore] = useState<FamilyStore>(() => createSeedFamilyStore());
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('alapatt-heritage');
  const [loading, setLoading] = useState(!urlToken);
  const [activeTab, setActiveTab] = useState<ActiveTab>('directory');
  const [focusPersonId, setFocusPersonId] = useState<number>(1);
  const [treeDesign, setTreeDesign] = useState<TreeDesignMode>(() =>
    safeReadTreeDesign(),
  );
  const [bisectedCouples, setBisectedCouples] = useState(false);

  const handleChangeTreeDesign = useCallback((nextDesign: TreeDesignMode) => {
    setTreeDesign(nextDesign);
    safeWriteTreeDesign(nextDesign);
  }, []);
  const [hideInLaws, setHideInLaws] = useState(false);

  const [editingPersonId, setEditingPersonId] = useState<number | null | undefined>(
    undefined,
  );
  const [showExportModal, setShowExportModal] = useState(false);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [previewCollectToken, setPreviewCollectToken] = useState<string | null>(
    urlToken,
  );

  const loadProjects = useCallback(async () => {
    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const data = (await res.json()) as MultiProjectState;
        setActiveProjectId(data.activeProjectId);
        setProjects(data.projects);
      }
    } catch {
      // Ignore offline
    }
  }, []);

  const loadFamily = useCallback(async () => {
    try {
      const [famRes, projRes] = await Promise.all([
        fetch('/api/family'),
        fetch('/api/projects'),
      ]);
      if (projRes.ok) {
        const pData = (await projRes.json()) as MultiProjectState;
        setActiveProjectId(pData.activeProjectId);
        setProjects(pData.projects);
      }
      if (famRes.ok) {
        const raw = await famRes.json();
        const data = normalizeClientStore(raw);
        setStore(data);
        safeWriteLocalCache(data);
        setFocusPersonId((prev) =>
          data.people.length === 0
            ? 0
            : data.people.some((p) => p.id === prev)
            ? prev
            : data.people[0].id,
        );
        setLoading(false);
        return;
      }
    } catch {
      // Fallback to local cache below
    }
    const cached = safeReadLocalCache();
    if (cached) {
      setStore(cached);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!previewCollectToken) {
      loadFamily();
    }
  }, [previewCollectToken, loadFamily]);

  const persistStore = useCallback(
    (updater: (prev: FamilyStore) => FamilyStore) => {
      setStore((prev) => {
        const next = updater(prev);
        safeWriteLocalCache(next);
        fetch('/api/family', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        })
          .then(() => {
            setProjects((curr) =>
              curr.map((proj) =>
                proj.id === activeProjectId
                  ? {
                      ...proj,
                      familyName: next.familyName,
                      memberCount: next.people.length,
                      themeId: next.themeId ?? 'emerald',
                    }
                  : proj,
              ),
            );
          })
          .catch(() => {});
        return next;
      });
    },
    [activeProjectId],
  );

  const handleSavePerson = useCallback(
    (input: Omit<Person, 'id' | 'sortOrder'> & { id?: number }): number => {
      let assignedId = input.id ?? 0;
      if (!assignedId) {
        assignedId =
          store.people.reduce((max, p) => (p.id > max ? p.id : max), 0) + 1;
      }
      const nextOrder =
        store.people.reduce((max, p) => (p.sortOrder > max ? p.sortOrder : max), 0) + 1;

      persistStore((prev) => {
        const exists = prev.people.some((p) => p.id === assignedId);
        if (exists) {
          return {
            ...prev,
            people: prev.people.map((p) =>
              p.id === assignedId ? { ...p, ...input, id: assignedId } : p,
            ),
          };
        }
        return {
          ...prev,
          people: [
            ...prev.people,
            { ...input, id: assignedId, sortOrder: nextOrder },
          ],
        };
      });

      setFocusPersonId(assignedId);
      return assignedId;
    },
    [store.people, persistStore],
  );

  const handleDeletePerson = useCallback(
    (personId: number) => {
      persistStore((prev) => {
        const remaining = prev.people.filter((p) => p.id !== personId);
        if (focusPersonId === personId) {
          setFocusPersonId(remaining.length > 0 ? remaining[0].id : 0);
        }
        return {
          ...prev,
          people: remaining,
          parentLinks: prev.parentLinks.filter(
            (l) => l.parentId !== personId && l.childId !== personId,
          ),
          spouseLinks: prev.spouseLinks.filter(
            (s) => s.personA !== personId && s.personB !== personId,
          ),
        };
      });
    },
    [focusPersonId, persistStore],
  );

  const handleAddParent = useCallback(
    (parentId: number, childId: number) => {
      if (parentId === childId) return;
      persistStore((prev) => {
        const exists = prev.parentLinks.some(
          (l) => l.parentId === parentId && l.childId === childId,
        );
        if (exists) return prev;
        return {
          ...prev,
          parentLinks: [...prev.parentLinks, { parentId, childId }],
        };
      });
    },
    [persistStore],
  );

  const handleRemoveParent = useCallback(
    (parentId: number, childId: number) => {
      persistStore((prev) => ({
        ...prev,
        parentLinks: prev.parentLinks.filter(
          (l) => !(l.parentId === parentId && l.childId === childId),
        ),
      }));
    },
    [persistStore],
  );

  const handleAddSpouse = useCallback(
    (aId: number, bId: number) => {
      if (aId === bId) return;
      const personA = Math.min(aId, bId);
      const personB = Math.max(aId, bId);
      persistStore((prev) => {
        const exists = prev.spouseLinks.some(
          (s) => s.personA === personA && s.personB === personB,
        );
        if (exists) return prev;
        return {
          ...prev,
          spouseLinks: [...prev.spouseLinks, { personA, personB, divorced: false }],
        };
      });
    },
    [persistStore],
  );

  const handleRemoveSpouse = useCallback(
    (aId: number, bId: number) => {
      const personA = Math.min(aId, bId);
      const personB = Math.max(aId, bId);
      persistStore((prev) => ({
        ...prev,
        spouseLinks: prev.spouseLinks.filter(
          (s) => !(s.personA === personA && s.personB === personB),
        ),
      }));
    },
    [persistStore],
  );

  const handleSetDivorced = useCallback(
    (aId: number, bId: number, divorced: boolean) => {
      const personA = Math.min(aId, bId);
      const personB = Math.max(aId, bId);
      persistStore((prev) => ({
        ...prev,
        spouseLinks: prev.spouseLinks.map((s) =>
          s.personA === personA && s.personB === personB ? { ...s, divorced } : s,
        ),
      }));
    },
    [persistStore],
  );

  const handleMoveOrder = useCallback(
    (personId: number, direction: 'left' | 'right') => {
      persistStore((prev) => ({
        ...prev,
        people: reorderPerson(
          prev.people,
          personId,
          direction,
          prev.parentLinks,
          prev.spouseLinks,
        ),
      }));
    },
    [persistStore],
  );

  const handleUpdateManualPos = useCallback(
    (personId: number, x: number | null, y: number | null) => {
      persistStore((prev) => ({
        ...prev,
        people: prev.people.map((p) =>
          p.id === personId ? { ...p, manualX: x, manualY: y } : p,
        ),
      }));
    },
    [persistStore],
  );

  const handleResetManualPositions = useCallback(() => {
    persistStore((prev) => ({
      ...prev,
      people: prev.people.map((p) => ({ ...p, manualX: null, manualY: null })),
    }));
  }, [persistStore]);

  const handleChangeTheme = useCallback(
    (themeId: ThemeId) => {
      persistStore((prev) => ({ ...prev, themeId }));
    },
    [persistStore],
  );

  const handleChangeBackgroundImage = useCallback(
    (dataUrl: string | null) => {
      persistStore((prev) => ({ ...prev, backgroundImage: dataUrl }));
    },
    [persistStore],
  );

  const handleChangeBackgroundOpacity = useCallback(
    (opacity: number) => {
      persistStore((prev) => ({ ...prev, backgroundOpacity: opacity }));
    },
    [persistStore],
  );

  const applyProjectResponse = useCallback(
    (data: MultiProjectState & { store: FamilyStore }) => {
      const normalized = normalizeClientStore(data.store);
      setActiveProjectId(data.activeProjectId);
      setProjects(Array.isArray(data.projects) ? data.projects : []);
      setStore(normalized);
      setFocusPersonId(normalized.people[0]?.id ?? 0);
      safeWriteLocalCache(normalized);
    },
    [],
  );

  const handleActivateProject = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}/activate`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        applyProjectResponse(data);
        setShowProjectsModal(false);
      }
    },
    [applyProjectResponse],
  );

  const handleCreateProject = useCallback(
    async (params: { familyName: string; seedSample: boolean; themeId: ThemeId }) => {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error('Could not create project');
      const data = await res.json();
      applyProjectResponse(data);
      setShowProjectsModal(false);
    },
    [applyProjectResponse],
  );

  const handleRenameProject = useCallback(
    async (id: string, familyName: string) => {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ familyName }),
      });
      if (res.ok) {
        const data = await res.json();
        setActiveProjectId(data.activeProjectId);
        setProjects(data.projects);
        setStore(data.store);
      }
    },
    [],
  );

  const handleDuplicateProject = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        applyProjectResponse(data);
      }
    },
    [applyProjectResponse],
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        applyProjectResponse(data);
      }
    },
    [applyProjectResponse],
  );

  const handleCreateCollectionLink = useCallback(
    async (branchRootId: number | null): Promise<string> => {
      const res = await fetch('/api/collection-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchRootId }),
      });
      const data = await res.json();
      if (data.store) setStore(data.store);
      return data.link.token;
    },
    [],
  );

  const handleApproveSubmission = useCallback(
    async (submissionId: string, editedEntries: SubmissionEntry[]) => {
      const res = await fetch(
        `/api/submissions/${encodeURIComponent(submissionId)}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: editedEntries }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeClientStore(data.store);
        setStore(normalized);
        loadProjects();
        safeWriteLocalCache(normalized);
      }
    },
    [loadProjects],
  );

  const handleRejectSubmission = useCallback(async (submissionId: string) => {
    const res = await fetch(
      `/api/submissions/${encodeURIComponent(submissionId)}/reject`,
      { method: 'POST' },
    );
    if (res.ok) {
      const data = await res.json();
      const normalized = normalizeClientStore(data.store);
      setStore(normalized);
      safeWriteLocalCache(normalized);
    }
  }, []);

  const handleRestoreBackup = useCallback(
    async (restored: FamilyStore) => {
      const normalized = normalizeClientStore(restored);
      const res = await fetch('/api/family', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      });
      if (!res.ok) {
        throw new Error('Could not save restored backup to server.');
      }
      setStore(normalized);
      safeWriteLocalCache(normalized);
      loadProjects();
      if (normalized.people.length > 0) {
        setFocusPersonId(normalized.people[0].id);
      }
    },
    [loadProjects],
  );

  if (previewCollectToken) {
    return (
      <PublicCollectForm
        token={previewCollectToken}
        onExitPreview={
          urlToken
            ? undefined
            : () => {
                setPreviewCollectToken(null);
                loadFamily();
              }
        }
      />
    );
  }

  const pendingCount = (store.pendingSubmissions ?? []).filter(
    (s) => s.status === 'pending',
  ).length;

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-slate-900">
      <TopNav
        activeTab={activeTab}
        familyName={store.familyName}
        memberCount={store.people.length}
        themeId={store.themeId}
        treeDesign={treeDesign}
        backgroundImage={store.backgroundImage}
        backgroundOpacity={store.backgroundOpacity}
        onSelectTab={setActiveTab}
        onChangeTreeDesign={handleChangeTreeDesign}
        onChangeTheme={handleChangeTheme}
        onChangeBackgroundImage={handleChangeBackgroundImage}
        onChangeBackgroundOpacity={handleChangeBackgroundOpacity}
      />

      <main className="pb-24">
        {loading ? (
          <div className="max-w-7xl mx-auto px-6 py-16 text-center text-sm text-slate-500">
            Loading family database...
          </div>
        ) : activeTab === 'directory' ? (
          <DirectoryView
            store={store}
            projectCount={Math.max(1, projects.length)}
            onOpenTree={(id) => {
              setFocusPersonId(id);
              setActiveTab('tree');
            }}
            onEditPerson={(id) => setEditingPersonId(id)}
            onOpenProjects={() => setShowProjectsModal(true)}
            onAddPerson={() => setEditingPersonId(null)}
          />
        ) : activeTab === 'tree' ? (
          <TreeCanvasView
            store={store}
            focusPersonId={focusPersonId}
            design={treeDesign}
            bisectedCouples={bisectedCouples}
            hideInLaws={hideInLaws}
            onChangeBisectedCouples={setBisectedCouples}
            onChangeHideInLaws={setHideInLaws}
            onSelectPerson={(id) => setFocusPersonId(id)}
            onEditPerson={(id) => setEditingPersonId(id)}
            onMoveOrder={handleMoveOrder}
            onUpdateManualPos={handleUpdateManualPos}
            onResetManualPositions={handleResetManualPositions}
          />
        ) : activeTab === 'relations' ? (
          <RelationshipFinderView
            store={store}
            onOpenTree={(id) => {
              setFocusPersonId(id);
              setActiveTab('tree');
            }}
          />
        ) : activeTab === 'collect' ? (
          <RelativeCollectView
            store={store}
            onCreateCollectionLink={handleCreateCollectionLink}
            onApproveSubmission={handleApproveSubmission}
            onRejectSubmission={handleRejectSubmission}
            onOpenCollectPreview={(token) => setPreviewCollectToken(token)}
          />
        ) : (
          <FamilyFactsView
            store={store}
            onOpenTree={(id) => {
              setFocusPersonId(id);
              setActiveTab('tree');
            }}
          />
        )}
      </main>

      <BottomToolbox
        activeTab={activeTab}
        pendingCount={pendingCount}
        themeId={store.themeId}
        onSelectTab={setActiveTab}
        onOpenExport={() => setShowExportModal(true)}
      />

      {editingPersonId !== undefined && (
        <PersonFormModal
          personId={editingPersonId}
          store={store}
          onSavePerson={handleSavePerson}
          onDeletePerson={handleDeletePerson}
          onAddParent={handleAddParent}
          onRemoveParent={handleRemoveParent}
          onAddSpouse={handleAddSpouse}
          onRemoveSpouse={handleRemoveSpouse}
          onSetDivorced={handleSetDivorced}
          onClose={() => setEditingPersonId(undefined)}
        />
      )}

      {showExportModal && (
        <ExportBackupModal
          store={store}
          activeDesign={treeDesign}
          activeBisectedCouples={bisectedCouples}
          activeHideInLaws={hideInLaws}
          onRestoreBackup={handleRestoreBackup}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showProjectsModal && (
        <ProjectManagerModal
          projects={projects}
          activeProjectId={activeProjectId}
          activeThemeId={store.themeId}
          onActivateProject={handleActivateProject}
          onCreateProject={handleCreateProject}
          onRenameProject={handleRenameProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onClose={() => setShowProjectsModal(false)}
        />
      )}
    </div>
  );
}
