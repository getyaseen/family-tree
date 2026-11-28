import { FamilyStore, Person, ViewerExportConfig } from '../types/family';
import { computeFamilyFacts, computeGenerations, extractBranch } from './familyLogic';

interface ViewerPerson {
  id: number;
  name: string;
  gender: 'M' | 'F';
  photo?: string;
  blood?: string;
  house?: string;
  nick?: string;
  phone?: string;
  passedAway: boolean;
  generation: number;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a standalone offline HTML file ("Family Viewer — No app needed")
 * with live Search, Relationship Finder, Blood Donors filter, and Phone Directory.
 */
export function buildStandaloneViewerHtml(
  store: FamilyStore,
  cfg: ViewerExportConfig,
): string {
  const scoped =
    cfg.scope === 'branch' && cfg.branchRootId !== null
      ? extractBranch(cfg.branchRootId, store.people, store.parentLinks, store.spouseLinks)
      : {
          people: store.people,
          parentLinks: store.parentLinks,
          spouseLinks: store.spouseLinks,
        };

  const gens = computeGenerations(scoped.people, scoped.parentLinks, scoped.spouseLinks);
  const facts = computeFamilyFacts(scoped.people, scoped.parentLinks, scoped.spouseLinks);
  const title = cfg.familyName.trim() || store.familyName || 'Family';

  const sanitizedPeople: ViewerPerson[] = scoped.people.map((p: Person) => ({
    id: p.id,
    name: cfg.hideName ? `Member #${p.id}` : p.name,
    gender: p.gender,
    photo: cfg.hideLadiesPhotos && p.gender === 'F' ? undefined : p.photo,
    blood: cfg.hideBlood ? undefined : p.blood,
    house: cfg.hideHouse ? undefined : p.house,
    nick: cfg.hideNick ? undefined : p.nick,
    phone: cfg.hidePhone ? undefined : p.phone,
    passedAway: cfg.hidePassedAway ? false : p.passedAway,
    generation: (gens.get(p.id) ?? 0) + 1,
  }));

  const payload = JSON.stringify({
    title,
    hidePassedAway: cfg.hidePassedAway,
    people: sanitizedPeople,
    parentLinks: scoped.parentLinks,
    spouseLinks: scoped.spouseLinks,
    facts,
  }).replace(/<\//g, '<\\/');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — Family Viewer</title>
  <style>
    :root { --green: #15803d; --green-soft: #dcfce7; --bg: #f6f8f6; --card: #ffffff; --border: #dce5dd; --text: #0f172a; --muted: #475569; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
    header { background: #fff; border-bottom: 1px solid var(--border); padding: 14px 20px; position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
    h1 { margin: 0; font-size: 18px; color: #14532d; }
    .tabs { display: flex; gap: 6px; }
    .tab { border: 1px solid var(--border); background: #fff; color: var(--muted); padding: 7px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 13px; }
    .tab.active { background: var(--green); color: #fff; border-color: var(--green); }
    main { max-width: 980px; margin: 20px auto; padding: 0 16px 40px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .stat { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 12px; }
    .stat strong { display: block; font-size: 20px; }
    .stat span { font-size: 12px; color: var(--muted); }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    input, select { padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; font-size: 14px; background: #fff; width: 100%; }
    input.grow { flex: 1; min-width: 200px; }
    .list { display: grid; gap: 8px; }
    .card { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; display: flex; align-items: center; gap: 12px; }
    .card.late { background: #f1f5f9; color: #475569; }
    .avatar { width: 42px; height: 42px; border-radius: 50%; background: var(--green-soft); color: #14532d; display: flex; align-items: center; justify-content: center; font-weight: 700; overflow: hidden; flex-shrink: 0; }
    .card.late .avatar { background: #cbd5e1; color: #334155; }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .meta { font-size: 12.5px; color: var(--muted); margin-top: 2px; }
    .notice { font-size: 12px; color: var(--muted); margin-bottom: 8px; }
    .phone { margin-left: auto; font-size: 13px; color: var(--green); text-decoration: none; font-weight: 600; white-space: nowrap; }
    .panel { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 16px; display: grid; gap: 12px; }
    .picker-group { display: grid; gap: 6px; }
    .btn { background: var(--green); color: #fff; border: 0; padding: 10px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .result { background: #f8fafc; border: 1px solid var(--border); border-radius: 8px; padding: 12px; font-size: 14px; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)} — Family Viewer</h1>
    <div class="tabs">
      <button class="tab active" onclick="showTab('dir', this)">Directory</button>
      <button class="tab" onclick="showTab('rel', this)">Relationship Finder</button>
      <button class="tab" onclick="showTab('blood', this)">Blood Donors & Phones</button>
    </div>
  </header>
  <main>
    <div class="stats" id="stats"></div>
    <section id="tab-dir">
      <div class="controls">
        <input id="search" class="grow" placeholder="Search name, nick name, or house..." oninput="renderList()" />
      </div>
      <div class="notice" id="listNotice"></div>
      <div class="list" id="list"></div>
    </section>
    <section id="tab-rel" class="hidden">
      <div class="panel">
        <div class="picker-group">
          <label for="relA">First person:</label>
          <input id="relSearchA" class="hidden" placeholder="Filter first person..." oninput="filterRelSelect('A')" />
          <select id="relA"></select>
        </div>
        <div class="picker-group">
          <label for="relB">Second person:</label>
          <input id="relSearchB" class="hidden" placeholder="Filter second person..." oninput="filterRelSelect('B')" />
          <select id="relB"></select>
        </div>
        <button class="btn" onclick="findRel()">Find Relationship</button>
        <div id="relOut"></div>
      </div>
    </section>
    <section id="tab-blood" class="hidden">
      <div class="controls">
        <select id="bloodFilter" onchange="renderBlood()">
          <option value="">All Blood Groups</option>
          <option>A+</option><option>A-</option><option>B+</option><option>B-</option>
          <option>O+</option><option>O-</option><option>AB+</option><option>AB-</option>
        </select>
      </div>
      <div class="notice" id="bloodNotice"></div>
      <div class="list" id="bloodList"></div>
    </section>
  </main>
  <script>
    const DATA = ${payload};
    const MAX_CARDS = 300;
    const MAX_OPTIONS = 400;
    const pMap = new Map(DATA.people.map(p => [p.id, p]));
    let relInited = false;
    let bloodInited = false;
    let relAdj = null;

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function showTab(name, btn) {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      ['dir', 'rel', 'blood'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hidden', t !== name));
      if (name === 'rel' && !relInited) { populateSelects(); relInited = true; }
      if (name === 'blood' && !bloodInited) { renderBlood(); bloodInited = true; }
    }

    function renderStats() {
      const f = DATA.facts;
      const items = [
        ['People', f.total],
        ...(DATA.hidePassedAway ? [] : [['Living', f.living], ['Late', f.passedAway]]),
        ['Generations', f.generations],
        ['Male', f.male],
        ['Female', f.female]
      ];
      document.getElementById('stats').innerHTML = items.map(i => '<div class="stat"><strong>' + esc(i[1]) + '</strong><span>' + esc(i[0]) + '</span></div>').join('');
    }

    function personCard(p) {
      const meta = [
        'Gen ' + p.generation,
        p.passedAway ? 'Late' : null,
        p.nick ? '"' + esc(p.nick) + '"' : null,
        p.house ? esc(p.house) : null,
        p.blood ? esc(p.blood) : null
      ].filter(Boolean).join(' · ');
      const safeSrc = typeof p.photo === 'string' && p.photo.startsWith('data:image/') ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" />' : esc((p.name && p.name[0]) || '?');
      const ph = p.phone ? '<a class="phone" href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '';
      return '<div class="card ' + (p.passedAway ? 'late' : '') + '"><div class="avatar">' + safeSrc + '</div><div><strong>' + esc(p.name) + '</strong><div class="meta">' + meta + '</div></div>' + ph + '</div>';
    }

    function renderList() {
      const q = document.getElementById('search').value.trim().toLowerCase();
      const rows = !q
        ? DATA.people
        : DATA.people.filter(p => (p.name || '').toLowerCase().includes(q) || (p.nick || '').toLowerCase().includes(q) || (p.house || '').toLowerCase().includes(q));
      const shown = rows.slice(0, MAX_CARDS);
      const notice = document.getElementById('listNotice');
      notice.textContent = rows.length > MAX_CARDS ? ('Showing first ' + MAX_CARDS + ' of ' + rows.length + ' members — type in search to narrow.') : (rows.length + ' members');
      document.getElementById('list').innerHTML = shown.map(personCard).join('') || '<div class="result">No matching members.</div>';
    }

    function renderBlood() {
      const bg = document.getElementById('bloodFilter').value;
      const rows = DATA.people.filter(p => !p.passedAway && (bg ? p.blood === bg : (p.blood || p.phone)));
      const shown = rows.slice(0, MAX_CARDS);
      const notice = document.getElementById('bloodNotice');
      notice.textContent = rows.length > MAX_CARDS ? ('Showing first ' + MAX_CARDS + ' of ' + rows.length + ' matching donors/phones — select a blood group to narrow.') : (rows.length + ' records');
      document.getElementById('bloodList').innerHTML = shown.map(personCard).join('') || '<div class="result">No matching donors or phone records.</div>';
    }

    function buildOptionsHtml(list, selectedId) {
      const seen = new Set();
      let html = '';
      if (selectedId && pMap.has(selectedId)) {
        const sp = pMap.get(selectedId);
        seen.add(sp.id);
        html += '<option value="' + sp.id + '">' + esc(sp.name) + (sp.house ? ' (' + esc(sp.house) + ')' : '') + '</option>';
      }
      for (let i = 0; i < list.length && seen.size < MAX_OPTIONS; i++) {
        const p = list[i];
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        html += '<option value="' + p.id + '">' + esc(p.name) + (p.house ? ' (' + esc(p.house) + ')' : '') + '</option>';
      }
      return html;
    }

    function filterRelSelect(which) {
      const inp = document.getElementById('relSearch' + which);
      const sel = document.getElementById('rel' + which);
      const curId = Number(sel.value);
      const q = (inp ? inp.value : '').trim().toLowerCase();
      const matches = !q ? DATA.people : DATA.people.filter(p => (p.name || '').toLowerCase().includes(q) || (p.house || '').toLowerCase().includes(q));
      sel.innerHTML = buildOptionsHtml(matches, curId);
      if (curId && pMap.has(curId)) sel.value = String(curId);
    }

    function populateSelects() {
      if (DATA.people.length > MAX_OPTIONS) {
        document.getElementById('relSearchA').classList.remove('hidden');
        document.getElementById('relSearchB').classList.remove('hidden');
      }
      const firstId = DATA.people[0] ? DATA.people[0].id : 0;
      const secondId = DATA.people[1] ? DATA.people[1].id : firstId;
      document.getElementById('relA').innerHTML = buildOptionsHtml(DATA.people, firstId);
      document.getElementById('relB').innerHTML = buildOptionsHtml(DATA.people, secondId);
      if (secondId) document.getElementById('relB').value = String(secondId);
    }

    function getAdj() {
      if (relAdj) return relAdj;
      relAdj = new Map();
      const add = (u, v, t) => { if (!relAdj.has(u)) relAdj.set(u, []); relAdj.get(u).push({to: v, t}); };
      DATA.parentLinks.forEach(l => { add(l.childId, l.parentId, 0); add(l.parentId, l.childId, 1); });
      DATA.spouseLinks.forEach(s => { add(s.personA, s.personB, 2); add(s.personB, s.personA, 2); });
      return relAdj;
    }

    function findRel() {
      const a = Number(document.getElementById('relA').value);
      const b = Number(document.getElementById('relB').value);
      if (!a || !b) return;
      if (a === b) { document.getElementById('relOut').innerHTML = '<div class="result">Same person selected.</div>'; return; }
      const adj = getAdj();
      const dist = new Map([[a, 0]]), preds = new Map();
      let fr = [a];
      while (fr.length && !dist.has(b) && dist.get(fr[0]) < 14) {
        const nx = [];
        for (let fi = 0; fi < fr.length; fi++) {
          const n = fr[fi];
          const edges = adj.get(n) || [];
          const nd = dist.get(n) + 1;
          for (let ei = 0; ei < edges.length; ei++) {
            const e = edges[ei];
            if (!dist.has(e.to)) { dist.set(e.to, nd); nx.push(e.to); preds.set(e.to, [{from: n, t: e.t}]); }
            else if (dist.get(e.to) === nd) { preds.get(e.to).push({from: n, t: e.t}); }
          }
        }
        fr = nx;
      }
      if (!dist.has(b)) { document.getElementById('relOut').innerHTML = '<div class="result">No connection found between these two people.</div>'; return; }
      const res = [];
      (function walk(n, acc) {
        if (res.length >= 6) return;
        if (n === a) { res.push([...acc].reverse()); return; }
        const list = preds.get(n) || [];
        for (let i = 0; i < list.length && res.length < 6; i++) {
          walk(list[i].from, [...acc, {p: pMap.get(n), t: list[i].t}]);
        }
      })(b, []);
      const html = res.map(steps => {
        const parts = [];
        for (let i = 0; i < steps.length; i++) {
          const x = steps[i];
          if (x.t === 0 && i + 1 < steps.length && steps[i + 1].t === 1) { parts.push(steps[i+1].p.gender === 'F' ? 'sister' : 'brother'); i++; }
          else if (x.t === 0) parts.push(x.p.gender === 'F' ? 'mother' : 'father');
          else if (x.t === 1) parts.push(x.p.gender === 'F' ? 'daughter' : 'son');
          else parts.push(x.p.gender === 'F' ? 'wife' : 'husband');
        }
        const chain = [pMap.get(a).name, ...steps.map(s => s.p.name)].map(esc).join(' → ');
        return '<div class="result"><strong>' + esc(pMap.get(b).name) + " is " + esc(pMap.get(a).name) + "'s " + esc(parts.join("'s ")) + '</strong><div class="meta">' + chain + '</div></div>';
      }).join('');
      document.getElementById('relOut').innerHTML = html;
    }

    renderStats();
    renderList();
    if (DATA.people.length <= MAX_CARDS) {
      populateSelects(); relInited = true;
      renderBlood(); bloodInited = true;
    }
  </script>
</body>
</html>`;
}

export function downloadStandaloneViewer(store: FamilyStore, cfg: ViewerExportConfig): void {
  const html = buildStandaloneViewerHtml(store, cfg);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (cfg.familyName.trim() || store.familyName || 'family')
    .toLowerCase()
    .replace(/\s+/g, '_');
  a.href = url;
  a.download = `${slug}_family_viewer.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
