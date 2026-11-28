import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, GitFork, Search } from 'lucide-react';
import { FamilyStore, Person } from '../types/family';
import {
  describeRelationshipPath,
  findRelationshipPaths,
  RelationshipStep,
} from '../utils/familyLogic';
import { PersonAvatar } from './PersonAvatar';
import { PersonPickerModal } from './PersonPickerModal';

interface RelationshipFinderViewProps {
  store: FamilyStore;
  onOpenTree: (personId: number) => void;
}

export const RelationshipFinderView: React.FC<RelationshipFinderViewProps> = ({
  store,
  onOpenTree,
}) => {
  const [personA, setPersonA] = useState<Person | null>(
    () => store.people[8] ?? store.people[0] ?? null,
  );
  const [personB, setPersonB] = useState<Person | null>(
    () => store.people[9] ?? store.people[1] ?? null,
  );
  const [pickingFor, setPickingFor] = useState<'a' | 'b' | null>(null);
  const [searched, setSearched] = useState(false);

  const paths = useMemo<RelationshipStep[][]>(() => {
    if (!personA || !personB) return [];
    return findRelationshipPaths(
      personA.id,
      personB.id,
      store.people,
      store.parentLinks,
      store.spouseLinks,
    );
  }, [personA, personB, store.people, store.parentLinks, store.spouseLinks]);

  const showResults = searched || (personA !== null && personB !== null);

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 space-y-6 pb-20 md:pb-10">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Relationship Finder
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Pick any two people to find the shortest connection — and every route when they are connected through multiple family marriages.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-center">
          <button
            type="button"
            onClick={() => setPickingFor('a')}
            className="flex items-center gap-3 p-3.5 border border-slate-200 hover:border-emerald-500 rounded-xl text-left transition-colors cursor-pointer"
          >
            {personA ? (
              <PersonAvatar person={personA} size="md" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                <Search className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-500 font-medium">First Person</div>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {personA ? personA.name : 'Choose first person'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const tmp = personA;
              setPersonA(personB);
              setPersonB(tmp);
            }}
            aria-label="Swap people"
            className="mx-auto min-w-[44px] min-h-[44px] flex items-center justify-center border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPickingFor('b')}
            className="flex items-center gap-3 p-3.5 border border-slate-200 hover:border-emerald-500 rounded-xl text-left transition-colors cursor-pointer"
          >
            {personB ? (
              <PersonAvatar person={personB} size="md" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                <Search className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-500 font-medium">Second Person</div>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {personB ? personB.name : 'Choose second person'}
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          disabled={!personA || !personB}
          onClick={() => setSearched(true)}
          className="w-full sm:w-auto px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <GitFork className="w-4 h-4" />
          <span>Find Relationship</span>
        </button>
      </div>

      {showResults && personA && personB && (
        <div className="space-y-3">
          {paths.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
              No connection found yet between {personA.name} and {personB.name}. Add parent or spouse links to connect them.
            </div>
          ) : (
            <>
              <div className="text-sm font-semibold text-slate-800">
                {paths.length > 1
                  ? `Connected via ${paths.length} shortest routes:`
                  : 'Relationship found:'}
              </div>

              {paths.map((steps, idx) => {
                const desc = describeRelationshipPath(steps);
                const chain = [personA, ...steps.map((s) => s.person)];
                return (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="text-base font-bold text-emerald-900">
                      {steps.length === 0
                        ? `${personA.name} and ${personB.name} are the same person`
                        : `${personB.name} is ${personA.name}'s ${desc}`}
                    </div>
                    {steps.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        {chain.map((member, mIdx) => (
                          <React.Fragment key={`${member.id}-${mIdx}`}>
                            <button
                              type="button"
                              onClick={() => onOpenTree(member.id)}
                              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                                member.passedAway
                                  ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:bg-emerald-100'
                              }`}
                            >
                              {member.name}
                              {member.passedAway ? ' (Late)' : ''}
                            </button>
                            {mIdx < chain.length - 1 && (
                              <span aria-hidden="true" className="text-slate-400">
                                →
                              </span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {pickingFor && (
        <PersonPickerModal
          title={pickingFor === 'a' ? 'Choose First Person' : 'Choose Second Person'}
          people={store.people}
          onSelect={(p) => {
            if (pickingFor === 'a') setPersonA(p);
            else setPersonB(p);
            setPickingFor(null);
            setSearched(true);
          }}
          onClose={() => setPickingFor(null)}
        />
      )}
    </div>
  );
};
