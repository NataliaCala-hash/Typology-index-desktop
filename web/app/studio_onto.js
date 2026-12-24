// web/app/studio_onto.js
// Ontology Creator & Reasoner Shell:
// - Manages custom Turtle (.ttl) ontologies in StudioStore
// - Extracts custom classes/properties for MowlAnnotatorUI & ConlangLexiconUI
// - Runs lightweight RDFS/OWL entailment checks & ingests inferred triples
// - Mounts scope-isolated mOWL walks/embeddings/parser via MowlWorkspaceBridges

window.StudioOnto = (() => {
  let activeOntologyId = null;
  let activeTab = 'editor'; // 'editor' | 'reasoner' | 'mowl' | 'hierarchy'
  let lastReasonerReport = null;

  const DEFAULT_PREFIXES = {
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    owl: 'http://www.w3.org/2002/07/owl#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    bfo: 'http://purl.obolibrary.org/obo/',
    cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/',
    dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#',
    dlp: 'http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#',
    '': 'http://typologyindex.org/ont#'
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function createDefaultOntology(index = 1) {
    const id = `ont-${Date.now()}-${index}`;
    return {
      id,
      name: `Domain Ontology ${index}`,
      namespace: 'http://typologyindex.org/ont#',
      ttlBody: [
        '@prefix : <http://typologyindex.org/ont#> .',
        '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
        '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
        '@prefix owl: <http://www.w3.org/2002/07/owl#> .',
        '@prefix bfo: <http://purl.obolibrary.org/obo/> .',
        '@prefix cco: <http://www.ontologyrepository.com/CommonCoreOntologies/> .',
        '',
        ':UtteranceEvent a owl:Class ;',
        '    rdfs:label "Utterance Event" ;',
        '    rdfs:subClassOf bfo:BFO_0000015 .',
        '',
        ':hasSpeaker a owl:ObjectProperty ;',
        '    rdfs:label "has speaker" ;',
        '    rdfs:domain :UtteranceEvent ;',
        '    rdfs:range cco:Agent .'
      ].join('\n'),
      updatedAt: new Date().toISOString()
    };
  }

  function ensureStoreOntologies() {
    const store = window.StudioStore?.get?.();
    if (!store) return [];
    if (!Array.isArray(store.ontologies)) store.ontologies = [];
    if (!store.ontologies.length) store.ontologies.push(createDefaultOntology(1));
    return store.ontologies;
  }

  function getActiveOntology() {
    const list = ensureStoreOntologies();
    if (!list.length) return null;
    if (!activeOntologyId || !list.some((o) => o.id === activeOntologyId)) {
      activeOntologyId = list[0].id;
    }
    return list.find((o) => o.id === activeOntologyId) || list[0];
  }

  function getScopeKey(ont) {
    const target = ont || getActiveOntology();
    const id = target?.id || target?.name || 'default';
    return window.MowlCorpusStore?.makeScopeKey?.('ont', id) || `ont:${id}`;
  }

  function exportTurtle(ont = null) {
    const target = ont || getActiveOntology();
    return String(target?.ttlBody || '');
  }

  function parseTurtleEntities(ttlText = '', ontologyName = 'Custom') {
    const prefixes = { ...DEFAULT_PREFIXES };
    const raw = String(ttlText || '');
    for (const m of raw.matchAll(/@prefix\s+([a-zA-Z0-9_-]*):\s*<([^>]+)>\s*\./g)) {
      prefixes[m[1]] = m[2];
    }

    const compact = (tok) => {
      const t = String(tok || '').trim().replace(/^<|>$/g, '');
      if (!t || t === 'a') return t === 'a' ? 'rdf:type' : '';
      for (const [pfx, ns] of Object.entries(prefixes)) {
        if (ns && t.startsWith(ns)) {
          const local = t.slice(ns.length);
          return pfx ? `${pfx}:${local}` : `:${local}`;
        }
      }
      return t;
    };

    const entities = new Map();
    const triples = [];

    const ensureEnt = (id, kind = 'Ontology Class') => {
      if (!id || id.startsWith('"') || id.startsWith('[')) return null;
      if (!entities.has(id)) {
        entities.set(id, {
          id,
          name: id.includes(':') ? id.split(':').pop() : id,
          kind,
          ontology: ontologyName,
          parentId: null,
          description: ''
        });
      }
      return entities.get(id);
    };

    const cleaned = raw.replace(/@prefix[^\n]+\n?/g, '').replace(/#[^\n]*/g, '');
    for (const stmt of cleaned.split(/\.\s*(?:\n|$)/)) {
      const sTrim = stmt.trim();
      if (!sTrim) continue;
      const parts = sTrim.split(/\s*;\s*/).filter(Boolean);
      const head = parts[0]?.match(/^([^\s]+)\s+([^\s]+)\s+([\s\S]+)$/);
      if (!head) continue;

      const subj = compact(head[1]);
      const pairs = [[head[2], head[3]]];
      for (let i = 1; i < parts.length; i++) {
        const po = parts[i].match(/^([^\s]+)\s+([\s\S]+)$/);
        if (po) pairs.push([po[1], po[2]]);
      }

      for (const [pRaw, oRaw] of pairs) {
        const pred = compact(pRaw);
        const objTrim = String(oRaw || '').trim();
        if (objTrim.startsWith('"')) {
          const val = objTrim.replace(/^"|"(?:\^\^[^\s]+|@[a-zA-Z-]+)?$/g, '');
          const ent = ensureEnt(subj);
          if (ent && (pred === 'rdfs:label' || pred === 'skos:prefLabel')) ent.name = val || ent.name;
          if (ent && pred === 'rdfs:comment') ent.description = val;
          continue;
        }
        for (const oTok of objTrim.split(/\s*,\s*/).filter(Boolean)) {
          const obj = compact(oTok);
          if (!obj || obj.startsWith('[')) continue;
          triples.push({ s: subj, p: pred, o: obj });
          if (pred === 'rdf:type' && /Class$/.test(obj)) {
            ensureEnt(subj, 'Ontology Class');
          } else if (pred === 'rdf:type' && /Property$/.test(obj)) {
            ensureEnt(subj, 'Ontology Property');
          } else if (pred === 'rdfs:subClassOf') {
            const ent = ensureEnt(subj, 'Ontology Class');
            ensureEnt(obj, 'Ontology Class');
            if (ent && !ent.parentId) ent.parentId = obj;
          } else if (pred === 'rdfs:subPropertyOf') {
            const ent = ensureEnt(subj, 'Ontology Property');
            ensureEnt(obj, 'Ontology Property');
            if (ent && !ent.parentId) ent.parentId = obj;
          }
        }
      }
    }

    return { entities: [...entities.values()], triples };
  }

  function getCustomHierarchyEntities() {
    const list = ensureStoreOntologies();
    const out = [];
    const seen = new Set();
    for (const ont of list) {
      const { entities } = parseTurtleEntities(ont.ttlBody || '', ont.name || 'Custom');
      for (const e of entities) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        out.push(e);
      }
    }
    return out;
  }

  function runReasoner(ont = null) {
    const target = ont || getActiveOntology();
    if (!target) return null;
    const { entities, triples } = parseTurtleEntities(target.ttlBody || '', target.name || 'Custom');

    // Transitive rdfs:subClassOf & rdfs:subPropertyOf closure
    const parents = new Map();
    for (const t of triples) {
      if (t.p === 'rdfs:subClassOf' || t.p === 'rdfs:subPropertyOf') {
        if (!parents.has(t.s)) parents.set(t.s, new Set());
        parents.get(t.s).add(t.o);
      }
    }

    const inferred = [];
    const seenInf = new Set();
    for (const [child, direct] of parents.entries()) {
      const visited = new Set(direct);
      const stack = [...direct];
      while (stack.length) {
        const cur = stack.pop();
        for (const gp of parents.get(cur) || []) {
          if (!visited.has(gp)) {
            visited.add(gp);
            stack.push(gp);
          }
        }
      }
      for (const anc of visited) {
        if (direct.has(anc) || anc === child) continue;
        const key = `${child}|rdfs:subClassOf|${anc}`;
        if (!seenInf.has(key)) {
          seenInf.add(key);
          inferred.push({ s: child, p: 'rdfs:subClassOf', o: anc, reason: 'transitive-closure' });
        }
      }
    }

    // Domain/range type entailment for assertions
    const domainMap = new Map();
    const rangeMap = new Map();
    for (const t of triples) {
      if (t.p === 'rdfs:domain') domainMap.set(t.s, t.o);
      if (t.p === 'rdfs:range') rangeMap.set(t.s, t.o);
    }
    for (const t of triples) {
      if (domainMap.has(t.p)) {
        const dom = domainMap.get(t.p);
        const key = `${t.s}|rdf:type|${dom}`;
        if (!seenInf.has(key)) {
          seenInf.add(key);
          inferred.push({ s: t.s, p: 'rdf:type', o: dom, reason: 'rdfs:domain' });
        }
      }
      if (rangeMap.has(t.p)) {
        const rng = rangeMap.get(t.p);
        const key = `${t.o}|rdf:type|${rng}`;
        if (!seenInf.has(key)) {
          seenInf.add(key);
          inferred.push({ s: t.o, p: 'rdf:type', o: rng, reason: 'rdfs:range' });
        }
      }
    }

    lastReasonerReport = {
      ontologyId: target.id,
      scopeKey: getScopeKey(target),
      entityCount: entities.length,
      assertedTripleCount: triples.length,
      inferred,
      ranAt: new Date().toISOString()
    };
    return lastReasonerReport;
  }

  function ingestTurtleIntoActiveGraph(ttlSnippet, ont = null) {
    const clean = String(ttlSnippet || '').trim();
    if (!clean) return false;
    const target = ont || getActiveOntology();
    if (!target) return false;

    const stripped = clean
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('@prefix'))
      .join('\n')
      .trim();
    if (!stripped) return false;

    target.ttlBody = `${String(target.ttlBody || '').trim()}\n\n${stripped}`;
    target.updatedAt = new Date().toISOString();
    runReasoner(target);
    window.StudioStore?.saveNow?.();
    return true;
  }

  function render(container) {
    if (!container) return;
    const list = ensureStoreOntologies();
    const ont = getActiveOntology();
    const scopeKey = getScopeKey(ont);

    // Ensure the scoped mOWL corpus exists and remembers this ontology ID
    window.MowlCorpusStore?.getCorpus?.(scopeKey, {
      label: ont.name || scopeKey,
      workspaceType: 'ontology',
      config: { onlyOntologyId: ont.id }
    });

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #7c3aed;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <select id="ont-sel" style="font-weight:700;">
              ${list.map((o) => `<option value="${escapeHtml(o.id)}" ${o.id === ont.id ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}
            </select>
            <input id="ont-name" value="${escapeHtml(ont.name)}" placeholder="Ontology Name" style="min-width:190px;font-weight:700;" />
            <span class="pill mono">${escapeHtml(scopeKey)}</span>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn" id="ont-new">+ New Ontology</button>
            <button type="button" class="btn secondary" id="ont-reason">⚖️ Run Reasoner</button>
            <button type="button" class="btn ghost" id="ont-save">Save</button>
          </div>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${activeTab === 'editor' ? 'active' : ''}" data-ontab="editor">📝 Turtle (.ttl) Editor</button>
        <button type="button" class="subtab-btn ${activeTab === 'reasoner' ? 'active' : ''}" data-ontab="reasoner">⚖️ Reasoner & Entailments</button>
        <button type="button" class="subtab-btn ${activeTab === 'mowl' ? 'active' : ''}" data-ontab="mowl">🧠 mOWL Walks & Parser</button>
        <button type="button" class="subtab-btn ${activeTab === 'hierarchy' ? 'active' : ''}" data-ontab="hierarchy">🌳 Entities & Hierarchy</button>
      </div>

      <div id="ont-tab-body"></div>
    `;

    container.querySelector('#ont-sel').onchange = (e) => {
      activeOntologyId = e.target.value;
      lastReasonerReport = null;
      render(container);
    };

    container.querySelector('#ont-name').oninput = (e) => {
      ont.name = e.target.value;
      ont.updatedAt = new Date().toISOString();
      window.StudioStore?.commit?.();
    };

    container.querySelector('#ont-new').onclick = () => {
      const nextOnt = createDefaultOntology(list.length + 1);
      list.unshift(nextOnt);
      activeOntologyId = nextOnt.id;
      window.StudioStore?.saveNow?.();
      render(container);
    };

    container.querySelector('#ont-reason').onclick = () => {
      runReasoner(ont);
      activeTab = 'reasoner';
      render(container);
    };

    container.querySelector('#ont-save').onclick = () => {
      ont.updatedAt = new Date().toISOString();
      window.StudioStore?.saveNow?.();
    };

    container.querySelectorAll('[data-ontab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.ontab;
        render(container);
      };
    });

    const body = container.querySelector('#ont-tab-body');
    if (activeTab === 'editor') {
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong>Turtle (.ttl) Definitions — ${escapeHtml(ont.name)}</strong>
            <span class="pill mono">${escapeHtml(scopeKey)}</span>
          </div>
          <textarea id="ont-ttl" class="mono" rows="18" style="width:100%;">${escapeHtml(ont.ttlBody || '')}</textarea>
        </div>
      `;
      body.querySelector('#ont-ttl').oninput = (e) => {
        ont.ttlBody = e.target.value;
        ont.updatedAt = new Date().toISOString();
        window.StudioStore?.commit?.();
      };
      return;
    }

    if (activeTab === 'reasoner') {
      const rep = lastReasonerReport?.ontologyId === ont.id ? lastReasonerReport : runReasoner(ont);
      body.innerHTML = `
        <div class="card" style="border-left:4px solid #10b981;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">⚖️ Entailment Report — ${escapeHtml(ont.name)}</h3>
            <span class="pill">${rep?.entityCount || 0} Entities • ${rep?.assertedTripleCount || 0} Asserted • ${(rep?.inferred || []).length} Inferred</span>
          </div>
          ${
            (rep?.inferred || []).length
              ? `<table><thead><tr><th>Subject</th><th>Predicate</th><th>Object</th><th>Rule</th></tr></thead><tbody>${rep.inferred
                  .map(
                    (t) => `<tr><td class="mono">${escapeHtml(t.s)}</td><td class="mono">${escapeHtml(t.p)}</td><td class="mono">${escapeHtml(t.o)}</td><td><span class="pill">${escapeHtml(t.reason)}</span></td></tr>`
                  )
                  .join('')}</tbody></table>`
              : '<p style="color:var(--muted);font-size:12px;">No new entailments derived beyond asserted triples.</p>'
          }
        </div>
      `;
      return;
    }

    if (activeTab === 'mowl') {
      if (window.MowlWorkspaceBridges?.attachToOntology) {
        window.MowlWorkspaceBridges.attachToOntology(body, ont, {
          onOntologyUpdated: () => render(container)
        });
      } else {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">MowlWorkspaceBridges is not loaded.</p></div>`;
      }
      return;
    }

    if (activeTab === 'hierarchy') {
      const { entities } = parseTurtleEntities(ont.ttlBody || '', ont.name || 'Custom');
      body.innerHTML = `
        <div class="card">
          <h3 style="margin-top:0;">🌳 Extracted Ontology Entities (${entities.length})</h3>
          <table>
            <thead><tr><th>ID</th><th>Label</th><th>Kind</th><th>Parent</th></tr></thead>
            <tbody>
              ${
                entities
                  .map(
                    (e) => `<tr><td class="mono">${escapeHtml(e.id)}</td><td>${escapeHtml(e.name)}</td><td><span class="pill">${escapeHtml(e.kind)}</span></td><td class="mono">${escapeHtml(e.parentId || '—')}</td></tr>`
                  )
                  .join('') || '<tr><td colspan="4" style="color:var(--muted);">No classes or properties parsed yet.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      `;
    }
  }

  return {
    render,
    getActiveOntology,
    getScopeKey,
    exportTurtle,
    parseTurtleEntities,
    getCustomHierarchyEntities,
    runReasoner,
    ingestTurtleIntoActiveGraph
  };
})();