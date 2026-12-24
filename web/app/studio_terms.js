// web/app/studio_terms.js
// Cross-Linked Typology, Semiotics & Ontology Knowledge Atlas
// with Symbolic Logic Axiom Search (DL & FOL), Live OLS4 Axiom Lookup,
// Submitted Conlang Page Resolution, and Custom Ontology Creation.
window.StudioTerms = (() => {
  let wikiCache = new Map();
  let olsCache = new Map();
  let viewMode = 'tree'; // 'tree' | 'flat'
  let showNewOntoForm = false;
  let expandedAtlasNodes = new Set([
    'bfo:BFO_0000001',
    'cco:InformationContentEntity',
    'dul:Entity',
    'dlp:particular',
    'rdfs:Resource',
    'fam-contact-root'
  ]);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function allEntities() {
    const customOnt = window.StudioOnto?.getCustomHierarchyEntities?.() || [];
    const userEntities = StudioStore.get().customTerms || [];
    return [...KnowledgeCatalog.BUILTIN_ENTITIES, ...customOnt, ...userEntities];
  }

  function findById(id) {
    const exact = allEntities().find((e) => e.id === id);
    if (exact) return exact;
    const q = String(id || '').trim().toLowerCase();
    if (!q) return null;
    return allEntities().find((e) => String(e.name || '').toLowerCase() === q) || null;
  }

  function findLinkedConlang(ent) {
    if (!ent) return null;
    const conlangs = StudioStore.get().conlangs || [];
    if (ent.conlangId) {
      const hit = conlangs.find((c) => c.id === ent.conlangId);
      if (hit) return hit;
    }
    const match = String(ent.id || '').match(/^conlang-page-(.+)$/);
    if (match) {
      return conlangs.find((c) => c.id === match[1]) || null;
    }
    return null;
  }

  function renderInlineLinksHtml(rawText, cl) {
    const escaped = escapeHtml(rawText || '');
    const withSources = escaped.replace(/\[@([^\]]+)\]/g, (_, sid) => {
      const clean = sid.trim();
      return `<button type="button" class="btn ghost ent-ref-link" data-refid="${escapeHtml(clean)}" style="padding:1px 6px;font-size:11px;display:inline;">📎 @${escapeHtml(clean)}</button>`;
    });
    return withSources
      .replace(/\[\[([^\]]+)\]\]/g, (_, term) => {
        const clean = term.trim();
        const target = findById(clean);
        const lexHit = (cl?.lexicon || []).find(
          (lx) => String(lx.form || '').toLowerCase() === clean.toLowerCase() || String(lx.lemma || '').toLowerCase() === clean.toLowerCase()
        );
        const dataId = target?.id || lexHit?.id || clean;
        return `<button type="button" class="btn ghost ent-term-link" data-eid="${escapeHtml(dataId)}" data-term="${escapeHtml(clean)}" style="padding:1px 6px;font-size:11px;display:inline;border-color:#0284c7;">🔗 ${escapeHtml(clean)}</button>`;
      })
      .replace(/\n/g, '<br/>');
  }

  function focusEntity(entityId) {
    if (window.StudioApp?.switchWorkspace) {
      window.StudioApp.switchWorkspace('terms');
    }
    setTimeout(() => {
      const host = document.getElementById('workspace-view');
      if (host && findById(entityId)) {
        renderEntityPage(host, entityId);
      } else {
        const targetEl = document.querySelector(`[data-eid="${entityId}"], [data-entity-id="${entityId}"]`);
        if (targetEl) targetEl.click();
      }
    }, 60);
  }

  async function fetchWikipediaSummary(wikiUrl) {
    if (!wikiUrl) return null;
    const title = decodeURIComponent(wikiUrl.split('/wiki/')[1] || '');
    if (!title) return null;
    if (wikiCache.has(title)) return wikiCache.get(title);
    try {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
      if (!res.ok) return null;
      const data = await res.json();
      wikiCache.set(title, data);
      return data;
    } catch {
      return null;
    }
  }

  async function fetchOlsDefinition(olsId) {
    if (!olsId) return null;
    if (olsCache.has(olsId)) return olsCache.get(olsId);
    try {
      const res = await fetch(`https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(olsId)}&rows=1`);
      if (!res.ok) return null;
      const data = await res.json();
      const doc = data?.response?.docs?.[0] || null;
      olsCache.set(olsId, doc);
      return doc;
    } catch {
      return null;
    }
  }

  function matchesQuery(node, q) {
    if (!q) return true;
    const logicText = window.OntologyLogicAxioms?.getSearchableAxiomText?.(node) || '';
    const hay = `${node.name} ${node.id} ${node.iso || ''} ${node.glottocode || ''} ${node.walsCode || ''} ${node.walsId || ''} ${node.ontology || ''} ${node.area || ''} ${node.description || ''} ${logicText}`.toLowerCase();
    return hay.includes(q);
  }

  function buildAtlasTreeHtml(items, query) {
    const byId = new Map(items.map((x) => [x.id, x]));
    const childrenMap = new Map();
    for (const item of items) {
      const pid = item.parentId && byId.has(item.parentId) ? item.parentId : '__ROOT__';
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(item);
    }

    const countDescendants = (id) => {
      const kids = childrenMap.get(id) || [];
      let total = kids.length;
      for (const k of kids) total += countDescendants(k.id);
      return total;
    };

    const q = query.trim().toLowerCase();
    const matches = (node) => {
      if (matchesQuery(node, q)) return true;
      return (childrenMap.get(node.id) || []).some(matches);
    };

    function renderBranch(node, depth = 0) {
      if (!matches(node)) return '';
      const kids = (childrenMap.get(node.id) || []).filter(matches);
      const hasKids = kids.length > 0;
      const isOpen = Boolean(q) || expandedAtlasNodes.has(node.id);
      const isLang = node.kind === 'Language';
      const isFam = node.kind === 'Language Family';
      const isSem = node.kind === 'Social Norm & Semiotics';
      const isOnto = node.kind === 'Ontology Class' || node.kind === 'Ontology Property';
      const descCount = hasKids ? countDescendants(node.id) : 0;

      return `
        <div style="margin-left:${depth * 18}px;">
          <div class="row" style="padding:4px 8px;border-bottom:1px solid rgba(148,163,184,0.18);justify-content:space-between;">
            <div class="row" style="gap:6px;">
              ${
                hasKids
                  ? `<button type="button" class="btn ghost atlas-toggle" data-nid="${escapeHtml(node.id)}" style="padding:0 6px;font-size:11px;min-width:22px;">${
                      isOpen ? '▾' : '▸'
                    }</button>`
                  : `<span style="display:inline-block;width:22px;text-align:center;color:var(--muted);">•</span>`
              }
              ${node.isConlangPage ? '<span>🌐</span>' : isFam ? '<span>🌳</span>' : isLang ? '<span>🗣️</span>' : isSem ? '<span>🎭</span>' : isOnto ? `<span>${node.kind === 'Ontology Class' ? '🟠' : '🔹'}</span>` : ''}
              <strong>${escapeHtml(node.name)}</strong>
              <span class="pill">${escapeHtml(node.kind)}</span>
              ${node.isConlangPage ? `<span class="pill">Conlang Page</span>` : ''}
              ${hasKids ? `<span class="pill" style="opacity:0.85;">${descCount} nested</span>` : ''}
              ${node.iso ? `<span class="pill">ISO: ${escapeHtml(node.iso)}</span>` : ''}
              ${node.glottocode ? `<span class="pill">${escapeHtml(node.glottocode)}</span>` : ''}
              ${node.ontology ? `<span class="pill">${escapeHtml(node.ontology)}</span>` : ''}
              ${node.area ? `<span class="pill">${escapeHtml(node.area)}</span>` : ''}
            </div>
            <button type="button" class="btn ghost open-ent" data-eid="${escapeHtml(node.id)}" style="padding:3px 9px;font-size:11.5px;">Open Page →</button>
          </div>
          ${hasKids && isOpen ? kids.map((c) => renderBranch(c, depth + 1)).join('') : ''}
        </div>
      `;
    }

    return (childrenMap.get('__ROOT__') || []).map((r) => renderBranch(r, 0)).join('');
  }

  function render(container) {
    const ents = allEntities();
    const famCount = ents.filter((e) => e.kind === 'Language Family').length;
    const langCount = ents.filter((e) => e.kind === 'Language').length;
    const semCount = ents.filter((e) => e.kind === 'Social Norm & Semiotics').length;
    const logicApi = window.OntologyLogicAxioms;

    container.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">Cross-Linked Typology, Semiotics & Ontology Knowledge Atlas (${ents.length} Entries)</h3>
          <div class="row">
            <button type="button" class="btn ${viewMode === 'tree' ? '' : 'ghost'}" id="tm-view-tree">🗂️ Hierarchical Tree View</button>
            <button type="button" class="btn ${viewMode === 'flat' ? '' : 'ghost'}" id="tm-view-flat">🃏 Flat Card View</button>
            <button type="button" class="btn ghost" id="tm-expand-all">Expand All</button>
            <button type="button" class="btn ghost" id="tm-collapse-all">Collapse All</button>
            <button type="button" class="btn" id="tm-toggle-new-onto">+ New Class / Property</button>
            <button type="button" class="btn secondary" id="tm-add-custom">+ Custom Term</button>
          </div>
        </div>

        ${
          showNewOntoForm
            ? `
          <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid #7c3aed;background:var(--table-bg);">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong>⊢ Create Ontology Class or Property with Symbolic Logic Axiom</strong>
              <button type="button" class="btn ghost" id="tm-no-cancel" style="padding:2px 8px;font-size:11px;">Close</button>
            </div>
            <div class="row" style="gap:6px;margin-bottom:6px;">
              <select id="tm-no-kind" style="font-weight:700;">
                <option value="Ontology Class">🟠 Ontology Class (owl:Class)</option>
                <option value="Ontology Property">🔹 Ontology Property (owl:ObjectProperty)</option>
              </select>
              <input id="tm-no-id" class="mono" placeholder="CURIE (e.g., :EvidentialMarker) *" style="width:185px;" />
              <input id="tm-no-name" placeholder="Human-Readable Label *" style="flex:1;" />
              <input id="tm-no-parent" class="mono" placeholder="Parent CURIE (e.g., dul:InformationObject)" style="width:210px;" />
            </div>
            <div class="row" style="margin-bottom:6px;">
              <input id="tm-no-desc" placeholder="Natural-language definition / notes" style="flex:1;" />
            </div>
            ${logicApi ? logicApi.renderSymbolBarHtml('#tm-no-axiom') : ''}
            <div class="row" style="gap:6px;">
              <input id="tm-no-axiom" class="mono" placeholder="Symbolic Logic Axiom (e.g., ∀x (C(x) → D(x)) or C ⊑ ∃R.D)" style="flex:1;" />
              <button type="button" class="btn" id="tm-no-save">💾 Create & Sync to Ontology</button>
            </div>
          </div>`
            : ''
        }

        <div class="row">
          <select id="tm-kind">
            <option value="All">All Categories (${ents.length})</option>
            <option value="LanguageHierarchy" selected>🌍 Language Families & Languages (${famCount} Families • ${langCount} Languages)</option>
            <option value="Social Norm & Semiotics">🎭 Social Norms, Cultural Behaviors & Semiotics (${semCount})</option>
            <option value="Ontology Class">🟠 Ontology Classes — BFO 2020, CCO, DUL, DLP, Custom</option>
            <option value="Ontology Property">🔹 Ontology Properties — BFO 2020, CCO, DUL, DLP, Custom</option>
            <option value="Linguistic Feature">🧩 Linguistic Typology Features (Phonetics–Semantics)</option>
          </select>
          <select id="tm-ont-subfilter">
            <option value="ALL">All Ontologies / Domains</option>
            <option value="BFO 2020">BFO 2020</option>
            <option value="CCO">CCO (Common Core Ontologies)</option>
            <option value="DUL">DUL (DOLCE+DnS Ultralite)</option>
            <option value="DLP">DLP (DOLCE-Lite-Plus)</option>
            <option value="RDFS">RDFS / RDF / OWL / SKOS</option>
            <option value="Conlang Studio">Conlang Studio Pages</option>
          </select>
          <input id="tm-search" placeholder="Search language, feature, ontology, or symbolic logic (∀, ∃, ⊑, ≡, inheresIn)..." style="flex:1;" />
        </div>
      </div>
      <div id="tm-results"></div>
    `;

    if (showNewOntoForm) {
      logicApi?.bindSymbolBar(container);
      container.querySelector('#tm-no-cancel').onclick = () => { showNewOntoForm = false; render(container); };
      container.querySelector('#tm-no-save').onclick = () => {
        const kind = container.querySelector('#tm-no-kind').value;
        const rawId = container.querySelector('#tm-no-id').value.trim();
        const name = container.querySelector('#tm-no-name').value.trim();
        const parentId = container.querySelector('#tm-no-parent').value.trim() || null;
        const desc = container.querySelector('#tm-no-desc').value.trim();
        const axiom = container.querySelector('#tm-no-axiom').value.trim();
        if (!rawId || !name) return;

        const cid = rawId.includes(':') ? rawId : `:${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const store = StudioStore.get();
        if (!Array.isArray(store.customTerms)) store.customTerms = [];
        const newEnt = {
          id: cid,
          name: `${name} (${cid})`,
          kind,
          parentId,
          ontology: 'Custom',
          isCustomTtl: true,
          symbolicAxioms: axiom ? [axiom] : [],
          description: desc || `Custom ${kind} created in Terms & Atlas.`
        };
        store.customTerms.unshift(newEnt);
        if (axiom) logicApi?.saveCustomAxiom(cid, axiom);

        const isCls = kind === 'Ontology Class';
        const ttlSnippet = `${cid} a ${isCls ? 'owl:Class' : 'owl:ObjectProperty'}${
          parentId ? ` ;\n    ${isCls ? 'rdfs:subClassOf' : 'rdfs:subPropertyOf'} ${parentId}` : ''
        } ;\n    rdfs:label "${name.replace(/"/g, '\\"')}"${
          desc ? ` ;\n    rdfs:comment "${desc.replace(/"/g, '\\"')}"` : ''
        }${axiom ? ` ;\n    :hasSymbolicAxiom "${axiom.replace(/"/g, '\\"')}"` : ''} .`;
        if (store.ontologies?.[0]) {
          store.ontologies[0].ttlBody = `${(store.ontologies[0].ttlBody || '').trim()}\n\n${ttlSnippet}\n`;
        }
        window.StudioOnto?.ingestTurtleIntoActiveGraph?.(ttlSnippet);
        StudioStore.saveNow();

        showNewOntoForm = false;
        renderEntityPage(container, cid);
      };
    }

    function drawList() {
      const k = container.querySelector('#tm-kind').value;
      const subOnt = container.querySelector('#tm-ont-subfilter').value;
      const q = container.querySelector('#tm-search').value.toLowerCase();

      const filtered = allEntities().filter((e) => {
        if (k === 'LanguageHierarchy') {
          if (e.kind !== 'Language Family' && e.kind !== 'Language') return false;
        } else if (k !== 'All' && e.kind !== k) {
          return false;
        }
        if (subOnt !== 'ALL') {
          if (subOnt === 'RDFS') {
            if (!['RDFS', 'RDF', 'OWL', 'SKOS'].includes(e.ontology)) return false;
          } else if (e.ontology !== subOnt) {
            return false;
          }
        }
        return true;
      });

      const host = container.querySelector('#tm-results');

      if (viewMode === 'tree') {
        host.innerHTML = `<div class="card">${buildAtlasTreeHtml(filtered, q) || '<p style="color:var(--muted);">No matching entries.</p>'}</div>`;
        host.querySelectorAll('.atlas-toggle').forEach((btn) => {
          btn.onclick = () => {
            const nid = btn.dataset.nid;
            if (expandedAtlasNodes.has(nid)) expandedAtlasNodes.delete(nid);
            else expandedAtlasNodes.add(nid);
            drawList();
          };
        });
      } else {
        const flatFiltered = filtered.filter((e) => matchesQuery(e, q)).slice(0, 150);

        host.innerHTML = flatFiltered
          .map((e) => {
            const isOnto = e.kind === 'Ontology Class' || e.kind === 'Ontology Property';
            const ax = isOnto && logicApi ? logicApi.getAxiomsForEntity(e) : null;
            return `
          <div class="card" style="padding:12px;">
            <div class="row" style="justify-content:space-between;">
              <div>
                <strong>${escapeHtml(e.name)}</strong>
                <span class="pill">${escapeHtml(e.kind)}</span>
                ${e.isConlangPage ? `<span class="pill">Conlang Page</span>` : ''}
                ${e.iso ? `<span class="pill">ISO: ${escapeHtml(e.iso)}</span>` : ''}
                ${e.glottocode ? `<span class="pill">${escapeHtml(e.glottocode)}</span>` : ''}
                ${e.ontology ? `<span class="pill">${escapeHtml(e.ontology)}</span>` : ''}
                ${e.area ? `<span class="pill">${escapeHtml(e.area)}</span>` : ''}
              </div>
              <button type="button" class="btn ghost open-ent" data-eid="${escapeHtml(e.id)}">Open Linked Page →</button>
            </div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${escapeHtml(e.description || '')}</div>
            ${
              ax && (ax.dl || ax.fol)
                ? `<div class="mono" style="font-size:11px;margin-top:5px;padding:4px 7px;background:var(--table-bg);border-left:3px solid #7c3aed;border-radius:3px;">
                    ${ax.dl ? `<div><strong>DL:</strong> ${escapeHtml(ax.dl)}</div>` : ''}
                    ${ax.fol ? `<div><strong>FOL:</strong> ${escapeHtml(ax.fol)}</div>` : ''}
                  </div>`
                : ''
            }
          </div>`;
          })
          .join('');
      }

      host.querySelectorAll('.open-ent').forEach((b) => {
        b.onclick = () => renderEntityPage(container, b.dataset.eid);
      });
    }

    container.querySelector('#tm-view-tree').onclick = () => { viewMode = 'tree'; render(container); };
    container.querySelector('#tm-view-flat').onclick = () => { viewMode = 'flat'; render(container); };
    container.querySelector('#tm-toggle-new-onto').onclick = () => { showNewOntoForm = !showNewOntoForm; render(container); };
    container.querySelector('#tm-expand-all').onclick = () => {
      for (const e of allEntities()) expandedAtlasNodes.add(e.id);
      drawList();
    };
    container.querySelector('#tm-collapse-all').onclick = () => {
      expandedAtlasNodes.clear();
      drawList();
    };
    container.querySelector('#tm-kind').onchange = drawList;
    container.querySelector('#tm-ont-subfilter').onchange = drawList;
    container.querySelector('#tm-search').oninput = drawList;
    container.querySelector('#tm-add-custom').onclick = () => {
      const store = StudioStore.get();
      if (!Array.isArray(store.customTerms)) store.customTerms = [];
      const newEnt = {
        id: `custom-${Date.now()}`,
        name: `Custom Social/Semiotic Concept ${store.customTerms.length + 1}`,
        kind: 'Social Norm & Semiotics',
        parentId: 'sem-root-social-norms',
        area: 'Social Norms',
        description: 'User-defined social norm, cultural behavior, or semiotic concept.'
      };
      store.customTerms.unshift(newEnt);
      StudioStore.saveNow();
      renderEntityPage(container, newEnt.id);
    };

    drawList();
  }

  async function renderEntityPage(container, entityId) {
    const ent = findById(entityId);
    if (!ent) return render(container);

    const linkedCl = findLinkedConlang(ent);
    const parent = ent.parentId ? findById(ent.parentId) : null;
    const children = allEntities().filter((e) => e.parentId === ent.id);
    const isOnto = ent.kind === 'Ontology Class' || ent.kind === 'Ontology Property';
    const logicApi = window.OntologyLogicAxioms;
    const ax = isOnto && logicApi ? logicApi.getAxiomsForEntity(ent) : null;

    const appliedDocs = linkedCl
      ? (linkedCl.documents || []).filter((d) => (ent.appliedDocIds || linkedCl.languagePage?.appliedDocIds || []).includes(d.id))
      : [];
    const appliedSheets = linkedCl
      ? (linkedCl.spreadsheets || []).filter((s) => (ent.appliedSpreadsheetIds || linkedCl.languagePage?.appliedSpreadsheetIds || []).includes(s.id))
      : [];
    const refSources = ent.referencedSourceIds || linkedCl?.languagePage?.referencedSourceIds || [];

    const extLinks = [];
    if (ent.wikipedia) extLinks.push(`<a href="${ent.wikipedia}" target="_blank" class="btn ghost">Wikipedia ↗</a>`);
    if (ent.glottocode) extLinks.push(`<a href="https://glottolog.org/resource/languoid/id/${ent.glottocode}" target="_blank" class="btn ghost">Glottolog (${ent.glottocode}) ↗</a>`);
    if (ent.apicsId) extLinks.push(`<a href="https://apics-online.info/contributions/${ent.apicsId}" target="_blank" class="btn ghost">APiCS #${ent.apicsId} ↗</a>`);
    if (ent.walsCode) extLinks.push(`<a href="https://wals.info/languoid/lect/wals_code_${ent.walsCode}" target="_blank" class="btn ghost">WALS (${ent.walsCode}) ↗</a>`);
    if (ent.walsId) extLinks.push(`<a href="https://wals.info/feature/${ent.walsId}" target="_blank" class="btn ghost">WALS Feature ${ent.walsId} ↗</a>`);
    if (ent.olsId) extLinks.push(`<a href="https://www.ebi.ac.uk/ols4/search?q=${encodeURIComponent(ent.olsId)}" target="_blank" class="btn ghost">EBI OLS4 (${ent.olsId}) ↗</a>`);

    container.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div class="row" style="gap:6px;">
            <button type="button" class="btn secondary" id="ent-back">← Back to Terms & Atlas</button>
            ${linkedCl ? `<button type="button" class="btn" id="ent-open-conlang">🌐 Open in Conlang Studio (${escapeHtml(linkedCl.name)}) →</button>` : ''}
          </div>
          <span class="pill">${escapeHtml(ent.kind)}${ent.ontology ? ` • ${escapeHtml(ent.ontology)}` : ''}${ent.area ? ` • ${escapeHtml(ent.area)}` : ''}${ent.iso ? ` • ISO ${escapeHtml(ent.iso)}` : ''}</span>
        </div>
        <h2 style="margin:6px 0;color:var(--heading-color);">${escapeHtml(ent.name)}</h2>
        <div class="mono" style="font-size:12px;color:var(--muted);margin-bottom:6px;">ID: ${escapeHtml(ent.id)}</div>
        <p>${escapeHtml(ent.description || '')}</p>
        <div class="row" style="margin:10px 0;">${extLinks.join('')}</div>
      </div>

      ${
        linkedCl
          ? `
        <div class="card" style="border-left:4px solid #10b981;">
          <h3 style="margin-top:0;">🌐 Submitted Conlang Page Bundle — ${escapeHtml(linkedCl.name)}</h3>
          <div style="font-size:13px;line-height:1.6;margin-bottom:10px;">
            ${renderInlineLinksHtml(linkedCl.languagePage?.body || '', linkedCl)}
          </div>
          <div class="grid-2" style="align-items:start;">
            <div>
              <strong>Applied Documents (${appliedDocs.length})</strong>
              ${
                appliedDocs.length
                  ? appliedDocs
                      .map(
                        (d) => `<div class="card" style="padding:8px;margin-top:6px;">
                          <strong>${escapeHtml(d.title || d.id)}</strong>
                          <div style="font-size:12px;margin-top:4px;">${renderInlineLinksHtml(d.body || '', linkedCl)}</div>
                        </div>`
                      )
                      .join('')
                  : '<div style="font-size:12px;color:var(--muted);margin-top:4px;">None applied.</div>'
              }
            </div>
            <div>
              <strong>Applied Spreadsheets (${appliedSheets.length}) & Sources (${refSources.length})</strong>
              <div style="margin-top:6px;">
                ${
                  appliedSheets.length
                    ? appliedSheets.map((s) => `<span class="pill" style="margin:2px;">📊 ${escapeHtml(s.title)}</span>`).join('')
                    : '<div style="font-size:12px;color:var(--muted);">No spreadsheets applied.</div>'
                }
              </div>
              <div style="margin-top:6px;">
                ${
                  refSources.length
                    ? refSources.map((sid) => `<button type="button" class="btn ghost ent-ref-link" data-refid="${escapeHtml(sid)}" style="padding:2px 7px;font-size:11px;margin:2px;">📎 @${escapeHtml(sid)}</button>`).join('')
                    : '<div style="font-size:12px;color:var(--muted);">No source references.</div>'
                }
              </div>
            </div>
          </div>
        </div>`
          : ''
      }

      ${
        isOnto && ax
          ? `
        <div class="card" style="border-left:4px solid #7c3aed;">
          <h3 style="margin-top:0;">⊢ Symbolic Logic Definitions & Axioms (DL / FOL)</h3>
          <div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:5px;font-size:12px;margin-bottom:8px;">
            ${ax.dl ? `<div><strong>Description Logic (DL):</strong> ${escapeHtml(ax.dl)}</div>` : ''}
            ${ax.fol ? `<div style="margin-top:4px;"><strong>First-Order Logic (FOL):</strong> ${escapeHtml(ax.fol)}</div>` : ''}
            ${ax.synthesized ? `<div style="font-size:10.5px;color:var(--muted);margin-top:4px;">(Derived from taxonomy hierarchy; add custom axioms below or inspect live OLS4 axioms.)</div>` : ''}
          </div>
          ${(ax.ttlAxioms || [])
            .map((f) => `<div class="mono" style="font-size:12px;padding:4px 8px;margin-bottom:4px;background:var(--table-bg);border-left:3px solid #0284c7;"><strong>.ttl Axiom:</strong> ${escapeHtml(f)}</div>`)
            .join('')}
          ${(ax.customAxioms || [])
            .map(
              (f, i) => `
              <div class="row" style="justify-content:space-between;padding:4px 8px;margin-bottom:4px;background:var(--table-bg);border-left:3px solid #7c3aed;">
                <span class="mono" style="font-size:12px;"><strong>User Axiom:</strong> ${escapeHtml(f)}</span>
                <button type="button" class="btn danger ent-del-ax" data-i="${i}" style="padding:1px 6px;font-size:10.5px;">×</button>
              </div>`
            )
            .join('')}
          <div id="ent-ols-axioms" style="margin:6px 0;font-size:12px;color:var(--muted);">Checking EBI OLS4 for published FOL / formal axioms...</div>
          <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--td-border);">
            ${logicApi.renderSymbolBarHtml('#ent-add-ax-inp')}
            <div class="row" style="gap:6px;">
              <input id="ent-add-ax-inp" class="mono" placeholder="Write a symbolic logic axiom for ${escapeHtml(ent.id)}..." style="flex:1;" />
              <button type="button" class="btn" id="ent-add-ax-btn">+ Save Axiom</button>
            </div>
          </div>
        </div>`
          : ''
      }

      <div class="grid-2">
        <div class="card">
          <h3>Taxonomic & Genealogical Links</h3>
          <p><strong>Parent / Superclass / Category:</strong><br/>
            ${parent ? `<button type="button" class="btn ghost nav-ent" data-eid="${escapeHtml(parent.id)}">${escapeHtml(parent.name)} →</button>` : 'Top-Level Root Node'}
          </p>
          <p><strong>Sub-Categories / Child Items (${children.length}):</strong></p>
          <div class="row">
            ${children.length ? children.map((c) => `<button type="button" class="btn ghost nav-ent" data-eid="${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>`).join('') : '<span>None</span>'}
          </div>
        </div>

        <div class="card">
          <h3>Live Reference Summary (Wikipedia & Ontology Lookup Service)</h3>
          <div id="ent-live-ref">Loading reference summary...</div>
        </div>
      </div>
    `;

    container.querySelector('#ent-back').onclick = () => render(container);
    container.querySelector('#ent-open-conlang')?.addEventListener('click', () => {
      if (window.StudioApp?.switchWorkspace) {
        window.StudioApp.switchWorkspace('conlang');
      }
    });
    container.querySelectorAll('.nav-ent, .ent-term-link').forEach((b) => {
      b.onclick = () => renderEntityPage(container, b.dataset.eid);
    });
    container.querySelectorAll('.ent-ref-link').forEach((b) => {
      b.onclick = () => {
        const sid = b.dataset.refid;
        if (findById(sid)) renderEntityPage(container, sid);
      };
    });

    if (isOnto && logicApi) {
      logicApi.bindSymbolBar(container);
      container.querySelector('#ent-add-ax-btn')?.addEventListener('click', () => {
        const val = container.querySelector('#ent-add-ax-inp')?.value?.trim();
        if (!val) return;
        logicApi.saveCustomAxiom(ent.id, val);
        renderEntityPage(container, entityId);
      });
      container.querySelectorAll('.ent-del-ax').forEach((btn) => {
        btn.onclick = () => {
          logicApi.removeCustomAxiom(ent.id, Number(btn.dataset.i));
          renderEntityPage(container, entityId);
        };
      });

      const olsAxBox = container.querySelector('#ent-ols-axioms');
      logicApi.fetchOlsSymbolicAxioms(ent.olsId).then((list) => {
        if (!olsAxBox) return;
        if (!list.length) {
          olsAxBox.innerHTML = '<span style="font-size:11.5px;color:var(--muted);">No additional FOL axioms returned from OLS4; built-in & user axioms shown above.</span>';
          return;
        }
        olsAxBox.innerHTML = list
          .map(
            (a) =>
              `<div class="mono" style="font-size:11.5px;padding:4px 8px;margin-top:4px;background:var(--table-bg);border-left:3px solid #10b981;"><strong>OLS4 (${escapeHtml(a.label)}):</strong> ${escapeHtml(a.formula)}</div>`
          )
          .join('');
      });
    }

    const liveBox = container.querySelector('#ent-live-ref');
    const [wikiData, olsData] = await Promise.all([
      fetchWikipediaSummary(ent.wikipedia),
      fetchOlsDefinition(ent.olsId)
    ]);

    const parts = [];
    if (olsData?.description?.length) {
      parts.push(`<p><strong>OLS Formal Definition:</strong> ${escapeHtml(olsData.description[0])}</p>`);
    }
    if (wikiData?.extract) {
      parts.push(`<p><strong>Wikipedia Summary:</strong> ${escapeHtml(wikiData.extract)}</p>`);
    }
    liveBox.innerHTML = parts.length ? parts.join('') : '<p style="color:var(--muted);">Offline or no external summary available; local catalog metadata is active.</p>';
  }

  return { render, renderEntityPage, focusEntity };
})();