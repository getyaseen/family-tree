import React, { useMemo, useState } from 'react';
import { Camera, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  BLOOD_GROUPS,
  FamilyStore,
  Gender,
  Person,
} from '../types/family';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { PersonAvatar } from './PersonAvatar';
import { PersonPickerModal } from './PersonPickerModal';

interface PersonFormModalProps {
  personId: number | null;
  store: FamilyStore;
  onSavePerson: (person: Omit<Person, 'id' | 'sortOrder'> & { id?: number }) => number;
  onDeletePerson: (personId: number) => void;
  onAddParent: (parentId: number, childId: number) => void;
  onRemoveParent: (parentId: number, childId: number) => void;
  onAddSpouse: (aId: number, bId: number) => void;
  onRemoveSpouse: (aId: number, bId: number) => void;
  onSetDivorced: (aId: number, bId: number, divorced: boolean) => void;
  onClose: () => void;
}

export const PersonFormModal: React.FC<PersonFormModalProps> = ({
  personId,
  store,
  onSavePerson,
  onDeletePerson,
  onAddParent,
  onRemoveParent,
  onAddSpouse,
  onRemoveSpouse,
  onSetDivorced,
  onClose,
}) => {
  const existing = useMemo(
    () => (personId !== null ? store.people.find((p) => p.id === personId) ?? null : null),
    [personId, store.people],
  );

  const [currentId, setCurrentId] = useState<number | null>(personId);
  const [name, setName] = useState(existing?.name ?? '');
  const [nick, setNick] = useState(existing?.nick ?? '');
  const [house, setHouse] = useState(existing?.house ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [blood, setBlood] = useState(existing?.blood ?? '');
  const [gender, setGender] = useState<Gender>(existing?.gender ?? 'M');
  const [birthDate, setBirthDate] = useState(existing?.birthDate ?? '');
  const [passedAway, setPassedAway] = useState(existing?.passedAway ?? false);
  const [deathDate, setDeathDate] = useState(existing?.deathDate ?? '');
  const [photo, setPhoto] = useState<string | undefined>(existing?.photo);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickerMode, setPickerMode] = useState<'parent' | 'spouse' | 'child' | null>(null);

  const peopleMap = useMemo(
    () => new Map(store.people.map((p) => [p.id, p])),
    [store.people],
  );

  const parents = useMemo(() => {
    if (currentId === null) return [];
    return store.parentLinks
      .filter((l) => l.childId === currentId)
      .map((l) => peopleMap.get(l.parentId))
      .filter((p): p is Person => Boolean(p));
  }, [currentId, store.parentLinks, peopleMap]);

  const children = useMemo(() => {
    if (currentId === null) return [];
    return store.parentLinks
      .filter((l) => l.parentId === currentId)
      .map((l) => peopleMap.get(l.childId))
      .filter((p): p is Person => Boolean(p));
  }, [currentId, store.parentLinks, peopleMap]);

  const spouses = useMemo(() => {
    if (currentId === null) return [];
    return store.spouseLinks
      .filter((s) => s.personA === currentId || s.personB === currentId)
      .map((s) => {
        const otherId = s.personA === currentId ? s.personB : s.personA;
        const p = peopleMap.get(otherId);
        return p ? { person: p, divorced: s.divorced } : null;
      })
      .filter((x): x is { person: Person; divorced: boolean } => x !== null);
  }, [currentId, store.spouseLinks, peopleMap]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file, 400, 0.8);
      setPhoto(resized);
      setError(null);
    } catch {
      setError('Could not process that image file.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    setError(null);
    const savedId = onSavePerson({
      id: currentId ?? undefined,
      name: name.trim(),
      gender,
      photo,
      blood: blood || undefined,
      house: house.trim() || undefined,
      nick: nick.trim() || undefined,
      phone: phone.trim() || undefined,
      birthDate: birthDate || undefined,
      deathDate: passedAway && deathDate ? deathDate : undefined,
      passedAway,
      manualX: existing?.manualX,
      manualY: existing?.manualY,
    });
    setCurrentId(savedId);
    setStatusMsg('Saved. You can now link parents, spouses, and children below.');
  };

  const handlePickRelation = (selected: Person) => {
    if (currentId === null || selected.id === currentId) return;
    if (pickerMode === 'parent') onAddParent(selected.id, currentId);
    else if (pickerMode === 'child') onAddParent(currentId, selected.id);
    else if (pickerMode === 'spouse') onAddSpouse(currentId, selected.id);
    setPickerMode(null);
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={currentId === null ? 'Add Person' : 'Edit Person'}
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            {currentId === null ? 'Add Person' : `Edit: ${name || 'Person'}`}
          </h2>
          <div className="flex items-center gap-2">
            {currentId !== null && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete person"
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close form"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 space-y-5">
          {confirmDelete && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-red-900 font-medium">
                Delete {name || 'this person'} and remove all their parent and spouse links?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentId !== null) onDeletePerson(currentId);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-red-700 text-white rounded-lg cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-4 pb-2 border-b border-slate-100">
            <PersonAvatar
              person={{ name: name || '?', photo, passedAway }}
              size="xl"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Upload Photo (400px)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>Camera</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
              {photo && (
                <button
                  type="button"
                  onClick={() => setPhoto(undefined)}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-red-700 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pf-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                id="pf-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Thomas Alapatt"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="pf-nick" className="block text-xs font-semibold text-slate-700 mb-1">
                Nick Name
              </label>
              <input
                id="pf-nick"
                type="text"
                value={nick}
                onChange={(e) => setNick(e.target.value)}
                placeholder="e.g. Tomichan"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="pf-house" className="block text-xs font-semibold text-slate-700 mb-1">
                House Name
              </label>
              <input
                id="pf-house"
                type="text"
                value={house}
                onChange={(e) => setHouse(e.target.value)}
                placeholder="e.g. Alapatt House"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="pf-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number (optional)
              </label>
              <input
                id="pf-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98460 00000"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="pf-blood" className="block text-xs font-semibold text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                id="pf-blood"
                value={blood}
                onChange={(e) => setBlood(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">Not specified</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">Gender</span>
              <div className="grid grid-cols-2 gap-2">
                {(['M', 'F'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`py-2.5 text-sm font-medium rounded-xl border transition-colors cursor-pointer ${
                      gender === g
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {g === 'M' ? 'Male' : 'Female'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pf-birth" className="block text-xs font-semibold text-slate-700 mb-1">
                Birth Date (optional)
              </label>
              <input
                id="pf-birth"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center justify-between px-3.5 py-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                <span className="text-sm font-medium text-slate-800">Passed away (Late)</span>
                <input
                  type="checkbox"
                  checked={passedAway}
                  onChange={(e) => setPassedAway(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
              </label>
            </div>

            {passedAway && (
              <div>
                <label htmlFor="pf-death" className="block text-xs font-semibold text-slate-700 mb-1">
                  Date of Passing (optional)
                </label>
                <input
                  id="pf-death"
                  type="date"
                  value={deathDate}
                  onChange={(e) => setDeathDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>
            )}
          </div>

          {error && <p className="text-sm text-red-700 font-medium">{error}</p>}
          {statusMsg && <p className="text-sm text-emerald-800 font-medium">{statusMsg}</p>}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Done
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer"
            >
              {currentId === null ? 'Save & Link Relatives' : 'Save Changes'}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-4">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Edit Relationships Manually
            </h3>
            {currentId === null ? (
              <p className="text-xs text-slate-500">
                Save this person first, then link parents, multiple spouses (with divorced option), and children.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Parents</span>
                    <button
                      type="button"
                      onClick={() => setPickerMode('parent')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {parents.length === 0 ? (
                    <p className="text-xs text-slate-400">No parents linked</p>
                  ) : (
                    parents.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs py-1">
                        <span className="truncate font-medium text-slate-700">{p.name}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveParent(p.id, currentId)}
                          aria-label={`Remove parent ${p.name}`}
                          className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Spouses (Multiple)</span>
                    <button
                      type="button"
                      onClick={() => setPickerMode('spouse')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {spouses.length === 0 ? (
                    <p className="text-xs text-slate-400">No spouse linked</p>
                  ) : (
                    spouses.map(({ person: sp, divorced }) => (
                      <div key={sp.id} className="space-y-1 py-1 border-b border-slate-100 last:border-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-700">{sp.name}</span>
                          <button
                            type="button"
                            onClick={() => onRemoveSpouse(currentId, sp.id)}
                            aria-label={`Remove spouse ${sp.name}`}
                            className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <label className="flex items-center justify-between text-[11px] text-slate-500 cursor-pointer">
                          <span>Divorced</span>
                          <input
                            type="checkbox"
                            checked={divorced}
                            onChange={(e) => onSetDivorced(currentId, sp.id, e.target.checked)}
                            className="accent-slate-700"
                          />
                        </label>
                      </div>
                    ))
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Children</span>
                    <button
                      type="button"
                      onClick={() => setPickerMode('child')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {children.length === 0 ? (
                    <p className="text-xs text-slate-400">No children linked</p>
                  ) : (
                    children.map((ch) => (
                      <div key={ch.id} className="flex items-center justify-between gap-2 text-xs py-1">
                        <span className="truncate font-medium text-slate-700">{ch.name}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveParent(currentId, ch.id)}
                          aria-label={`Remove child ${ch.name}`}
                          className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </form>
      </div>

      {pickerMode && currentId !== null && (
        <PersonPickerModal
          title={
            pickerMode === 'parent'
              ? 'Select Parent'
              : pickerMode === 'spouse'
              ? 'Select Spouse'
              : 'Select Child'
          }
          people={store.people}
          excludeIds={[currentId]}
          onSelect={handlePickRelation}
          onClose={() => setPickerMode(null)}
        />
      )}
    </div>
  );
};
