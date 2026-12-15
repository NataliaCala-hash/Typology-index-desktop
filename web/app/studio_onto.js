// web/app/studio_onto.js
// Uncluttered Sub-Tabbed OWL/RDFS Reasoner, Protégé Class/Property Hierarchy & Turtle (.ttl) Studio
window.StudioOnto = (() => {
  let triples = []; // { s, p, o, inferred: boolean, sourceOnt: string }
  let customHierarchyEntities = []; // Dynamically parsed classes & properties from user .ttl files
  let activeSubTab = 'hierarchy'; // 'hierarchy' | 'editor' | 'reasoner'
  let activeOntIdx = 0;
  let selectedTreeNodeId = 'dul:InformationObject';

  let expandedNodes = new Set([
    'bfo:BFO_0000001',
    'bfo:BFO_0000002',
    'bfo:BFO_0000003',
    'bfo:BFO_0000004',
    'bfo:BFO_0000031',
    'cco:InformationContentEntity',
    'dul:Entity',
    'dul:Object',
    'dul:SocialObject',
    'dlp:particular',
    'dlp:endurant',
    'dlp:perdurant',
    'rdfs:Resource',
    'owl:Thing'
  ]);
  let activeHierarchyKind = 'Ontology Class'; // 'Ontology Class' | 'Ontology Property'
  let activeOntologyFilter = 'ALL';
  let hierarchySearchQuery = '';
  let reasonerStatusFilter = 'ALL'; // 'ALL' | 'INFERRED' | 'ASSERTED'
  let reasonerSearchQuery = '';
  let baseLoaded = false;

  const PREFIX_MAP = {
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    owl: 'http://www.w3.org/2002/07/owl#',
    skos: 'http://www.w3.org/2004/02/skos/core#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    bfo: 'http://purl.obolibrary.org/obo/',
    dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#',
    dlp: 'http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#',
    cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/',
    '': 'http://typologyindex.org/ont#'
  };

  function compactIri(iri) {
    if (!iri) return '';
    for (const [pfx, ns] of Object.entries(PREFIX_MAP)) {
      if (iri.startsWith(ns)) {
        const local = iri.slice(ns.length);
        return pfx ? `${pfx}:${local}` : `:${local}`;
      }
    }
    return iri;
  }

  function expandCurie(curie) {
    const idx = curie.indexOf(':');
    if (idx < 0) return curie;
    const pfx = curie.slice(0, idx);
    return PREFIX_MAP[pfx] !== undefined ? PREFIX_MAP[pfx] + curie.slice(idx + 1) : curie;
  }

  async function ensureTopLevelLoaded() {
    if (baseLoaded) return;
    baseLoaded = true;
    for (const ont of StudioStore.get().ontologies || []) {
      parseTurtle(ont.ttlBody || '', false, ont.name || 'Custom');
    }
  }

  function parseTurtle(ttlText, markInferred = false, sourceOntName = 'Custom .ttl') {
    if (!ttlText) return;
    const prefixes = { ...PREFIX_MAP };
    for (const m of ttlText.matchAll(/@prefix\s+([a-zA-Z0-9_-]*):\s*<([^>]+)>\s*\./g)) {
      prefixes[m[1]] = m[2];
    }
    const expand = (tok) => {
      const t = tok.trim();
      if (t === 'a') return prefixes.rdf + 'type';
      if (t.startsWith('<') && t.endsWith('>')) return t.slice(1, -1);
      const idx = t.indexOf(':');
      if (idx >= 0) {
        const pfx = t.slice(0, idx);
        if (prefixes[pfx] !== undefined) return prefixes[pfx] + t.slice(idx + 1);
      }
      return t;
    };

    const seen = new Set(triples.map((t) => `${t.s}|${t.p}|${t.o}`));
    const clean = ttlText.replace(/@prefix[^\n]+\n/g, '').replace(/#[^\n]*/g, '');
    for (const stmt of clean.split(/\.\s*(?:\n|$)/)) {
      const trimmed = stmt.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s*;\s*/);
      const first = parts[0].trim().split(/\s+/);
      if (first.length < 3) continue;
      const subj = expand(first[0]);
      const pairs = [[first[1], first.slice(2).join(' ')]];
      for (let i = 1; i < parts.length; i++) {
        const seg = parts[i].trim().split(/\s+/);
        if (seg.length >= 2) pairs.push([seg[0], seg.slice(1).join(' ')]);
      }
      for (const [predRaw, objRaw] of pairs) {
        const p = expand(predRaw);
        const o = objRaw.startsWith('"') ? objRaw : expand(objRaw);
        const key = `${subj}|${p}|${o}`;
        if (!seen.has(key)) {
          seen.add(key);
          triples.push({ s: subj, p, o, inferred: markInferred, sourceOnt: sourceOntName });
        }
      }
    }

    extractCustomHierarchyFromTriples(sourceOntName);
  }

  function extractCustomHierarchyFromTriples(defaultOntName = 'Custom .ttl') {
    const RDF_TYPE = PREFIX_MAP.rdf + 'type';
    const RDFS_SUBCLASS = PREFIX_MAP.rdfs + 'subClassOf';
    const RDFS_SUBPROP = PREFIX_MAP.rdfs + 'subPropertyOf';
    const RDFS_LABEL = PREFIX_MAP.rdfs + 'label';
    const RDFS_COMMENT = PREFIX_MAP.rdfs + 'comment';

    const CLASS_TYPES = new Set([PREFIX_MAP.owl + 'Class', PREFIX_MAP.rdfs + 'Class']);
    const PROP_TYPES = new Set([
      PREFIX_MAP.rdf + 'Property',
      PREFIX_MAP.owl + 'ObjectProperty',
      PREFIX_MAP.owl + 'DatatypeProperty',
      PREFIX_MAP.owl + 'AnnotationProperty',
      PREFIX_MAP.owl + 'TransitiveProperty',
      PREFIX_MAP.owl + 'SymmetricProperty',
      PREFIX_MAP.owl + 'FunctionalProperty'
    ]);

    const builtinIds = new Set((window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).map((e) => e.id));
    const discovered = new Map();

    const ensureEntry = (iri, kind, sourceOnt) => {
      const cid = compactIri(iri);
      if (!cid || builtinIds.has(cid) || cid.startsWith('[')) return null;
      if (!discovered.has(cid)) {
        discovered.set(cid, {
          id: cid,
          name: cid,
          kind,
          parentId: null,
          ontology: sourceOnt || defaultOntName,
          isCustomTtl: true,
          description: `Defined in ${sourceOnt || defaultOntName}`
        });
      }
      return discovered.get(cid);
    };

    for (const t of triples) {
      if (t.p === RDF_TYPE && CLASS_TYPES.has(t.o)) {
        ensureEntry(t.s, 'Ontology Class', t.sourceOnt);
      } else if (t.p === RDF_TYPE && PROP_TYPES.has(t.o)) {
        ensureEntry(t.s, 'Ontology Property', t.sourceOnt);
      } else if (t.p === RDFS_SUBCLASS) {
        ensureEntry(t.s, 'Ontology Class', t.sourceOnt);
      } else if (t.p === RDFS_SUBPROP) {
        ensureEntry(t.s, 'Ontology Property', t.sourceOnt);
      }
    }

    for (const t of triples) {
      const cid = compactIri(t.s);
      const item = discovered.get(cid);
      if (!item) continue;
      if (t.p === RDFS_SUBCLASS && item.kind === 'Ontology Class' && !t.o.startsWith('[')) {
        item.parentId = compactIri(t.o);
        expandedNodes.add(item.parentId);
      } else if (t.p === RDFS_SUBPROP && item.kind === 'Ontology Property') {
        item.parentId = compactIri(t.o);
        expandedNodes.add(item.parentId);
      } else if (t.p === RDFS_LABEL) {
        const lbl = t.o.replace(/^"|"(@[a-z-]+)?$/g, '');
        item.name = `${lbl} (${cid})`;
      } else if (t.p === RDFS_COMMENT) {
        item.description = t.o.replace(/^"|"(@[a-z-]+)?$/g, '');
      }
    }

    customHierarchyEntities = [...discovered.values()];
  }

  function runReasoner() {
    const RDFS_SUBCLASS = PREFIX_MAP.rdfs + 'subClassOf';
    const RDFS_SUBPROP = PREFIX_MAP.rdfs + 'subPropertyOf';
    const RDF_TYPE = PREFIX_MAP.rdf + 'type';
    const RDFS_DOMAIN = PREFIX_MAP.rdfs + 'domain';
    const RDFS_RANGE = PREFIX_MAP.rdfs + 'range';

    const seen = new Set(triples.map((t) => `${t.s}|${t.p}|${t.o}`));
    const superClasses = new Map();
    const superProps = new Map();
    const domains = new Map();
    const ranges = new Map();

    for (const ent of window.KnowledgeCatalog?.BUILTIN_ENTITIES || []) {
      if (ent.kind === 'Ontology Class' && ent.parentId) {
        const sIri = expandCurie(ent.id);
        const oIri = expandCurie(ent.parentId);
        if (!superClasses.has(sIri)) superClasses.set(sIri, new Set());
        superClasses.get(sIri).add(oIri);
      } else if (ent.kind === 'Ontology Property' && ent.parentId) {
        const sIri = expandCurie(ent.id);
        const oIri = expandCurie(ent.parentId);
        if (!superProps.has(sIri)) superProps.set(sIri, new Set());
        superProps.get(sIri).add(oIri);
      }
    }

    for (const t of triples) {
      if (t.p === RDFS_SUBCLASS) {
        if (!superClasses.has(t.s)) superClasses.set(t.s, new Set());
        superClasses.get(t.s).add(t.o);
      } else if (t.p === RDFS_SUBPROP) {
        if (!superProps.has(t.s)) superProps.set(t.s, new Set());
        superProps.get(t.s).add(t.o);
      } else if (t.p === RDFS_DOMAIN) {
        if (!domains.has(t.s)) domains.set(t.s, new Set());
        domains.get(t.s).add(t.o);
      } else if (t.p === RDFS_RANGE) {
        if (!ranges.has(t.s)) ranges.set(t.s, new Set());
        ranges.get(t.s).add(t.o);
      }
    }

    const collectClosure = (map, start) => {
      const result = new Set();
      const stack = [...(map.get(start) || [])];
      while (stack.length) {
        const cur = stack.pop();
        if (!result.has(cur)) {
          result.add(cur);
          for (const next of map.get(cur) || []) stack.push(next);
        }
      }
      return result;
    };

    let added = 0;
    const addTriple = (s, p, o) => {
      const key = `${s}|${p}|${o}`;
      if (!seen.has(key)) {
        seen.add(key);
        triples.push({ s, p, o, inferred: true, sourceOnt: 'Reasoner' });
        added++;
      }
    };

    const snapshot = [...triples];
    for (const t of snapshot) {
      if (t.p === RDF_TYPE) {
        for (const anc of collectClosure(superClasses, t.o)) {
          addTriple(t.s, RDF_TYPE, anc);
        }
      }
      if (t.p === RDFS_SUBCLASS) {
        for (const anc of collectClosure(superClasses, t.o)) {
          addTriple(t.s, RDFS_SUBCLASS, anc);
        }
      }
      for (const supP of collectClosure(superProps, t.p)) {
        addTriple(t.s, supP, t.o);
      }
      if (domains.has(t.p)) {
        for (const dCls of domains.get(t.p)) {
          addTriple(t.s, RDF_TYPE, dCls);
          for (const anc of collectClosure(superClasses, dCls)) addTriple(t.s, RDF_TYPE, anc);
        }
      }
      if (ranges.has(t.p)) {
        for (const rCls of ranges.get(t.p)) {
          addTriple(t.o, RDF_TYPE, rCls);
          for (const anc of collectClosure(superClasses, rCls)) addTriple(t.o, RDF_TYPE, anc);
        }
      }
    }
    return added;
  }

  function getAllHierarchyItems(kind = null) {
    const builtins = (window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).filter(
      (e) => (!kind ? e.kind === 'Ontology Class' || e.kind === 'Ontology Property' : e.kind === kind)
    );
    const customs = customHierarchyEntities.filter((e) => !kind || e.kind === kind);
    return [...builtins, ...customs];
  }

  function buildHierarchyHtml(kind, ontFilter, query) {
    const allItems = getAllHierarchyItems(kind);
    const byId = new Map(allItems.map((item) => [item.id, item]));
    const childrenMap = new Map();
    for (const item of allItems) {
      const pid = item.parentId && byId.has(item.parentId) ? item.parentId : '__ROOT__';
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(item);
    }

    const q = query.trim().toLowerCase();
    const matchesSelfOrDescendant = (node) => {
      const ontOk =
        ontFilter === 'ALL' ||
        (ontFilter === 'CUSTOM' && node.isCustomTtl) ||
        node.ontology === ontFilter;
      const textOk =
        !q ||
        node.name.toLowerCase().includes(q) ||
        node.id.toLowerCase().includes(q) ||
        (node.description || '').toLowerCase().includes(q);
      if (ontOk && textOk) return true;
      return (childrenMap.get(node.id) || []).some(matchesSelfOrDescendant);
    };

    function renderNode(node, depth = 0) {
      if (!matchesSelfOrDescendant(node)) return '';
      const kids = (childrenMap.get(node.id) || []).filter(matchesSelfOrDescendant);
      const hasKids = kids.length > 0;
      const isExpanded = Boolean(q) || expandedNodes.has(node.id);
      const isSelected = node.id === selectedTreeNodeId;
      const isClass = kind === 'Ontology Class';
      const icon = isClass ? (node.isCustomTtl ? '🟣' : '🟠') : (node.isCustomTtl ? '🔷' : '🔹');

      return `
        <div style="margin-left:${depth * 18}px;">
          <div class="row protege-tree-row" data-select-nid="${node.id}"
            style="padding:5px 8px;border-radius:4px;gap:6px;cursor:pointer;justify-content:space-between;background:${
              isSelected ? 'rgba(56, 189, 248, 0.18)' : 'transparent'
            };border:1px solid ${isSelected ? '#38bdf8' : 'transparent'};border-bottom:1px solid rgba(148,163,184,0.14);">
            <div class="row" style="gap:6px;flex:1;min-width:0;flex-wrap:nowrap;">
              ${
                hasKids
                  ? `<button type="button" class="btn ghost tree-toggle" data-nid="${node.id}" style="padding:0 6px;font-size:11px;min-width:22px;">${
                      isExpanded ? '▾' : '▸'
                    }</button>`
                  : `<span style="display:inline-block;width:22px;text-align:center;color:var(--muted);">•</span>`
              }
              <span>${icon}</span>
              <strong style="font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${
                node.isCustomTtl ? '#c084fc' : 'var(--text)'
              };">${node.name}</strong>
              <span class="pill" style="font-size:10px;padding:1px 6px;">${node.ontology}</span>
              ${node.isCustomTtl ? '<span class="pill" style="font-size:10px;padding:1px 6px;">Custom .ttl</span>' : ''}
            </div>
            ${hasKids ? `<span style="font-size:11px;color:var(--muted);">${kids.length}</span>` : ''}
          </div>
          ${hasKids && isExpanded ? kids.map((k) => renderNode(k, depth + 1)).join('') : ''}
        </div>
      `;
    }

    const roots = childrenMap.get('__ROOT__') || [];
    const html = roots.map((r) => renderNode(r, 0)).join('');
    return html || '<p style="color:var(--muted);font-size:12.5px;padding:10px;">No classes or properties match this filter.</p>';
  }

  async function render(container) {
    await ensureTopLevelLoaded();
    const store = StudioStore.get();
    if (!Array.isArray(store.ontologies)) store.ontologies = [];
    if (!store.ontologies.length) {
      store.ontologies.push({
        id: `ont-${Date.now()}`,
        name: 'LinguisticTypologyExtension',
        baseOntologies: ['BFO 2020', 'CCO', 'DUL', 'DLP'],
        ttlBody: `@prefix : <http://typologyindex.org/ont#> .
@prefix bfo: <http://purl.obolibrary.org/obo/> .
@prefix cco: <http://www.ontologyrepository.com/CommonCoreOntologies/> .
@prefix dul: <http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#> .
@prefix dlp: <http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .

:SwitchReferenceMarker a owl:Class ;
    rdfs:subClassOf dul:InformationObject ;
    rdfs:label "Switch-Reference Marker" .

:DispositionalSerialVerb a owl:Class ;
    rdfs:subClassOf cco:LinguisticExpression ;
    rdfs:label "Dispositional Serial Verb Construction" .

:tracksSwitchReferenceWith a owl:ObjectProperty ;
    rdfs:subPropertyOf dul:expresses ;
    rdfs:label "tracks switch-reference with" .

:k_at_obv a :SwitchReferenceMarker .`
      });
      StudioStore.saveNow();
    }

    if (activeOntIdx >= store.ontologies.length) activeOntIdx = 0;
    const ont = store.ontologies[activeOntIdx];
    parseTurtle(ont.ttlBody, false, ont.name);

    const inferredCountTotal = triples.filter((t) => t.inferred).length;

    container.innerHTML = `
      <!-- Top Ontology Selector & Uncluttered Sub-Tab Navigation -->
      <div class="row" style="justify-content:space-between;margin-bottom:10px;">
        <div class="row">
          <label style="font-size:12.5px;"><strong>Active Ontology:</strong>
            <select id="ont-active-sel">
              ${store.ontologies
                .map((o, i) => `<option value="${i}" ${i === activeOntIdx ? 'selected' : ''}>${o.name}</option>`)
                .join('')}
            </select>
          </label>
          <button type="button" class="btn ghost" id="ont-new-doc">+ New .ttl Ontology</button>
          <button type="button" class="btn" id="ont-open-visual-top">🕸️ Visual Ontology Model Creator</button>
        </div>
        <div class="row">
          <button type="button" class="btn" id="ont-run-top">⚡ Sync .ttl & Run Reasoner (${triples.length} triples)</button>
          <button type="button" class="btn secondary" id="ont-save-top">Save</button>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${activeSubTab === 'hierarchy' ? 'active' : ''}" data-otab="hierarchy">
          🗂️ 1. Protégé Class & Property Hierarchy
        </button>
        <button type="button" class="subtab-btn ${activeSubTab === 'editor' ? 'active' : ''}" data-otab="editor">
          📝 2. Turtle (.ttl) Editor & Visual Modeler
        </button>
        <button type="button" class="subtab-btn ${activeSubTab === 'reasoner' ? 'active' : ''}" data-otab="reasoner">
          ⚡ 3. Reasoner Inference Table (${triples.length} Triples / ${inferredCountTotal} Inferred)
        </button>
      </div>

      <div id="ont-subtab-body"></div>
    `;

    container.querySelector('#ont-active-sel').onchange = (e) => {
      activeOntIdx = Number(e.target.value);
      triples = [];
      parseTurtle(store.ontologies[activeOntIdx].ttlBody, false, store.ontologies[activeOntIdx].name);
      runReasoner();
      render(container);
    };

    container.querySelector('#ont-new-doc').onclick = () => {
      store.ontologies.push({
        id: `ont-${Date.now()}`,
        name: `CustomOntology_${store.ontologies.length + 1}`,
        baseOntologies: ['BFO 2020', 'CCO', 'DUL', 'DLP'],
        ttlBody: `@prefix : <http://typologyindex.org/ont#> .\n@prefix bfo: <http://purl.obolibrary.org/obo/> .\n@prefix cco: <http://www.ontologyrepository.com/CommonCoreOntologies/> .\n@prefix dul: <http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#> .\n@prefix dlp: <http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#> .\n@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n@prefix owl: <http://www.w3.org/2002/07/owl#> .\n\n`
      });
      activeOntIdx = store.ontologies.length - 1;
      activeSubTab = 'editor';
      StudioStore.saveNow();
      render(container);
    };

    container.querySelector('#ont-open-visual-top').onclick = () => {
      if (window.VisualOntologyStudio?.openModal) {
        window.VisualOntologyStudio.openModal((generatedTtl) => {
          ont.ttlBody = `${ont.ttlBody.trim()}\n\n# --- Imported from Visual Ontology Model Creator ---\n${generatedTtl}`;
          parseTurtle(ont.ttlBody, false, ont.name);
          runReasoner();
          StudioStore.saveNow();
          render(container);
        });
      }
    };

    container.querySelector('#ont-run-top').onclick = () => {
      triples = [];
      parseTurtle(ont.ttlBody, false, ont.name);
      runReasoner();
      StudioStore.saveNow();
      render(container);
    };

    container.querySelector('#ont-save-top').onclick = () => {
      parseTurtle(ont.ttlBody, false, ont.name);
      StudioStore.saveNow();
    };

    container.querySelectorAll('[data-otab]').forEach((btn) => {
      btn.onclick = () => {
        activeSubTab = btn.dataset.otab;
        render(container);
      };
    });

    const body = container.querySelector('#ont-subtab-body');

    // ==================== TAB 1: UNCLUTTERED PROTÉGÉ HIERARCHY + NODE INSPECTOR ====================
    if (activeSubTab === 'hierarchy') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:14px;align-items:start;">
          <div class="card" style="display:flex;flex-direction:column;height:72vh;">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <div class="row" style="gap:6px;">
                <button type="button" class="btn ${activeHierarchyKind === 'Ontology Class' ? '' : 'ghost'}" id="h-tab-cls">🟠 Classes</button>
                <button type="button" class="btn ${activeHierarchyKind === 'Ontology Property' ? '' : 'ghost'}" id="h-tab-prop">🔹 Properties</button>
              </div>
              <div class="row" style="gap:5px;">
                <button type="button" class="btn ghost" id="h-expand-all" style="padding:4px 8px;font-size:11.5px;">Expand All</button>
                <button type="button" class="btn ghost" id="h-collapse-all" style="padding:4px 8px;font-size:11.5px;">Collapse All</button>
              </div>
            </div>

            <div class="row" style="margin-bottom:8px;">
              <select id="h-ont-filter" style="min-width:220px;">
                <option value="ALL">All Ontologies (BFO, CCO, DUL, DLP, Custom)</option>
                <option value="BFO 2020">BFO 2020 (36 Classes / 44 Properties)</option>
                <option value="CCO">CCO (Common Core Ontologies)</option>
                <option value="DUL">DUL (DOLCE+DnS Ultralite)</option>
                <option value="DLP">DLP (DOLCE-Lite-Plus)</option>
                <option value="RDFS">RDFS / RDF</option>
                <option value="OWL">OWL</option>
                <option value="SKOS">SKOS</option>
                <option value="CUSTOM">Custom .ttl Classes & Properties</option>
              </select>
              <input id="h-search" value="${hierarchySearchQuery}" placeholder="Search classes or properties..." style="flex:1;" />
            </div>

            <div id="protege-tree-host" style="flex:1;overflow:auto;border:1px solid var(--card-border);border-radius:5px;padding:8px;background:var(--table-bg);"></div>
          </div>

          <div class="card" id="protege-node-inspector" style="height:72vh;overflow:auto;"></div>
        </div>
      `;

      function renderNodeDetails() {
        const allItems = getAllHierarchyItems();
        const item = allItems.find((x) => x.id === selectedTreeNodeId) || allItems[0];
        const insp = body.querySelector('#protege-node-inspector');
        if (!item) return;

        const parent = item.parentId ? allItems.find((x) => x.id === item.parentId) : null;
        const children = allItems.filter((x) => x.parentId === item.id);
        const isCls = item.kind === 'Ontology Class';

        insp.innerHTML = `
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <span class="pill">${item.kind} • ${item.ontology}</span>
            <button type="button" class="btn ghost" id="insp-open-atlas" style="padding:4px 9px;font-size:11.5px;">Open Full Atlas Page ↗</button>
          </div>
          <h3 style="margin:6px 0;">${item.name}</h3>
          <div class="mono" style="font-size:12px;color:var(--muted);margin-bottom:8px;">CURIE: ${item.id}</div>
          <p style="font-size:13px;line-height:1.5;">${item.description || ''}</p>

          <hr style="border-color:var(--td-border);margin:12px 0;" />
          <div style="font-size:12.5px;margin-bottom:8px;">
            <strong>Superclass / Superproperty:</strong>
            ${parent ? `<button type="button" class="btn ghost insp-jump-node" data-nid="${parent.id}" style="padding:3px 8px;font-size:11.5px;margin-left:4px;">${parent.name}</button>` : '<span style="color:var(--muted);">Top-Level Root</span>'}
          </div>
          <div style="font-size:12.5px;margin-bottom:12px;">
            <strong>Direct Sub-Nodes (${children.length}):</strong>
            <div class="row" style="margin-top:5px;max-height:110px;overflow:auto;">
              ${children.length ? children.map((c) => `<button type="button" class="btn ghost insp-jump-node" data-nid="${c.id}" style="padding:3px 8px;font-size:11px;">${c.name}</button>`).join('') : '<span style="color:var(--muted);">Leaf node</span>'}
            </div>
          </div>

          <hr style="border-color:var(--td-border);margin:12px 0;" />
          <h4 style="margin:0 0 8px 0;">Extend <code>${item.id}</code> in Active .ttl</h4>
          <div class="row" style="margin-bottom:8px;">
            <input id="ext-local-name" placeholder="${isCls ? 'NewSubclassName' : 'newSubPropertyName'}" style="flex:1;" />
            <input id="ext-label" placeholder="Human-readable label" style="flex:1;" />
          </div>
          <div class="row">
            <button type="button" class="btn" id="insp-add-sub">
              ${isCls ? '+ Add Subclass to .ttl & Tree' : '+ Add Subproperty to .ttl & Tree'}
            </button>
            ${
              isCls
                ? `<button type="button" class="btn secondary" id="insp-add-ind">+ Add Named Individual</button>`
                : ''
            }
          </div>
        `;

        insp.querySelector('#insp-open-atlas').onclick = () => {
          const view = document.getElementById('workspace-view');
          document.querySelectorAll('.nav-btn').forEach((nb) => nb.classList.toggle('active', nb.dataset.ws === 'terms'));
          document.getElementById('topbar-title').textContent = '🌍 7. Terms & Atlas — Cross-Ontology & Typology Knowledge Base';
          window.StudioTerms?.renderEntityPage(view, item.id);
        };

        insp.querySelectorAll('.insp-jump-node').forEach((b) => {
          b.onclick = () => {
            selectedTreeNodeId = b.dataset.nid;
            const target = allItems.find((x) => x.id === selectedTreeNodeId);
            if (target && target.kind !== activeHierarchyKind) {
              activeHierarchyKind = target.kind;
            }
            if (target?.parentId) expandedNodes.add(target.parentId);
            refreshTree();
            renderNodeDetails();
          };
        });

        insp.querySelector('#insp-add-sub').onclick = () => {
          const rawLocal = insp.querySelector('#ext-local-name').value.trim().replace(/[^a-zA-Z0-9_-]/g, '');
          const lbl = insp.querySelector('#ext-label').value.trim();
          const fallbackLocal = `${item.id.split(':').pop()}_${Date.now().toString().slice(-3)}`;
          const curie = `:${rawLocal || fallbackLocal}`;
          const humanLabel = lbl || rawLocal || fallbackLocal;

          const snippet = isCls
            ? `\n${curie} a owl:Class ;\n    rdfs:subClassOf ${item.id} ;\n    rdfs:label "${humanLabel.replace(/"/g, '\\"')}" .\n`
            : `\n${curie} a owl:ObjectProperty ;\n    rdfs:subPropertyOf ${item.id} ;\n    rdfs:label "${humanLabel.replace(/"/g, '\\"')}" .\n`;

          ont.ttlBody = `${ont.ttlBody.trim()}\n${snippet}`;
          expandedNodes.add(item.id);
          selectedTreeNodeId = curie;
          parseTurtle(ont.ttlBody, false, ont.name);
          runReasoner();
          StudioStore.saveNow();
          refreshTree();
          renderNodeDetails();
        };

        const addIndBtn = insp.querySelector('#insp-add-ind');
        if (addIndBtn) {
          addIndBtn.onclick = () => {
            const rawLocal = insp.querySelector('#ext-local-name').value.trim().replace(/[^a-zA-Z0-9_-]/g, '');
            const lbl = insp.querySelector('#ext-label').value.trim();
            const indCurie = `:${rawLocal || `ind_${Date.now().toString().slice(-4)}`}`;
            const snippet = `\n${indCurie} a ${item.id}${lbl ? ` ;\n    rdfs:label "${lbl.replace(/"/g, '\\"')}"` : ''} .\n`;
            ont.ttlBody = `${ont.ttlBody.trim()}\n${snippet}`;
            parseTurtle(ont.ttlBody, false, ont.name);
            runReasoner();
            StudioStore.saveNow();
            activeSubTab = 'reasoner';
            render(container);
          };
        }
      }

      function refreshTree() {
        const host = body.querySelector('#protege-tree-host');
        host.innerHTML = buildHierarchyHtml(activeHierarchyKind, activeOntologyFilter, hierarchySearchQuery);

        host.querySelectorAll('.tree-toggle').forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const nid = btn.dataset.nid;
            if (expandedNodes.has(nid)) expandedNodes.delete(nid);
            else expandedNodes.add(nid);
            refreshTree();
          };
        });

        host.querySelectorAll('.protege-tree-row').forEach((row) => {
          row.onclick = () => {
            selectedTreeNodeId = row.dataset.selectNid;
            refreshTree();
            renderNodeDetails();
          };
        });
      }

      body.querySelector('#h-tab-cls').onclick = () => {
        activeHierarchyKind = 'Ontology Class';
        render(container);
      };
      body.querySelector('#h-tab-prop').onclick = () => {
        activeHierarchyKind = 'Ontology Property';
        render(container);
      };
      body.querySelector('#h-ont-filter').value = activeOntologyFilter;
      body.querySelector('#h-ont-filter').onchange = (e) => {
        activeOntologyFilter = e.target.value;
        refreshTree();
      };
      body.querySelector('#h-search').oninput = (e) => {
        hierarchySearchQuery = e.target.value;
        refreshTree();
      };
      body.querySelector('#h-expand-all').onclick = () => {
        for (const e of getAllHierarchyItems(activeHierarchyKind)) expandedNodes.add(e.id);
        refreshTree();
      };
      body.querySelector('#h-collapse-all').onclick = () => {
        expandedNodes.clear();
        refreshTree();
      };

      refreshTree();
      renderNodeDetails();
    } else if (activeSubTab === 'editor') {
      // ==================== TAB 2: FULL-WIDTH TURTLE (.TTL) EDITOR ====================
      body.innerHTML = `
        <div class="card" style="display:flex;flex-direction:column;height:72vh;">
          <div class="row" style="justify-content:space-between;margin-bottom:10px;">
            <div class="row" style="flex:1;">
              <label style="font-size:12.5px;"><strong>Ontology Title:</strong>
                <input id="ont-name" value="${ont.name}" style="width:260px;font-weight:700;" />
              </label>
              <label class="btn ghost" style="cursor:pointer;">
                📂 Import .ttl File <input type="file" id="ont-import-file" accept=".ttl,.turtle,.txt" style="display:none;" />
              </label>
              <button type="button" class="btn ghost" id="ont-export-ttl">💾 Export .ttl File</button>
            </div>
            <div class="row">
              <button type="button" class="btn" id="ont-ed-visual">🕸️ Visual Ontology Model Creator</button>
              <button type="button" class="btn" id="ont-ed-reason">⚡ Sync to Hierarchy & Run Reasoner</button>
            </div>
          </div>

          <textarea id="ont-ttl" class="mono" style="width:100%;flex:1;background:#0b1324;color:#e2e8f0;line-height:1.5;padding:12px;">${ont.ttlBody}</textarea>
        </div>
      `;

      body.querySelector('#ont-name').oninput = (e) => {
        ont.name = e.target.value;
        const opt = container.querySelector(`#ont-active-sel option[value="${activeOntIdx}"]`);
        if (opt) opt.textContent = ont.name;
        StudioStore.commit();
      };

      body.querySelector('#ont-ttl').oninput = (e) => {
        ont.ttlBody = e.target.value;
        StudioStore.commit();
      };

      body.querySelector('#ont-import-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const text = await f.text();
        ont.ttlBody = `${ont.ttlBody.trim()}\n\n# --- Imported from ${f.name} ---\n${text}`;
        body.querySelector('#ont-ttl').value = ont.ttlBody;
        parseTurtle(ont.ttlBody, false, ont.name);
        runReasoner();
        StudioStore.saveNow();
        render(container);
      };

      body.querySelector('#ont-export-ttl').onclick = () => {
        window.typologyDesktop?.exportFile({
          defaultName: `${ont.name.replace(/\W+/g, '_')}.ttl`,
          content: ont.ttlBody,
          isBase64: false
        });
      };

      body.querySelector('#ont-ed-visual').onclick = () => {
        if (window.VisualOntologyStudio?.openModal) {
          window.VisualOntologyStudio.openModal((generatedTtl) => {
            ont.ttlBody = `${ont.ttlBody.trim()}\n\n# --- Imported from Visual Ontology Model Creator ---\n${generatedTtl}`;
            parseTurtle(ont.ttlBody, false, ont.name);
            runReasoner();
            StudioStore.saveNow();
            render(container);
          });
        }
      };

      body.querySelector('#ont-ed-reason').onclick = () => {
        triples = [];
        parseTurtle(ont.ttlBody, false, ont.name);
        runReasoner();
        StudioStore.saveNow();
        activeSubTab = 'reasoner';
        render(container);
      };
    } else {
      // ==================== TAB 3: FULL-WIDTH REASONER INFERENCE TABLE ====================
      body.innerHTML = `
        <div class="card" style="height:72vh;display:flex;flex-direction:column;">
          <div class="row" style="justify-content:space-between;margin-bottom:10px;">
            <div class="row">
              <span class="pill">Total Triples: ${triples.length}</span>
              <span class="pill">Inferred: ${inferredCountTotal}</span>
              <select id="rs-status-filter">
                <option value="ALL" ${reasonerStatusFilter === 'ALL' ? 'selected' : ''}>Show All Triples</option>
                <option value="INFERRED" ${reasonerStatusFilter === 'INFERRED' ? 'selected' : ''}>Inferred Triples Only</option>
                <option value="ASSERTED" ${reasonerStatusFilter === 'ASSERTED' ? 'selected' : ''}>Asserted Triples Only</option>
              </select>
              <input id="rs-search" value="${reasonerSearchQuery}" placeholder="Filter subject, predicate, or object..." style="width:280px;" />
            </div>
            <button type="button" class="btn" id="rs-rerun">⚡ Re-Run OWL/RDFS Closure</button>
          </div>

          <div style="flex:1;overflow:auto;">
            <table>
              <thead>
                <tr>
                  <th style="width:28%;">Subject</th>
                  <th style="width:24%;">Predicate</th>
                  <th style="width:34%;">Object</th>
                  <th style="width:14%;">Status</th>
                </tr>
              </thead>
              <tbody id="ont-triples-tbody"></tbody>
            </table>
          </div>
        </div>
      `;

      function drawTable() {
        const q = reasonerSearchQuery.trim().toLowerCase();
        const rows = triples
          .slice()
          .reverse()
          .filter((t) => {
            if (reasonerStatusFilter === 'INFERRED' && !t.inferred) return false;
            if (reasonerStatusFilter === 'ASSERTED' && t.inferred) return false;
            if (q) {
              const hay = `${compactIri(t.s)} ${compactIri(t.p)} ${compactIri(t.o)}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .slice(0, 250);

        body.querySelector('#ont-triples-tbody').innerHTML = rows.length
          ? rows
              .map(
                (t) => `
              <tr style="${t.inferred ? 'background:rgba(234, 179, 8, 0.16);' : ''}">
                <td class="mono">${compactIri(t.s)}</td>
                <td class="mono">${compactIri(t.p)}</td>
                <td class="mono">${compactIri(t.o)}</td>
                <td>${t.inferred ? '<span class="pill">Inferred</span>' : 'Asserted'}</td>
              </tr>`
              )
              .join('')
          : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px;">No triples match this filter.</td></tr>';
      }

      body.querySelector('#rs-status-filter').onchange = (e) => {
        reasonerStatusFilter = e.target.value;
        drawTable();
      };
      body.querySelector('#rs-search').oninput = (e) => {
        reasonerSearchQuery = e.target.value;
        drawTable();
      };
      body.querySelector('#rs-rerun').onclick = () => {
        triples = [];
        parseTurtle(ont.ttlBody, false, ont.name);
        runReasoner();
        render(container);
      };

      drawTable();
    }
  }

  return {
    render,
    ingestTurtleIntoActiveGraph: (ttl) => {
      parseTurtle(ttl, false, 'Imported .ttl');
      runReasoner();
    },
    getCustomHierarchyEntities: () => customHierarchyEntities
  };
})();