import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Plus, Trash2, Upload } from 'lucide-react';
import {
  BLOOD_GROUPS,
  CollectionLink,
  Gender,
  SubmissionEntry,
} from '../types/family';
import { resizeImageToDataUrl } from '../utils/imageResize';

interface PublicCollectFormProps {
  token: string;
  onExitPreview?: () => void;
}

interface BranchContext {
  familyName: string;
  link: CollectionLink;
  branchPeople: Array<{ id: number; name: string; house?: string; gender: Gender }>;
}

function makeBlankEntry(defaultTargetId: number | null): SubmissionEntry {
  return {
    tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    gender: 'M',
    passedAway: false,
    relationType: 'child',
    relationToExistingId: defaultTargetId,
  };
}

export const PublicCollectForm: React.FC<PublicCollectFormProps> = ({
  token,
  onExitPreview,
}) => {
  const [context, setContext] = useState<BranchContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittedBy, setSubmittedBy] = useState('');
  const [entries, setEntries] = useState<SubmissionEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/collect/${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Branch collection link not found or expired.');
        return r.json();
      })
      .then((data: BranchContext) => {
        if (!mounted) return;
        setContext(data);
        const defaultTarget =
          data.link.branchRootId ?? data.branchPeople[0]?.id ?? null;
        setEntries([makeBlankEntry(defaultTarget)]);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!mounted) return;
        setError(err.message);
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [token]);

  const updateEntry = (idx: number, patch: Partial<SubmissionEntry>) => {
    setEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const handlePhoto = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resized = await resizeImageToDataUrl(file, 400, 0.8);
    updateEntry(idx, { photo: resized });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = entries.filter((x) => x.name.trim().length > 0);
    if (valid.length === 0) {
      setError('Please enter at least one relative with a full name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/collect/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submittedBy: submittedBy.trim() || 'Relative',
          entries: valid,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not submit branch details.');
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] py-6 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        {onExitPreview && (
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Human Connect App
          </button>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            Loading family branch form...
          </div>
        ) : error && !context ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 text-center text-sm text-red-700">
            {error}
          </div>
        ) : done ? (
          <div className="bg-white border border-emerald-200 rounded-2xl p-8 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
            <h1 className="font-display text-xl font-bold text-slate-900">
              Submitted for Approval
            </h1>
            <p className="text-sm text-slate-600">
              Thank you! Your branch details for {context?.familyName} ({context?.link.branchRootName}) have been sent to the family tree organizer for review.
            </p>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="mt-2 px-5 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                Return to Approval Queue
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h1 className="font-display text-xl font-bold text-emerald-950">
                {context?.familyName} — Add Branch Details
              </h1>
              <p className="text-xs text-slate-600">
                Branch: {context?.link.branchRootName}. Add your family members below and submit for review.
              </p>
              <div>
                <label htmlFor="sub-by" className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Name (Sender)
                </label>
                <input
                  id="sub-by"
                  type="text"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Who is filling this form?"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {entries.map((entry, idx) => (
              <div
                key={entry.tempId}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    Relative #{idx + 1}
                  </span>
                  {entries.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEntries((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-xs text-red-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={entry.name}
                      onChange={(e) => updateEntry(idx, { name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nick Name
                    </label>
                    <input
                      type="text"
                      value={entry.nick ?? ''}
                      onChange={(e) => updateEntry(idx, { nick: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      House Name
                    </label>
                    <input
                      type="text"
                      value={entry.house ?? ''}
                      onChange={(e) => updateEntry(idx, { house: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={entry.phone ?? ''}
                      onChange={(e) => updateEntry(idx, { phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Blood Group
                    </label>
                    <select
                      value={entry.blood ?? ''}
                      onChange={(e) => updateEntry(idx, { blood: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="">Not sure</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Gender
                    </label>
                    <select
                      value={entry.gender}
                      onChange={(e) =>
                        updateEntry(idx, { gender: e.target.value === 'F' ? 'F' : 'M' })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="M">Male</option>
                      <option value="F">Female</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Relationship
                    </label>
                    <select
                      value={entry.relationType}
                      onChange={(e) =>
                        updateEntry(idx, {
                          relationType: e.target.value as SubmissionEntry['relationType'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="child">Child of</option>
                      <option value="spouse">Spouse of</option>
                      <option value="parent">Parent of</option>
                      <option value="independent">Other / Independent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Connected To
                    </label>
                    <select
                      value={entry.relationToExistingId ?? ''}
                      onChange={(e) =>
                        updateEntry(idx, {
                          relationToExistingId: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="">Branch Head ({context?.link.branchRootName})</option>
                      {context?.branchPeople.map((bp) => (
                        <option key={bp.id} value={bp.id}>
                          {bp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={entry.passedAway}
                      onChange={(e) =>
                        updateEntry(idx, { passedAway: e.target.checked })
                      }
                      className="accent-emerald-700"
                    />
                    <span>Passed away (Late)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{entry.photo ? 'Photo attached' : 'Add Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhoto(idx, e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            ))}

            {error && <p className="text-sm text-red-700 font-medium">{error}</p>}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() =>
                  setEntries((prev) => [
                    ...prev,
                    makeBlankEntry(context?.link.branchRootId ?? null),
                  ])
                }
                className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Another Relative
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="flex-1 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                {submitting ? 'Sending...' : 'Send Back for Approval'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
