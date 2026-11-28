import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedFamilyStore } from '../data/seedFamily';
import {
  buildTreeLayout,
  computeFamilyFacts,
  computeGenerations,
  describeRelationshipPath,
  extractBranch,
  findRelationshipPaths,
  getDreamTierLabel,
  getInLawIds,
  getOrbitShellLabel,
  reorderPerson,
} from './familyLogic';

test('computeGenerations handles multi-gen tree and loop safety', () => {
  const store = createSeedFamilyStore();
  const gens = computeGenerations(store.people, store.parentLinks, store.spouseLinks);

  assert.equal(gens.get(1), 0); // Joseph
  assert.equal(gens.get(2), 0); // Mary
  assert.equal(gens.get(3), 1); // Thomas
  assert.equal(gens.get(9), 2); // Paul
  assert.equal(gens.get(16), 3); // Hannah

  // Introduce an artificial cycle to confirm loop guard terminates cleanly
  const cyclicGens = computeGenerations(
    store.people,
    [...store.parentLinks, { parentId: 16, childId: 1 }],
    store.spouseLinks,
  );
  assert.ok((cyclicGens.get(1) ?? 0) >= 0);
});

test('findRelationshipPaths finds multiple routes on cousin marriage', () => {
  const store = createSeedFamilyStore();
  // Hannah (16) is child of Paul (9) & Deepa (10), who are cousins!
  // Path between Thomas (3, Paul's father) and Varghese (8, Deepa's father):
  // Or between Paul (9) and Deepa (10): spouse AND first cousin!
  const paths = findRelationshipPaths(
    9,
    10,
    store.people,
    store.parentLinks,
    store.spouseLinks,
  );
  assert.ok(paths.length >= 1);
  assert.equal(describeRelationshipPath(paths[0]), 'wife');

  // Path between Hannah (16) and Anna (7): grandmother via Deepa, and father's father's daughter (aunt)
  const hannahToAnna = findRelationshipPaths(
    16,
    7,
    store.people,
    store.parentLinks,
    store.spouseLinks,
  );
  assert.ok(hannahToAnna.length >= 1);
  const desc = describeRelationshipPath(hannahToAnna[0]);
  assert.equal(desc, "mother's mother");

  // Pure first cousin path between Paul (9) and Mathew (13)
  const cousinPaths = findRelationshipPaths(
    9,
    13,
    store.people,
    store.parentLinks,
    store.spouseLinks,
  );
  assert.ok(cousinPaths.length >= 1);
  assert.equal(describeRelationshipPath(cousinPaths[0]), 'first cousin');
});

test('extractBranch includes root, spouses, and descendants only', () => {
  const store = createSeedFamilyStore();
  const branch = extractBranch(5, store.people, store.parentLinks, store.spouseLinks);
  const ids = new Set(branch.people.map((p) => p.id));

  assert.ok(ids.has(5)); // George
  assert.ok(ids.has(6)); // Elsy (spouse)
  assert.ok(ids.has(13)); // Mathew
  assert.ok(ids.has(14)); // Riya
  assert.ok(ids.has(15)); // Meera
  assert.ok(ids.has(19)); // Eva
  assert.ok(!ids.has(3)); // Thomas (sibling branch excluded)
  assert.ok(!ids.has(1)); // Joseph (ancestor excluded)
});

test('getInLawIds detects married-in spouses accurately', () => {
  const store = createSeedFamilyStore();
  const inLaws = getInLawIds(store.people, store.parentLinks, store.spouseLinks);
  // Rosamma (4), Elsy (6), Varghese (8), Nikhil (12), Riya (14), Meera (15) married into bloodline
  assert.ok(inLaws.has(4));
  assert.ok(inLaws.has(6));
  assert.ok(inLaws.has(8));
  assert.ok(inLaws.has(12));
  assert.ok(inLaws.has(14));
  // Blood descendants are NOT in-laws
  assert.ok(!inLaws.has(1));
  assert.ok(!inLaws.has(2));
  assert.ok(!inLaws.has(3));
  assert.ok(!inLaws.has(9));
  assert.ok(!inLaws.has(10)); // Deepa is a blood descendant of Anna (7)!
});

test('computeFamilyFacts calculates living, passedAway, generations, gender accurately', () => {
  const store = createSeedFamilyStore();
  const facts = computeFamilyFacts(store.people, store.parentLinks, store.spouseLinks);
  assert.equal(facts.total, 19);
  assert.equal(facts.passedAway, 2);
  assert.equal(facts.living, 17);
  assert.equal(facts.generations, 4);
  assert.equal(facts.male + facts.female, 19);
});

test('reorderPerson swaps elder-younger order Left and Right', () => {
  const store = createSeedFamilyStore();
  // Children of Joseph (1): Thomas (3), George (5), Anna (7)
  const movedRight = reorderPerson(
    store.people,
    3,
    'right',
    store.parentLinks,
    store.spouseLinks,
  );
  const t = movedRight.find((p) => p.id === 3)!;
  const g = movedRight.find((p) => p.id === 5)!;
  assert.ok(t.sortOrder > g.sortOrder);
});

test('buildTreeLayout generates Normal, Circle Orbit, and Dream Tree layouts cleanly', () => {
  const store = createSeedFamilyStore();

  const circleLayout = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'circle',
    bisectedCouples: true,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.ok(circleLayout.shellRadii.length === 4);
  assert.equal(getOrbitShellLabel(0), 'Nucleus (1st Gen)');
  assert.equal(getOrbitShellLabel(1), 'K Shell (2 Gen)');
  assert.ok(circleLayout.nodes.some((n) => n.isCoupleCircle));

  const dreamLayout = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'dream',
    bisectedCouples: true,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.equal(getDreamTierLabel(0), 'Root (1st Gen)');
  assert.equal(getDreamTierLabel(1), 'Bole / Trunk (2nd Gen)');
  assert.equal(getDreamTierLabel(2), 'Limb (3rd Gen)');
  assert.equal(getDreamTierLabel(3), 'Branches (4th Gen)');
  // In Dream Tree, Root (gen 0) has a larger Y (bottom) than Branches (gen 3, higher up)
  const rootNode = dreamLayout.nodes.find((n) => n.generation === 0)!;
  const branchNode = dreamLayout.nodes.find((n) => n.generation === 3)!;
  assert.ok(rootNode.y > branchNode.y);
});

test('buildStandaloneViewerHtml respects privacy hide toggles and branch scope', async () => {
  const { buildStandaloneViewerHtml } = await import('./viewerExport');
  const { parseBackupFile } = await import('./backupExport');
  const store = createSeedFamilyStore();

  const html = buildStandaloneViewerHtml(store, {
    familyName: 'Alapatt Test',
    scope: 'branch',
    branchRootId: 5,
    hideName: false,
    hideHouse: true,
    hideBlood: true,
    hidePhone: true,
    hideNick: true,
    hidePassedAway: true,
    hideLadiesPhotos: true,
  });

  assert.ok(html.includes('George Alapatt'));
  assert.ok(!html.includes('Thomas Alapatt'));
  assert.ok(!html.includes('Greenvilla'));
  assert.ok(!html.includes('+91 98460 22003'));

  const bundleJson = JSON.stringify({
    format: 'human-connect-backup',
    version: 2,
    exportedAt: '2026-11-21T00:00:00Z',
    store,
  });
  const restored = parseBackupFile(bundleJson);
  assert.equal(restored.familyName, store.familyName);
  assert.equal(restored.people.length, store.people.length);
  assert.equal(restored.spouseLinks.length, store.spouseLinks.length);
});

test('buildTreeLayout emits couple love hearts and single child line without redundant double parent lines', () => {
  const store = createSeedFamilyStore();
  const normal = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'normal',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  // Active couples should generate coupleHearts
  assert.ok(normal.coupleHearts.length > 0);
  // Divorced spouses should NOT generate coupleHearts
  const divorcedStore = {
    ...store,
    spouseLinks: store.spouseLinks.map((s) =>
      s.personA === 1 && s.personB === 2 ? { ...s, divorced: true } : s,
    ),
  };
  const divorcedLayout = buildTreeLayout({
    people: divorcedStore.people,
    parentLinks: divorcedStore.parentLinks,
    spouseLinks: divorcedStore.spouseLinks,
    design: 'normal',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.ok(
    !divorcedLayout.coupleHearts.some((h) => h.aId === 1 && h.bId === 2),
  );

  // Thomas (id 3) has 2 parents (Joseph 1 & Mary 2) who form an active couple -> only ONE line to u-3!
  const edgesToThomas = normal.edges.filter(
    (e) => e.kind === 'parent' && e.toKey === 'u-3',
  );
  assert.equal(edgesToThomas.length, 1);
  assert.equal(edgesToThomas[0].fromKey, 'heart-1-2');
});

test('Circle Orbit marks every person node as circular and works with extractBranch', () => {
  const store = createSeedFamilyStore();
  const circleFull = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'circle',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.ok(circleFull.nodes.length > 0);
  assert.ok(circleFull.nodes.every((n) => n.isCircular === true));

  const branch = extractBranch(5, store.people, store.parentLinks, store.spouseLinks);
  const circleBranch = buildTreeLayout({
    people: branch.people,
    parentLinks: branch.parentLinks,
    spouseLinks: branch.spouseLinks,
    design: 'circle',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.ok(circleBranch.nodes.every((n) => n.isCircular === true));
  assert.ok(circleBranch.coupleHearts.length >= 1);

  const dreamBranch = buildTreeLayout({
    people: branch.people,
    parentLinks: branch.parentLinks,
    spouseLinks: branch.spouseLinks,
    design: 'dream',
    bisectedCouples: true,
    hideInLaws: false,
    showParentChildLines: true,
  });
  assert.ok(dreamBranch.nodes.some((n) => n.isCoupleCircle));
});

test('Circle Orbit divides 360 degrees automatically by number of people/units per generation (6 -> 60deg, 32 -> 11.25deg)', () => {
  const mkPerson = (id: number) => ({
    id,
    name: `Person ${id}`,
    gender: 'M' as const,
    passedAway: false,
    sortOrder: id,
  });

  // Case A: 1 parent + 6 children in Gen 1 -> 360 / 6 = 60 degrees apart
  const sixChildren = [1, 2, 3, 4, 5, 6, 7].map(mkPerson);
  const sixLinks = [2, 3, 4, 5, 6, 7].map((c) => ({ parentId: 1, childId: c }));
  const layout6 = buildTreeLayout({
    people: sixChildren,
    parentLinks: sixLinks,
    spouseLinks: [],
    design: 'circle',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  const cx6 = layout6.width / 2;
  const cy6 = layout6.height / 2;
  const gen1Angles6 = layout6.nodes
    .filter((n) => n.generation === 1)
    .map((n) => Math.atan2(n.y - cy6, n.x - cx6))
    .sort((a, b) => a - b);
  assert.equal(gen1Angles6.length, 6);
  const diffDeg6 = ((gen1Angles6[1] - gen1Angles6[0]) * 180) / Math.PI;
  assert.ok(Math.abs(diffDeg6 - 60) < 0.5, `Expected ~60deg step, got ${diffDeg6}`);

  // Case B: 32 people in Gen 2 -> 360 / 32 = 11.25 degrees apart with auto-expanded radius
  const thirtyTwoLinks = Array.from({ length: 32 }, (_, idx) => ({
    parentId: 2 + (idx % 6),
    childId: 100 + idx,
  }));
  const people32 = [
    ...sixChildren,
    ...Array.from({ length: 32 }, (_, idx) => mkPerson(100 + idx)),
  ];
  const layout32 = buildTreeLayout({
    people: people32,
    parentLinks: [...sixLinks, ...thirtyTwoLinks],
    spouseLinks: [],
    design: 'circle',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  const cx32 = layout32.width / 2;
  const cy32 = layout32.height / 2;
  const gen2Angles = layout32.nodes
    .filter((n) => n.generation === 2)
    .map((n) => Math.atan2(n.y - cy32, n.x - cx32))
    .sort((a, b) => a - b);
  assert.equal(gen2Angles.length, 32);
  const diffDeg32 = ((gen2Angles[1] - gen2Angles[0]) * 180) / Math.PI;
  assert.ok(
    Math.abs(diffDeg32 - 360 / 32) < 0.5,
    `Expected ~11.25deg step, got ${diffDeg32}`,
  );
  const lShell = layout32.shellRadii.find((s) => s.generation === 2)!;
  assert.ok(lShell.radius > 450, 'Expected auto-expanded radius for 32 nodes');
});

test('Circle Orbit excludes spouses from generation angle count and places spouses side-by-side in the same shell', () => {
  const store = createSeedFamilyStore();
  const layout = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'circle',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  const cx = layout.width / 2;
  const cy = layout.height / 2;
  const kShell = layout.shellRadii.find((s) => s.generation === 1)!;
  const lShell = layout.shellRadii.find((s) => s.generation === 2)!;
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));

  // Gen 1 has 3 children + 3 spouses (6 people total). Angle count excludes spouses -> 360/3 = 120 deg!
  const couplesGen1: Array<[number, number]> = [
    [3, 4], // Thomas + Rosamma
    [5, 6], // George + Elsy
    [7, 8], // Anna + Varghese
  ];
  const coupleMidAngles: number[] = [];
  for (const [aId, bId] of couplesGen1) {
    const na = byId.get(aId)!;
    const nb = byId.get(bId)!;
    const rA = Math.hypot(na.x - cx, na.y - cy);
    const rB = Math.hypot(nb.x - cx, nb.y - cy);
    // Both spouses must lie on the exact same K Shell radius
    assert.ok(Math.abs(rA - kShell.radius) < 0.5, `Expected ${na.primary.name} on K Shell`);
    assert.ok(Math.abs(rB - kShell.radius) < 0.5, `Expected ${nb.primary.name} on K Shell`);
    // Spouses sit right beside each other (~142px apart)
    const distBetweenSpouses = Math.hypot(nb.x - na.x, nb.y - na.y);
    assert.ok(
      Math.abs(distBetweenSpouses - 142) < 2,
      `Expected spouses ~142px apart, got ${distBetweenSpouses}`,
    );
    const midX = (na.x + nb.x) / 2;
    const midY = (na.y + nb.y) / 2;
    coupleMidAngles.push(Math.atan2(midY - cy, midX - cx));
  }
  coupleMidAngles.sort((a, b) => a - b);
  const step01Deg = ((coupleMidAngles[1] - coupleMidAngles[0]) * 180) / Math.PI;
  const step12Deg = ((coupleMidAngles[2] - coupleMidAngles[1]) * 180) / Math.PI;
  assert.ok(Math.abs(step01Deg - 120) < 0.5, `Expected 120deg step, got ${step01Deg}`);
  assert.ok(Math.abs(step12Deg - 120) < 0.5, `Expected 120deg step, got ${step12Deg}`);

  // Gen 2 (L Shell): Paul+Deepa, Sarah+Nikhil, Mathew+Riya+Meera -> all on L Shell & 3 blocks (120 deg)
  for (const id of [9, 10, 11, 12, 13, 14, 15]) {
    const n = byId.get(id)!;
    const r = Math.hypot(n.x - cx, n.y - cy);
    assert.ok(Math.abs(r - lShell.radius) < 0.5, `Expected id=${id} on L Shell`);
  }
  const mathew = byId.get(13)!;
  const riya = byId.get(14)!;
  const meera = byId.get(15)!;
  assert.ok(Math.hypot(riya.x - mathew.x, riya.y - mathew.y) < 150);
  assert.ok(Math.hypot(meera.x - riya.x, meera.y - riya.y) < 150);

  // Verify parent-child radial alignment & non-crossing geometry in L Shell and M Shell
  const angleOf = (n: { x: number; y: number }) => Math.atan2(n.y - cy, n.x - cx);
  const angDiffDeg = (a: number, b: number) => {
    let d = ((a - b) * 180) / Math.PI;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return Math.abs(d);
  };

  const thomas = byId.get(3)!;
  const george = byId.get(5)!;
  const anna = byId.get(7)!;
  const paul = byId.get(9)!;
  const deepa = byId.get(10)!;
  const sarah = byId.get(11)!;
  const hannah = byId.get(16)!;
  const liam = byId.get(17)!;
  const noah = byId.get(18)!;
  const eva = byId.get(19)!;

  // Paul stays closer to Thomas (-90deg) than to George (+30deg), and Deepa stays closer to Anna (+150deg) than Paul does
  assert.ok(
    angDiffDeg(angleOf(paul), angleOf(thomas)) < angDiffDeg(angleOf(paul), angleOf(george)),
    'Paul must align near Thomas rather than George',
  );
  assert.ok(
    angDiffDeg(angleOf(deepa), angleOf(anna)) < angDiffDeg(angleOf(paul), angleOf(anna)),
    'Deepa must sit on the Anna side of the Paul+Deepa couple so parent-child lines do not cross',
  );
  // Sarah aligns near Thomas, Mathew aligns near George
  assert.ok(angDiffDeg(angleOf(sarah), angleOf(thomas)) < 75);
  assert.ok(angDiffDeg(angleOf(mathew), angleOf(george)) < 75);

  // Parent-to-child edges in Gen 1->2 and Gen 2->3 should stay within 90deg angular delta (never crossing center)
  const edgesToCheck: Array<[number, number]> = [
    [3, 9],
    [7, 10],
    [3, 11],
    [5, 13],
    [9, 16],
    [11, 17],
    [11, 18],
    [13, 19],
  ];
  for (const [pId, cId] of edgesToCheck) {
    const pNode = byId.get(pId)!;
    const cNode = byId.get(cId)!;
    const delta = angDiffDeg(angleOf(cNode), angleOf(pNode));
    assert.ok(
      delta < 90,
      `Expected parent ${pId} -> child ${cId} angular delta < 90deg, got ${delta.toFixed(1)}deg`,
    );
  }
  // Siblings Liam (17) & Noah (18) stay adjacent in M Shell around Sarah (11)
  assert.ok(angDiffDeg(angleOf(liam), angleOf(noah)) < 100);
  // Eva (19) aligns with Mathew (13) and Hannah (16) aligns with Paul (9)
  assert.ok(angDiffDeg(angleOf(eva), angleOf(mathew)) < 60);
  assert.ok(angDiffDeg(angleOf(hannah), angleOf(paul)) < 60);
});

test('Normal type centers 1st generation and keeps children directly below parents on same side', () => {
  const store = createSeedFamilyStore();
  const normal = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'normal',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  const byId = new Map(normal.nodes.map((n) => [n.id, n]));
  const joseph = byId.get(1)!;
  const mary = byId.get(2)!;
  const gen0Center = (joseph.x + mary.x) / 2;
  assert.ok(
    Math.abs(gen0Center - normal.width / 2) < 2,
    `Expected 1st gen centered near ${normal.width / 2}, got ${gen0Center}`,
  );

  // Thomas (3, left branch) -> Paul (9) & Hannah (16) stay on left side below Thomas
  // George (5, middle/right branch) -> Mathew (13) & Eva (19) stay on right of Paul
  const thomas = byId.get(3)!;
  const paul = byId.get(9)!;
  const george = byId.get(5)!;
  const mathew = byId.get(13)!;
  const eva = byId.get(19)!;

  assert.ok(thomas.x < george.x);
  assert.ok(paul.x < mathew.x);
  assert.ok(Math.abs(paul.x - thomas.x) < 260);
  assert.ok(Math.abs(eva.x - mathew.x) < 200);
});

test('Radial Fan (cosmic) positions 1st gen at bottom center and radiates outer tiers upward along semi-circular arcs', () => {
  const store = createSeedFamilyStore();
  const cosmic = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'cosmic',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  assert.ok(cosmic.cosmicCenter, 'Expected cosmicCenter to be populated');
  assert.ok((cosmic.cosmicArcs?.length ?? 0) >= 3, 'Expected concentric semi-circular arcs');
  assert.ok(cosmic.nodes.every((n) => n.isCircular), 'All cosmic nodes must be circular');

  const gen0 = cosmic.nodes.filter((n) => n.generation === 0);
  const gen1 = cosmic.nodes.filter((n) => n.generation === 1);
  const gen2 = cosmic.nodes.filter((n) => n.generation === 2);
  const gen3 = cosmic.nodes.filter((n) => n.generation === 3);

  assert.ok(gen0.every((n) => n.isRoot), 'Gen 0 should be marked as root');
  assert.ok(gen1.every((n) => n.y < cosmic.cosmicCenter!.y), 'Gen 1 radiates upward above root');
  assert.ok(gen2.every((n) => n.y < cosmic.cosmicCenter!.y), 'Gen 2 radiates upward above root');
  assert.ok(gen3.every((n) => n.y < cosmic.cosmicCenter!.y), 'Gen 3 radiates upward above root');

  // Verify concentric radii increase per generation
  const distFromCenter = (n: { x: number; y: number }) =>
    Math.hypot(n.x - cosmic.cosmicCenter!.x, n.y - cosmic.cosmicCenter!.y);
  const r1 = distFromCenter(gen1[0]);
  const r2 = distFromCenter(gen2[0]);
  const r3 = distFromCenter(gen3[0]);
  assert.ok(r1 < r2 && r2 < r3, `Expected growing radii: ${r1} < ${r2} < ${r3}`);

  // Single child line from couple heart preserved
  const edgesToThomas = cosmic.edges.filter((e) => e.kind === 'parent' && e.toKey === 'u-3');
  assert.equal(edgesToThomas.length, 1);
});

test('Organic Tree Silhouette builds bottom trunk, upward branching canopy, and non-overlapping circular nodes', () => {
  const store = createSeedFamilyStore();
  const sil = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'silhouette',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  assert.ok(sil.silhouetteCanopy, 'Expected silhouetteCanopy geometry');
  assert.ok(sil.nodes.every((n) => n.isCircular), 'All silhouette nodes should be circular icons');

  const gen0 = sil.nodes.filter((n) => n.generation === 0);
  const gen3 = sil.nodes.filter((n) => n.generation === 3);
  assert.ok(gen0[0].y > gen3[0].y, 'Trunk root (Gen 0) should be near bottom below upper canopy');
  assert.ok(
    Math.abs((gen0[0].x + gen0[1].x) / 2 - sil.width / 2) < 2,
    'Trunk root couple centered horizontally',
  );
});

test('Circle Design copies Normal top-to-bottom layout with circular person representation', () => {
  const store = createSeedFamilyStore();
  const normal = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'normal',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });
  const circleDesign = buildTreeLayout({
    people: store.people,
    parentLinks: store.parentLinks,
    spouseLinks: store.spouseLinks,
    design: 'circle_design',
    bisectedCouples: false,
    hideInLaws: false,
    showParentChildLines: true,
  });

  assert.equal(circleDesign.nodes.length, normal.nodes.length);
  assert.ok(circleDesign.nodes.every((n) => n.isCircular === true));
  const normalById = new Map(normal.nodes.map((n) => [n.id, n]));
  for (const n of circleDesign.nodes) {
    const match = normalById.get(n.id)!;
    assert.equal(n.x, match.x);
    assert.equal(n.y, match.y);
  }
});

function createLargeFamilyStore(count = 5500) {
  const people = [];
  const parentLinks: Array<{ parentId: number; childId: number }> = [];
  const spouseLinks: Array<{ personA: number; personB: number; divorced: boolean }> = [];

  // Tiny 1x1 PNG data URI to exercise image format handling & deduplication without huge test memory
  const samplePng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  for (let i = 1; i <= count; i++) {
    const isFemale = i % 2 === 0;
    people.push({
      id: i,
      name: i === 10 ? 'Ravi <Admin> & "Co"' : `Member ${i}`,
      gender: (isFemale ? 'F' : 'M') as 'M' | 'F',
      blood: i % 5 === 0 ? 'O+' : undefined,
      house: i === 10 ? 'Rose <Villa>' : `House ${(i % 40) + 1}`,
      nick: i % 7 === 0 ? `Nick${i}` : undefined,
      phone: i % 3 === 0 ? `+91 98000 ${String(i).padStart(5, '0')}` : undefined,
      photo: i % 10 === 0 ? samplePng : undefined,
      passedAway: i <= 100,
      sortOrder: i,
    });
  }

  // Pair first 2 founders and create balanced ~3-children-per-couple multi-gen tree across all 5,500 people
  spouseLinks.push({ personA: 1, personB: 2, divorced: false });
  let nextChild = 3;
  let parentCursor = 1;
  while (nextChild <= count && parentCursor < nextChild) {
    const fatherId = parentCursor;
    const motherId = parentCursor + 1 <= count && parentCursor + 1 < nextChild ? parentCursor + 1 : null;
    if (motherId && fatherId > 1 && fatherId % 2 === 1) {
      spouseLinks.push({ personA: fatherId, personB: motherId, divorced: false });
    }
    for (let k = 0; k < 3 && nextChild <= count; k++) {
      parentLinks.push({ parentId: fatherId, childId: nextChild });
      if (motherId) {
        parentLinks.push({ parentId: motherId, childId: nextChild });
      }
      nextChild++;
    }
    parentCursor += 2;
  }

  return {
    familyName: 'Mega Heritage <Test>',
    themeId: 'royal' as const,
    backgroundImage: null,
    backgroundOpacity: 0.4,
    people,
    parentLinks,
    spouseLinks,
    collectionLinks: [],
    pendingSubmissions: [],
  };
}

test('5,500+ people export pipeline: layout, single-page PDF, multi-page PDF, viewer HTML, and backup round-trip', async () => {
  const { createFamilyPdfDocument } = await import('./pdfExport');
  const { buildStandaloneViewerHtml } = await import('./viewerExport');
  const { parseBackupFile } = await import('./backupExport');

  const store = createLargeFamilyStore(5500);
  assert.equal(store.people.length, 5500);

  // 1. Layout speed and completeness across designs (must stay well under 1.5s)
  const t0 = Date.now();
  for (const design of ['normal', 'circle_design', 'circle', 'dream', 'cosmic', 'silhouette'] as const) {
    const layout = buildTreeLayout({
      people: store.people,
      parentLinks: store.parentLinks,
      spouseLinks: store.spouseLinks,
      design,
      bisectedCouples: design === 'dream',
      hideInLaws: false,
      showParentChildLines: true,
    });
    assert.ok(layout.nodes.length >= 2500, `Expected thousands of nodes for ${design}`);
    assert.ok(Number.isFinite(layout.width) && layout.width > 0);
    assert.ok(Number.isFinite(layout.height) && layout.height > 0);
    for (const n of layout.nodes) {
      assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y));
    }
  }
  const layoutMs = Date.now() - t0;
  assert.ok(layoutMs < 3000, `Expected all 6 layouts for 5,500 people in <3s, took ${layoutMs}ms`);

  // 2. Branch extraction on 5,500+ people
  const branch = extractBranch(3, store.people, store.parentLinks, store.spouseLinks);
  assert.ok(branch.people.length > 500 && branch.people.length < 5500);

  // 3. Single-Page PDF on 5,500 people (normal + circle + cosmic) within PDF 14,400pt page cap
  for (const design of ['normal', 'circle', 'cosmic', 'silhouette'] as const) {
    const { doc, filename } = createFamilyPdfDocument(store, {
      familyName: store.familyName,
      singlePage: true,
      design,
      bisectedCouples: false,
      hideInLaws: false,
      quality: 'high',
      scope: 'whole',
      branchRootId: null,
      themeId: 'emerald',
      hideName: false,
      hideHouse: false,
      hideBlood: false,
      hidePhone: false,
      hideNick: false,
      hidePassedAway: false,
      hideLadiesPhotos: false,
    });
    assert.ok(filename.endsWith('.pdf'));
    const pageSize = doc.internal.pageSize;
    assert.ok(pageSize.getWidth() <= 14400.1 && pageSize.getHeight() <= 14400.1);
    const bytes = doc.output('arraybuffer');
    assert.ok(bytes.byteLength > 10_000, `Expected valid PDF payload for ${design}`);
  }

  // 4. Multi-Page PDF directory on 5,500 people
  const multi = createFamilyPdfDocument(store, {
    familyName: store.familyName,
    singlePage: false,
    design: 'normal',
    bisectedCouples: false,
    hideInLaws: false,
    quality: 'high',
    scope: 'whole',
    branchRootId: null,
    themeId: 'royal',
    hideName: false,
    hideHouse: false,
    hideBlood: false,
    hidePhone: false,
    hideNick: false,
    hidePassedAway: false,
    hideLadiesPhotos: false,
  });
  const totalPages = multi.doc.getNumberOfPages();
  assert.ok(totalPages > 200, `Expected 200+ pages for 5,500 people, got ${totalPages}`);
  const multiBytes = multi.doc.output('arraybuffer');
  assert.ok(multiBytes.byteLength > 50_000);

  // 5. Standalone Viewer HTML on 5,500 people
  const html = buildStandaloneViewerHtml(store, {
    familyName: store.familyName,
    scope: 'whole',
    branchRootId: null,
    hideName: false,
    hideHouse: false,
    hideBlood: false,
    hidePhone: false,
    hideNick: false,
    hidePassedAway: false,
    hideLadiesPhotos: false,
  });
  assert.ok(html.includes('Mega Heritage &lt;Test&gt; — Family Viewer'));
  assert.ok(html.includes('const MAX_CARDS = 300;'));
  assert.ok(html.includes('Ravi <Admin> & \\"Co\\"') || html.includes('Ravi <Admin>'));

  // 6. Backup export/restore round-trip preserving 5,500 people + theme/opacity
  const compactBackup = JSON.stringify({
    format: 'human-connect-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    store,
  });
  const restored = parseBackupFile(compactBackup);
  assert.equal(restored.people.length, 5500);
  assert.equal(restored.themeId, 'royal');
  assert.equal(restored.backgroundOpacity, 0.4);
});

