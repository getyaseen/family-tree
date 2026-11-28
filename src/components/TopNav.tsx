import React, { useEffect, useState } from 'react';
import {
  ImagePlus,
  MoreVertical,
  Palette,
  Trash2,
  X,
} from 'lucide-react';
import { ThemeId, TreeDesignMode } from '../types/family';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { APP_THEMES, getTheme } from '../utils/themes';

export type ActiveTab = 'directory' | 'tree' | 'relations' | 'collect' | 'facts';

interface TopNavProps {
  activeTab: ActiveTab;
  familyName: string;
  memberCount: number;
  themeId?: ThemeId;
  treeDesign: TreeDesignMode;
  backgroundImage?: string | null;
  backgroundOpacity?: number;
  onSelectTab: (tab: ActiveTab) => void;
  onChangeTreeDesign: (design: TreeDesignMode) => void;
  onChangeTheme: (themeId: ThemeId) => void;
  onChangeBackgroundImage: (dataUrl: string | null) => void;
  onChangeBackgroundOpacity: (opacity: number) => void;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  directory: 'People',
  tree: 'Tree View',
  relations: 'Relate',
  collect: 'Collect',
  facts: 'Facts',
};

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  familyName,
  memberCount,
  themeId,
  treeDesign,
  backgroundImage,
  backgroundOpacity,
  onSelectTab,
  onChangeTreeDesign,
  onChangeTheme,
  onChangeBackgroundImage,
  onChangeBackgroundOpacity,
}) => {
  const theme = getTheme(themeId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgError(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1400, 0.82);
      onChangeBackgroundImage(dataUrl);
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Could not load image.');
    }
    e.target.value = '';
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-display text-base md:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 ${theme.primaryText}`}
            >
              Human Connect
            </span>
            <span aria-hidden="true" className="text-slate-300 text-sm">
              ·
            </span>
            <span className="text-xs md:text-sm font-medium text-slate-600 truncate">
              {familyName || 'Family Tree'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              <span className="hidden sm:inline">{TAB_TITLES[activeTab]} · </span>
              <span>{memberCount} members</span>
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More options"
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              data-testid="header-more-btn"
              className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                menuOpen
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
        />
      )}

      {menuOpen && (
        <div
          role="dialog"
          aria-label="Appearance and tree menu"
          data-testid="header-more-menu"
          className="fixed top-14 right-3 sm:right-6 w-[min(370px,calc(100vw-24px))] z-50 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-4 max-h-[82vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Palette className={`w-4 h-4 ${theme.primaryText}`} />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Theme & Tree Options
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close options menu"
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Theme and Background */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              1. Theme & Background
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Background from Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleBackgroundUpload}
                  className="sr-only"
                />
              </label>

              {backgroundImage && (
                <button
                  type="button"
                  onClick={() => onChangeBackgroundImage(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear BG</span>
                </button>
              )}
            </div>

            {backgroundImage && (
              <label className="flex items-center justify-between gap-3 text-xs text-slate-600 pt-1">
                <span>Background Opacity ({Math.round((backgroundOpacity ?? 0.25) * 100)}%)</span>
                <input
                  type="range"
                  min={0.1}
                  max={0.75}
                  step={0.05}
                  value={backgroundOpacity ?? 0.25}
                  onChange={(e) => onChangeBackgroundOpacity(Number(e.target.value))}
                  className="w-28 accent-slate-800"
                />
              </label>
            )}
            {bgError && <p className="text-xs text-rose-700 font-medium">{bgError}</p>}
          </div>

          {/* 2. Quick Tree Design */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-700">
              2. Quick Tree Design
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'normal', label: 'Normal Type' },
                  { id: 'circle_design', label: 'Circle Design' },
                  { id: 'circle', label: 'Circle Orbit' },
                  { id: 'dream', label: 'Dream Tree' },
                  { id: 'cosmic', label: 'Radial Fan' },
                  { id: 'silhouette', label: 'Tree Silhouette' },
                ] as const
              ).map((opt) => {
                const active = activeTab === 'tree' && treeDesign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeTreeDesign(opt.id);
                      onSelectTab('tree');
                      setMenuOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? `${theme.primaryBg} text-white border-transparent`
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. App Theme */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-700">
              3. App Theme
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(APP_THEMES) as ThemeId[]).map((tid) => {
                const t = APP_THEMES[tid];
                const active = (themeId ?? 'emerald') === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeTheme(tid)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? `${t.softBg} ${t.softBorder} text-slate-900 font-semibold`
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
