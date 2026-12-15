// web/app/apics_wals.js
window.ApicsWalsModule = (() => {
  const UNPINNED_FAMILIES = new Set([
    'otomanguean',
    'bantu',
    'grassfields bantu'
  ]);

  let baseLanguages = [];

  function isExcludedFromPinned(familyName) {
    return UNPINNED_FAMILIES.has((familyName || '').trim().toLowerCase());
  }

  // Removes Otomanguean, Bantu, and Grassfields Bantu from any pinned top bar in the original UI
  function scrubPinnedFamiliesFromDom() {
    const pinnedContainers = document.querySelectorAll(
      '[class*="pinned"], [data-pinned], .pinned-families, .top-families'
    );
    pinnedContainers.forEach((container) => {
      container.querySelectorAll('button, a, span, div, li').forEach((el) => {
        const txt = (el.textContent || '').trim().toLowerCase();
        if (UNPINNED_FAMILIES.has(txt)) {
          el.remove();
        }
      });
    });
  }

  async function init() {
    try {
      const raw = await (await fetch('app/langs.json')).json();
      baseLanguages = Array.isArray(raw) ? raw : Object.values(raw);
    } catch {
      baseLanguages = [];
    }

    scrubPinnedFamiliesFromDom();
    const observer = new MutationObserver(() => scrubPinnedFamiliesFromDom());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function getAllLanguagesAndConlangs() {
    const store = window.TypologyStore.get();
    const conlangNodes = (store.conlangs || []).map((c) => ({
      id: c.id,
      name: c.name,
      isConlang: true,
      family: c.family || 'Constructed Languages',
      parentId: c.parentId || null,
      iso: c.code || 'art',
      wikipedia: c.wikipedia || '',
      sketch: c.subtabs?.sketch || c.sketch || {},
      features: c.features || {}
    }));
    return [...baseLanguages, ...conlangNodes];
  }

  function getLanguageFamilies() {
    const all = getAllLanguagesAndConlangs();
    const map = new Map();
    for (const lang of all) {
      const fam = (lang.family || 'Isolate / Unclassified').trim();
      if (!map.has(fam)) {
        map.set(fam, {
          name: fam,
          pinned: Boolean(lang.pinned) && !isExcludedFromPinned(fam),
          members: []
        });
      }
      map.get(fam).members.push(lang);
    }

    // Sort alphabetically; Otomanguean, Bantu, and Grassfields Bantu are never pinned at top
    return [...map.values()].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  function getFamilyTree(familyName) {
    const all = getAllLanguagesAndConlangs().filter(
      (l) => (l.family || '').toLowerCase() === (familyName || '').toLowerCase()
    );
    const byId = new Map(all.map((n) => [n.id || n.name, { ...n, children: [] }]));
    const roots = [];

    for (const node of byId.values()) {
      if (node.parentId && byId.has(node.parentId)) {
        byId.get(node.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  function renderTreeHtml(nodes) {
    if (!nodes.length) return '';
    return `<ul class="genealogy-tree">${nodes
      .map(
        (n) => `
      <li>
        <span class="tree-node ${n.isConlang ? 'is-conlang' : ''}" data-lang-id="${n.id || n.name}">
          ${n.name} ${n.isConlang ? '<em>(Conlang)</em>' : ''}
        </span>
        ${renderTreeHtml(n.children)}
      </li>`
      )
      .join('')}</ul>`;
  }

  function renderLanguagePage(container, langIdOrName) {
    const all = getAllLanguagesAndConlangs();
    const lang = all.find((l) => (l.id || l.name) === langIdOrName || l.name === langIdOrName);
    if (!lang) {
      container.innerHTML = `<div class="v2-card">Language <strong>${langIdOrName}</strong> not found.</div>`;
      return;
    }

    const wikiUrl =
      lang.wikipedia ||
      `https://en.wikipedia.org/wiki/${encodeURIComponent((lang.name || '').replace(/\s+/g, '_'))}_language`;
    const treeRoots = getFamilyTree(lang.family);

    container.innerHTML = `
      <div class="wals-page">
        <div class="wals-header">
          <span class="ols-badge">${lang.isConlang ? 'Conlang' : 'Natural Language'}</span>
          <span class="ols-source">Family: ${lang.family || 'Isolate / Unclassified'}</span>
          <h2>${lang.name}</h2>
          ${!lang.isConlang ? `<a href="${wikiUrl}" target="_blank" rel="noopener" class="v2-btn v2-btn-primary">Wikipedia Article ↗</a>` : ''}
        </div>

        <section class="v2-card">
          <h3>Typological Sketch</h3>
          <p>${lang.sketch?.overview || lang.description || 'No typological prose summary added yet.'}</p>
          <table class="ols-table">
            <tbody>
              <tr><th>Basic Word Order</th><td>${lang.sketch?.wordOrder || lang.wordOrder || '—'}</td></tr>
              <tr><th>Morphological Type</th><td>${lang.sketch?.morphology || lang.morphology || '—'}</td></tr>
              <tr><th>Alignment</th><td>${lang.sketch?.alignment || lang.alignment || '—'}</td></tr>
              <tr><th>Head / Dependent Marking</th><td>${lang.sketch?.marking || '—'}</td></tr>
            </tbody>
          </table>
        </section>

        <section class="v2-card">
          <h3>APiCS / WALS Feature Values</h3>
          <table class="ols-table">
            <thead><tr><th>Feature</th><th>Value</th></tr></thead>
            <tbody>
              ${Object.entries(lang.features || {})
                .map(
                  ([feat, val]) =>
                    `<tr><td><a href="#" data-inspect-feat="${feat}">${feat}</a></td><td>${val}</td></tr>`
                )
                .join('') || '<tr><td colspan="2">No coded feature values recorded yet.</td></tr>'}
            </tbody>
          </table>
        </section>

        <section class="v2-card">
          <h3>Genealogical Tree (${lang.family || 'Isolate'})</h3>
          ${renderTreeHtml(treeRoots)}
        </section>
      </div>
    `;
  }

  return { init, getAllLanguagesAndConlangs, getLanguageFamilies, getFamilyTree, renderLanguagePage };
})();