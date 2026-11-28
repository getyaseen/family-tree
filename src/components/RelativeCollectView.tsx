import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  FamilyStore,
  PendingSubmission,
  Person,
  SubmissionEntry,
} from '../types/family';
import { PersonPickerModal } from './PersonPickerModal';

interface RelativeCollectViewProps {
  store: FamilyStore;
  onCreateCollectionLink: (branchRootId: number | null) => Promise<string>;
  onApproveSubmission: (submissionId: string, editedEntries: SubmissionEntry[]) => Promise<void>;
  onRejectSubmission: (submissionId: string) => Promise<void>;
  onOpenCollectPreview: (token: string) => void;
}

export const RelativeCollectView: React.FC<RelativeCollectViewProps> = ({
  store,
  onCreateCollectionLink,
  onApproveSubmission,
  onRejectSubmission,
  onOpenCollectPreview,
}) => {
  const [branchRoot, setBranchRoot] = useState<Person | null>(null);
  const [pickingRoot, setPickingRoot] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [editingSub, setEditingSub] = useState<PendingSubmission | null>(null);
  const [editedEntries, setEditedEntries] = useState<SubmissionEntry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const buildShareUrl = (token: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('collect', token);
    return url.toString();
  };

  const handleGenerate = async () => {
    setCreating(true);
    try {
      await onCreateCollectionLink(branchRoot?.id ?? null);
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (token: string) => {
    const link = buildShareUrl(token);
    await navigator.clipboard.writeText(link);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const openReview = (sub: PendingSubmission) => {
    setEditingSub(sub);
    setEditedEntries(sub.entries.map((e) => ({ ...e })));
  };

  const updateEntry = (idx: number, patch: Partial<SubmissionEntry>) => {
    setEditedEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const pendingList = store.pendingSubmissions.filter((s) => s.status === 'pending');

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 space-y-6 pb-20 md:pb-10">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Collect Details from Relatives
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Send a branch form link on WhatsApp so relatives can fill in their family branch. Review and edit every entry manually before approving into your tree.
        </p>
      </div>

      {/* Step 1: Generate Branch Collection Link */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">
          1. Create Branch Link for WhatsApp
        </h2>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <button
            type="button"
            onClick={() => setPickingRoot(true)}
            className="flex-1 flex items-center justify-between gap-2 px-4 py-2.5 text-sm border border-slate-200 hover:border-emerald-500 rounded-xl text-left cursor-pointer"
          >
            <span className="truncate font-medium text-slate-800">
              {branchRoot
                ? `Branch starting from: ${branchRoot.name}`
                : 'Whole Family (or choose a branch head)'}
            </span>
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {branchRoot && (
            <button
              type="button"
              onClick={() => setBranchRoot(null)}
              className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Reset to Whole Family
            </button>
          )}

          <button
            type="button"
            disabled={creating}
            onClick={handleGenerate}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            {creating ? 'Creating...' : 'Generate Collection Link'}
          </button>
        </div>

        {store.collectionLinks.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-semibold text-slate-500">
              Active Branch Forms ({store.collectionLinks.length})
            </div>
            {store.collectionLinks.slice(0, 6).map((link) => {
              const shareUrl = buildShareUrl(link.token);
              const waText = encodeURIComponent(
                `Please add or update your family branch details (${link.branchRootName}) in ${store.familyName} using this Human Connect link:\n${shareUrl}`,
              );
              return (
                <div
                  key={link.token}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {link.branchRootName}
                    </div>
                    <div className="text-xs text-slate-500 font-mono truncate">
                      {shareUrl}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`https://wa.me/?text=${waText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Send in WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(link.token)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      {copiedToken === link.token ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCollectPreview(link.token)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Form</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2: Approval Queue */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            2. Pending Relative Submissions ({pendingList.length})
          </h2>
        </div>

        {pendingList.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No pending submissions right now. When relatives submit the branch form, their entries will appear here for manual review and approval.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingList.map((sub) => (
              <div
                key={sub.id}
                className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Submitted by {sub.submittedBy} · {sub.entries.length} member(s)
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Branch: {sub.branchRootName} · {new Date(sub.submittedAt).toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-700 mt-1.5">
                    Members: {sub.entries.map((e) => e.name).join(', ')}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openReview(sub)}
                    className="px-4 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer"
                  >
                    Review & Edit Before Approval
                  </button>
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={async () => {
                      setBusyId(sub.id);
                      try {
                        await onRejectSubmission(sub.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Review & Edit Modal before Approval */}
      {editingSub && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Review and edit submitted relatives"
        >
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Review Submission from {editingSub.submittedBy}
                </h3>
                <p className="text-xs text-slate-500">
                  Edit any field manually below before approving into the family tree.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                aria-label="Close review modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-5 space-y-4">
              {editedEntries.map((entry, idx) => (
                <div
                  key={entry.tempId}
                  className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900">
                      Entry #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditedEntries((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove entry ${entry.name}`}
                      className="text-xs text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        value={entry.name}
                        onChange={(e) => updateEntry(idx, { name: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Nick Name
                      </label>
                      <input
                        type="text"
                        value={entry.nick ?? ''}
                        onChange={(e) => updateEntry(idx, { nick: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        House Name
                      </label>
                      <input
                        type="text"
                        value={entry.house ?? ''}
                        onChange={(e) => updateEntry(idx, { house: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Phone
                      </label>
                      <input
                        type="text"
                        value={entry.phone ?? ''}
                        onChange={(e) => updateEntry(idx, { phone: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Blood Group
                      </label>
                      <select
                        value={entry.blood ?? ''}
                        onChange={(e) => updateEntry(idx, { blood: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="">None</option>
                        {BLOOD_GROUPS.map((bg) => (
                          <option key={bg} value={bg}>
                            {bg}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Gender
                      </label>
                      <select
                        value={entry.gender}
                        onChange={(e) =>
                          updateEntry(idx, { gender: e.target.value === 'F' ? 'F' : 'M' })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="M">Male</option>
                        <option value="F">Female</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Relation Type
                      </label>
                      <select
                        value={entry.relationType}
                        onChange={(e) =>
                          updateEntry(idx, {
                            relationType: e.target.value as SubmissionEntry['relationType'],
                          })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="child">Child of target</option>
                        <option value="spouse">Spouse of target</option>
                        <option value="parent">Parent of target</option>
                        <option value="independent">Unlinked</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Link Target Person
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
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="">Branch Root ({editingSub.branchRootName})</option>
                        {store.people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="w-full flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs cursor-pointer">
                        <span>Passed away</span>
                        <input
                          type="checkbox"
                          checked={entry.passedAway}
                          onChange={(e) =>
                            updateEntry(idx, { passedAway: e.target.checked })
                          }
                          className="accent-emerald-700"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editedEntries.length === 0 || busyId === editingSub.id}
                onClick={async () => {
                  setBusyId(editingSub.id);
                  try {
                    await onApproveSubmission(editingSub.id, editedEntries);
                    setEditingSub(null);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="px-5 py-2.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl cursor-pointer"
              >
                Approve & Add to Family Tree
              </button>
            </div>
          </div>
        </div>
      )}

      {pickingRoot && (
        <PersonPickerModal
          title="Select Branch Head for Collection Form"
          people={store.people}
          onSelect={(p) => {
            setBranchRoot(p);
            setPickingRoot(false);
          }}
          onClose={() => setPickingRoot(false)}
        />
      )}
    </div>
  );
};
