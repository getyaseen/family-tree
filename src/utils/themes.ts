import type { ThemeId } from '../types/family.ts';

export interface AppTheme {
  id: ThemeId;
  name: string;
  swatch: string;
  primaryBg: string;
  primaryHover: string;
  primaryText: string;
  softBg: string;
  softBorder: string;
  nodeFill: string;
  nodeAltFill: string;
  nodeBorder: string;
  focusRing: string;
  lineColor: string;
  heartColor: string;
  canvasTint: string;
  pdfFillRgb: [number, number, number];
  pdfBorderRgb: [number, number, number];
  pdfLineRgb: [number, number, number];
}

export const APP_THEMES: Record<ThemeId, AppTheme> = {
  emerald: {
    id: 'emerald',
    name: 'Botanical Emerald',
    swatch: '#15803d',
    primaryBg: 'bg-emerald-700',
    primaryHover: 'hover:bg-emerald-800',
    primaryText: 'text-emerald-900',
    softBg: 'bg-emerald-50',
    softBorder: 'border-emerald-300',
    nodeFill: 'bg-emerald-50',
    nodeAltFill: 'bg-emerald-100',
    nodeBorder: 'border-emerald-600',
    focusRing: 'ring-emerald-300 border-emerald-900',
    lineColor: '#15803d',
    heartColor: '#e11d48',
    canvasTint: '#ffffff',
    pdfFillRgb: [220, 252, 231],
    pdfBorderRgb: [22, 101, 52],
    pdfLineRgb: [21, 128, 61],
  },
  royal: {
    id: 'royal',
    name: 'Royal Heritage',
    swatch: '#b45309',
    primaryBg: 'bg-amber-700',
    primaryHover: 'hover:bg-amber-800',
    primaryText: 'text-amber-950',
    softBg: 'bg-amber-50',
    softBorder: 'border-amber-300',
    nodeFill: 'bg-amber-50',
    nodeAltFill: 'bg-amber-100',
    nodeBorder: 'border-amber-600',
    focusRing: 'ring-amber-300 border-amber-900',
    lineColor: '#b45309',
    heartColor: '#be123c',
    canvasTint: '#fffdf7',
    pdfFillRgb: [254, 243, 199],
    pdfBorderRgb: [146, 64, 14],
    pdfLineRgb: [180, 83, 9],
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean Sapphire',
    swatch: '#0369a1',
    primaryBg: 'bg-sky-700',
    primaryHover: 'hover:bg-sky-800',
    primaryText: 'text-sky-950',
    softBg: 'bg-sky-50',
    softBorder: 'border-sky-300',
    nodeFill: 'bg-sky-50',
    nodeAltFill: 'bg-sky-100',
    nodeBorder: 'border-sky-600',
    focusRing: 'ring-sky-300 border-sky-900',
    lineColor: '#0369a1',
    heartColor: '#e11d48',
    canvasTint: '#f8fcff',
    pdfFillRgb: [224, 242, 254],
    pdfBorderRgb: [7, 89, 133],
    pdfLineRgb: [3, 105, 161],
  },
  sunset: {
    id: 'sunset',
    name: 'Warm Terracotta',
    swatch: '#c2410c',
    primaryBg: 'bg-orange-700',
    primaryHover: 'hover:bg-orange-800',
    primaryText: 'text-orange-950',
    softBg: 'bg-orange-50',
    softBorder: 'border-orange-300',
    nodeFill: 'bg-orange-50',
    nodeAltFill: 'bg-orange-100',
    nodeBorder: 'border-orange-600',
    focusRing: 'ring-orange-300 border-orange-900',
    lineColor: '#c2410c',
    heartColor: '#be123c',
    canvasTint: '#fffaf5',
    pdfFillRgb: [255, 237, 213],
    pdfBorderRgb: [154, 52, 18],
    pdfLineRgb: [194, 65, 12],
  },
  slate: {
    id: 'slate',
    name: 'Classic Charcoal',
    swatch: '#334155',
    primaryBg: 'bg-slate-800',
    primaryHover: 'hover:bg-slate-900',
    primaryText: 'text-slate-900',
    softBg: 'bg-slate-100',
    softBorder: 'border-slate-300',
    nodeFill: 'bg-white',
    nodeAltFill: 'bg-slate-50',
    nodeBorder: 'border-slate-700',
    focusRing: 'ring-slate-300 border-slate-950',
    lineColor: '#334155',
    heartColor: '#e11d48',
    canvasTint: '#f8fafc',
    pdfFillRgb: [241, 245, 249],
    pdfBorderRgb: [51, 65, 85],
    pdfLineRgb: [51, 65, 85],
  },
};

export function getTheme(themeId?: ThemeId): AppTheme {
  return APP_THEMES[themeId ?? 'emerald'] ?? APP_THEMES.emerald;
}
