import React, { useState } from 'react';
import {
  Check,
  Copy,
  Edit2,
  FolderPlus,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import { ProjectSummary, ThemeId } from '../types/family';
import { APP_THEMES, getTheme } from '../utils/themes';

interface ProjectManagerModalProps {
  projects: ProjectSummary[];
  activeProjectId: string;
  activeThemeId?: ThemeId;
  onActivateProject: (id: string) => Promise<void>;
  onCreateProject: (params: {
    familyName: string;
    seedSample: boolean;
    themeId: ThemeId;
  }) => Promise<void>;
  onRenameProject: (id: string, familyName: string) => Promise<void>;
  onDuplicateProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onClose: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  projects,
  activeProjectId,
  activeThemeId,
  onActivateProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onClose,
}) => {
  const theme = getTheme(activeThemeId);
  const [newName, setNewName] = useState('');
  const [newTheme, setNewTheme] = useState<ThemeId>(activeThemeId ?? 'emerald');
  const [seedSample, setSeedSample] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Enter a project or family name first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreateProject({ familyName: trimmed, seedSample, themeId: newTheme });
      setNewName('');
      setSeedSample(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (id: string) => {
    const trimmed = editValue.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onRenameProject(id, trimmed);
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Multiple Family Projects"
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-slate-700" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Family Projects
              </h2>
              <p className="text-xs text-slate-500">
                Keep separate family trees (e.g. paternal, maternal, or clan branches) and switch anytime
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* Existing Projects List */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Projects ({projects.length})
            </div>

            {projects.map((proj) => {
              const isActive = proj.id === activeProjectId;
              const projTheme = getTheme(proj.themeId);
              const isEditing = editingId === proj.id;
              const isDeleting = confirmDeleteId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isActive
                      ? `${theme.softBg} ${theme.softBorder}`
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-white shadow-xs"
                        style={{ backgroundColor: projTheme.swatch }}
                        title={`Theme: ${projTheme.name}`}
                      />
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              aria-label="Rename project"
                              className="px-2.5 py-1 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-600"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(proj.id)}
                              disabled={busy}
                              className={`px-2.5 py-1 text-xs font-semibold text-white rounded-lg cursor-pointer ${theme.primaryBg}`}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {proj.familyName}
                              </span>
                              {isActive && (
                                <span className="text-[11px] font-semibold text-slate-700">
                                  · Active
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                              {proj.memberCount} members · Theme: {projTheme.name}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onActivateProject(proj.id);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className={`px-3 py-1.5 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1 cursor-pointer ${theme.primaryBg} ${theme.primaryHover}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditValue(proj.familyName);
                          }}
                          aria-label={`Rename ${proj.familyName}`}
                          title="Rename project"
                          className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onDuplicateProject(proj.id);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          aria-label={`Duplicate ${proj.familyName}`}
                          title="Duplicate project"
                          className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(isDeleting ? null : proj.id)
                            }
                            aria-label={`Delete ${proj.familyName}`}
                            title="Delete project"
                            className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isDeleting && (
                    <div className="mt-3 pt-2.5 border-t border-rose-200 flex items-center justify-between gap-2 text-xs">
                      <span className="text-rose-800 font-medium">
                        Delete "{proj.familyName}" permanently?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onDeleteProject(proj.id);
                              setConfirmDeleteId(null);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1 bg-rose-600 text-white font-semibold rounded-lg cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Create New Project Form */}
          <form
            onSubmit={handleCreate}
            className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FolderPlus className="w-4 h-4 text-slate-700" />
              <span>Create New Family Project</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-project-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Project / Family Name
                </label>
                <input
                  id="new-project-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Maternal Lineage, Mathew Clan"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-600"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1">
                  Color Theme
                </span>
                <div className="flex items-center gap-2 pt-1">
                  {(Object.keys(APP_THEMES) as ThemeId[]).map((tid) => {
                    const t = APP_THEMES[tid];
                    const selected = newTheme === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => setNewTheme(tid)}
                        title={t.name}
                        aria-label={`Select ${t.name} theme`}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          selected
                            ? 'border-slate-900 scale-110'
                            : 'border-white shadow-xs opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: t.swatch }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={seedSample}
                onChange={(e) => setSeedSample(e.target.checked)}
                className="accent-slate-800"
              />
              <span>Pre-fill with 19-person sample family template</span>
            </label>

            {error && <p className="text-xs text-rose-700 font-medium">{error}</p>}

            <div>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl cursor-pointer ${theme.primaryBg} ${theme.primaryHover}`}
              >
                Create & Switch Project
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
