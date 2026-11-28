import React, { useState } from 'react';
import {
  Download,
  FileText,
  Globe,
  HardDriveDownload,
  HardDriveUpload,
  Search,
  X,
} from 'lucide-react';
import {
  ExportPrivacyOptions,
  FamilyStore,
  PdfQuality,
  Person,
  TreeDesignMode,
} from '../types/family';
import { downloadBackupFile, parseBackupFile } from '../utils/backupExport';
import { generateFamilyPdf } from '../utils/pdfExport';
import { getTheme } from '../utils/themes';
import { downloadStandaloneViewer } from '../utils/viewerExport';
import { PersonPickerModal } from './PersonPickerModal';

interface ExportBackupModalProps {
  store: FamilyStore;
  activeDesign: TreeDesignMode;
  activeBisectedCouples: boolean;
  activeHideInLaws: boolean;
  onRestoreBackup: (restored: FamilyStore) => Promise<void>;
  onClose: () => void;
}

const DEFAULT_PRIVACY: ExportPrivacyOptions = {
  hideName: false,
  hideHouse: false,
  hideBlood: false,
  hidePhone: false,
  hideNick: false,
  hidePassedAway: false,
  hideLadiesPhotos: false,
};

export const ExportBackupModal: React.FC<ExportBackupModalProps> = ({
  store,
  activeDesign,
  activeBisectedCouples,
  activeHideInLaws,
  onRestoreBackup,
  onClose,
}) => {
  const theme = getTheme(store.themeId);
  const [tab, setTab] = useState<'pdf' | 'viewer' | 'backup'>('pdf');
  const [familyName, setFamilyName] = useState(store.familyName || 'Family');
  const [singlePage, setSinglePage] = useState(true);
  const [bisectedCouples, setBisectedCouples] = useState(activeBisectedCouples);
  const [hideInLaws, setHideInLaws] = useState(activeHideInLaws);
  const [quality, setQuality] = useState<PdfQuality>('high');
  const [scope, setScope] = useState<'whole' | 'branch'>('whole');
  const [branchRoot, setBranchRoot] = useState<Person | null>(store.people[0] ?? null);
  const [pickingBranch, setPickingBranch] = useState(false);
  const [privacy, setPrivacy] = useState<ExportPrivacyOptions>(DEFAULT_PRIVACY);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const activeDesignLabel =
    activeDesign === 'circle_design'
      ? 'Circle Design'
      : activeDesign === 'circle'
      ? 'Circle Orbit'
      : activeDesign === 'dream'
      ? 'Dream Tree'
      : activeDesign === 'cosmic'
      ? 'Radial Fan'
      : activeDesign === 'silhouette'
      ? 'Tree Silhouette'
      : 'Normal Type';

  const togglePrivacy = (key: keyof ExportPrivacyOptions) => {
    setPrivacy((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportPdf = () => {
    try {
      generateFamilyPdf(store, {
        ...privacy,
        familyName,
        singlePage,
        design: activeDesign,
        bisectedCouples: bisectedCouples || activeDesign === 'dream',
        hideInLaws,
        quality,
        scope,
        branchRootId: scope === 'branch' ? branchRoot?.id ?? null : null,
        themeId: store.themeId,
      });
      setFeedback({
        text: `Downloaded ${
          singlePage ? `single-page ${activeDesignLabel}` : 'multi-page list'
        } PDF (${scope === 'branch' ? 'One Branch' : 'Whole Family'}, ${quality} quality).`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'PDF export failed. Try Multi-Page Chart or Medium quality.',
        isError: true,
      });
    }
  };

  const handleExportViewer = () => {
    try {
      downloadStandaloneViewer(store, {
        ...privacy,
        familyName,
        scope,
        branchRootId: scope === 'branch' ? branchRoot?.id ?? null : null,
      });
      setFeedback({
        text: 'Downloaded standalone Family Viewer (.html). Relatives can open it in any browser with no app needed.',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Could not generate standalone Family Viewer.',
        isError: true,
      });
    }
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupFile(text);
      await onRestoreBackup(restored);
      setFeedback({
        text: `Restored "${restored.familyName}" with ${restored.people.length.toLocaleString()} people.`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Could not restore that backup file.',
        isError: true,
      });
    }
  };

  const renderSharedQuestions = (includePdfOptions: boolean) => (
    <div className="space-y-4">
      <div>
        <label htmlFor="exp-fam-name" className="block text-xs font-semibold text-slate-700 mb-1">
          Family Name (for heading)
        </label>
        <input
          id="exp-fam-name"
          type="text"
          value={familyName}
          onChange={(e) => setFamilyName(e.target.value)}
          className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
        />
      </div>

      {includePdfOptions && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                PDF Layout
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSinglePage(true)}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    singlePage
                      ? `${theme.primaryBg} text-white border-transparent`
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Single-Page Tree
                </button>
                <button
                  type="button"
                  onClick={() => setSinglePage(false)}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                    !singlePage
                      ? `${theme.primaryBg} text-white border-transparent`
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Multi-Page Chart
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                PDF Quality
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'medium', label: 'Medium' },
                    { id: 'high', label: 'High' },
                    { id: 'premium', label: 'Premium' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQuality(q.id)}
                    title={q.id === 'premium' ? 'Premium Large' : q.label}
                    className={`py-2 px-2 text-xs font-semibold rounded-xl border whitespace-nowrap cursor-pointer ${
                      quality === q.id
                        ? `${theme.primaryBg} text-white border-transparent`
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {singlePage && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-0.5">
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={bisectedCouples || activeDesign === 'dream'}
                    disabled={activeDesign === 'dream'}
                    onChange={(e) => setBisectedCouples(e.target.checked)}
                    className="accent-slate-800"
                  />
                  <span>Bisected couple circles</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={hideInLaws}
                    onChange={(e) => setHideInLaws(e.target.checked)}
                    className="accent-slate-800"
                  />
                  <span>Hide in-laws</span>
                </label>
              </div>
              <span className="text-slate-500">
                Design: <strong className="text-slate-700">{activeDesignLabel}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1">
          Family Scope
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setScope('whole')}
            className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
              scope === 'whole'
                ? `${theme.primaryBg} text-white border-transparent`
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            Whole Family
          </button>
          <button
            type="button"
            onClick={() => setScope('branch')}
            className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer ${
              scope === 'branch'
                ? `${theme.primaryBg} text-white border-transparent`
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            One Branch (Sub-family)
          </button>
        </div>
        {scope === 'branch' && (
          <button
            type="button"
            onClick={() => setPickingBranch(true)}
            className="mt-2 w-full flex items-center justify-between px-3.5 py-2 text-xs border border-slate-200 hover:border-emerald-500 rounded-xl bg-slate-50 cursor-pointer"
          >
            <span>
              Branch starts from:{' '}
              <strong>{branchRoot ? branchRoot.name : 'Choose person'}</strong>
            </span>
            <Search className="w-3.5 h-3.5 text-slate-500" />
          </button>
        )}
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-2">
          Privacy Options (Hide fields in exported file)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {(
            [
              { key: 'hideLadiesPhotos', label: 'Hide photos of ladies' },
              { key: 'hideName', label: 'Hide Name' },
              { key: 'hideHouse', label: 'Hide House name' },
              { key: 'hideBlood', label: 'Hide Blood group' },
              { key: 'hidePhone', label: 'Hide Phone number' },
              { key: 'hideNick', label: 'Hide Nick name' },
              { key: 'hidePassedAway', label: 'Hide Passed Away' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={privacy[item.key]}
                onChange={() => togglePrivacy(item.key)}
                className="accent-emerald-700"
              />
              <span className="text-slate-800">{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export PDF, Family Viewer, and Backup"
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Export & Backup Center
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export center"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('pdf');
              setFeedback(null);
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'pdf'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('viewer');
              setFeedback(null);
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'viewer'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Family Viewer (No App)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('backup');
              setFeedback(null);
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'backup'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <HardDriveDownload className="w-4 h-4" />
            <span>Backup & Restore</span>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {tab === 'pdf' && (
            <>
              {renderSharedQuestions(true)}
              {store.people.length >= 1000 && singlePage && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  Large family ({store.people.length.toLocaleString()} members): Single-Page Tree fits everyone onto one zoomable poster sheet; choose <strong>Multi-Page Chart</strong> for page-by-page printable cards.
                </p>
              )}
              <button
                type="button"
                onClick={handleExportPdf}
                className={`w-full py-3 ${theme.primaryBg} ${theme.primaryHover} text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer`}
              >
                <Download className="w-4 h-4" />
                <span>Create & Download PDF</span>
              </button>
            </>
          )}

          {tab === 'viewer' && (
            <>
              <p className="text-xs text-slate-600">
                Creates one self-contained HTML file that relatives can open in any phone or computer browser with Search, Relationship Finder, Blood Donors, and Phone Directory — no app installation needed.
              </p>
              {renderSharedQuestions(false)}
              <button
                type="button"
                onClick={handleExportViewer}
                className={`w-full py-3 ${theme.primaryBg} ${theme.primaryHover} text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer`}
              >
                <Globe className="w-4 h-4" />
                <span>Create Family Viewer (.html)</span>
              </button>
            </>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Need a Backup Copy
                </h3>
                <p className="text-xs text-slate-600">
                  Saves everyone — photos, parent & spouse links, elder-to-younger order, manual positions, and Family name — into one file you can save to Google Drive, email, or share.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      downloadBackupFile(store);
                      setFeedback({ text: 'Full family backup (.hcbackup.json) downloaded.' });
                    } catch (err) {
                      setFeedback({
                        text: err instanceof Error ? err.message : 'Backup download failed.',
                        isError: true,
                      });
                    }
                  }}
                  className={`px-4 py-2.5 ${theme.primaryBg} ${theme.primaryHover} text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer`}
                >
                  <HardDriveDownload className="w-4 h-4" />
                  <span>Download Full Backup File</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Restore a Backup
                </h3>
                <p className="text-xs text-slate-600">
                  Restore a `.hcbackup.json` file from another phone or sent by a relative.
                </p>
                <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-xs font-semibold rounded-xl cursor-pointer">
                  <HardDriveUpload className="w-4 h-4" />
                  <span>Choose Backup File to Restore</span>
                  <input
                    type="file"
                    accept=".json,.hcbackup.json,application/json"
                    onChange={handleRestoreUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium ${
                feedback.isError
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      </div>

      {pickingBranch && (
        <PersonPickerModal
          title="Branch Starts From"
          people={store.people}
          onSelect={(p) => {
            setBranchRoot(p);
            setPickingBranch(false);
          }}
          onClose={() => setPickingBranch(false)}
        />
      )}
    </div>
  );
};
