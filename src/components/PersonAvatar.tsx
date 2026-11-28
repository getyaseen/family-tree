import React from 'react';
import { Person } from '../types/family';

interface PersonAvatarProps {
  person: Pick<Person, 'name' | 'photo' | 'passedAway'>;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const PersonAvatar: React.FC<PersonAvatarProps> = ({ person, size = 'md' }) => {
  const initial = person.name.trim() ? person.name.trim()[0].toUpperCase() : '?';
  const colorCls = person.passedAway
    ? 'bg-slate-200 text-slate-700 border-slate-300'
    : 'bg-emerald-100 text-emerald-900 border-emerald-300';

  return (
    <div
      className={`${SIZE_MAP[size]} ${colorCls} rounded-full border shrink-0 overflow-hidden flex items-center justify-center font-semibold select-none`}
    >
      {person.photo ? (
        <img
          src={person.photo}
          alt={person.name}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${person.passedAway ? 'grayscale opacity-85' : ''}`}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};

export const FamilyLegend: React.FC = () => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
    <span className="inline-flex items-center gap-2">
      <span className="w-3 h-3 rounded-full bg-emerald-200 border border-emerald-700 inline-block" />
      Living
    </span>
    <span className="inline-flex items-center gap-2">
      <span className="w-3 h-3 rounded-full bg-slate-300 border border-slate-500 inline-block" />
      Late (passed away)
    </span>
    <span className="inline-flex items-center gap-2">
      <span className="w-4 h-0.5 bg-pink-500 inline-block" />
      Spouse
    </span>
    <span className="inline-flex items-center gap-2">
      <span className="w-4 h-0.5 bg-slate-400 border-t border-dashed border-slate-600 inline-block" />
      Divorced
    </span>
  </div>
);
