import { jsPDF } from 'jspdf';
import {
  FamilyStore,
  PdfExportConfig,
  Person,
} from '../types/family';
import {
  buildTreeLayout,
  computeGenerations,
  extractBranch,
  TreeNodeLayout,
} from './familyLogic';
import { getTheme } from './themes';

type SupportedPdfImageFormat = 'JPEG' | 'PNG' | 'WEBP';

function detectPdfImageFormat(src?: string): SupportedPdfImageFormat | null {
  if (!src || !src.startsWith('data:image/')) return null;
  if (src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg')) return 'JPEG';
  if (src.startsWith('data:image/png')) return 'PNG';
  if (src.startsWith('data:image/webp')) return 'WEBP';
  return null;
}

function formatDisplayName(p: Person, cfg: PdfExportConfig): string {
  if (cfg.hideName) return 'Member';
  if (!cfg.hideNick && p.nick) return `${p.name} ("${p.nick}")`;
  return p.name;
}

function shouldShowPhoto(p: Person, cfg: PdfExportConfig): boolean {
  if (!p.photo) return false;
  if (cfg.hideLadiesPhotos && p.gender === 'F') return false;
  if (cfg.quality === 'medium') return false;
  return detectPdfImageFormat(p.photo) !== null;
}

function personSubLines(p: Person, cfg: PdfExportConfig): string[] {
  const lines: string[] = [];
  if (!cfg.hidePassedAway && p.passedAway) {
    lines.push(p.deathDate ? `Late (${p.deathDate})` : 'Late');
  }
  const meta: string[] = [];
  if (!cfg.hideHouse && p.house) meta.push(p.house);
  if (!cfg.hideBlood && p.blood) meta.push(p.blood);
  if (meta.length > 0) lines.push(meta.join(' · '));
  if (!cfg.hidePhone && p.phone) lines.push(p.phone);
  return lines;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function createFamilyPdfDocument(
  store: FamilyStore,
  cfg: PdfExportConfig,
): { doc: jsPDF; filename: string } {
  const scoped =
    cfg.scope === 'branch' && cfg.branchRootId !== null
      ? extractBranch(cfg.branchRootId, store.people, store.parentLinks, store.spouseLinks)
      : {
          people: store.people,
          parentLinks: store.parentLinks,
          spouseLinks: store.spouseLinks,
        };

  const people = [...scoped.people].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const title = cfg.familyName.trim() || store.familyName || 'Family';
  const slug = title.toLowerCase().replace(/\s+/g, '_');

  if (cfg.singlePage) {
    const scopeSlug = cfg.scope === 'branch' ? 'branch' : 'family';
    const doc = buildSinglePagePdf(title, people, scoped.parentLinks, scoped.spouseLinks, cfg);
    return {
      doc,
      filename: `${slug}_${cfg.design}_${scopeSlug}_${cfg.quality}.pdf`,
    };
  }

  const gens = computeGenerations(people, scoped.parentLinks, scoped.spouseLinks);
  const doc = buildMultiPagePdf(title, people, scoped.parentLinks, scoped.spouseLinks, gens, cfg);
  return {
    doc,
    filename: `${slug}_directory_${cfg.quality}.pdf`,
  };
}

export function generateFamilyPdf(store: FamilyStore, cfg: PdfExportConfig): void {
  const { doc, filename } = createFamilyPdfDocument(store, cfg);
  const blob = doc.output('blob');
  triggerBlobDownload(blob, filename);
}

function drawPdfHeart(doc: jsPDF, cx: number, cy: number, r: number): void {
  if (r < 0.08) return;
  doc.setFillColor(225, 29, 72);
  doc.setDrawColor(255, 255, 255);
  doc.circle(cx - r * 0.45, cy - r * 0.2, r * 0.55, 'F');
  doc.circle(cx + r * 0.45, cy - r * 0.2, r * 0.55, 'F');
  doc.triangle(
    cx - r * 0.96,
    cy - r * 0.05,
    cx + r * 0.96,
    cy - r * 0.05,
    cx,
    cy + r * 1.05,
    'F',
  );
}

function buildSinglePagePdf(
  title: string,
  people: Person[],
  parentLinks: { parentId: number; childId: number }[],
  spouseLinks: { personA: number; personB: number; divorced: boolean }[],
  cfg: PdfExportConfig,
): jsPDF {
  const theme = getTheme(cfg.themeId);
  const layout = buildTreeLayout({
    people,
    parentLinks,
    spouseLinks,
    design: cfg.design,
    bisectedCouples: cfg.bisectedCouples,
    hideInLaws: cfg.hideInLaws,
    showParentChildLines: true,
  });

  const qScale = cfg.quality === 'premium' ? 1.4 : cfg.quality === 'high' ? 1.15 : 1.0;
  const contentW = Math.max(720, layout.width * qScale + 80);
  const contentH = Math.max(540, layout.height * qScale + 40);

  // Reserve a readable top header band in final PDF points so huge 5,000+ person charts never crush or clip the header
  const prelimFit = Math.min(1, 14400 / contentW, 14400 / (contentH + 90 * qScale));
  const headerPt = Math.max(50, 90 * qScale * prelimFit);
  const fitScale = Math.min(1, 14400 / contentW, (14400 - headerPt) / contentH);
  const pageW = Math.max(480, contentW * fitScale);
  const pageH = Math.min(14400, contentH * fitScale + headerPt);

  const doc = new jsPDF({
    orientation: pageW >= pageH ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [pageW, pageH],
    compress: true,
  });

  const fx = (v: number) => (v * qScale + 40) * fitScale;
  const fy = (v: number) => headerPt + v * qScale * fitScale;
  const sc = (v: number) => v * qScale * fitScale;

  // Backdrop for dark cosmic (Radial Fan & Circle Orbit), soft radial tone for Circle Design, or warm off-white silhouette
  const isCosmic = cfg.design === 'cosmic';
  const isDarkCosmic = isCosmic || cfg.design === 'circle';
  const isSilhouette = cfg.design === 'silhouette';
  if (isDarkCosmic) {
    doc.setFillColor(7, 13, 31);
    doc.rect(0, 0, pageW, pageH, 'F');
  } else if (cfg.design === 'circle_design') {
    doc.setFillColor(224, 242, 254);
    doc.rect(0, 0, pageW, pageH, 'F');
  } else if (isSilhouette) {
    doc.setFillColor(247, 244, 238);
    doc.rect(0, 0, pageW, pageH, 'F');
  }

  // Title & Legend safely placed inside reserved headerPt band
  const hdrMarginX = Math.max(18, 40 * fitScale);
  const titleFontSize = Math.min(22 * qScale, Math.max(10.5, headerPt * 0.27));
  const subFontSize = Math.max(7, titleFontSize * 0.45);
  const legBox = Math.max(7, Math.min(12, subFontSize * 1.1));
  const lateBoxX = pageW - hdrMarginX - 108;
  const livingBoxX = cfg.hidePassedAway ? pageW - hdrMarginX - 54 : lateBoxX - 56;
  const maxHeaderTitleW = Math.max(160, livingBoxX - hdrMarginX - 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleFontSize);
  if (isDarkCosmic) {
    doc.setTextColor(248, 250, 252);
  } else if (isSilhouette) {
    doc.setTextColor(28, 25, 23);
  } else {
    doc.setTextColor(...theme.pdfBorderRgb);
  }
  doc.text(`${title} — Family Tree (${cfg.design.toUpperCase()})`, hdrMarginX, headerPt * 0.42, {
    maxWidth: maxHeaderTitleW,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(subFontSize);
  if (isDarkCosmic) {
    doc.setTextColor(186, 230, 253);
  } else if (isSilhouette) {
    doc.setTextColor(68, 64, 60);
  } else {
    doc.setTextColor(71, 85, 105);
  }
  doc.text(
    `Quality: ${cfg.quality.toUpperCase()} · ${layout.nodes.length} nodes · ${people.length} members · ${cfg.scope === 'branch' ? 'Branch Export' : 'Whole Family'}`,
    hdrMarginX,
    headerPt * 0.7,
    { maxWidth: maxHeaderTitleW },
  );

  // Legend top-right (always aligned inside page bounds)
  const legY = headerPt * 0.34;
  if (isDarkCosmic) {
    doc.setFillColor(11, 21, 48);
    doc.setDrawColor(34, 211, 238);
  } else if (isSilhouette) {
    doc.setFillColor(232, 245, 236);
    doc.setDrawColor(20, 83, 45);
  } else {
    doc.setFillColor(...theme.pdfFillRgb);
    doc.setDrawColor(...theme.pdfBorderRgb);
  }
  doc.setLineWidth(0.7);
  doc.rect(livingBoxX, legY, legBox, legBox, 'FD');
  doc.setTextColor(isDarkCosmic ? 248 : 15, isDarkCosmic ? 250 : 23, isDarkCosmic ? 252 : 42);
  doc.text('Living', livingBoxX + legBox + 5, legY + legBox * 0.85);

  if (!cfg.hidePassedAway) {
    doc.setFillColor(isDarkCosmic ? 51 : 226, isDarkCosmic ? 65 : 232, isDarkCosmic ? 85 : 240);
    doc.setDrawColor(100, 116, 139);
    doc.rect(lateBoxX, legY, legBox, legBox, 'FD');
    doc.text('Late (Passed away)', lateBoxX + legBox + 5, legY + legBox * 0.85);
  }

  // Design-specific backdrop geometry
  if (cfg.design === 'circle') {
    doc.setDrawColor(56, 108, 165);
    doc.setLineWidth(Math.max(0.15, 1.0 * fitScale));
    for (const shell of layout.shellRadii) {
      doc.circle(fx(layout.width / 2), fy(layout.height / 2), sc(shell.radius), 'S');
      doc.setFontSize(Math.max(0.5, sc(9)));
      doc.setTextColor(186, 230, 253);
      doc.text(shell.label, fx(layout.width / 2 + 8), fy(layout.height / 2 - shell.radius + 14));
    }
  } else if (isCosmic && layout.cosmicCenter) {
    const cx = layout.cosmicCenter.x;
    const cy = layout.cosmicCenter.y;
    const outerR = (layout.cosmicArcs?.[layout.cosmicArcs.length - 1]?.radius ?? 460) + 50;
    doc.setDrawColor(45, 72, 120);
    doc.setLineWidth(Math.max(0.12, 0.8 * fitScale));
    for (let i = 0; i <= 12; i++) {
      const ang = -Math.PI * 0.92 + (i / 12) * Math.PI * 0.84;
      doc.line(fx(cx), fy(cy), fx(cx + Math.cos(ang) * outerR), fy(cy + Math.sin(ang) * outerR));
    }
    doc.setDrawColor(56, 108, 165);
    for (const arc of layout.cosmicArcs ?? []) {
      const segs = 36;
      for (let sIdx = 0; sIdx < segs; sIdx++) {
        const a0 = -Math.PI * 0.94 + (sIdx / segs) * Math.PI * 0.88;
        const a1 = -Math.PI * 0.94 + ((sIdx + 1) / segs) * Math.PI * 0.88;
        doc.line(
          fx(cx + Math.cos(a0) * arc.radius),
          fy(cy + Math.sin(a0) * arc.radius),
          fx(cx + Math.cos(a1) * arc.radius),
          fy(cy + Math.sin(a1) * arc.radius),
        );
      }
    }
  } else if (isSilhouette && layout.silhouetteCanopy) {
    const can = layout.silhouetteCanopy;
    doc.setFillColor(214, 210, 201);
    for (let i = 0; i < 160; i++) {
      const dist = Math.sqrt((i + 0.5) / 160);
      const theta = i * 2.39996323;
      const dx = can.cx + Math.cos(theta) * dist * can.rx;
      const dy = can.cy + Math.sin(theta) * dist * can.ry;
      doc.circle(fx(dx), fy(dy), Math.max(0.2, sc(2.2)), 'F');
    }
    doc.setDrawColor(28, 25, 23);
    doc.setLineWidth(Math.max(0.6, sc(12)));
    doc.line(fx(can.cx), fy(can.trunkBaseY), fx(can.cx), fy(can.trunkTopY));
  } else {
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(Math.max(0.15, 1.0 * fitScale));
    for (const band of layout.tierBands) {
      doc.line(fx(24), fy(band.y), fx(layout.width - 24), fy(band.y));
      doc.setFontSize(Math.max(0.5, sc(9)));
      doc.setTextColor(100, 116, 139);
      doc.text(band.label, fx(24), fy(band.y - 44));
    }
  }

  // Draw edges (single line from love symbol / bisected circle to child)
  for (const e of layout.edges) {
    if (e.kind === 'parent') {
      if (isCosmic || cfg.design === 'circle') {
        doc.setDrawColor(186, 230, 253);
        doc.setLineWidth(Math.max(0.12, 1.4 * qScale * fitScale));
        doc.line(fx(e.x1), fy(e.y1), fx(e.x2), fy(e.y2));
      } else if (isSilhouette) {
        doc.setDrawColor(28, 25, 23);
        doc.setLineWidth(Math.max(0.15, 2.2 * qScale * fitScale));
        doc.line(fx(e.x1), fy(e.y1), fx(e.x2), fy(e.y2));
      } else {
        doc.setDrawColor(...theme.pdfLineRgb);
        doc.setLineWidth(Math.max(0.12, 1.5 * qScale * fitScale));
        const ym = (e.y1 + e.y2) / 2;
        doc.line(fx(e.x1), fy(e.y1), fx(e.x1), fy(ym));
        doc.line(fx(e.x1), fy(ym), fx(e.x2), fy(ym));
        doc.line(fx(e.x2), fy(ym), fx(e.x2), fy(e.y2));
      }
    } else {
      if (e.kind === 'divorced') doc.setDrawColor(148, 163, 184);
      else if (isSilhouette) doc.setDrawColor(28, 25, 23);
      else doc.setDrawColor(244, 114, 182);
      doc.setLineWidth(Math.max(0.15, 2.0 * qScale * fitScale));
      doc.line(fx(e.x1), fy(e.y1), fx(e.x2), fy(e.y2));
    }
  }

  // Draw person / bisected couple nodes (deduplicating photos via alias map; skip sub-4pt invisible images to avoid OOM)
  const photoAliasMap = new Map<string, string>();
  const allowNodePhotos = sc(26) >= 4;
  for (const node of layout.nodes) {
    drawPdfNode(doc, node, cfg, theme, fx, fy, sc, allowNodePhotos, photoAliasMap);
  }

  // Draw Couple Love Symbols above lines
  for (const heart of layout.coupleHearts) {
    drawPdfHeart(doc, fx(heart.x), fy(heart.y), sc(8));
  }

  return doc;
}

function addDeduplicatedImage(
  doc: jsPDF,
  dataUrl: string,
  x: number,
  y: number,
  w: number,
  h: number,
  photoAliasMap: Map<string, string>,
): boolean {
  const fmt = detectPdfImageFormat(dataUrl);
  if (!fmt) return false;
  let alias = photoAliasMap.get(dataUrl);
  if (!alias) {
    alias = `img_${photoAliasMap.size + 1}`;
    photoAliasMap.set(dataUrl, alias);
  }
  try {
    doc.addImage(dataUrl, fmt, x, y, w, h, alias);
    return true;
  } catch {
    return false;
  }
}

function drawPdfNode(
  doc: jsPDF,
  node: TreeNodeLayout,
  cfg: PdfExportConfig,
  theme: ReturnType<typeof getTheme>,
  fx: (v: number) => number,
  fy: (v: number) => number,
  sc: (v: number) => number,
  allowNodePhotos: boolean,
  photoAliasMap: Map<string, string>,
): void {
  const cx = fx(node.x);
  const cy = fy(node.y);

  if (node.isCoupleCircle && node.spouse) {
    const r = sc(56);
    const leftLate = !cfg.hidePassedAway && node.primary.passedAway;
    const rightLate = !cfg.hidePassedAway && node.spouse.passedAway;

    const fillRgb: [number, number, number] =
      leftLate || rightLate ? [226, 232, 240] : theme.pdfFillRgb;
    doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
    doc.setDrawColor(...theme.pdfBorderRgb);
    doc.setLineWidth(Math.max(0.12, sc(1.4)));
    doc.circle(cx, cy, r, 'FD');
    doc.line(cx, cy - r, cx, cy + r);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(0.35, sc(7.5)));
    doc.setTextColor(15, 23, 42);
    const lName = formatDisplayName(node.primary, cfg).slice(0, 12);
    const rName = formatDisplayName(node.spouse, cfg).slice(0, 12);
    const textOpts = r >= 3 ? { align: 'center' as const, maxWidth: r * 0.85 } : { align: 'center' as const };
    doc.text(lName, cx - r * 0.5, cy, textOpts);
    doc.text(rName, cx + r * 0.5, cy, textOpts);
    return;
  }

  const p = node.primary;
  const isLate = !cfg.hidePassedAway && p.passedAway;
  const parts = p.name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length === 0
      ? '?'
      : parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();

  if (cfg.design === 'cosmic') {
    const cosmicBorders: [number, number, number][] = [
      [34, 211, 238],
      [244, 114, 182],
      [250, 204, 21],
      [192, 132, 252],
    ];
    const bRgb: [number, number, number] = isLate
      ? [148, 163, 184]
      : cosmicBorders[(node.branchIndex ?? 0) % 4];
    const r = sc(node.isRoot ? 34 : 25);
    doc.setFillColor(11, 21, 48);
    doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
    doc.setLineWidth(Math.max(0.12, sc(2.0)));
    doc.circle(cx, cy, r, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(0.35, sc(node.isRoot ? 11 : 8.5)));
    doc.setTextColor(248, 250, 252);
    doc.text(initials, cx, cy + sc(3), { align: 'center' });

    doc.setFontSize(Math.max(0.35, sc(7.5)));
    doc.text(formatDisplayName(p, cfg).slice(0, 18), cx, cy + r + sc(12), { align: 'center' });
    return;
  }

  if (cfg.design === 'silhouette') {
    const silPal: Array<{ fill: [number, number, number]; border: [number, number, number] }> = [
      { fill: [232, 245, 236], border: [20, 83, 45] },
      { fill: [235, 241, 252], border: [30, 58, 138] },
      { fill: [253, 240, 231], border: [154, 52, 18] },
      { fill: [245, 236, 253], border: [107, 33, 168] },
    ];
    const pal = isLate
      ? { fill: [226, 232, 240] as [number, number, number], border: [100, 116, 139] as [number, number, number] }
      : silPal[(node.branchIndex ?? node.generation) % 4];
    const r = sc(node.isRoot ? 26 : 20);
    doc.setFillColor(pal.fill[0], pal.fill[1], pal.fill[2]);
    doc.setDrawColor(pal.border[0], pal.border[1], pal.border[2]);
    doc.setLineWidth(Math.max(0.12, sc(1.6)));
    doc.circle(cx, cy, r, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(0.35, sc(node.isRoot ? 9.5 : 7.5)));
    doc.setTextColor(28, 25, 23);
    doc.text(initials, cx, cy + sc(2.5), { align: 'center' });

    doc.setFontSize(Math.max(0.35, sc(7.5)));
    doc.text(formatDisplayName(p, cfg).slice(0, 18), cx, cy + r + sc(11), { align: 'center' });
    return;
  }

  if (node.isCircular) {
    const r = sc(48);
    const nameOpts = r >= 3 ? { align: 'center' as const, maxWidth: r * 1.6 } : { align: 'center' as const };
    const subOpts = r >= 3 ? { align: 'center' as const, maxWidth: r * 1.5 } : { align: 'center' as const };

    if (cfg.design === 'circle') {
      const cosmicBorders: [number, number, number][] = [
        [34, 211, 238],
        [244, 114, 182],
        [250, 204, 21],
        [192, 132, 252],
      ];
      const bRgb: [number, number, number] = isLate
        ? [148, 163, 184]
        : cosmicBorders[(node.branchIndex ?? 0) % 4];
      doc.setFillColor(isLate ? 22 : 11, isLate ? 32 : 21, isLate ? 56 : 48);
      doc.setDrawColor(bRgb[0], bRgb[1], bRgb[2]);
      doc.setLineWidth(Math.max(0.12, sc(1.8)));
      doc.circle(cx, cy, r, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(0.35, sc(7.5)));
      doc.setTextColor(isLate ? 203 : 248, isLate ? 213 : 250, isLate ? 225 : 252);
      const label = formatDisplayName(p, cfg);
      doc.text(label.length > 16 ? `${label.slice(0, 15)}.` : label, cx, cy - sc(4), nameOpts);
      const sub = personSubLines(p, cfg)[0];
      if (sub) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(Math.max(0.3, sc(6.2)));
        doc.setTextColor(186, 230, 253);
        doc.text(sub.length > 16 ? `${sub.slice(0, 15)}.` : sub, cx, cy + sc(11), subOpts);
      }
      return;
    }

    if (isLate) {
      doc.setFillColor(226, 232, 240);
      doc.setDrawColor(100, 116, 139);
    } else {
      doc.setFillColor(...theme.pdfFillRgb);
      doc.setDrawColor(...theme.pdfBorderRgb);
    }
    doc.setLineWidth(Math.max(0.12, sc(1.2)));
    doc.circle(cx, cy, r, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(0.35, sc(7.5)));
    doc.setTextColor(isLate ? 71 : 15, isLate ? 85 : 23, isLate ? 105 : 42);
    const label = formatDisplayName(p, cfg);
    doc.text(label.length > 16 ? `${label.slice(0, 15)}.` : label, cx, cy - sc(4), nameOpts);
    const sub = personSubLines(p, cfg)[0];
    if (sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(Math.max(0.3, sc(6.2)));
      doc.text(sub.length > 16 ? `${sub.slice(0, 15)}.` : sub, cx, cy + sc(11), subOpts);
    }
    return;
  }

  const bw = sc(142);
  const bh = sc(62);
  const x = cx - bw / 2;
  const y = cy - bh / 2;

  if (isLate) {
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(100, 116, 139);
  } else {
    doc.setFillColor(...theme.pdfFillRgb);
    doc.setDrawColor(...theme.pdfBorderRgb);
  }
  doc.setLineWidth(Math.max(0.1, sc(1.0)));
  doc.roundedRect(x, y, bw, bh, sc(7), sc(7), 'FD');

  let textOffsetX = sc(8);
  if (allowNodePhotos && shouldShowPhoto(p, cfg) && p.photo) {
    const imgSize = sc(26);
    if (addDeduplicatedImage(doc, p.photo, x + sc(6), y + sc(8), imgSize, imgSize, photoAliasMap)) {
      textOffsetX = sc(36);
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(0.35, sc(8.5)));
  doc.setTextColor(isLate ? 71 : 15, isLate ? 85 : 23, isLate ? 105 : 42);
  const label = formatDisplayName(p, cfg);
  doc.text(label.length > 20 ? `${label.slice(0, 19)}.` : label, x + textOffsetX, y + sc(20));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.max(0.3, sc(7)));
  const subLines = personSubLines(p, cfg);
  subLines.slice(0, 2).forEach((line, idx) => {
    doc.text(line.length > 24 ? `${line.slice(0, 23)}.` : line, x + textOffsetX, y + sc(33 + idx * 11));
  });
}

function buildMultiPagePdf(
  title: string,
  people: Person[],
  parentLinks: { parentId: number; childId: number }[],
  spouseLinks: { personA: number; personB: number; divorced: boolean }[],
  gens: Map<number, number>,
  cfg: PdfExportConfig,
): jsPDF {
  const theme = getTheme(cfg.themeId);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const personMap = new Map(people.map((p) => [p.id, p]));
  const parNames = new Map<number, string[]>();
  for (const l of parentLinks) {
    const parent = personMap.get(l.parentId);
    if (!parent) continue;
    let arr = parNames.get(l.childId);
    if (!arr) {
      arr = [];
      parNames.set(l.childId, arr);
    }
    arr.push(formatDisplayName(parent, cfg));
  }
  const spNames = new Map<number, string[]>();
  for (const s of spouseLinks) {
    const a = personMap.get(s.personA);
    const b = personMap.get(s.personB);
    if (!a || !b) continue;
    const tag = s.divorced ? ' (divorced)' : '';
    let arrA = spNames.get(a.id);
    if (!arrA) {
      arrA = [];
      spNames.set(a.id, arrA);
    }
    arrA.push(`${formatDisplayName(b, cfg)}${tag}`);
    let arrB = spNames.get(b.id);
    if (!arrB) {
      arrB = [];
      spNames.set(b.id, arrB);
    }
    arrB.push(`${formatDisplayName(a, cfg)}${tag}`);
  }

  const byGen = new Map<number, Person[]>();
  for (const p of people) {
    const g = gens.get(p.id) ?? 0;
    let list = byGen.get(g);
    if (!list) {
      list = [];
      byGen.set(g, list);
    }
    list.push(p);
  }
  const genKeys = [...byGen.keys()].sort((a, b) => a - b);

  const pageH = doc.internal.pageSize.getHeight();
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const bottomLimit = pageH - 44;
  let y = 50;
  let pageNumber = 1;

  const drawFooter = (pg: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`${title} · Page ${pg}`, pageW - margin, pageH - 20, { align: 'right' });
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...theme.pdfBorderRgb);
  doc.text(`${title} — Family Directory`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Quality: ${cfg.quality.toUpperCase()} · ${people.length} members · ${genKeys.length} generations`,
    margin,
    y,
  );
  y += 24;
  drawFooter(pageNumber);

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      pageNumber += 1;
      y = 48;
      drawFooter(pageNumber);
    }
  };

  const photoAliasMap = new Map<string, string>();
  const cardWidth = pageW - margin * 2;

  for (const g of genKeys) {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...theme.pdfLineRgb);
    doc.text(`Generation ${g + 1}`, margin, y);
    y += 6;
    doc.setDrawColor(...theme.pdfBorderRgb);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageW - margin, y);
    y += 14;

    const rows = byGen.get(g) ?? [];
    for (const p of rows) {
      const hasValidPhoto = shouldShowPhoto(p, cfg) && Boolean(p.photo);
      const textLeftOffset = hasValidPhoto ? 38 : 8;
      const availW = Math.max(120, cardWidth - textLeftOffset - 8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      const nameLines: string[] = doc.splitTextToSize(formatDisplayName(p, cfg), availW);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const sub = personSubLines(p, cfg);
      const subText = sub.join('   ·   ');
      const subLines: string[] = subText ? doc.splitTextToSize(subText, availW) : [];

      const parents = parNames.get(p.id) ?? [];
      const spouses = spNames.get(p.id) ?? [];
      const relParts: string[] = [];
      if (parents.length > 0) relParts.push(`Parents: ${parents.join(' & ')}`);
      if (spouses.length > 0) relParts.push(`Spouse: ${spouses.join(', ')}`);
      const relText = relParts.join('   |   ');
      const relLines: string[] = relText ? doc.splitTextToSize(relText, availW) : [];

      const textHeight =
        nameLines.length * 12 +
        subLines.length * 10.5 +
        relLines.length * 10.5 +
        8;
      const rowH = Math.max(hasValidPhoto ? 34 : 26, textHeight);
      ensureSpace(rowH + 6);

      const isLate = !cfg.hidePassedAway && p.passedAway;
      const fillRgb: [number, number, number] = isLate
        ? [241, 245, 249]
        : theme.pdfFillRgb;
      const borderRgb: [number, number, number] = isLate
        ? [203, 213, 225]
        : theme.pdfBorderRgb;
      doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
      doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
      doc.setLineWidth(0.75);
      doc.roundedRect(margin, y - 10, cardWidth, rowH, 4, 4, 'FD');

      let textX = margin + 8;
      if (hasValidPhoto && p.photo) {
        if (addDeduplicatedImage(doc, p.photo, margin + 6, y - 6, 26, 26, photoAliasMap)) {
          textX = margin + 38;
        }
      }

      let lineY = y + 3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(isLate ? 71 : 15, isLate ? 85 : 23, isLate ? 105 : 42);
      doc.text(nameLines, textX, lineY);
      lineY += nameLines.length * 12;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      if (subLines.length > 0) {
        doc.text(subLines, textX, lineY);
        lineY += subLines.length * 10.5;
      }
      if (relLines.length > 0) {
        doc.text(relLines, textX, lineY);
      }

      y += rowH + 6;
    }
    y += 10;
  }

  return doc;
}
