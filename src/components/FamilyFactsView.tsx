import React, { useMemo, useState } from 'react';
import { Phone } from 'lucide-react';
import { BLOOD_GROUPS, FamilyStore } from '../types/family';
import { computeFamilyFacts } from '../utils/familyLogic';
import { PersonAvatar } from './PersonAvatar';

interface FamilyFactsViewProps {
  store: FamilyStore;
  onOpenTree: (personId: number) => void;
}

export const FamilyFactsView: React.FC<FamilyFactsViewProps> = ({
  store,
  onOpenTree,
}) => {
  const [bloodFilter, setBloodFilter] = useState<string>('ALL');

  const facts = useMemo(
    () => computeFamilyFacts(store.people, store.parentLinks, store.spouseLinks),
    [store.people, store.parentLinks, store.spouseLinks],
  );

  const donors = useMemo(() => {
    return store.people
      .filter((p) => !p.passedAway && (p.blood || p.phone))
      .filter((p) => bloodFilter === 'ALL' || p.blood === bloodFilter)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [store.people, bloodFilter]);

  const statItems = [
    { label: 'Total People', value: facts.total },
    { label: 'Living', value: facts.living },
    { label: 'Passed Away (Late)', value: facts.passedAway },
    { label: 'Generations', value: facts.generations },
    { label: 'Male', value: facts.male },
    { label: 'Female', value: facts.female },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 space-y-6 pb-20 md:pb-10">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Family Facts — {store.familyName}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Demographics across generations and quick blood donor contact directory.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statItems.map((item) => (
          <div
            key={item.label}
            className="bg-white border border-slate-200 rounded-2xl p-4"
          >
            <div className="text-2xl font-bold text-emerald-900 tabular-nums font-display">
              {item.value}
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1">
              {item.label}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Blood Donors & Phone Directory
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Living family members with recorded blood group or phone number.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by blood group">
            <button
              type="button"
              onClick={() => setBloodFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                bloodFilter === 'ALL'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All ({store.people.filter((p) => !p.passedAway && (p.blood || p.phone)).length})
            </button>
            {BLOOD_GROUPS.map((bg) => {
              const count = store.people.filter((p) => !p.passedAway && p.blood === bg).length;
              return (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setBloodFilter(bg)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border tabular-nums transition-colors cursor-pointer ${
                    bloodFilter === bg
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {bg} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {donors.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No living donors found for the selected blood group.
            </div>
          ) : (
            donors.map((p) => (
              <div
                key={p.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenTree(p.id)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <PersonAvatar person={p} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {p.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {[p.blood ? `Blood: ${p.blood}` : null, p.house || null]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </button>

                {p.phone ? (
                  <a
                    href={`tel:${p.phone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg shrink-0 tabular-nums"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{p.phone}</span>
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">No phone</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
