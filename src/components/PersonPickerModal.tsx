import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Person } from '../types/family';
import { PersonAvatar } from './PersonAvatar';

interface PersonPickerModalProps {
  title: string;
  people: Person[];
  excludeIds?: number[];
  onSelect: (person: Person) => void;
  onClose: () => void;
}

export const PersonPickerModal: React.FC<PersonPickerModalProps> = ({
  title,
  people,
  excludeIds = [],
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const { visibleMatches, totalMatches } = useMemo(() => {
    const excluded = new Set(excludeIds);
    const q = query.trim().toLowerCase();
    const matches = people.filter((p) => {
      if (excluded.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nick ?? '').toLowerCase().includes(q) ||
        (p.house ?? '').toLowerCase().includes(q)
      );
    });
    return {
      visibleMatches: matches.slice(0, 150),
      totalMatches: matches.length,
    };
  }, [people, excludeIds, query]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[82vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close picker"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100">
          <label className="sr-only" htmlFor="picker-search">
            Search person
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="picker-search"
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by full name, nick name, or house..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
            />
          </div>
          {totalMatches > visibleMatches.length && (
            <p className="mt-2 text-xs text-slate-500">
              Showing first {visibleMatches.length} of {totalMatches.toLocaleString()} people — type to search.
            </p>
          )}
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
          {visibleMatches.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching relatives found.
            </div>
          ) : (
            visibleMatches.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelect(p)}
                className={`w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-emerald-50/60 transition-colors ${
                  p.passedAway ? 'bg-slate-50/80' : 'bg-white'
                }`}
              >
                <PersonAvatar person={p} size="sm" />
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-medium truncate ${
                      p.passedAway ? 'text-slate-600' : 'text-slate-900'
                    }`}
                  >
                    {p.name}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {[
                      p.passedAway ? 'Late' : null,
                      p.house || null,
                      p.nick ? `"${p.nick}"` : null,
                      p.blood || null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Family member'}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
