import React, { useMemo, useState } from 'react';
import { Edit3, GitBranch, Layers, Plus, Search } from 'lucide-react';
import { FamilyStore, Person } from '../types/family';
import { computeGenerations } from '../utils/familyLogic';
import { getTheme } from '../utils/themes';
import { FamilyLegend, PersonAvatar } from './PersonAvatar';

interface DirectoryViewProps {
  store: FamilyStore;
  projectCount: number;
  onOpenTree: (personId: number) => void;
  onEditPerson: (personId: number) => void;
  onOpenProjects: () => void;
  onAddPerson: () => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  store,
  projectCount,
  onOpenTree,
  onEditPerson,
  onOpenProjects,
  onAddPerson,
}) => {
  const theme = getTheme(store.themeId);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'living' | 'late'>('all');
  const [visibleLimit, setVisibleLimit] = useState(80);

  const generations = useMemo(
    () => computeGenerations(store.people, store.parentLinks, store.spouseLinks),
    [store.people, store.parentLinks, store.spouseLinks],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...store.people]
      .sort((a, b) => {
        const ga = generations.get(a.id) ?? 0;
        const gb = generations.get(b.id) ?? 0;
        if (ga !== gb) return ga - gb;
        return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
      })
      .filter((p) => {
        if (statusFilter === 'living' && p.passedAway) return false;
        if (statusFilter === 'late' && !p.passedAway) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.nick ?? '').toLowerCase().includes(q) ||
          (p.house ?? '').toLowerCase().includes(q) ||
          (p.blood ?? '').toLowerCase().includes(q)
        );
      });
  }, [store.people, generations, query, statusFilter]);

  const visibleSlice = filtered.slice(0, visibleLimit);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-900">
            {store.familyName || 'Family Directory'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {store.people.length} people recorded · Tap any member to open their tree view
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenProjects}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Layers className="w-4 h-4" />
            <span>Projects ({projectCount})</span>
          </button>
          <button
            type="button"
            onClick={onAddPerson}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${theme.primaryBg} ${theme.primaryHover}`}
          >
            <Plus className="w-4 h-4" />
            <span>Add Person</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="directory-search" className="sr-only">
              Search family directory
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="directory-search"
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(80);
              }}
              placeholder="Search by full name, nick name, house name, or blood group..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div
            role="group"
            aria-label="Filter living status"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto"
          >
            {(['all', 'living', 'late'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setStatusFilter(mode)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'living' ? 'Living' : 'Late'}
              </button>
            ))}
          </div>
        </div>

        <FamilyLegend />
      </div>

      {visibleSlice.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-slate-600 text-sm">
            {store.people.length === 0
              ? 'No people added yet. Start your family tree by adding the first ancestor.'
              : 'No members match your current search or filter.'}
          </p>
          {store.people.length === 0 && (
            <button
              type="button"
              onClick={onAddPerson}
              className={`px-4 py-2 text-white text-sm font-semibold rounded-lg cursor-pointer ${theme.primaryBg} ${theme.primaryHover}`}
            >
              Add First Person
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {visibleSlice.map((p: Person) => {
            const genNum = (generations.get(p.id) ?? 0) + 1;
            const metaParts = [
              `Gen ${genNum}`,
              p.passedAway ? 'Late' : null,
              p.nick ? `"${p.nick}"` : null,
              p.house || null,
              p.blood || null,
              p.phone || null,
            ].filter(Boolean);

            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                  p.passedAway
                    ? 'bg-slate-100/75 hover:bg-slate-100'
                    : 'bg-white hover:bg-slate-50/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenTree(p.id)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <PersonAvatar person={p} size="md" />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm md:text-base font-semibold truncate ${
                        p.passedAway ? 'text-slate-600' : 'text-slate-900'
                      }`}
                    >
                      {p.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                      {metaParts.join(' · ')}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenTree(p.id)}
                    aria-label={`View tree for ${p.name}`}
                    className={`min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${theme.softBg} ${theme.primaryText}`}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Tree</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditPerson(p.id)}
                    aria-label={`Edit ${p.name}`}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filtered.length > visibleLimit && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 120)}
            className="px-5 py-2.5 text-sm font-medium text-emerald-900 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl cursor-pointer"
          >
            Show more ({filtered.length - visibleLimit} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
