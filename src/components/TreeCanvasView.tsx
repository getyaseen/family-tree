import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  EyeOff,
  GitBranch,
  Hand,
  Maximize2,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  FamilyStore,
  Person,
  TreeDesignMode,
} from '../types/family';
import {
  buildTreeLayout,
  TreeNodeLayout,
} from '../utils/familyLogic';
import { getTheme } from '../utils/themes';
import { FamilyLegend } from './PersonAvatar';

interface TreeCanvasViewProps {
  store: FamilyStore;
  focusPersonId: number;
  design: TreeDesignMode;
  bisectedCouples: boolean;
  hideInLaws: boolean;
  onChangeBisectedCouples: (val: boolean) => void;
  onChangeHideInLaws: (val: boolean) => void;
  onSelectPerson: (personId: number) => void;
  onEditPerson: (personId: number) => void;
  onMoveOrder: (personId: number, direction: 'left' | 'right') => void;
  onUpdateManualPos: (personId: number, x: number | null, y: number | null) => void;
  onResetManualPositions: () => void;
}

interface UndoEntry {
  personId: number;
  prevX: number | null | undefined;
  prevY: number | null | undefined;
}

const COSMIC_PALETTE = [
  {
    border: '#22D3EE',
    glow: '0 0 18px rgba(34, 211, 238, 0.58)',
    tint: 'rgba(34, 211, 238, 0.10)',
  }, // Cyan
  {
    border: '#F472B6',
    glow: '0 0 18px rgba(244, 114, 182, 0.58)',
    tint: 'rgba(244, 114, 182, 0.10)',
  }, // Pink
  {
    border: '#FACC15',
    glow: '0 0 18px rgba(250, 204, 21, 0.54)',
    tint: 'rgba(250, 204, 21, 0.10)',
  }, // Yellow
  {
    border: '#C084FC',
    glow: '0 0 18px rgba(192, 132, 252, 0.58)',
    tint: 'rgba(192, 132, 252, 0.10)',
  }, // Purple
] as const;

export const TreeCanvasView: React.FC<TreeCanvasViewProps> = ({
  store,
  focusPersonId,
  design,
  bisectedCouples,
  hideInLaws,
  onChangeBisectedCouples,
  onChangeHideInLaws,
  onSelectPerson,
  onEditPerson,
  onMoveOrder,
  onUpdateManualPos,
  onResetManualPositions,
}) => {
  const theme = getTheme(store.themeId);
  const [showParentChildLines, setShowParentChildLines] = useState(true);
  const [dragEnabled, setDragEnabled] = useState(false);
  const [scopeMode, setScopeMode] = useState<'full' | 'neighborhood'>(
    store.people.length > 250 ? 'neighborhood' : 'full',
  );
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const dragState = useRef<{
    type: 'pan' | 'node';
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    nodeId?: number;
    nodeStartX?: number;
    nodeStartY?: number;
    origManualX?: number | null;
    origManualY?: number | null;
    moved?: boolean;
  } | null>(null);

  const scopedData = useMemo(() => {
    if (scopeMode === 'full') {
      return {
        people: store.people,
        parentLinks: store.parentLinks,
        spouseLinks: store.spouseLinks,
      };
    }
    const include = new Set<number>([focusPersonId]);
    let frontier = [focusPersonId];
    for (let hop = 0; hop < 2; hop++) {
      const next: number[] = [];
      for (const id of frontier) {
        for (const l of store.parentLinks) {
          if (l.parentId === id && !include.has(l.childId)) {
            include.add(l.childId);
            next.push(l.childId);
          }
          if (l.childId === id && !include.has(l.parentId)) {
            include.add(l.parentId);
            next.push(l.parentId);
          }
        }
        for (const s of store.spouseLinks) {
          if (s.personA === id && !include.has(s.personB)) {
            include.add(s.personB);
            next.push(s.personB);
          }
          if (s.personB === id && !include.has(s.personA)) {
            include.add(s.personA);
            next.push(s.personA);
          }
        }
      }
      frontier = next;
    }
    return {
      people: store.people.filter((p) => include.has(p.id)),
      parentLinks: store.parentLinks.filter(
        (l) => include.has(l.parentId) && include.has(l.childId),
      ),
      spouseLinks: store.spouseLinks.filter(
        (s) => include.has(s.personA) && include.has(s.personB),
      ),
    };
  }, [scopeMode, store.people, store.parentLinks, store.spouseLinks, focusPersonId]);

  const layout = useMemo(
    () =>
      buildTreeLayout({
        people: scopedData.people,
        parentLinks: scopedData.parentLinks,
        spouseLinks: scopedData.spouseLinks,
        design,
        bisectedCouples,
        hideInLaws,
        showParentChildLines,
        focusPersonId,
      }),
    [
      scopedData,
      design,
      bisectedCouples,
      hideInLaws,
      showParentChildLines,
      focusPersonId,
    ],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fitZoom = Math.min(
      0.95,
      (rect.width - 40) / Math.max(layout.width, 600),
      (rect.height - 64) / Math.max(layout.height, 560),
    );
    const nextZoom = Math.max(0.32, Math.min(1.0, Number(fitZoom.toFixed(2))));
    setZoom(nextZoom);
    setPan({
      x: (rect.width - layout.width * nextZoom) / 2,
      y: (rect.height - layout.height * nextZoom) / 2 - 12,
    });
  }, [design, layout.width, layout.height]);

  const focusPerson = useMemo(
    () => store.people.find((p) => p.id === focusPersonId) ?? store.people[0] ?? null,
    [store.people, focusPersonId],
  );

  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[data-node-btn="true"]')) return;
    dragState.current = {
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handlePointerDownNode = (
    e: React.PointerEvent<HTMLButtonElement>,
    node: TreeNodeLayout,
  ) => {
    e.stopPropagation();
    if (!dragEnabled && design !== 'dream') return;
    dragState.current = {
      type: 'node',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      nodeId: node.primary.id,
      nodeStartX: node.x,
      nodeStartY: node.y,
      origManualX: node.primary.manualX ?? null,
      origManualY: node.primary.manualY ?? null,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragState.current;
    if (!ds) return;
    const dx = e.clientX - ds.startClientX;
    const dy = e.clientY - ds.startClientY;

    if (ds.type === 'pan') {
      setPan({ x: ds.startPanX + dx, y: ds.startPanY + dy });
    } else if (
      ds.type === 'node' &&
      ds.nodeId !== undefined &&
      ds.nodeStartX !== undefined &&
      ds.nodeStartY !== undefined
    ) {
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        if (!ds.moved) {
          ds.moved = true;
          setUndoStack((prev) => [
            ...prev.slice(-29),
            {
              personId: ds.nodeId!,
              prevX: ds.origManualX,
              prevY: ds.origManualY,
            },
          ]);
        }
        onUpdateManualPos(
          ds.nodeId,
          Math.round(ds.nodeStartX + dx / zoom),
          Math.round(ds.nodeStartY + dy / zoom),
        );
      }
    }
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const handleUndo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    onUpdateManualPos(last.personId, last.prevX ?? null, last.prevY ?? null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((z) => Math.max(0.25, Math.min(2.5, Number((z + delta).toFixed(2)))));
    }
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  // Deterministic stippled leaf dots for Organic Tree Silhouette canopy
  const stippleLeaves = useMemo(() => {
    if (design !== 'silhouette' || !layout.silhouetteCanopy) return [];
    const { cx, cy, rx, ry } = layout.silhouetteCanopy;
    const dots: { x: number; y: number; r: number; fill: string }[] = [];
    const shades = ['#DCD8CE', '#CFCAC0', '#E4E0D8', '#C4BFB4'];
    // Golden-angle phyllotaxis spiral inside elliptical canopy for organic symmetry
    const total = 210;
    for (let i = 0; i < total; i++) {
      const frac = (i + 0.5) / total;
      const dist = Math.sqrt(frac);
      const theta = i * 2.39996323; // Golden angle in radians
      const x = cx + Math.cos(theta) * dist * rx;
      const y = cy + Math.sin(theta) * dist * ry;
      const radius = 1.6 + ((i * 7) % 5) * 0.48;
      dots.push({ x, y, r: radius, fill: shades[i % shades.length] });
    }
    return dots;
  }, [design, layout.silhouetteCanopy]);

  const maxGenDisplay = useMemo(() => {
    let m = 0;
    for (const n of layout.nodes) {
      if (n.generation > m) m = n.generation;
    }
    return m + 1;
  }, [layout.nodes]);

  const renderNodeContent = (node: TreeNodeLayout) => {
    const isFocused =
      node.primary.id === focusPersonId || node.spouse?.id === focusPersonId;

    const isDarkCosmic = design === 'cosmic' || design === 'circle';

    if (node.isCoupleCircle && node.spouse) {
      const left = node.primary;
      const right = node.spouse;
      const isDivorced = node.divorcedSpouses.some((d) => d.id === right.id);
      if (isDarkCosmic) {
        const pal = COSMIC_PALETTE[(node.branchIndex ?? 0) % 4];
        return (
          <div
            style={{
              borderColor: pal.border,
              boxShadow: isFocused
                ? `0 0 0 4px rgba(255,255,255,0.45), ${pal.glow}`
                : pal.glow,
            }}
            className="w-[126px] h-[126px] rounded-full overflow-hidden border-[2.5px] bg-[#0B1530] flex flex-col relative transition-shadow"
          >
            <div className="flex-1 grid grid-cols-2">
              <div
                className={`flex flex-col items-center justify-center p-1.5 text-center border-r border-sky-400/30 ${
                  left.passedAway ? 'bg-slate-800/80 text-slate-300' : 'bg-[#0D1B3E] text-slate-50'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight line-clamp-2">
                  {left.name}
                </span>
                {left.passedAway && (
                  <span className="text-[9px] font-semibold text-slate-400 mt-0.5">Late</span>
                )}
              </div>
              <div
                className={`flex flex-col items-center justify-center p-1.5 text-center ${
                  right.passedAway ? 'bg-slate-800/80 text-slate-300' : 'bg-[#17163B] text-slate-50'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight line-clamp-2">
                  {right.name}
                </span>
                {right.passedAway && (
                  <span className="text-[9px] font-semibold text-slate-400 mt-0.5">Late</span>
                )}
              </div>
            </div>
            {!isDivorced && (
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#0B1530] border border-[#F472B6] flex items-center justify-center text-[11px] leading-none text-[#F472B6]"
              >
                ♥
              </span>
            )}
            <div className="bg-[#070D1F]/95 border-t border-sky-400/25 py-1 px-2 text-center text-[9px] font-semibold text-sky-200 truncate">
              {isDivorced ? 'Divorced' : 'Couple'}
            </div>
          </div>
        );
      }

      return (
        <div
          className={`w-[126px] h-[126px] rounded-full overflow-hidden border-2 shadow-sm flex flex-col relative transition-shadow ${
            isFocused
              ? `ring-4 ${theme.focusRing}`
              : `${theme.nodeBorder} hover:shadow-md`
          }`}
        >
          <div className="flex-1 grid grid-cols-2">
            <div
              className={`flex flex-col items-center justify-center p-1.5 text-center border-r border-slate-300 ${
                left.passedAway ? 'bg-slate-200 text-slate-700' : `${theme.nodeFill} text-slate-900`
              }`}
            >
              <span className="text-[11px] font-bold leading-tight line-clamp-2">
                {left.name}
              </span>
              {left.passedAway && (
                <span className="text-[9px] font-semibold text-slate-500 mt-0.5">Late</span>
              )}
            </div>
            <div
              className={`flex flex-col items-center justify-center p-1.5 text-center ${
                right.passedAway ? 'bg-slate-200 text-slate-700' : `${theme.nodeAltFill} text-slate-900`
              }`}
            >
              <span className="text-[11px] font-bold leading-tight line-clamp-2">
                {right.name}
              </span>
              {right.passedAway && (
                <span className="text-[9px] font-semibold text-slate-500 mt-0.5">Late</span>
              )}
            </div>
          </div>
          {!isDivorced && (
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border border-rose-200 flex items-center justify-center text-[11px] leading-none shadow-2xs"
              style={{ color: theme.heartColor }}
            >
              ♥
            </span>
          )}
          <div className="bg-white/95 border-t border-slate-200 py-1 px-2 text-center text-[9px] font-semibold text-slate-600 truncate">
            {isDivorced ? 'Divorced' : 'Couple'}
          </div>
        </div>
      );
    }

    const p: Person = node.primary;

    if (design === 'cosmic') {
      const palette = COSMIC_PALETTE[(node.branchIndex ?? (p.gender === 'F' ? 1 : 0)) % 4];
      const borderCol = p.passedAway ? '#94A3B8' : palette.border;
      const boxGlow = p.passedAway
        ? '0 0 10px rgba(148, 163, 184, 0.35)'
        : isFocused
        ? `0 0 0 4px rgba(255,255,255,0.45), ${palette.glow}`
        : palette.glow;
      const sizeCls = node.isRoot ? 'w-[76px] h-[76px] text-lg' : 'w-[56px] h-[56px] text-xs';

      return (
        <div
          data-cosmic-node="true"
          data-circle-node="true"
          className="relative flex flex-col items-center select-none"
        >
          <div
            style={{
              borderColor: borderCol,
              boxShadow: boxGlow,
            }}
            className={`${sizeCls} rounded-full border-[2.5px] bg-[#0B1530] text-slate-50 overflow-hidden flex items-center justify-center font-bold transition-transform`}
          >
            {p.photo ? (
              <img
                src={p.photo}
                alt={p.name}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${p.passedAway ? 'grayscale opacity-75' : ''}`}
              />
            ) : (
              <span className={p.passedAway ? 'text-slate-300' : 'text-white'}>
                {getInitials(p.name)}
              </span>
            )}
          </div>
          <div
            style={{ transform: 'translateX(-50%)' }}
            className="absolute top-full left-1/2 mt-1.5 flex flex-col items-center pointer-events-none"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#070D1F]/85 text-[10.5px] font-semibold text-slate-100 whitespace-nowrap leading-tight tracking-wide">
              {p.name}
            </span>
            {p.passedAway && (
              <span className="text-[9px] font-medium text-slate-400 leading-none mt-0.5">
                Late
              </span>
            )}
          </div>
        </div>
      );
    }

    if (design === 'silhouette') {
      const silPalette = [
        { border: '#14532D', fill: '#E8F5EC', text: '#14532D' }, // Forest Ink
        { border: '#1E3A8A', fill: '#EBF1FC', text: '#1E3A8A' }, // Deep Lapis
        { border: '#9A3412', fill: '#FDF0E7', text: '#9A3412' }, // Terracotta
        { border: '#6B21A8', fill: '#F5ECFD', text: '#6B21A8' }, // Plum
      ];
      const pal = silPalette[(node.branchIndex ?? node.generation) % 4];
      const sizeCls = node.isRoot ? 'w-[56px] h-[56px] text-sm' : 'w-[44px] h-[44px] text-xs';

      return (
        <div
          data-silhouette-node="true"
          data-circle-node="true"
          className="relative flex flex-col items-center select-none"
        >
          <div
            style={{
              backgroundColor: p.passedAway ? '#E2E8F0' : pal.fill,
              borderColor: p.passedAway ? '#64748B' : pal.border,
              color: p.passedAway ? '#475569' : pal.text,
              boxShadow: isFocused ? '0 0 0 3px #1C1917' : '0 1px 3px rgba(28,25,23,0.12)',
            }}
            className={`${sizeCls} rounded-full border-2 overflow-hidden flex items-center justify-center font-bold`}
          >
            {p.photo ? (
              <img
                src={p.photo}
                alt={p.name}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${p.passedAway ? 'grayscale opacity-80' : ''}`}
              />
            ) : (
              <span>{getInitials(p.name)}</span>
            )}
          </div>
          <div
            style={{ transform: 'translateX(-50%)' }}
            className="absolute top-full left-1/2 mt-1 flex flex-col items-center pointer-events-none"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#F7F4EE]/92 text-[10.5px] font-semibold text-[#1C1917] whitespace-nowrap leading-tight">
              {p.name}
            </span>
            {p.passedAway && (
              <span className="text-[9px] font-medium text-stone-500 leading-none mt-0.5">
                Late
              </span>
            )}
          </div>
        </div>
      );
    }

    if (design === 'circle' || node.isCircular) {
      if (design === 'circle') {
        const palette = COSMIC_PALETTE[(node.branchIndex ?? (p.gender === 'F' ? 1 : 0)) % 4];
        const borderCol = p.passedAway ? '#94A3B8' : palette.border;
        const boxGlow = p.passedAway
          ? '0 0 12px rgba(148, 163, 184, 0.35)'
          : isFocused
          ? `0 0 0 4px rgba(255,255,255,0.48), ${palette.glow}`
          : palette.glow;
        return (
          <div
            data-circle-node="true"
            data-cosmic-orbit-node="true"
            style={{
              borderColor: borderCol,
              boxShadow: boxGlow,
              background: p.passedAway
                ? 'radial-gradient(circle at 30% 30%, #1E293B 0%, #0F172A 100%)'
                : `radial-gradient(circle at 30% 25%, ${palette.tint} 0%, #0B1530 72%)`,
            }}
            className={`${
              node.isRoot ? 'w-[122px] h-[122px]' : 'w-[116px] h-[116px]'
            } rounded-full p-2.5 border-[2.5px] text-center flex flex-col items-center justify-center transition-transform`}
          >
            {p.photo && (
              <img
                src={p.photo}
                alt={p.name}
                referrerPolicy="no-referrer"
                className={`w-7 h-7 rounded-full object-cover mb-1 border border-white/25 ${
                  p.passedAway ? 'grayscale opacity-75' : ''
                }`}
              />
            )}
            <div
              className={`text-[11.5px] font-bold leading-tight line-clamp-2 ${
                p.passedAway ? 'text-slate-300' : 'text-slate-50'
              }`}
            >
              {p.name}
            </div>
            <div
              className={`text-[9.5px] mt-1 truncate max-w-[92px] ${
                p.passedAway ? 'text-slate-400' : 'text-sky-200/80'
              }`}
            >
              {[p.passedAway ? 'Late' : null, p.house || null, p.blood || null]
                .filter(Boolean)
                .join(' · ') || node.tierLabel}
            </div>
          </div>
        );
      }

      return (
        <div
          data-circle-node="true"
          className={`w-[116px] h-[116px] rounded-full p-2.5 border-2 text-center flex flex-col items-center justify-center transition-shadow ${
            design === 'circle_design' ? 'shadow-md ring-2 ring-white/75' : 'shadow-xs'
          } ${
            p.passedAway
              ? 'bg-slate-200/95 border-slate-400 text-slate-700'
              : `${theme.nodeFill} ${theme.nodeBorder} text-slate-900`
          } ${isFocused ? `ring-4 ${theme.focusRing}` : ''}`}
        >
          <div className="text-[11.5px] font-bold leading-tight line-clamp-2">
            {p.name}
          </div>
          <div className="text-[9.5px] text-slate-600 mt-1 truncate max-w-[92px]">
            {[p.passedAway ? 'Late' : null, p.house || null, p.blood || null]
              .filter(Boolean)
              .join(' · ') || 'Member'}
          </div>
        </div>
      );
    }

    return (
      <div
        className={`w-[152px] min-h-[72px] rounded-xl px-3 py-2 border-2 text-center flex flex-col items-center justify-center shadow-xs transition-shadow ${
          p.passedAway
            ? 'bg-slate-200/95 border-slate-400 text-slate-700'
            : `${theme.nodeFill} ${theme.nodeBorder} text-slate-900`
        } ${isFocused ? `ring-4 ${theme.focusRing}` : ''}`}
      >
        <div className="text-xs font-bold leading-snug line-clamp-2">{p.name}</div>
        <div className="text-[10px] text-slate-600 mt-0.5 truncate max-w-full">
          {[p.passedAway ? 'Late' : null, p.house || null, p.blood || null]
            .filter(Boolean)
            .join(' · ') || node.tierLabel}
        </div>
        {node.divorcedSpouses.length > 0 && (
          <div className="text-[9px] text-rose-700 font-medium mt-0.5">
            Divorced link
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 space-y-3">
      {/* Interactive Pan/Zoom Tree Surface */}
      <div
        ref={containerRef}
        data-testid="tree-canvas"
        data-design={design}
        data-theme={theme.id}
        data-focus-id={focusPersonId}
        data-node-count={layout.nodes.length}
        data-heart-count={layout.coupleHearts.length}
        data-circular-nodes={layout.nodes.filter((n) => n.isCircular).length}
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        style={{
          background:
            design === 'cosmic'
              ? 'radial-gradient(circle at 50% 84%, #132554 0%, #070D1F 68%, #040814 100%)'
              : design === 'circle'
              ? 'radial-gradient(circle at 50% 50%, #132554 0%, #070D1F 68%, #040814 100%)'
              : design === 'circle_design'
              ? 'radial-gradient(circle at 50% 18%, #CCFBF1 0%, #DBEAFE 52%, #EDE9FE 100%)'
              : design === 'silhouette'
              ? '#F7F4EE'
              : theme.canvasTint,
        }}
        className={`relative w-full h-[60vh] min-h-[430px] rounded-2xl overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
          design === 'cosmic' || design === 'circle'
            ? 'border border-slate-800'
            : design === 'circle_design'
            ? 'border border-sky-200/80'
            : design === 'silhouette'
            ? 'border border-stone-200'
            : 'border border-slate-200'
        }`}
      >
        {store.backgroundImage && (
          <div
            data-testid="tree-bg-image"
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center pointer-events-none"
            style={{
              backgroundImage: `url(${store.backgroundImage})`,
              opacity: store.backgroundOpacity ?? 0.25,
            }}
          />
        )}

        {/* Option 1 Cosmic Header: Clean Family Title & Total Member Count */}
        {design === 'cosmic' && (
          <div
            data-testid="cosmic-header"
            className="absolute top-4 left-0 right-0 z-10 flex flex-col items-center pointer-events-none px-4 text-center"
          >
            <h2 className="font-display text-lg md:text-2xl font-bold text-slate-50 tracking-tight">
              {store.familyName || 'Family Heritage'}
            </h2>
            <p className="text-xs text-sky-200/90 tabular-nums mt-0.5 tracking-wide">
              {store.people.length} Total Members · {maxGenDisplay} Generations
            </p>
          </div>
        )}

        {/* Option 2 Silhouette Header: Bold Title & Member Counter Pill */}
        {design === 'silhouette' && (
          <div
            data-testid="silhouette-header"
            className="absolute top-4 left-0 right-0 z-10 flex flex-col items-center pointer-events-none px-4 text-center"
          >
            <h2 className="font-display text-xl md:text-2xl font-bold text-stone-900 tracking-tight">
              {store.familyName || 'Family Heritage'}
            </h2>
            <div className="mt-1.5 inline-flex items-center px-3 py-0.5 rounded-full bg-[#EBE6DF] border border-[#D6CEBE] text-xs font-semibold text-stone-800 tabular-nums">
              {store.people.length} Members · {maxGenDisplay} Generations
            </div>
          </div>
        )}

        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
            width: layout.width,
            height: layout.height,
          }}
          className="relative"
        >
          {/* SVG Layer: Orbital Shells, Cosmic Fan Grid, Silhouette Canopy/Trunk, Lines & Hearts */}
          <svg
            width={layout.width}
            height={layout.height}
            className="absolute inset-0 pointer-events-none"
          >
            <defs>
              <filter id="cosmic-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {design === 'circle' && (
              <g data-testid="circle-cosmic-grid">
                {/* Subtle radial spokes fanning 360deg from center nucleus */}
                {Array.from({ length: 12 }, (_, idx) => {
                  const ang = (idx / 12) * Math.PI * 2;
                  const outerR =
                    (layout.shellRadii[layout.shellRadii.length - 1]?.radius ?? 480) + 60;
                  const cx = layout.width / 2;
                  const cy = layout.height / 2;
                  return (
                    <line
                      key={`orbit-spoke-${idx}`}
                      x1={cx}
                      y1={cy}
                      x2={cx + Math.cos(ang) * outerR}
                      y2={cy + Math.sin(ang) * outerR}
                      stroke="rgba(148, 163, 184, 0.14)"
                      strokeWidth={1}
                      strokeDasharray="3 6"
                    />
                  );
                })}
                {/* Subtle cosmic star points */}
                {Array.from({ length: 42 }, (_, idx) => {
                  const sx = ((idx * 173 + 47) % (layout.width - 60)) + 30;
                  const sy = ((idx * 97 + 29) % (layout.height - 60)) + 30;
                  return (
                    <circle
                      key={`orbit-star-${idx}`}
                      cx={sx}
                      cy={sy}
                      r={idx % 3 === 0 ? 1.5 : 0.9}
                      fill="#BAE6FD"
                      opacity={0.22 + (idx % 4) * 0.08}
                    />
                  );
                })}
                {layout.shellRadii.map((shell) => {
                  const cx = layout.width / 2;
                  const cy = layout.height / 2;
                  const labelX =
                    shell.generation === 0
                      ? cx
                      : cx + (shell.radius - 76) * Math.cos(-Math.PI / 4);
                  const labelY =
                    shell.generation === 0
                      ? cy - shell.radius + 12
                      : cy + (shell.radius - 76) * Math.sin(-Math.PI / 4);
                  return (
                    <g key={shell.generation}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={shell.radius}
                        fill="none"
                        stroke="rgba(125, 211, 252, 0.28)"
                        strokeWidth={1.4}
                        strokeDasharray="6 6"
                      />
                      <text
                        x={labelX}
                        y={labelY}
                        textAnchor="middle"
                        fill="rgba(186, 230, 253, 0.85)"
                        stroke="#070D1F"
                        strokeWidth={4}
                        paintOrder="stroke"
                        fontSize={12}
                        fontWeight={600}
                      >
                        {shell.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {design === 'cosmic' && layout.cosmicCenter && (
              <g data-testid="cosmic-grid">
                {/* Subtle radial grid spokes fanning upward */}
                {Array.from({ length: 13 }, (_, idx) => {
                  const ang = -Math.PI * 0.92 + (idx / 12) * Math.PI * 0.84;
                  const outerR =
                    (layout.cosmicArcs?.[layout.cosmicArcs.length - 1]?.radius ?? 480) + 60;
                  return (
                    <line
                      key={`spoke-${idx}`}
                      x1={layout.cosmicCenter!.x}
                      y1={layout.cosmicCenter!.y}
                      x2={layout.cosmicCenter!.x + Math.cos(ang) * outerR}
                      y2={layout.cosmicCenter!.y + Math.sin(ang) * outerR}
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeWidth={1}
                      strokeDasharray="3 6"
                    />
                  );
                })}
                {/* Subtle cosmic star points */}
                {Array.from({ length: 42 }, (_, idx) => {
                  const sx = ((idx * 173 + 47) % (layout.width - 60)) + 30;
                  const sy = ((idx * 97 + 29) % (layout.height - 60)) + 30;
                  return (
                    <circle
                      key={`star-${idx}`}
                      cx={sx}
                      cy={sy}
                      r={idx % 3 === 0 ? 1.5 : 0.9}
                      fill="#BAE6FD"
                      opacity={0.22 + (idx % 4) * 0.08}
                    />
                  );
                })}
                {/* Concentric semi-circular guide arcs */}
                {(layout.cosmicArcs ?? []).map((arc) => {
                  const r = arc.radius;
                  const a0 = -Math.PI * 0.94;
                  const a1 = -Math.PI * 0.06;
                  const x0 = layout.cosmicCenter!.x + Math.cos(a0) * r;
                  const y0 = layout.cosmicCenter!.y + Math.sin(a0) * r;
                  const x1 = layout.cosmicCenter!.x + Math.cos(a1) * r;
                  const y1 = layout.cosmicCenter!.y + Math.sin(a1) * r;
                  return (
                    <g key={`arc-${arc.generation}`}>
                      <path
                        d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
                        fill="none"
                        stroke="rgba(125, 211, 252, 0.25)"
                        strokeWidth={1.2}
                        strokeDasharray="5 5"
                      />
                      <text
                        x={x1 + 52}
                        y={y1 + 4}
                        fill="rgba(186, 230, 253, 0.78)"
                        fontSize={11}
                        fontWeight={600}
                      >
                        {arc.label} ({arc.slotCount}x)
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {design === 'silhouette' && layout.silhouetteCanopy && (
              <g data-testid="silhouette-backdrop">
                {/* Light-grey stippled leaf canopy */}
                {stippleLeaves.map((dot, idx) => (
                  <circle
                    key={`leaf-${idx}`}
                    cx={dot.x}
                    cy={dot.y}
                    r={dot.r}
                    fill={dot.fill}
                  />
                ))}
                {/* Minimalist symmetrical dark charcoal tree trunk & root flare */}
                <path
                  d={`M ${layout.silhouetteCanopy.cx - 22} ${layout.silhouetteCanopy.trunkBaseY}
                      Q ${layout.silhouetteCanopy.cx - 8} ${layout.silhouetteCanopy.trunkBaseY - 36},
                        ${layout.silhouetteCanopy.cx - 6} ${layout.silhouetteCanopy.trunkTopY}
                      L ${layout.silhouetteCanopy.cx + 6} ${layout.silhouetteCanopy.trunkTopY}
                      Q ${layout.silhouetteCanopy.cx + 8} ${layout.silhouetteCanopy.trunkBaseY - 36},
                        ${layout.silhouetteCanopy.cx + 22} ${layout.silhouetteCanopy.trunkBaseY}
                      Z`}
                  fill="#1C1917"
                  opacity={0.92}
                />
                {/* Ground hairline */}
                <line
                  x1={layout.silhouetteCanopy.cx - 95}
                  y1={layout.silhouetteCanopy.trunkBaseY}
                  x2={layout.silhouetteCanopy.cx + 95}
                  y2={layout.silhouetteCanopy.trunkBaseY}
                  stroke="#1C1917"
                  strokeWidth={2}
                  strokeLinecap="round"
                  opacity={0.45}
                />
              </g>
            )}

            {(design === 'normal' || design === 'dream' || design === 'circle_design') &&
              layout.tierBands.map((band) => (
                <g key={band.generation}>
                  <line
                    x1={24}
                    y1={band.y}
                    x2={layout.width - 24}
                    y2={band.y}
                    stroke={design === 'circle_design' ? 'rgba(100, 116, 139, 0.25)' : '#e2e8f0'}
                    strokeWidth={1.2}
                    strokeOpacity={0.7}
                  />
                  <text
                    x={24}
                    y={band.y - 44}
                    fill={design === 'circle_design' ? '#475569' : '#64748b'}
                    fontSize={12}
                    fontWeight={600}
                  >
                    {band.label}
                  </text>
                </g>
              ))}

            {layout.edges.map((edge, idx) => {
              if (edge.kind === 'parent') {
                if (design === 'cosmic') {
                  const mx = (edge.x1 + edge.x2) / 2;
                  const my = (edge.y1 + edge.y2) / 2;
                  const cx = layout.cosmicCenter?.x ?? layout.width / 2;
                  const cy = layout.cosmicCenter?.y ?? layout.height - 115;
                  const qx = mx * 0.85 + cx * 0.15;
                  const qy = my * 0.85 + cy * 0.15;
                  return (
                    <path
                      key={`e-${idx}`}
                      d={`M ${edge.x1} ${edge.y1} Q ${qx} ${qy} ${edge.x2} ${edge.y2}`}
                      fill="none"
                      stroke="#BAE6FD"
                      strokeWidth={1.8}
                      strokeOpacity={0.85}
                      filter="url(#cosmic-glow)"
                    />
                  );
                }
                if (design === 'silhouette') {
                  return (
                    <line
                      key={`e-${idx}`}
                      x1={edge.x1}
                      y1={edge.y1}
                      x2={edge.x2}
                      y2={edge.y2}
                      stroke="#1C1917"
                      strokeWidth={3.0}
                      strokeLinecap="round"
                      strokeOpacity={0.88}
                    />
                  );
                }
                if (design === 'circle') {
                  return (
                    <line
                      key={`e-${idx}`}
                      x1={edge.x1}
                      y1={edge.y1}
                      x2={edge.x2}
                      y2={edge.y2}
                      stroke="#BAE6FD"
                      strokeWidth={1.8}
                      strokeOpacity={0.85}
                      filter="url(#cosmic-glow)"
                    />
                  );
                }
                const midY = (edge.y1 + edge.y2) / 2;
                const d = `M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`;
                return (
                  <path
                    key={`e-${idx}`}
                    d={d}
                    fill="none"
                    stroke={theme.lineColor}
                    strokeWidth={2.2}
                    strokeOpacity={0.8}
                  />
                );
              }
              return (
                <line
                  key={`e-${idx}`}
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke={
                    design === 'cosmic' || design === 'circle'
                      ? edge.kind === 'divorced'
                        ? '#64748b'
                        : '#F472B6'
                      : design === 'silhouette'
                      ? edge.kind === 'divorced'
                        ? '#a8a29e'
                        : '#1C1917'
                      : edge.kind === 'divorced'
                      ? '#94a3b8'
                      : theme.heartColor
                  }
                  strokeWidth={2.2}
                  strokeDasharray={edge.kind === 'divorced' ? '5 4' : undefined}
                />
              );
            })}

            {/* Husband & Wife Love Symbols (child lines stem directly from here) */}
            {layout.coupleHearts.map((heart) => (
              <g
                key={heart.id}
                transform={`translate(${heart.x}, ${heart.y})`}
                data-couple-heart="true"
              >
                <circle
                  cx={0}
                  cy={0}
                  r={11}
                  fill={
                    design === 'cosmic' || design === 'circle'
                      ? '#0B1530'
                      : design === 'silhouette'
                      ? '#F7F4EE'
                      : '#ffffff'
                  }
                  stroke={
                    design === 'cosmic' || design === 'circle'
                      ? '#F472B6'
                      : design === 'silhouette'
                      ? '#1C1917'
                      : theme.heartColor
                  }
                  strokeWidth={1.6}
                />
                <path
                  d="M0 5.4 C-5.1 2 -6.6 -1.1 -4.9 -3.7 C-3.6 -5.5 -1.3 -5 0 -3 C1.3 -5 3.6 -5.5 4.9 -3.7 C6.6 -1.1 5.1 2 0 5.4 Z"
                  fill={
                    design === 'cosmic' || design === 'circle'
                      ? '#F472B6'
                      : design === 'silhouette'
                      ? '#9A3412'
                      : theme.heartColor
                  }
                />
              </g>
            ))}
          </svg>

          {/* Interactive Person / Bisected Couple Nodes */}
          {layout.nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              data-node-btn="true"
              onPointerDown={(e) => handlePointerDownNode(e, node)}
              onClick={() => {
                if (node.primary.id === focusPersonId) {
                  onEditPerson(node.primary.id);
                } else {
                  onSelectPerson(node.primary.id);
                }
              }}
              style={{
                left: node.x,
                top: node.y,
                transform: 'translate(-50%, -50%)',
              }}
              aria-label={
                node.spouse
                  ? `${node.primary.name} and ${node.spouse.name}`
                  : node.primary.name
              }
              className={`absolute focus-visible:outline-none ${
                dragEnabled || design === 'dream' ? 'cursor-move' : 'cursor-pointer'
              }`}
            >
              {renderNodeContent(node)}
            </button>
          ))}
        </div>

        {/* Subtle corner helper */}
        <div
          className={`absolute bottom-3 left-3 rounded-xl px-3 py-2 text-xs pointer-events-none ${
            design === 'cosmic' || design === 'circle'
              ? 'bg-slate-950/85 border border-slate-700 text-slate-300'
              : design === 'silhouette'
              ? 'bg-[#F7F4EE]/92 border border-stone-300 text-stone-700'
              : 'bg-white/92 backdrop-blur-xs border border-slate-200 text-slate-600'
          }`}
        >
          {design === 'circle_design'
            ? 'Circle Design: Normal top-to-bottom hierarchy · Person in circle representation'
            : design === 'circle'
            ? 'Circle Orbit: Cosmic orbital shells · Glowing branch hues · Names in circles'
            : design === 'dream'
            ? 'Dream Tree: Drag any person/couple anywhere to shape your tree · Tap selected to edit'
            : design === 'cosmic'
            ? 'Radial Fan ("Keep Doubling"): Dark cosmic semi-circular tiers · Glowing branch borders'
            : design === 'silhouette'
            ? 'Tree Silhouette: Central trunk & straight-angled branches · Stippled canopy'
            : 'Normal Type: 1st Gen centered · Children directly below parents · Single line from ♥'}
        </div>
      </div>

      {/* Bottom Tree Toolbox: Options & Focused Person Controls (Tree Designs live in top-right ⋮ menu) */}
      <div
        data-testid="tree-bottom-toolbox"
        className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowParentChildLines((v) => !v)}
              aria-pressed={showParentChildLines}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                showParentChildLines
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 inline mr-1.5" />
              Parent-Child Lines
            </button>

            <button
              type="button"
              onClick={() => onChangeBisectedCouples(!bisectedCouples)}
              aria-pressed={bisectedCouples || design === 'dream'}
              disabled={design === 'dream'}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                bisectedCouples || design === 'dream'
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Bisected Couple Circles
            </button>

            <button
              type="button"
              onClick={() => onChangeHideInLaws(!hideInLaws)}
              aria-pressed={hideInLaws}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                hideInLaws
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 inline mr-1.5" />
              Hide Son/Daughter-in-Law
            </button>

            <button
              type="button"
              onClick={() => setDragEnabled((v) => !v)}
              aria-pressed={dragEnabled || design === 'dream'}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                dragEnabled || design === 'dream'
                  ? `${theme.softBg} ${theme.softBorder} ${theme.primaryText}`
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Hand className="w-3.5 h-3.5 inline mr-1.5" />
              Manual Drag
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5 inline mr-1" />
              Undo ({undoStack.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setUndoStack([]);
                onResetManualPositions();
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
              Reset Layout
            </button>
          </div>
        </div>

        {/* Focused Person Toolbar: Elder-to-Younger Ordering & Scope */}
        {focusPerson && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">
                Selected: {focusPerson.name}
              </span>
              <span className="text-slate-400">·</span>
              <button
                type="button"
                onClick={() => onMoveOrder(focusPerson.id, 'left')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Move Left (Elder)
              </button>
              <button
                type="button"
                onClick={() => onMoveOrder(focusPerson.id, 'right')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg cursor-pointer"
              >
                Move Right (Younger)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onEditPerson(focusPerson.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg cursor-pointer ${theme.softBg} ${theme.primaryText}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit & Relationships
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setScopeMode((m) => (m === 'full' ? 'neighborhood' : 'full'))
                }
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg cursor-pointer"
              >
                Scope: {scopeMode === 'full' ? 'Full Family' : 'Near Focus (Fast)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.25, Number((z - 0.12).toFixed(2))))
                }
                aria-label="Zoom out"
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="tabular-nums font-mono text-slate-600 w-11 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(2.5, Number((z + 0.12).toFixed(2))))
                }
                aria-label="Zoom in"
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = containerRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  const fitZoom = Math.max(
                    0.32,
                    Math.min(
                      0.95,
                      (rect.width - 40) / Math.max(layout.width, 600),
                      (rect.height - 64) / Math.max(layout.height, 560),
                    ),
                  );
                  setZoom(Number(fitZoom.toFixed(2)));
                  setPan({
                    x: (rect.width - layout.width * fitZoom) / 2,
                    y: (rect.height - layout.height * fitZoom) / 2 - 12,
                  });
                }}
                aria-label="Fit tree to screen"
                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FamilyLegend />
        <span className="text-xs text-slate-500 tabular-nums">
          Theme: {theme.name} · {layout.nodes.length} nodes · {layout.coupleHearts.length} couple ♥ links
        </span>
      </div>
    </div>
  );
};
