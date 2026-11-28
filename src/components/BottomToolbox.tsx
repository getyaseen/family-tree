import React, { useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  GitFork,
  Network,
  Share2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ThemeId } from '../types/family';
import { getTheme } from '../utils/themes';
import { ActiveTab } from './TopNav';

interface BottomToolboxProps {
  activeTab: ActiveTab;
  pendingCount: number;
  themeId?: ThemeId;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenExport: () => void;
}

const PRIMARY_NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}[] = [
  { id: 'directory', label: 'People', shortLabel: 'People', icon: <Users className="w-4 h-4" /> },
  { id: 'tree', label: 'Tree View', shortLabel: 'Tree', icon: <Network className="w-4 h-4" /> },
  { id: 'collect', label: 'Collect', shortLabel: 'Collect', icon: <Share2 className="w-4 h-4" /> },
];

export const BottomToolbox: React.FC<BottomToolboxProps> = ({
  activeTab,
  pendingCount,
  themeId,
  onSelectTab,
  onOpenExport,
}) => {
  const theme = getTheme(themeId);
  const [toolboxOpen, setToolboxOpen] = useState(false);

  const isToolboxRouteActive = activeTab === 'relations' || activeTab === 'facts';

  return (
    <>
      {toolboxOpen && (
        <div
          aria-hidden="true"
          onClick={() => setToolboxOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-[1px]"
        />
      )}

      {toolboxOpen && (
        <div
          role="dialog"
          aria-label="Bottom Toolbox"
          data-testid="bottom-toolbox-drawer"
          className="fixed bottom-[64px] md:bottom-[72px] left-3 right-3 md:left-auto md:right-6 md:w-[360px] z-40 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Wrench className={`w-4 h-4 ${theme.primaryText}`} />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Family Toolbox
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setToolboxOpen(false)}
              aria-label="Close toolbox"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectTab('relations');
                setToolboxOpen(false);
              }}
              aria-pressed={activeTab === 'relations'}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'relations'
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
              }`}
            >
              <GitFork className="w-4 h-4" />
              <span>Relate</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('facts');
                setToolboxOpen(false);
              }}
              aria-pressed={activeTab === 'facts'}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'facts'
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Facts</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToolboxOpen(false);
                onOpenExport();
              }}
              className={`sm:col-span-2 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${theme.softBg} ${theme.softBorder} ${theme.primaryText}`}
            >
              <Download className="w-4 h-4" />
              <span>Export PDF, Viewer & Backup</span>
            </button>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation & Toolbox Dock */}
      <footer
        aria-label="Bottom toolbox dock"
        data-testid="bottom-toolbox-bar"
        className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        {/* Desktop Bottom Dock */}
        <div className="hidden md:flex max-w-7xl mx-auto px-6 h-16 items-center justify-between gap-4">
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? `bg-white ${theme.primaryText} font-semibold shadow-2xs`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>
                    {item.label}
                    {item.id === 'collect' && pendingCount > 0 ? ` (${pendingCount})` : ''}
                  </span>
                </button>
              );
            })}
          </nav>

          <div
            role="group"
            aria-label="Workspace toolbox actions"
            className="flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => setToolboxOpen((v) => !v)}
              aria-expanded={toolboxOpen}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs lg:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolboxOpen || isToolboxRouteActive
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>
                Toolbox
                {activeTab === 'relations'
                  ? ' · Relate'
                  : activeTab === 'facts'
                  ? ' · Facts'
                  : ''}
              </span>
              {toolboxOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Bottom Navigation & Toolbox Dock */}
        <nav
          aria-label="Mobile navigation and toolbox"
          className="md:hidden grid grid-cols-4 h-14 px-1"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setToolboxOpen(false);
                  onSelectTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? `${theme.primaryText} font-semibold` : 'text-slate-500'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full px-0.5">
                  {item.shortLabel}
                  {item.id === 'collect' && pendingCount > 0 ? ` (${pendingCount})` : ''}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setToolboxOpen((v) => !v)}
            aria-expanded={toolboxOpen}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              toolboxOpen || isToolboxRouteActive ? theme.primaryText : 'text-slate-700'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span className="truncate max-w-full px-0.5">Toolbox</span>
          </button>
        </nav>
      </footer>
    </>
  );
};
