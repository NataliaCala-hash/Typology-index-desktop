// web/app/studio_terms.js
window.StudioTerms = (() => {
  let wikiCache = new Map();
  let olsCache = new Map();
  let viewMode = 'tree'; // 'tree' (Collapsed Hierarchical Tree) | 'flat' (Searchable Cards)
  let expandedAtlasNodes = new Set([
    'bfo:BFO_0000001',
    'cco:InformationContentEntity',
    'dul:Entity',
    'dlp:particular',
    'rdfs:Resource'
  ]);

  function focusEntity(entityId) {
    window.StudioLanguageWorkspace?.syncAllPagesToCatalog?.();
    if (window.StudioApp?.switchWorkspace) {
      window.StudioApp.switchWorkspace('terms');
    }
    setTimeout(() => {
      const targetEl = document.querySelector(`[data-eid="${entityId}"], [data-entity-id="${entityId}"]`);
      if (targetEl) targetEl.click();
    }, 60);
  }
  
  function allEntities() {
    const customOnt = window.StudioOnto?.getCustomHierarchyEntities?.() || [];
    const userEntities = StudioStore.get().customTerms || [];
    return [...KnowledgeCatalog.BUILTIN_ENTITIES, ...customOnt, ...userEntities];
  }

  function findById(id) {
    return allEntities().find((e) => e.id === id);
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
      if (!q) return true;
      const hay = `${node.name} ${node.id} ${node.iso || ''} ${node.glottocode || ''} ${node.walsCode || ''} ${node.ontology || ''} ${node.area || ''} ${node.description || ''}`.toLowerCase();
      if (hay.includes(q)) return true;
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
      const descCount = hasKids ? countDescendants(node.id) : 0;

      return `
        <div style="margin-left:${depth * 18}px;">
          <div class="row" style="padding:4px 8px;border-bottom:1px solid rgba(148,163,184,0.18);justify-content:space-between;">
            <div class="row" style="gap:6px;">
              ${
                hasKids
                  ? `<button type="button" class="btn ghost atlas-toggle" data-nid="${node.id}" style="padding:0 6px;font-size:11px;min-width:22px;">${
                      isOpen ? '▾' : '▸'
                    }</button>`
                  : `<span style="display:inline-block;width:22px;text-align:center;color:var(--muted);">•</span>`
              }
              ${isFam ? '<span>🌳</span>' : isLang ? '<span>🗣️</span>' : isSem ? '<span>🎭</span>' : ''}
              <strong>${node.name}</strong>
              <span class="pill">${node.kind}</span>
              ${hasKids ? `<span class="pill" style="opacity:0.85;">${descCount} nested</span>` : ''}
              ${node.iso ? `<span class="pill">ISO: ${node.iso}</span>` : ''}
              ${node.glottocode ? `<span class="pill">${node.glottocode}</span>` : ''}
              ${node.ontology ? `<span class="pill">${node.ontology}</span>` : ''}
              ${node.area ? `<span class="pill">${node.area}</span>` : ''}
            </div>
            <button type="button" class="btn ghost open-ent" data-eid="${node.id}" style="padding:3px 9px;font-size:11.5px;">Open Page →</button>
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

    container.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">Cross-Linked Typology, Semiotics & Ontology Knowledge Atlas (${ents.length} Entries)</h3>
          <div class="row">
            <button type="button" class="btn ${viewMode === 'tree' ? '' : 'ghost'}" id="tm-view-tree">🗂️ Hierarchical Tree View</button>
            <button type="button" class="btn ${viewMode === 'flat' ? '' : 'ghost'}" id="tm-view-flat">🃏 Flat Card View</button>
            <button type="button" class="btn ghost" id="tm-expand-all">Expand All</button>
            <button type="button" class="btn ghost" id="tm-collapse-all">Collapse All</button>
            <button type="button" class="btn secondary" id="tm-add-custom">+ Add Custom Term</button>
          </div>
        </div>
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
          </select>
          <input id="tm-search" placeholder="Search language, family, semiotics, social norms, BFO, CCO, DUL, DLP..." style="flex:1;" />
        </div>
      </div>
      <div id="tm-results"></div>
    `;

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
        const flatFiltered = filtered
          .filter((e) => !q || `${e.name} ${e.id} ${e.description} ${e.iso || ''} ${e.glottocode || ''} ${e.walsId || ''} ${e.ontology || ''} ${e.area || ''}`.toLowerCase().includes(q))
          .slice(0, 150);

        host.innerHTML = flatFiltered
          .map(
            (e) => `
          <div class="card" style="padding:12px;">
            <div class="row" style="justify-content:space-between;">
              <div>
                <strong>${e.name}</strong>
                <span class="pill">${e.kind}</span>
                ${e.iso ? `<span class="pill">ISO: ${e.iso}</span>` : ''}
                ${e.glottocode ? `<span class="pill">${e.glottocode}</span>` : ''}
                ${e.ontology ? `<span class="pill">${e.ontology}</span>` : ''}
                ${e.area ? `<span class="pill">${e.area}</span>` : ''}
              </div>
              <button type="button" class="btn ghost open-ent" data-eid="${e.id}">Open Linked Page →</button>
            </div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${e.description || ''}</div>
          </div>`
          )
          .join('');
      }

      host.querySelectorAll('.open-ent').forEach((b) => {
        b.onclick = () => renderEntityPage(container, b.dataset.eid);
      });
    }

    container.querySelector('#tm-view-tree').onclick = () => { viewMode = 'tree'; render(container); };
    container.querySelector('#tm-view-flat').onclick = () => { viewMode = 'flat'; render(container); };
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

    const parent = ent.parentId ? findById(ent.parentId) : null;
    const children = allEntities().filter((e) => e.parentId === ent.id);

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
          <button type="button" class="btn secondary" id="ent-back">← Back to Terms & Atlas</button>
          <span class="pill">${ent.kind}${ent.ontology ? ` • ${ent.ontology}` : ''}${ent.area ? ` • ${ent.area}` : ''}${ent.iso ? ` • ISO ${ent.iso}` : ''}</span>
        </div>
        <h2 style="margin:6px 0;color:var(--heading-color);">${ent.name}</h2>
        <p>${ent.description || ''}</p>
        <div class="row" style="margin:10px 0;">${extLinks.join('')}</div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Taxonomic & Genealogical Links</h3>
          <p><strong>Parent / Superclass / Category:</strong><br/>
            ${parent ? `<button type="button" class="btn ghost nav-ent" data-eid="${parent.id}">${parent.name} →</button>` : 'Top-Level Root Node'}
          </p>
          <p><strong>Sub-Categories / Child Items (${children.length}):</strong></p>
          <div class="row">
            ${children.length ? children.map((c) => `<button type="button" class="btn ghost nav-ent" data-eid="${c.id}">${c.name}</button>`).join('') : '<span>None</span>'}
          </div>
        </div>

        <div class="card">
          <h3>Live Reference Summary (Wikipedia & Ontology Lookup Service)</h3>
          <div id="ent-live-ref">Loading reference summary...</div>
        </div>
      </div>
    `;

    container.querySelector('#ent-back').onclick = () => render(container);
    container.querySelectorAll('.nav-ent').forEach((b) => {
      b.onclick = () => renderEntityPage(container, b.dataset.eid);
    });

    const liveBox = container.querySelector('#ent-live-ref');
    const [wikiData, olsData] = await Promise.all([
      fetchWikipediaSummary(ent.wikipedia),
      fetchOlsDefinition(ent.olsId)
    ]);

    const parts = [];
    if (olsData?.description?.length) {
      parts.push(`<p><strong>OLS Formal Definition:</strong> ${olsData.description[0]}</p>`);
    }
    if (wikiData?.extract) {
      parts.push(`<p><strong>Wikipedia Summary:</strong> ${wikiData.extract}</p>`);
    }
    liveBox.innerHTML = parts.length ? parts.join('') : '<p style="color:var(--muted);">Offline or no external summary available; local catalog metadata is active.</p>';
  }

  return { render, renderEntityPage };
})();