import {
  ParentLink,
  Person,
  SpouseLink,
  TreeDesignMode,
} from '../types/family';

export interface RelationshipStep {
  person: Person;
  type: 0 | 1 | 2; // 0 = up to parent, 1 = down to child, 2 = spouse
}

export interface FamilyFacts {
  total: number;
  living: number;
  passedAway: number;
  generations: number;
  male: number;
  female: number;
  couples: number;
  bloodGroups: Record<string, number>;
}

export interface TreeNodeLayout {
  id: number;
  primary: Person;
  spouse?: Person;
  spouses: Person[];
  divorcedSpouses: Person[];
  generation: number;
  x: number;
  y: number;
  isCoupleCircle: boolean;
  isCircular: boolean;
  tierLabel: string;
  branchIndex?: number;
  angle?: number;
  isRoot?: boolean;
}

export interface CoupleHeart {
  id: string;
  aId: number;
  bId: number;
  x: number;
  y: number;
}

export interface TreeEdgeLayout {
  fromKey: string;
  toKey: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'parent' | 'spouse' | 'divorced';
  branchIndex?: number;
}

export interface TreeLayoutResult {
  nodes: TreeNodeLayout[];
  edges: TreeEdgeLayout[];
  coupleHearts: CoupleHeart[];
  width: number;
  height: number;
  centerOffset: { x: number; y: number };
  shellRadii: { generation: number; radius: number; label: string }[];
  tierBands: { generation: number; y: number; label: string }[];
  cosmicCenter?: { x: number; y: number };
  cosmicArcs?: { generation: number; radius: number; label: string; slotCount: number }[];
  silhouetteCanopy?: {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    trunkBaseY: number;
    trunkTopY: number;
  };
}

export const DREAM_TIER_LABELS = [
  'Root (1st Gen)',
  'Bole / Trunk (2nd Gen)',
  'Limb (3rd Gen)',
  'Branches (4th Gen)',
  'Sub-branches (5th Gen)',
  'Twig (6th Gen)',
  'Sub-twig (7th Gen)',
];

export function getDreamTierLabel(genIndex: number): string {
  if (genIndex < DREAM_TIER_LABELS.length) {
    return DREAM_TIER_LABELS[genIndex];
  }
  return `Crown Tier (${genIndex + 1}th Gen)`;
}

export function getOrbitShellLabel(genIndex: number): string {
  if (genIndex === 0) return 'Nucleus (1st Gen)';
  const letters = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];
  const shell = letters[genIndex - 1] ?? `S${genIndex}`;
  return `${shell} Shell (${genIndex + 1} Gen)`;
}

/**
 * Computes generation index (0 = oldest) with loop protection.
 */
export function computeGenerations(
  people: Person[],
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): Map<number, number> {
  const gen = new Map<number, number>();
  for (const p of people) {
    gen.set(p.id, 0);
  }

  for (let round = 0; round < 80; round++) {
    let changed = false;
    for (const link of parentLinks) {
      const pg = gen.get(link.parentId);
      const cg = gen.get(link.childId);
      if (pg !== undefined && cg !== undefined && cg <= pg) {
        gen.set(link.childId, pg + 1);
        changed = true;
      }
    }
    for (const link of spouseLinks) {
      const ag = gen.get(link.personA);
      const bg = gen.get(link.personB);
      if (ag !== undefined && bg !== undefined && ag !== bg) {
        const m = Math.max(ag, bg);
        gen.set(link.personA, m);
        gen.set(link.personB, m);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return gen;
}

/**
 * Identifies son-in-law and daughter-in-law spouses (married into the family bloodline
 * without having parents in the tree, excluding the founding ancestral couple).
 */
export function getInLawIds(
  people: Person[],
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): Set<number> {
  const hasParents = new Set<number>(parentLinks.map((l) => l.childId));
  const hasChildren = new Set<number>(parentLinks.map((l) => l.parentId));
  const gens = computeGenerations(people, parentLinks, spouseLinks);

  const spouseMap = new Map<number, number[]>();
  for (const s of spouseLinks) {
    const aList = spouseMap.get(s.personA) ?? [];
    aList.push(s.personB);
    spouseMap.set(s.personA, aList);

    const bList = spouseMap.get(s.personB) ?? [];
    bList.push(s.personA);
    spouseMap.set(s.personB, bList);
  }

  // Root founders (generation 0 with no parents) are bloodline anchors, not in-laws
  const inLaws = new Set<number>();
  for (const p of people) {
    const g = gens.get(p.id) ?? 0;
    if (g === 0) continue;
    if (!hasParents.has(p.id)) {
      const spouses = spouseMap.get(p.id) ?? [];
      const marriedIntoBloodline = spouses.some((sid) => hasParents.has(sid));
      if (marriedIntoBloodline || (spouses.length > 0 && !hasChildren.has(p.id))) {
        inLaws.add(p.id);
      }
    }
  }
  return inLaws;
}

/**
 * Extracts one sub-family branch starting at `rootId` (all descendants + their spouses).
 */
export function extractBranch(
  rootId: number,
  people: Person[],
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): { people: Person[]; parentLinks: ParentLink[]; spouseLinks: SpouseLink[] } {
  const personMap = new Map(people.map((p) => [p.id, p]));
  if (!personMap.has(rootId)) {
    return { people, parentLinks, spouseLinks };
  }

  const childrenByParent = new Map<number, number[]>();
  for (const l of parentLinks) {
    const list = childrenByParent.get(l.parentId) ?? [];
    list.push(l.childId);
    childrenByParent.set(l.parentId, list);
  }

  const spousesByPerson = new Map<number, number[]>();
  for (const s of spouseLinks) {
    const a = spousesByPerson.get(s.personA) ?? [];
    a.push(s.personB);
    spousesByPerson.set(s.personA, a);
    const b = spousesByPerson.get(s.personB) ?? [];
    b.push(s.personA);
    spousesByPerson.set(s.personB, b);
  }

  const included = new Set<number>();
  const queue = [rootId];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (included.has(cur)) continue;
    included.add(cur);

    for (const sp of spousesByPerson.get(cur) ?? []) {
      included.add(sp);
    }
    for (const child of childrenByParent.get(cur) ?? []) {
      if (!included.has(child)) {
        queue.push(child);
      }
    }
  }

  return {
    people: people.filter((p) => included.has(p.id)),
    parentLinks: parentLinks.filter((l) => included.has(l.parentId) && included.has(l.childId)),
    spouseLinks: spouseLinks.filter((s) => included.has(s.personA) && included.has(s.personB)),
  };
}

/**
 * Breadth-first search with loop guard returning up to 6 shortest relationship paths.
 */
export function findRelationshipPaths(
  aId: number,
  bId: number,
  people: Person[],
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): RelationshipStep[][] {
  const personMap = new Map(people.map((p) => [p.id, p]));
  if (!personMap.has(aId) || !personMap.has(bId)) return [];
  if (aId === bId) return [[]];

  const adj = new Map<number, Array<{ to: number; type: 0 | 1 | 2 }>>();
  const pushEdge = (from: number, to: number, type: 0 | 1 | 2) => {
    const arr = adj.get(from) ?? [];
    arr.push({ to, type });
    adj.set(from, arr);
  };

  for (const l of parentLinks) {
    pushEdge(l.childId, l.parentId, 0); // up to parent
    pushEdge(l.parentId, l.childId, 1); // down to child
  }
  for (const s of spouseLinks) {
    pushEdge(s.personA, s.personB, 2);
    pushEdge(s.personB, s.personA, 2);
  }

  const dist = new Map<number, number>([[aId, 0]]);
  const preds = new Map<number, Array<{ from: number; type: 0 | 1 | 2 }>>();
  let frontier = [aId];

  while (frontier.length > 0 && !dist.has(bId) && (dist.get(frontier[0]) ?? 0) < 14) {
    const next: number[] = [];
    for (const n of frontier) {
      const d = dist.get(n)!;
      for (const edge of adj.get(n) ?? []) {
        const prevDist = dist.get(edge.to);
        if (prevDist === undefined) {
          dist.set(edge.to, d + 1);
          next.push(edge.to);
          const list = preds.get(edge.to) ?? [];
          list.push({ from: n, type: edge.type });
          preds.set(edge.to, list);
        } else if (prevDist === d + 1) {
          const list = preds.get(edge.to) ?? [];
          list.push({ from: n, type: edge.type });
          preds.set(edge.to, list);
        }
      }
    }
    frontier = next;
  }

  if (!dist.has(bId)) return [];

  const rawPaths: Array<Array<{ id: number; type: 0 | 1 | 2 }>> = [];
  const walk = (node: number, acc: Array<{ id: number; type: 0 | 1 | 2 }>) => {
    if (rawPaths.length >= 6) return;
    if (node === aId) {
      rawPaths.push([...acc].reverse());
      return;
    }
    for (const p of preds.get(node) ?? []) {
      walk(p.from, [...acc, { id: node, type: p.type }]);
    }
  };
  walk(bId, []);

  // Deduplicate identical step sequences (can occur via both father & mother of same sibling)
  const seenSignatures = new Set<string>();
  const result: RelationshipStep[][] = [];
  for (const r of rawPaths) {
    const sig = r.map((x) => `${x.id}:${x.type}`).join('|');
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    result.push(
      r
        .map((x) => {
          const person = personMap.get(x.id);
          return person ? { person, type: x.type } : null;
        })
        .filter((x): x is RelationshipStep => x !== null),
    );
  }
  return result;
}

export function describeRelationshipPath(steps: RelationshipStep[]): string {
  const n = steps.length;
  if (n === 0) return 'Same person';

  // Pure cousin shortcut (N ups followed by N downs where N >= 2)
  if (
    n >= 4 &&
    n % 2 === 0 &&
    steps.slice(0, n / 2).every((x) => x.type === 0) &&
    steps.slice(n / 2).every((x) => x.type === 1)
  ) {
    const k = n / 2 - 1;
    const ord = ['', 'first', 'second', 'third', 'fourth'];
    return `${k < 5 ? ord[k] : `${k}th`} cousin`;
  }

  const g = (p: Person, m: string, f: string) => (p.gender === 'F' ? f : m);
  const parts: string[] = [];

  for (let i = 0; i < n; i++) {
    const step = steps[i];
    if (step.type === 0 && i + 1 < n && steps[i + 1].type === 1) {
      parts.push(g(steps[i + 1].person, 'brother', 'sister'));
      i++;
    } else if (step.type === 0) {
      parts.push(g(step.person, 'father', 'mother'));
    } else if (step.type === 1) {
      parts.push(g(step.person, 'son', 'daughter'));
    } else {
      parts.push(g(step.person, 'husband', 'wife'));
    }
  }
  return parts.join("'s ");
}

export function computeFamilyFacts(
  people: Person[],
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): FamilyFacts {
  const gens = computeGenerations(people, parentLinks, spouseLinks);
  let maxGen = -1;
  for (const g of gens.values()) {
    if (g > maxGen) maxGen = g;
  }

  const bloodGroups: Record<string, number> = {};
  let living = 0;
  let passedAway = 0;
  let male = 0;
  let female = 0;

  for (const p of people) {
    if (p.passedAway) passedAway++;
    else living++;
    if (p.gender === 'F') female++;
    else male++;
    if (p.blood) {
      bloodGroups[p.blood] = (bloodGroups[p.blood] ?? 0) + 1;
    }
  }

  return {
    total: people.length,
    living,
    passedAway,
    generations: people.length === 0 ? 0 : maxGen + 1,
    male,
    female,
    couples: spouseLinks.length,
    bloodGroups,
  };
}

/**
 * Moves a person left (earlier sortOrder) or right (later sortOrder) relative to peers.
 */
export function reorderPerson(
  people: Person[],
  personId: number,
  direction: 'left' | 'right',
  parentLinks: ParentLink[],
  spouseLinks: SpouseLink[],
): Person[] {
  const gens = computeGenerations(people, parentLinks, spouseLinks);
  const targetGen = gens.get(personId);
  if (targetGen === undefined) return people;

  // Group siblings if person has parents, otherwise same generation peers
  const parentIds = parentLinks
    .filter((l) => l.childId === personId)
    .map((l) => l.parentId);

  let peerIds: Set<number>;
  if (parentIds.length > 0) {
    peerIds = new Set(
      parentLinks
        .filter((l) => parentIds.includes(l.parentId))
        .map((l) => l.childId),
    );
  } else {
    peerIds = new Set(
      people.filter((p) => gens.get(p.id) === targetGen).map((p) => p.id),
    );
  }

  const peers = people
    .filter((p) => peerIds.has(p.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const idx = peers.findIndex((p) => p.id === personId);
  if (idx === -1) return people;

  const swapIdx = direction === 'left' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= peers.length) return people;

  // Normalize sortOrders 1..N then swap
  const newOrderMap = new Map<number, number>();
  peers.forEach((p, i) => newOrderMap.set(p.id, i + 1));
  const aId = peers[idx].id;
  const bId = peers[swapIdx].id;
  const aOrd = newOrderMap.get(aId)!;
  newOrderMap.set(aId, newOrderMap.get(bId)!);
  newOrderMap.set(bId, aOrd);

  return people.map((p) =>
    newOrderMap.has(p.id) ? { ...p, sortOrder: newOrderMap.get(p.id)! } : p,
  );
}

export function getTreeDesignLabel(design: TreeDesignMode): string {
  switch (design) {
    case 'circle_design':
      return 'Circle Design';
    case 'circle':
      return 'Circle Orbit';
    case 'dream':
      return 'Dream Tree';
    case 'cosmic':
      return 'Radial Fan';
    case 'silhouette':
      return 'Tree Silhouette';
    default:
      return 'Normal Type';
  }
}

/**
 * Computes coordinates for all 5 tree designs:
 * - 'normal': hierarchical generation rows from top to bottom
 * - 'circle': atomic orbit rings (1st gen Nucleus, 2nd gen K-shell, 3rd gen L-shell, ...)
 * - 'dream': organic Root -> Bole -> Limb -> Branches -> Twigs hierarchy with bisected couple circles & manual drags
 * - 'cosmic': radial fan-chart layout ("Keep Doubling") radiating upward from bottom-center root on dark cosmic chart
 * - 'silhouette': minimalist symmetrical tree silhouette with central trunk, straight-angled branches, and stippled canopy
 */
export function buildTreeLayout(params: {
  people: Person[];
  parentLinks: ParentLink[];
  spouseLinks: SpouseLink[];
  design: TreeDesignMode;
  bisectedCouples: boolean;
  hideInLaws: boolean;
  showParentChildLines: boolean;
  focusPersonId?: number | null;
}): TreeLayoutResult {
  const {
    people,
    parentLinks,
    spouseLinks,
    design,
    bisectedCouples,
    hideInLaws,
    showParentChildLines,
  } = params;

  const inLaws = hideInLaws
    ? getInLawIds(people, parentLinks, spouseLinks)
    : new Set<number>();

  const visiblePeople = people
    .filter((p) => !inLaws.has(p.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const visibleIds = new Set(visiblePeople.map((p) => p.id));
  const visibleParents = parentLinks.filter(
    (l) => visibleIds.has(l.parentId) && visibleIds.has(l.childId),
  );
  const visibleSpouses = spouseLinks.filter(
    (s) => visibleIds.has(s.personA) && visibleIds.has(s.personB),
  );

  const gens = computeGenerations(visiblePeople, visibleParents, visibleSpouses);
  const personMap = new Map(visiblePeople.map((p) => [p.id, p]));

  const spouseAdj = new Map<number, Array<{ id: number; divorced: boolean }>>();
  for (const s of visibleSpouses) {
    const a = spouseAdj.get(s.personA) ?? [];
    a.push({ id: s.personB, divorced: s.divorced });
    spouseAdj.set(s.personA, a);
    const b = spouseAdj.get(s.personB) ?? [];
    b.push({ id: s.personA, divorced: s.divorced });
    spouseAdj.set(s.personB, b);
  }

  // Group into family units (coupled into one unit if bisectedCouples or side-by-side keeping spouses adjacent)
  const useBisected = bisectedCouples || design === 'dream';
  const placed = new Set<number>();
  interface Unit {
    key: string;
    primary: Person;
    spouse?: Person;
    spouses: Person[];
    divorcedSpouses: Person[];
    generation: number;
    memberIds: number[];
  }
  const units: Unit[] = [];

  const pushPersonUnit = (p: Person, primarySpouse?: Person) => {
    const sInfos = spouseAdj.get(p.id) ?? [];
    const spouses: Person[] = [];
    const divorcedSpouses: Person[] = [];
    for (const si of sInfos) {
      const sp = personMap.get(si.id);
      if (!sp) continue;
      spouses.push(sp);
      if (si.divorced) divorcedSpouses.push(sp);
    }
    units.push({
      key: `u-${p.id}`,
      primary: p,
      spouse: primarySpouse,
      spouses,
      divorcedSpouses,
      generation: gens.get(p.id) ?? 0,
      memberIds: primarySpouse ? [p.id, primarySpouse.id] : [p.id],
    });
  };

  for (const p of visiblePeople) {
    if (placed.has(p.id)) continue;
    placed.add(p.id);
    const sInfos = spouseAdj.get(p.id) ?? [];
    const activeMatch = sInfos.find((si) => !si.divorced && !placed.has(si.id));
    const fallbackMatch = sInfos.find((si) => !placed.has(si.id));
    const chosen = activeMatch ?? fallbackMatch;

    if (useBisected && chosen) {
      const sp = personMap.get(chosen.id);
      if (sp) {
        placed.add(sp.id);
        pushPersonUnit(p, sp);
        continue;
      }
    }

    pushPersonUnit(p);
    // When side-by-side, place active spouse immediately adjacent so the love heart sits cleanly between them
    if (!useBisected && activeMatch) {
      const sp = personMap.get(activeMatch.id);
      if (sp && !placed.has(sp.id)) {
        placed.add(sp.id);
        pushPersonUnit(sp);
      }
    }
  }

  const unitByMember = new Map<number, Unit>();
  for (const u of units) {
    for (const mid of u.memberIds) {
      unitByMember.set(mid, u);
    }
  }

  const byGen = new Map<number, Unit[]>();
  let maxGen = 0;
  for (const u of units) {
    if (u.generation > maxGen) maxGen = u.generation;
    const list = byGen.get(u.generation) ?? [];
    list.push(u);
    byGen.set(u.generation, list);
  }

  const nodeLayouts: TreeNodeLayout[] = [];
  const nodePosByKey = new Map<string, { x: number; y: number }>();
  const shellRadii: { generation: number; radius: number; label: string }[] = [];
  const tierBands: { generation: number; y: number; label: string }[] = [];
  let cosmicCenter: { x: number; y: number } | undefined;
  const cosmicArcs: { generation: number; radius: number; label: string; slotCount: number }[] = [];
  let silhouetteCanopy:
    | {
        cx: number;
        cy: number;
        rx: number;
        ry: number;
        trunkBaseY: number;
        trunkTopY: number;
      }
    | undefined;

  let width = 1200;
  let height = 820;

  // Identify active spouse pairs so adjacent couple units stay grouped for layout
  const activeSpouseSet = new Set<string>();
  for (const s of visibleSpouses) {
    if (!s.divorced) {
      const a = Math.min(s.personA, s.personB);
      const b = Math.max(s.personA, s.personB);
      activeSpouseSet.add(`${a}-${b}`);
    }
  }
  const isActiveCoupleUnits = (u1: Unit, u2: Unit): boolean => {
    for (const m1 of u1.memberIds) {
      for (const m2 of u2.memberIds) {
        const a = Math.min(m1, m2);
        const b = Math.max(m1, m2);
        if (activeSpouseSet.has(`${a}-${b}`)) return true;
      }
    }
    return false;
  };

  // Precompute parent and active-spouse adjacency maps once in O(E) so all layout passes stay O(N + E)
  const parentsByChild = new Map<number, number[]>();
  for (const l of visibleParents) {
    let arr = parentsByChild.get(l.childId);
    if (!arr) {
      arr = [];
      parentsByChild.set(l.childId, arr);
    }
    if (!arr.includes(l.parentId)) arr.push(l.parentId);
  }
  const activeSpouseByPerson = new Map<number, SpouseLink>();
  for (const s of visibleSpouses) {
    if (s.divorced) continue;
    if (!activeSpouseByPerson.has(s.personA)) activeSpouseByPerson.set(s.personA, s);
    if (!activeSpouseByPerson.has(s.personB)) activeSpouseByPerson.set(s.personB, s);
  }

  // Compute branchIndex (0..3) per unit so descendants share a cohesive branch hue in Cosmic & Silhouette views
  const unitBranchIndex = new Map<string, number>();
  const gen1List = (byGen.get(1) ?? []).slice();
  if (gen1List.length > 0) {
    let bCounter = 0;
    for (let i = 0; i < gen1List.length; i++) {
      const u = gen1List[i];
      const nextU = i + 1 < gen1List.length ? gen1List[i + 1] : undefined;
      const bIdx = bCounter % 4;
      unitBranchIndex.set(u.key, bIdx);
      if (!useBisected && nextU && isActiveCoupleUnits(u, nextU)) {
        unitBranchIndex.set(nextU.key, bIdx);
        i++;
      }
      bCounter++;
    }
  }
  for (const u of byGen.get(0) ?? []) {
    unitBranchIndex.set(u.key, u.primary.gender === 'F' ? 0 : 1);
  }
  for (let g = 2; g <= maxGen; g++) {
    for (const u of byGen.get(g) ?? []) {
      let inherited: number | undefined;
      for (const mid of u.memberIds) {
        for (const pid of parentsByChild.get(mid) ?? []) {
          const pu = unitByMember.get(pid);
          if (pu && unitBranchIndex.has(pu.key)) {
            inherited = unitBranchIndex.get(pu.key);
            break;
          }
        }
        if (inherited !== undefined) break;
      }
      if (inherited === undefined) {
        // Fallback: check spouse's branch so in-laws inherit partner's branch hue
        for (const sp of u.spouses) {
          const su = unitByMember.get(sp.id);
          if (su && unitBranchIndex.has(su.key)) {
            inherited = unitBranchIndex.get(su.key);
            break;
          }
        }
      }
      unitBranchIndex.set(u.key, inherited ?? (u.primary.gender === 'F' ? 0 : 1));
    }
  }

  if (design === 'circle') {
    const shellStep = 225;
    const minArcPerNode = 138;
    const coupleSpacing = 142;

    // Order each generation g >= 1 by parent angle while keeping spouses grouped in one block
    const orderedByGen = new Map<number, Unit[]>();
    const unitAngle = new Map<string, number>();

    const gen0 = byGen.get(0) ?? [];
    orderedByGen.set(0, gen0);
    gen0.forEach((u, idx) => {
      // Spread Gen 0 angles gently across left/center/right so Gen 1 branches start separated cleanly
      const frac = gen0.length <= 1 ? 0 : idx / (gen0.length - 1) - 0.5;
      unitAngle.set(u.key, -Math.PI / 2 + frac * Math.PI * 0.4);
    });

    const normClockwise = (ang: number): number => {
      let a = (ang + Math.PI / 2) % (Math.PI * 2);
      if (a < 0) a += Math.PI * 2;
      return a - Math.PI / 2;
    };
    const circDiff = (a: number, b: number): number => {
      let d = (a - b) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    const getUnitParentAngle = (u: Unit, g: number): number | null => {
      let bestGen = Infinity;
      let sinSum = 0;
      let cosSum = 0;
      let cnt = 0;
      for (const pid of parentsByChild.get(u.primary.id) ?? []) {
        const pu = unitByMember.get(pid);
        if (!pu || pu.generation >= g) continue;
        const pAng = unitAngle.get(pu.key);
        if (pAng === undefined) continue;
        if (pu.generation < bestGen) {
          bestGen = pu.generation;
          sinSum = Math.sin(pAng);
          cosSum = Math.cos(pAng);
          cnt = 1;
        } else if (pu.generation === bestGen) {
          sinSum += Math.sin(pAng);
          cosSum += Math.cos(pAng);
          cnt++;
        }
      }
      return cnt > 0 ? normClockwise(Math.atan2(sinSum, cosSum)) : null;
    };

    const radiusByGen = new Map<number, number>();
    let maxRadius = 280;

    for (let g = 1; g <= maxGen; g++) {
      const rawGen = byGen.get(g) ?? [];
      interface OrbitBlock {
        units: Unit[];
        parentAngle: number;
        sortKey: number;
      }
      const blocks: OrbitBlock[] = [];
      const blockIndexByUnitKey = new Map<string, number>();

      for (let i = 0; i < rawGen.length; i++) {
        const u = rawGen[i];
        const nextU = i + 1 < rawGen.length ? rawGen[i + 1] : undefined;
        let blockUnits: Unit[];
        if (!useBisected && nextU && isActiveCoupleUnits(u, nextU)) {
          blockUnits = [u, nextU];
          i++;
        } else {
          blockUnits = [u];
        }
        const blkIdx = blocks.length;
        blocks.push({
          units: blockUnits,
          parentAngle: -Math.PI / 2,
          sortKey: blockUnits[0].primary.sortOrder,
        });
        for (const bu of blockUnits) {
          blockIndexByUnitKey.set(bu.key, blkIdx);
        }
      }

      // Attach any remaining unparented spouse (e.g., secondary/divorced spouse) to their partner's block
      // so spouses sit side-by-side in the same shell and are excluded from the generation angle count
      const attachedBlockIndices = new Set<number>();
      for (let bi = 0; bi < blocks.length; bi++) {
        const blk = blocks[bi];
        if (blk.units.length !== 1) continue;
        const solo = blk.units[0];
        if ((parentsByChild.get(solo.primary.id) ?? []).length > 0) continue;

        let partnerIdx = -1;
        for (const sp of solo.spouses) {
          const su = unitByMember.get(sp.id);
          if (!su || su.generation !== g) continue;
          const candIdx = blockIndexByUnitKey.get(su.key);
          if (
            candIdx !== undefined &&
            candIdx !== bi &&
            !attachedBlockIndices.has(candIdx)
          ) {
            const partnerHasParents = blocks[candIdx].units.some(
              (bu) => (parentsByChild.get(bu.primary.id) ?? []).length > 0,
            );
            if (partnerHasParents || bi > candIdx) {
              partnerIdx = candIdx;
              break;
            }
          }
        }
        if (partnerIdx !== -1) {
          blocks[partnerIdx].units.push(solo);
          blockIndexByUnitKey.set(solo.key, partnerIdx);
          attachedBlockIndices.add(bi);
        }
      }

      const activeBlocks =
        attachedBlockIndices.size > 0
          ? blocks.filter((_, idx) => !attachedBlockIndices.has(idx))
          : blocks;

      // Use primary bloodline partner's parent angle so cousin marriages don't pull the couple to an unrelated sector
      for (const blk of activeBlocks) {
        let pAng: number | null = null;
        for (const bu of blk.units) {
          pAng = getUnitParentAngle(bu, g);
          if (pAng !== null) break;
        }
        blk.parentAngle = pAng ?? -Math.PI / 2;
        blk.sortKey = blk.units[0].primary.sortOrder;
      }

      activeBlocks.sort((a, b) => a.parentAngle - b.parentAngle || a.sortKey - b.sortKey);

      // Generation count for angle calculation excludes spouses (1 angular slot per primary unit/couple)
      const angleCount = activeBlocks.length;
      const totalUnitCount = activeBlocks.reduce((s, b) => s + b.units.length, 0);
      let maxBlockLen = 1;
      for (const blk of activeBlocks) {
        if (blk.units.length > maxBlockLen) maxBlockLen = blk.units.length;
      }
      const angleStep = angleCount === 0 ? 0 : (Math.PI * 2) / angleCount;
      const minCircRadius =
        totalUnitCount <= 1 ? 0 : (totalUnitCount * minArcPerNode) / (Math.PI * 2);
      const minWedgeRadius =
        angleCount <= 1
          ? maxBlockLen > 1
            ? maxBlockLen * minArcPerNode * 0.5
            : 0
          : (maxBlockLen * minArcPerNode) / angleStep;
      const radius = Math.max(
        g * shellStep,
        Math.ceil(minCircRadius),
        Math.ceil(minWedgeRadius),
      );
      radiusByGen.set(g, radius);
      if (radius > maxRadius) maxRadius = radius;

      // Align ring rotation to parent angles so parent-child lines radiate cleanly outward without crossing
      let bestStartAngle = -Math.PI / 2;
      if (angleCount === 1) {
        bestStartAngle = activeBlocks[0].parentAngle;
      } else if (angleCount > 1) {
        let bestScore = Infinity;
        const candidates =
          angleCount <= 120
            ? Array.from({ length: 72 }, (_, k) => -Math.PI / 2 + (k / 72) * Math.PI * 2)
            : Array.from(
                { length: 12 },
                (_, k) => activeBlocks[0].parentAngle + (k / 12 - 0.5) * angleStep,
              );
        for (const candStart of candidates) {
          let score = 0;
          for (let bi = 0; bi < angleCount; bi++) {
            const d = circDiff(candStart + bi * angleStep, activeBlocks[bi].parentAngle);
            score += d * d;
          }
          if (score < bestScore) {
            bestScore = score;
            bestStartAngle = candStart;
          }
        }
      }

      // Automated 360° / angleCount spacing; spouses sit parallel beside each other on the same shell
      const pairAngleDelta =
        radius > 0
          ? 2 * Math.asin(Math.min(0.45, coupleSpacing / (2 * radius)))
          : 0;
      const maxAllowedSpan = angleCount <= 1 ? Math.PI : angleStep * 0.82;

      activeBlocks.forEach((blk, blockIdx) => {
        const centerAngle = bestStartAngle + blockIdx * angleStep;
        // If both spouses in a couple have parents in the tree (e.g. cousin marriage), order them
        // on the sides facing their respective parents so parent-child lines never cross each other
        if (blk.units.length === 2) {
          const p0 = getUnitParentAngle(blk.units[0], g);
          const p1 = getUnitParentAngle(blk.units[1], g);
          if (p0 !== null && p1 !== null && circDiff(p0, centerAngle) > circDiff(p1, centerAngle)) {
            blk.units = [blk.units[1], blk.units[0]];
          }
        }
        const m = blk.units.length;
        const stepDelta =
          m <= 1 ? 0 : Math.min(pairAngleDelta, maxAllowedSpan / (m - 1));
        blk.units.forEach((u, memberIdx) => {
          const angle = centerAngle + (memberIdx - (m - 1) / 2) * stepDelta;
          unitAngle.set(u.key, angle);
        });
      });

      orderedByGen.set(
        g,
        activeBlocks.flatMap((b) => b.units),
      );
    }

    width = maxRadius * 2 + 220;
    height = maxRadius * 2 + 220;
    const cx = width / 2;
    const cy = height / 2;

    for (let g = 0; g <= maxGen; g++) {
      const genUnits = orderedByGen.get(g) ?? [];
      if (g === 0) {
        shellRadii.push({ generation: 0, radius: 105, label: getOrbitShellLabel(0) });
        const n = genUnits.length;
        genUnits.forEach((u, idx) => {
          const defaultX = n === 1 ? cx : cx + (idx - (n - 1) / 2) * 165;
          const defaultY = cy;
          const x = u.primary.manualX ?? defaultX;
          const y = u.primary.manualY ?? defaultY;
          nodePosByKey.set(u.key, { x, y });
          nodeLayouts.push({
            id: u.primary.id,
            primary: u.primary,
            spouse: u.spouse,
            spouses: u.spouses,
            divorcedSpouses: u.divorcedSpouses,
            generation: g,
            x,
            y,
            isCoupleCircle: Boolean(u.spouse && useBisected),
            isCircular: true,
            tierLabel: getOrbitShellLabel(g),
            branchIndex: unitBranchIndex.get(u.key) ?? 0,
            isRoot: true,
          });
        });
      } else {
        const radius = radiusByGen.get(g) ?? g * shellStep;
        shellRadii.push({ generation: g, radius, label: getOrbitShellLabel(g) });

        genUnits.forEach((u) => {
          const angle = unitAngle.get(u.key) ?? -Math.PI / 2;
          const defaultX = cx + Math.cos(angle) * radius;
          const defaultY = cy + Math.sin(angle) * radius;
          const x = u.primary.manualX ?? defaultX;
          const y = u.primary.manualY ?? defaultY;
          nodePosByKey.set(u.key, { x, y });
          nodeLayouts.push({
            id: u.primary.id,
            primary: u.primary,
            spouse: u.spouse,
            spouses: u.spouses,
            divorcedSpouses: u.divorcedSpouses,
            generation: g,
            x,
            y,
            isCoupleCircle: Boolean(u.spouse && useBisected),
            isCircular: true,
            tierLabel: getOrbitShellLabel(g),
            branchIndex: unitBranchIndex.get(u.key) ?? 0,
            angle,
            isRoot: false,
          });
        });
      }
    }
  } else if (design === 'cosmic') {
    // Radial "Keep Doubling" Fan-Chart: root at bottom-center, generations radiate upward in semi-circular arcs
    const startAngle = -Math.PI * 0.9; // -162 deg (left horizon)
    const endAngle = -Math.PI * 0.1; // -18 deg (right horizon)
    const arcSpan = endAngle - startAngle;
    const baseRingStep = 160;
    const minChordPerNode = 104;

    interface CosmicBlock {
      id: string;
      units: Unit[];
      generation: number;
      sortOrder: number;
      children: CosmicBlock[];
      attachedRight: CosmicBlock[];
      targetAngle: number;
    }

    const blocks: CosmicBlock[] = [];
    const blockByUnitKey = new Map<string, CosmicBlock>();
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const nextU = i + 1 < units.length ? units[i + 1] : undefined;
      let blockUnits: Unit[];
      if (!useBisected && nextU && u.generation === nextU.generation && isActiveCoupleUnits(u, nextU)) {
        blockUnits = [u, nextU];
        i++;
      } else {
        blockUnits = [u];
      }
      const blk: CosmicBlock = {
        id: blockUnits.map((x) => x.key).join('+'),
        units: blockUnits,
        generation: blockUnits[0].generation,
        sortOrder: blockUnits[0].primary.sortOrder,
        children: [],
        attachedRight: [],
        targetAngle: -Math.PI / 2,
      };
      blocks.push(blk);
      for (const bu of blockUnits) blockByUnitKey.set(bu.key, blk);
    }

    const rootBlocks: CosmicBlock[] = [];
    const hasParentBlock = new Set<string>();
    for (const blk of blocks) {
      let bestParent: CosmicBlock | null = null;
      let bestGen = Infinity;
      for (const bu of blk.units) {
        for (const pid of parentsByChild.get(bu.primary.id) ?? []) {
          const pu = unitByMember.get(pid);
          if (!pu) continue;
          const pBlk = blockByUnitKey.get(pu.key);
          if (pBlk && pBlk.id !== blk.id && pBlk.generation < blk.generation && pBlk.generation < bestGen) {
            bestParent = pBlk;
            bestGen = pBlk.generation;
          }
        }
      }
      if (bestParent) {
        bestParent.children.push(blk);
        hasParentBlock.add(blk.id);
      }
    }

    for (const blk of blocks) {
      if (hasParentBlock.has(blk.id)) continue;
      if (blk.generation > 0) {
        let partnerBlk: CosmicBlock | null = null;
        for (const bu of blk.units) {
          for (const sp of bu.spouses) {
            const su = unitByMember.get(sp.id);
            if (!su) continue;
            const cand = blockByUnitKey.get(su.key);
            if (cand && cand.id !== blk.id && cand.generation === blk.generation && hasParentBlock.has(cand.id)) {
              partnerBlk = cand;
              break;
            }
          }
          if (partnerBlk) break;
        }
        if (partnerBlk) {
          partnerBlk.attachedRight.push(blk);
          hasParentBlock.add(blk.id);
          continue;
        }
      }
      rootBlocks.push(blk);
    }

    // Recursively subdivide fan wedges from parent to children (doubling / multi-branch distribution)
    const assignWedge = (blk: CosmicBlock, aMin: number, aMax: number) => {
      blk.targetAngle = (aMin + aMax) / 2;
      blk.children.sort((a, b) => a.sortOrder - b.sortOrder);
      const n = blk.children.length;
      if (n === 0) return;
      const step = (aMax - aMin) / n;
      blk.children.forEach((child, idx) => {
        assignWedge(child, aMin + idx * step, aMin + (idx + 1) * step);
      });
    };

    rootBlocks.sort((a, b) => a.generation - b.generation || a.sortOrder - b.sortOrder);
    if (rootBlocks.length > 0) {
      const rStep = arcSpan / rootBlocks.length;
      rootBlocks.forEach((r, idx) => {
        assignWedge(r, startAngle + idx * rStep, startAngle + (idx + 1) * rStep);
      });
    }

    const radiusByGen = new Map<number, number>();
    let prevRadius = 0;
    for (let g = 1; g <= maxGen; g++) {
      const genUnits = byGen.get(g) ?? [];
      const minForCount =
        genUnits.length <= 1 ? baseRingStep : (genUnits.length * minChordPerNode) / arcSpan;
      const radius = Math.max(prevRadius + 148, g * baseRingStep, Math.ceil(minForCount));
      radiusByGen.set(g, radius);
      prevRadius = radius;
      cosmicArcs.push({
        generation: g,
        radius,
        label: `Generation ${g + 1}`,
        slotCount: Math.pow(2, g),
      });
    }

    const outerRadius = Math.max(260, prevRadius);
    width = Math.max(1200, Math.ceil(outerRadius * 2 + 240));
    height = Math.max(760, Math.ceil(outerRadius + 295));
    const cx = width / 2;
    const rootY = height - 115;
    cosmicCenter = { x: cx, y: rootY };

    const gen0 = byGen.get(0) ?? [];
    gen0.forEach((u, idx) => {
      const defaultX = gen0.length <= 1 ? cx : cx + (idx - (gen0.length - 1) / 2) * 118;
      const defaultY = rootY;
      const x = u.primary.manualX ?? defaultX;
      const y = u.primary.manualY ?? defaultY;
      nodePosByKey.set(u.key, { x, y });
      nodeLayouts.push({
        id: u.primary.id,
        primary: u.primary,
        spouse: u.spouse,
        spouses: u.spouses,
        divorcedSpouses: u.divorcedSpouses,
        generation: 0,
        x,
        y,
        isCoupleCircle: Boolean(u.spouse && useBisected),
        isCircular: true,
        tierLabel: 'Root (1st Gen)',
        branchIndex: unitBranchIndex.get(u.key) ?? 0,
        angle: -Math.PI / 2,
        isRoot: true,
      });
    });

    for (let g = 1; g <= maxGen; g++) {
      const genUnits = [...(byGen.get(g) ?? [])];
      if (genUnits.length === 0) continue;

      // Sort units along arc by their block targetAngle (keeping block partners + attached spouses adjacent)
      const desiredAngleMap = new Map<string, number>();
      for (const blk of blocks) {
        if (blk.generation !== g) continue;
        const members = [...blk.units, ...blk.attachedRight.flatMap((a) => a.units)];
        members.forEach((u, idx) => {
          const offset = (idx - (members.length - 1) / 2) * 0.004;
          desiredAngleMap.set(u.key, blk.targetAngle + offset);
        });
      }
      genUnits.sort(
        (a, b) =>
          (desiredAngleMap.get(a.key) ?? -Math.PI / 2) -
            (desiredAngleMap.get(b.key) ?? -Math.PI / 2) ||
          a.primary.sortOrder - b.primary.sortOrder,
      );

      const radius = radiusByGen.get(g) ?? g * baseRingStep;
      const n = genUnits.length;
      const uniformStep = n <= 1 ? 0 : arcSpan / (n - 1);

      // Blend recursive fan angle with guaranteed non-overlapping arc separation
      const angles: number[] = [];
      for (let i = 0; i < n; i++) {
        const uniformAng = n === 1 ? -Math.PI / 2 : startAngle + i * uniformStep;
        const targetAng = desiredAngleMap.get(genUnits[i].key) ?? uniformAng;
        const blended = Math.max(startAngle, Math.min(endAngle, targetAng * 0.55 + uniformAng * 0.45));
        angles.push(blended);
      }

      // Enforce min angular separation to prevent circle/label overlap
      const minDelta = minChordPerNode / radius;
      for (let i = 1; i < n; i++) {
        if (angles[i] - angles[i - 1] < minDelta) {
          angles[i] = angles[i - 1] + minDelta;
        }
      }
      if (n > 1 && angles[n - 1] > endAngle) {
        const overflow = angles[n - 1] - endAngle;
        for (let i = 0; i < n; i++) angles[i] -= overflow;
        if (angles[0] < startAngle) {
          for (let i = 0; i < n; i++) {
            angles[i] = startAngle + (i / (n - 1)) * arcSpan;
          }
        }
      }

      genUnits.forEach((u, idx) => {
        const angle = angles[idx];
        const defaultX = cx + Math.cos(angle) * radius;
        const defaultY = rootY + Math.sin(angle) * radius;
        const x = u.primary.manualX ?? defaultX;
        const y = u.primary.manualY ?? defaultY;
        nodePosByKey.set(u.key, { x, y });
        nodeLayouts.push({
          id: u.primary.id,
          primary: u.primary,
          spouse: u.spouse,
          spouses: u.spouses,
          divorcedSpouses: u.divorcedSpouses,
          generation: g,
          x,
          y,
          isCoupleCircle: Boolean(u.spouse && useBisected),
          isCircular: true,
          tierLabel: `Generation ${g + 1}`,
          branchIndex: unitBranchIndex.get(u.key) ?? 0,
          angle,
          isRoot: false,
        });
      });
    }
  } else {
    // 'normal' (1st gen center top -> children directly below), 'dream', or 'silhouette' (trunk bottom -> radiating branches upward)
    const isSilhouette = design === 'silhouette';
    const slotW = isSilhouette ? (useBisected ? 148 : 152) : useBisected ? 175 : 190;
    const subtreeGap = isSilhouette ? 22 : 28;
    const rowGap = isSilhouette ? 142 : 165;

    interface TreeBlock {
      id: string;
      units: Unit[];
      generation: number;
      sortOrder: number;
      children: TreeBlock[];
      attachedRight: TreeBlock[];
      subtreeWidth: number;
      centerX: number;
    }

    const blocks: TreeBlock[] = [];
    const blockByUnitKey = new Map<string, TreeBlock>();

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const nextU = i + 1 < units.length ? units[i + 1] : undefined;
      let blockUnits: Unit[];
      if (!useBisected && nextU && u.generation === nextU.generation && isActiveCoupleUnits(u, nextU)) {
        blockUnits = [u, nextU];
        i++;
      } else {
        blockUnits = [u];
      }
      const blk: TreeBlock = {
        id: blockUnits.map((x) => x.key).join('+'),
        units: blockUnits,
        generation: blockUnits[0].generation,
        sortOrder: blockUnits[0].primary.sortOrder,
        children: [],
        attachedRight: [],
        subtreeWidth: blockUnits.length * slotW,
        centerX: 0,
      };
      blocks.push(blk);
      for (const bu of blockUnits) {
        blockByUnitKey.set(bu.key, blk);
      }
    }

    // Build acyclic parent-child hierarchy on blocks so children always cluster directly below their parent
    const rootBlocks: TreeBlock[] = [];
    const hasParentBlock = new Set<string>();

    for (const blk of blocks) {
      let bestParent: TreeBlock | null = null;
      let bestGen = Infinity;
      let bestOrder = Infinity;

      for (const bu of blk.units) {
        for (const pid of parentsByChild.get(bu.primary.id) ?? []) {
          const pu = unitByMember.get(pid);
          if (!pu) continue;
          const pBlk = blockByUnitKey.get(pu.key);
          if (!pBlk || pBlk.id === blk.id || pBlk.generation >= blk.generation) continue;
          if (
            pBlk.generation < bestGen ||
            (pBlk.generation === bestGen && pBlk.sortOrder < bestOrder)
          ) {
            bestParent = pBlk;
            bestGen = pBlk.generation;
            bestOrder = pBlk.sortOrder;
          }
        }
      }

      if (bestParent) {
        bestParent.children.push(blk);
        hasParentBlock.add(blk.id);
      }
    }

    // Attach divorced/unlinked same-generation spouses beside their partner block so they stay nearby
    for (const blk of blocks) {
      if (hasParentBlock.has(blk.id)) continue;
      if (blk.generation > 0) {
        let partnerBlk: TreeBlock | null = null;
        for (const bu of blk.units) {
          for (const sp of bu.spouses) {
            const spUnit = unitByMember.get(sp.id);
            if (!spUnit) continue;
            const candidate = blockByUnitKey.get(spUnit.key);
            if (
              candidate &&
              candidate.id !== blk.id &&
              candidate.generation === blk.generation &&
              hasParentBlock.has(candidate.id)
            ) {
              partnerBlk = candidate;
              break;
            }
          }
          if (partnerBlk) break;
        }
        if (partnerBlk) {
          partnerBlk.attachedRight.push(blk);
          hasParentBlock.add(blk.id);
          continue;
        }
      }
      rootBlocks.push(blk);
    }

    const computeSubtreeWidth = (blk: TreeBlock): number => {
      blk.children.sort((a, b) => a.sortOrder - b.sortOrder);
      const attachedSlots = blk.attachedRight.reduce((s, r) => s + r.units.length, 0);
      const ownUnitsW = blk.units.length * slotW;
      const attachedW = attachedSlots * slotW;
      if (blk.children.length === 0) {
        blk.subtreeWidth = ownUnitsW + attachedW;
        return blk.subtreeWidth;
      }
      const childrenW =
        blk.children.reduce((s, c) => s + computeSubtreeWidth(c), 0) +
        (blk.children.length - 1) * subtreeGap;
      blk.subtreeWidth = Math.max(
        ownUnitsW + attachedW,
        childrenW / 2 + ownUnitsW / 2 + attachedW,
        childrenW,
      );
      return blk.subtreeWidth;
    };

    rootBlocks.sort((a, b) => a.generation - b.generation || a.sortOrder - b.sortOrder);
    for (const r of rootBlocks) {
      computeSubtreeWidth(r);
    }

    const unitRawX = new Map<string, number>();

    const assignBlockX = (blk: TreeBlock, leftX: number) => {
      const attachedSlots = blk.attachedRight.reduce((s, r) => s + r.units.length, 0);
      const ownUnitsW = blk.units.length * slotW;
      const attachedW = attachedSlots * slotW;
      if (blk.children.length > 0) {
        const childrenW =
          blk.children.reduce((s, c) => s + c.subtreeWidth, 0) +
          (blk.children.length - 1) * subtreeGap;
        let childCursor =
          childrenW < ownUnitsW
            ? leftX + (ownUnitsW - childrenW) / 2
            : leftX + Math.max(0, (blk.subtreeWidth - attachedW - childrenW) / 2);
        for (const ch of blk.children) {
          assignBlockX(ch, childCursor);
          childCursor += ch.subtreeWidth + subtreeGap;
        }
        const firstC = blk.children[0].centerX;
        const lastC = blk.children[blk.children.length - 1].centerX;
        blk.centerX = (firstC + lastC) / 2;
      } else {
        blk.centerX = leftX + ownUnitsW / 2;
      }

      // Position block's own units centered around blk.centerX (so couple heart sits at blk.centerX)
      const startUnitX = blk.centerX - ownUnitsW / 2 + slotW / 2;
      blk.units.forEach((u, idx) => {
        unitRawX.set(u.key, startUnitX + idx * slotW);
      });

      // Position any attached divorced/secondary blocks just to the right
      let attachCursor = blk.centerX + ownUnitsW / 2 + slotW / 2;
      for (const att of blk.attachedRight) {
        att.units.forEach((u, idx) => {
          unitRawX.set(u.key, attachCursor + idx * slotW);
        });
        attachCursor += att.units.length * slotW;
      }
    };

    let rootCursor = 0;
    for (const r of rootBlocks) {
      assignBlockX(r, rootCursor);
      rootCursor += r.subtreeWidth + subtreeGap * 2;
    }

    // Per-generation collision guard (if an attached right block nudges against a sibling subtree)
    const minRowGap = slotW - 10;
    for (let g = 0; g <= maxGen; g++) {
      const genUnits = [...(byGen.get(g) ?? [])].sort(
        (a, b) => (unitRawX.get(a.key) ?? 0) - (unitRawX.get(b.key) ?? 0),
      );
      for (let i = 1; i < genUnits.length; i++) {
        const prevX = unitRawX.get(genUnits[i - 1].key) ?? 0;
        const currX = unitRawX.get(genUnits[i].key) ?? 0;
        if (currX - prevX < minRowGap) {
          unitRawX.set(genUnits[i].key, prevX + minRowGap);
        }
      }
    }

    // Center the whole tree around width / 2, keeping Gen 0 centered
    let minX = Infinity;
    let maxX = -Infinity;
    for (const x of unitRawX.values()) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    if (!Number.isFinite(minX)) {
      minX = 0;
      maxX = 0;
    }

    const gen0Units = byGen.get(0) ?? [];
    const gen0Mid =
      gen0Units.length > 0
        ? gen0Units.reduce((s, u) => s + (unitRawX.get(u.key) ?? 0), 0) / gen0Units.length
        : (minX + maxX) / 2;

    const leftSpan = Math.max(0, gen0Mid - minX);
    const rightSpan = Math.max(0, maxX - gen0Mid);
    const symmetricHalf = Math.max(leftSpan, rightSpan) + 150;

    width = Math.max(1060, Math.ceil(symmetricHalf * 2));
    height = isSilhouette
      ? Math.max(760, (maxGen + 1) * rowGap + 270)
      : Math.max(720, (maxGen + 1) * rowGap + 210);
    const shiftX = width / 2 - gen0Mid;

    for (let g = 0; g <= maxGen; g++) {
      const genUnits = byGen.get(g) ?? [];
      const rowY =
        design === 'dream' || isSilhouette
          ? height - (isSilhouette ? 128 : 135) - g * rowGap
          : 105 + g * rowGap;

      const label =
        design === 'dream'
          ? getDreamTierLabel(g)
          : isSilhouette
          ? g === 0
            ? 'Trunk (1st Gen)'
            : `Canopy Tier ${g + 1}`
          : `Generation ${g + 1}`;
      tierBands.push({ generation: g, y: rowY, label });

      genUnits.forEach((u) => {
        const defaultX = (unitRawX.get(u.key) ?? gen0Mid) + shiftX;
        const defaultY = rowY;
        const x = u.primary.manualX ?? defaultX;
        const y = u.primary.manualY ?? defaultY;
        nodePosByKey.set(u.key, { x, y });
        nodeLayouts.push({
          id: u.primary.id,
          primary: u.primary,
          spouse: u.spouse,
          spouses: u.spouses,
          divorcedSpouses: u.divorcedSpouses,
          generation: g,
          x,
          y,
          isCoupleCircle: Boolean(u.spouse && useBisected),
          isCircular:
            design === 'circle_design' || isSilhouette || Boolean(u.spouse && useBisected),
          tierLabel: label,
          branchIndex: unitBranchIndex.get(u.key) ?? 0,
          isRoot: g === 0,
        });
      });
    }

    if (isSilhouette) {
      let cMinX = Infinity;
      let cMaxX = -Infinity;
      let cMinY = Infinity;
      let cMaxY = -Infinity;
      for (const n of nodeLayouts) {
        if (n.generation < 1) continue;
        if (n.x < cMinX) cMinX = n.x;
        if (n.x > cMaxX) cMaxX = n.x;
        if (n.y < cMinY) cMinY = n.y;
        if (n.y > cMaxY) cMaxY = n.y;
      }
      if (!Number.isFinite(cMinX)) {
        cMinX = cMaxX = width / 2;
        cMinY = cMaxY = height * 0.45;
      }
      const canopyRx = Math.max(260, (cMaxX - cMinX) / 2 + 125);
      const canopyRy = Math.max(175, (cMaxY - cMinY) / 2 + 95);
      silhouetteCanopy = {
        cx: width / 2,
        cy: (cMinY + cMaxY) / 2 - 8,
        rx: canopyRx,
        ry: canopyRy,
        trunkBaseY: height - 34,
        trunkTopY: height - 128,
      };
    }
  }

  // Build spouse lines and active CoupleHeart midpoints first
  const edges: TreeEdgeLayout[] = [];
  const coupleHearts: CoupleHeart[] = [];
  const heartByPair = new Map<string, CoupleHeart>();
  const seenSpouseEdges = new Set<string>();

  for (const s of visibleSpouses) {
    const au = unitByMember.get(s.personA);
    const bu = unitByMember.get(s.personB);
    if (!au || !bu || au.key === bu.key) continue;
    const key = au.key < bu.key ? `${au.key}<->${bu.key}` : `${bu.key}<->${au.key}`;
    if (seenSpouseEdges.has(key)) continue;
    seenSpouseEdges.add(key);

    const aPos = nodePosByKey.get(au.key);
    const bPos = nodePosByKey.get(bu.key);
    if (!aPos || !bPos) continue;

    edges.push({
      fromKey: au.key,
      toKey: bu.key,
      x1: aPos.x,
      y1: aPos.y,
      x2: bPos.x,
      y2: bPos.y,
      kind: s.divorced ? 'divorced' : 'spouse',
    });

    if (!s.divorced) {
      const a = Math.min(s.personA, s.personB);
      const b = Math.max(s.personA, s.personB);
      const heart: CoupleHeart = {
        id: `heart-${a}-${b}`,
        aId: a,
        bId: b,
        x: (aPos.x + bPos.x) / 2,
        y: (aPos.y + bPos.y) / 2,
      };
      coupleHearts.push(heart);
      heartByPair.set(`${a}-${b}`, heart);
    }
  }

  // Build parent-to-child lines:
  // If child's parents are an active couple (either merged in a bisected circle OR connected by a CoupleHeart),
  // draw ONE clean line from the love symbol / bisected couple to the child and remove redundant double lines.
  if (showParentChildLines) {
    for (const [childId, parentIds] of parentsByChild.entries()) {
      const cu = unitByMember.get(childId);
      if (!cu) continue;
      const cPos = nodePosByKey.get(cu.key);
      if (!cPos) continue;

      const consumedParents = new Set<number>();

      // 1. Check pairs of parents in parentIds for a merged unit or active love heart
      for (let i = 0; i < parentIds.length; i++) {
        const pA = parentIds[i];
        if (consumedParents.has(pA)) continue;
        for (let j = i + 1; j < parentIds.length; j++) {
          const pB = parentIds[j];
          if (consumedParents.has(pB)) continue;
          const uA = unitByMember.get(pA);
          const uB = unitByMember.get(pB);
          if (uA && uB && uA.key === uB.key && uA.key !== cu.key) {
            const pPos = nodePosByKey.get(uA.key);
            if (pPos) {
              edges.push({
                fromKey: uA.key,
                toKey: cu.key,
                x1: pPos.x,
                y1: pPos.y,
                x2: cPos.x,
                y2: cPos.y,
                kind: 'parent',
              });
              consumedParents.add(pA);
              consumedParents.add(pB);
              break;
            }
          }
          const a = Math.min(pA, pB);
          const b = Math.max(pA, pB);
          const heart = heartByPair.get(`${a}-${b}`);
          if (heart) {
            edges.push({
              fromKey: heart.id,
              toKey: cu.key,
              x1: heart.x,
              y1: heart.y,
              x2: cPos.x,
              y2: cPos.y,
              kind: 'parent',
            });
            consumedParents.add(pA);
            consumedParents.add(pB);
            break;
          }
        }
      }

      // 2. Remaining single/uncoupled parents (if only 1 parent recorded, route from their active heart if present, else parent node)
      for (const pid of parentIds) {
        if (consumedParents.has(pid)) continue;
        const pu = unitByMember.get(pid);
        if (!pu || pu.key === cu.key) continue;

        const activeSpouseLink = activeSpouseByPerson.get(pid);
        if (activeSpouseLink) {
          const a = Math.min(activeSpouseLink.personA, activeSpouseLink.personB);
          const b = Math.max(activeSpouseLink.personA, activeSpouseLink.personB);
          const heart = heartByPair.get(`${a}-${b}`);
          if (heart) {
            edges.push({
              fromKey: heart.id,
              toKey: cu.key,
              x1: heart.x,
              y1: heart.y,
              x2: cPos.x,
              y2: cPos.y,
              kind: 'parent',
            });
            continue;
          }
        }

        const pPos = nodePosByKey.get(pu.key);
        if (pPos) {
          edges.push({
            fromKey: pu.key,
            toKey: cu.key,
            x1: pPos.x,
            y1: pPos.y,
            x2: cPos.x,
            y2: cPos.y,
            kind: 'parent',
          });
        }
      }
    }
  }

  // Center around focus person if requested, else canvas center
  let centerOffset = { x: width / 2, y: height / 2 };
  if (params.focusPersonId) {
    const focusUnit = unitByMember.get(params.focusPersonId);
    if (focusUnit) {
      const pos = nodePosByKey.get(focusUnit.key);
      if (pos) centerOffset = pos;
    }
  }

  return {
    nodes: nodeLayouts,
    edges,
    coupleHearts,
    width,
    height,
    centerOffset,
    shellRadii,
    tierBands,
    cosmicCenter,
    cosmicArcs,
    silhouetteCanopy,
  };
}
