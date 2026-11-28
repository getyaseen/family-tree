import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createSeedFamilyStore } from './src/data/seedFamily.ts';
import type {
  CollectionLink,
  FamilyStore,
  PendingSubmission,
  Person,
  ProjectSummary,
  SubmissionEntry,
  ThemeId,
} from './src/types/family.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'family_db.json');

interface ProjectRecord {
  store: FamilyStore;
  updatedAt: string;
}

interface MultiProjectDb {
  activeProjectId: string;
  projects: Record<string, ProjectRecord>;
}

function normalizeStore(raw: Partial<FamilyStore>): FamilyStore {
  return {
    familyName: raw.familyName || 'My Family',
    themeId: raw.themeId || 'emerald',
    backgroundImage: raw.backgroundImage ?? null,
    backgroundOpacity:
      typeof raw.backgroundOpacity === 'number' ? raw.backgroundOpacity : 0.25,
    people: Array.isArray(raw.people) ? raw.people : [],
    parentLinks: Array.isArray(raw.parentLinks) ? raw.parentLinks : [],
    spouseLinks: Array.isArray(raw.spouseLinks) ? raw.spouseLinks : [],
    collectionLinks: Array.isArray(raw.collectionLinks) ? raw.collectionLinks : [],
    pendingSubmissions: Array.isArray(raw.pendingSubmissions)
      ? raw.pendingSubmissions
      : [],
  };
}

function ensureDb(): MultiProjectDb {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = normalizeStore(createSeedFamilyStore());
    const db: MultiProjectDb = {
      activeProjectId: 'alapatt-heritage',
      projects: {
        'alapatt-heritage': {
          store: seed,
          updatedAt: new Date().toISOString(),
        },
      },
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    return db;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);

    // Migrate legacy single-project store if needed
    if (parsed && Array.isArray(parsed.people)) {
      const migrated: MultiProjectDb = {
        activeProjectId: 'default',
        projects: {
          default: {
            store: normalizeStore(parsed),
            updatedAt: new Date().toISOString(),
          },
        },
      };
      writeDb(migrated);
      return migrated;
    }

    if (!parsed || typeof parsed.projects !== 'object') {
      throw new Error('Malformed multi-project db');
    }

    const keys = Object.keys(parsed.projects);
    if (keys.length === 0) throw new Error('No projects');

    const activeProjectId = parsed.projects[parsed.activeProjectId]
      ? parsed.activeProjectId
      : keys[0];

    const normalizedProjects: Record<string, ProjectRecord> = {};
    for (const k of keys) {
      normalizedProjects[k] = {
        store: normalizeStore(parsed.projects[k]?.store || {}),
        updatedAt: parsed.projects[k]?.updatedAt || new Date().toISOString(),
      };
    }

    return { activeProjectId, projects: normalizedProjects };
  } catch {
    const seed = normalizeStore(createSeedFamilyStore());
    const db: MultiProjectDb = {
      activeProjectId: 'alapatt-heritage',
      projects: {
        'alapatt-heritage': {
          store: seed,
          updatedAt: new Date().toISOString(),
        },
      },
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    return db;
  }
}

function writeDb(db: MultiProjectDb): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  let totalPeople = 0;
  for (const rec of Object.values(db.projects)) {
    totalPeople += rec.store.people.length;
  }
  const tmpPath = `${DB_PATH}.tmp`;
  const serialized = totalPeople > 500 ? JSON.stringify(db) : JSON.stringify(db, null, 2);
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function listProjectSummaries(db: MultiProjectDb): ProjectSummary[] {
  return Object.entries(db.projects).map(([id, rec]) => ({
    id,
    familyName: rec.store.familyName,
    memberCount: rec.store.people.length,
    themeId: (rec.store.themeId || 'emerald') as ThemeId,
    updatedAt: rec.updatedAt,
  }));
}

function getBranchMemberIds(store: FamilyStore, rootId: number | null): Set<number> {
  if (rootId === null) {
    return new Set(store.people.map((p) => p.id));
  }
  const kidsMap = new Map<number, number[]>();
  for (const l of store.parentLinks) {
    const arr = kidsMap.get(l.parentId) ?? [];
    arr.push(l.childId);
    kidsMap.set(l.parentId, arr);
  }
  const spMap = new Map<number, number[]>();
  for (const s of store.spouseLinks) {
    const a = spMap.get(s.personA) ?? [];
    a.push(s.personB);
    spMap.set(s.personA, a);
    const b = spMap.get(s.personB) ?? [];
    b.push(s.personA);
    spMap.set(s.personB, b);
  }
  const out = new Set<number>();
  const q = [rootId];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    if (out.has(cur)) continue;
    out.add(cur);
    for (const sp of spMap.get(cur) ?? []) out.add(sp);
    for (const k of kidsMap.get(cur) ?? []) {
      if (!out.has(k)) q.push(k);
    }
  }
  return out;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '150mb' }));

  app.get('/api/projects', (_req, res) => {
    const db = ensureDb();
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
    });
  });

  app.post('/api/projects', (req, res) => {
    const db = ensureDb();
    const familyName = String(req.body?.familyName || '').trim() || 'New Family Tree';
    const seedSample = Boolean(req.body?.seedSample);
    const themeId = (req.body?.themeId || 'emerald') as ThemeId;
    const id = `proj-${crypto.randomBytes(4).toString('hex')}`;

    const store: FamilyStore = seedSample
      ? { ...normalizeStore(createSeedFamilyStore()), familyName, themeId }
      : {
          familyName,
          themeId,
          backgroundImage: null,
          backgroundOpacity: 0.25,
          people: [],
          parentLinks: [],
          spouseLinks: [],
          collectionLinks: [],
          pendingSubmissions: [],
        };

    db.projects[id] = { store, updatedAt: new Date().toISOString() };
    db.activeProjectId = id;
    writeDb(db);
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
      store,
    });
  });

  app.post('/api/projects/:id/activate', (req, res) => {
    const db = ensureDb();
    const target = db.projects[req.params.id];
    if (!target) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    db.activeProjectId = req.params.id;
    writeDb(db);
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
      store: target.store,
    });
  });

  app.post('/api/projects/:id/duplicate', (req, res) => {
    const db = ensureDb();
    const source = db.projects[req.params.id];
    if (!source) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const newId = `proj-${crypto.randomBytes(4).toString('hex')}`;
    const clonedStore: FamilyStore = JSON.parse(JSON.stringify(source.store));
    clonedStore.familyName = `${source.store.familyName} (Copy)`;
    db.projects[newId] = { store: clonedStore, updatedAt: new Date().toISOString() };
    db.activeProjectId = newId;
    writeDb(db);
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
      store: clonedStore,
    });
  });

  app.patch('/api/projects/:id', (req, res) => {
    const db = ensureDb();
    const rec = db.projects[req.params.id];
    if (!rec) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    if (typeof req.body?.familyName === 'string' && req.body.familyName.trim()) {
      rec.store.familyName = req.body.familyName.trim();
    }
    if (typeof req.body?.themeId === 'string') {
      rec.store.themeId = req.body.themeId as ThemeId;
    }
    rec.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
      store: db.projects[db.activeProjectId].store,
    });
  });

  app.delete('/api/projects/:id', (req, res) => {
    const db = ensureDb();
    const keys = Object.keys(db.projects);
    if (keys.length <= 1) {
      res.status(400).json({ error: 'At least one project must remain' });
      return;
    }
    if (!db.projects[req.params.id]) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    delete db.projects[req.params.id];
    if (db.activeProjectId === req.params.id) {
      db.activeProjectId = Object.keys(db.projects)[0];
    }
    writeDb(db);
    res.json({
      activeProjectId: db.activeProjectId,
      projects: listProjectSummaries(db),
      store: db.projects[db.activeProjectId].store,
    });
  });

  app.get('/api/family', (_req, res) => {
    const db = ensureDb();
    res.json(db.projects[db.activeProjectId].store);
  });

  app.put('/api/family', (req, res) => {
    const body = req.body as Partial<FamilyStore>;
    if (!body || !Array.isArray(body.people)) {
      res.status(400).json({ error: 'Invalid family payload' });
      return;
    }
    const db = ensureDb();
    const existing = db.projects[db.activeProjectId].store;
    const updated: FamilyStore = {
      familyName: typeof body.familyName === 'string' ? body.familyName : existing.familyName,
      themeId: body.themeId ?? existing.themeId ?? 'emerald',
      backgroundImage:
        body.backgroundImage !== undefined ? body.backgroundImage : existing.backgroundImage,
      backgroundOpacity:
        typeof body.backgroundOpacity === 'number'
          ? body.backgroundOpacity
          : existing.backgroundOpacity ?? 0.25,
      people: body.people,
      parentLinks: Array.isArray(body.parentLinks) ? body.parentLinks : existing.parentLinks,
      spouseLinks: Array.isArray(body.spouseLinks) ? body.spouseLinks : existing.spouseLinks,
      collectionLinks: Array.isArray(body.collectionLinks)
        ? body.collectionLinks
        : existing.collectionLinks,
      pendingSubmissions: Array.isArray(body.pendingSubmissions)
        ? body.pendingSubmissions
        : existing.pendingSubmissions,
    };
    db.projects[db.activeProjectId] = {
      store: updated,
      updatedAt: new Date().toISOString(),
    };
    writeDb(db);
    res.json(updated);
  });

  app.post('/api/collection-links', (req, res) => {
    const db = ensureDb();
    const store = db.projects[db.activeProjectId].store;
    const rawRoot = req.body?.branchRootId;
    const branchRootId =
      rawRoot === null || rawRoot === undefined || rawRoot === ''
        ? null
        : Number(rawRoot);
    const rootPerson =
      branchRootId !== null
        ? store.people.find((p) => p.id === branchRootId)
        : undefined;

    const link: CollectionLink = {
      token: crypto.randomBytes(5).toString('hex'),
      familyName: store.familyName,
      branchRootId: rootPerson ? rootPerson.id : null,
      branchRootName: rootPerson ? rootPerson.name : 'Whole Family',
      createdAt: new Date().toISOString(),
    };
    store.collectionLinks.unshift(link);
    db.projects[db.activeProjectId].updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ link, store });
  });

  app.get('/api/collect/:token', (req, res) => {
    const db = ensureDb();
    for (const rec of Object.values(db.projects)) {
      const link = rec.store.collectionLinks.find((l) => l.token === req.params.token);
      if (link) {
        const ids = getBranchMemberIds(rec.store, link.branchRootId);
        const branchPeople = rec.store.people
          .filter((p) => ids.has(p.id))
          .map((p) => ({ id: p.id, name: p.name, house: p.house, gender: p.gender }));
        res.json({
          familyName: rec.store.familyName,
          link,
          branchPeople,
        });
        return;
      }
    }
    res.status(404).json({ error: 'Collection link not found or expired' });
  });

  app.post('/api/collect/:token', (req, res) => {
    const db = ensureDb();
    let targetProjectId: string | null = null;
    let link: CollectionLink | undefined;
    for (const [pid, rec] of Object.entries(db.projects)) {
      const found = rec.store.collectionLinks.find((l) => l.token === req.params.token);
      if (found) {
        targetProjectId = pid;
        link = found;
        break;
      }
    }
    if (!targetProjectId || !link) {
      res.status(404).json({ error: 'Collection link not found' });
      return;
    }
    const store = db.projects[targetProjectId].store;
    const submittedBy = String(req.body?.submittedBy || '').trim() || 'Relative';
    const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const entries: SubmissionEntry[] = rawEntries
      .filter((e: SubmissionEntry) => e && String(e.name || '').trim().length > 0)
      .map((e: SubmissionEntry, idx: number) => ({
        tempId: String(e.tempId || `tmp-${Date.now()}-${idx}`),
        name: String(e.name).trim(),
        gender: e.gender === 'F' ? 'F' : 'M',
        blood: e.blood ? String(e.blood) : undefined,
        house: e.house ? String(e.house).trim() : undefined,
        nick: e.nick ? String(e.nick).trim() : undefined,
        phone: e.phone ? String(e.phone).trim() : undefined,
        birthDate: e.birthDate ? String(e.birthDate) : undefined,
        deathDate: e.passedAway && e.deathDate ? String(e.deathDate) : undefined,
        passedAway: Boolean(e.passedAway),
        photo: typeof e.photo === 'string' && e.photo.startsWith('data:image/') ? e.photo : undefined,
        relationType:
          e.relationType === 'child' ||
          e.relationType === 'spouse' ||
          e.relationType === 'parent'
            ? e.relationType
            : 'independent',
        relationToExistingId:
          typeof e.relationToExistingId === 'number' ? e.relationToExistingId : null,
        relationToTempId:
          typeof e.relationToTempId === 'string' ? e.relationToTempId : null,
      }));

    if (entries.length === 0) {
      res.status(400).json({ error: 'Please add at least one person with a name' });
      return;
    }

    const submission: PendingSubmission = {
      id: `sub-${crypto.randomBytes(4).toString('hex')}`,
      token: link.token,
      branchRootId: link.branchRootId,
      branchRootName: link.branchRootName,
      submittedBy,
      submittedAt: new Date().toISOString(),
      status: 'pending',
      entries,
    };

    store.pendingSubmissions.unshift(submission);
    db.projects[targetProjectId].updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ ok: true, submission });
  });

  app.post('/api/submissions/:id/approve', (req, res) => {
    const db = ensureDb();
    const store = db.projects[db.activeProjectId].store;
    const sub = store.pendingSubmissions.find((s) => s.id === req.params.id);
    if (!sub) {
      res.status(404).json({ error: 'Submission not found' });
      return;
    }
    const editedEntries: SubmissionEntry[] = Array.isArray(req.body?.entries)
      ? req.body.entries
      : sub.entries;

    let nextId =
      store.people.reduce((max, p) => (p.id > max ? p.id : max), 0) + 1;
    let nextOrder =
      store.people.reduce((max, p) => (p.sortOrder > max ? p.sortOrder : max), 0) + 1;

    const tempToRealId = new Map<string, number>();

    for (const entry of editedEntries) {
      if (!String(entry.name || '').trim()) continue;
      const newId = nextId++;
      tempToRealId.set(entry.tempId, newId);
      const person: Person = {
        id: newId,
        name: entry.name.trim(),
        gender: entry.gender === 'F' ? 'F' : 'M',
        blood: entry.blood || undefined,
        house: entry.house || undefined,
        nick: entry.nick || undefined,
        phone: entry.phone || undefined,
        birthDate: entry.birthDate || undefined,
        deathDate: entry.passedAway ? entry.deathDate || undefined : undefined,
        passedAway: Boolean(entry.passedAway),
        photo: entry.photo || undefined,
        sortOrder: nextOrder++,
      };
      store.people.push(person);
    }

    for (const entry of editedEntries) {
      const realId = tempToRealId.get(entry.tempId);
      if (!realId) continue;
      const targetId =
        entry.relationToTempId && tempToRealId.has(entry.relationToTempId)
          ? tempToRealId.get(entry.relationToTempId)!
          : entry.relationToExistingId ?? sub.branchRootId;

      if (!targetId || targetId === realId) continue;

      if (entry.relationType === 'child') {
        const exists = store.parentLinks.some(
          (l) => l.parentId === targetId && l.childId === realId,
        );
        if (!exists) store.parentLinks.push({ parentId: targetId, childId: realId });
      } else if (entry.relationType === 'parent') {
        const exists = store.parentLinks.some(
          (l) => l.parentId === realId && l.childId === targetId,
        );
        if (!exists) store.parentLinks.push({ parentId: realId, childId: targetId });
      } else if (entry.relationType === 'spouse') {
        const a = Math.min(realId, targetId);
        const b = Math.max(realId, targetId);
        const exists = store.spouseLinks.some(
          (s) => s.personA === a && s.personB === b,
        );
        if (!exists) store.spouseLinks.push({ personA: a, personB: b, divorced: false });
      }
    }

    sub.entries = editedEntries;
    sub.status = 'approved';
    db.projects[db.activeProjectId].updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ store });
  });

  app.post('/api/submissions/:id/reject', (req, res) => {
    const db = ensureDb();
    const store = db.projects[db.activeProjectId].store;
    const sub = store.pendingSubmissions.find((s) => s.id === req.params.id);
    if (!sub) {
      res.status(404).json({ error: 'Submission not found' });
      return;
    }
    sub.status = 'rejected';
    db.projects[db.activeProjectId].updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ store });
  });

  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (isProd) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Human Connect server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
