// web/app/studio_project.js
// Research Projects Studio: Project Binder (sort Papers, Docs, Spreadsheets, Slides & Notebook
// by Linguistic Features, Social Norms/Semiotics, or Custom Keywords), Notebook, Bibliography,
// Documents, Spreadsheets, Presentations & Find Papers.
window.StudioProject = (() => {
  let activeProjectId = null;
  let activeTab = 'binder';
  let binderViewMode = 'grouped'; // 'grouped' (By Feature/Keyword Divider) | 'items' (All Items Tagger)
  let binderTypeFilter = 'ALL';
  let binderSearch = '';

  function ensureProjectShape(p) {
    if (!p || typeof p !== 'object') return p;
    if (!p.title) p.title = 'Untitled Research Project';
    if (!p.description) p.description = '';
    if (!Array.isArray(p.bibliography)) p.bibliography = [];
    if (!Array.isArray(p.documents)) p.documents = [];
    if (!Array.isArray(p.spreadsheets)) p.spreadsheets = [];
    if (!Array.isArray(p.presentations)) p.presentations = [];
    if (!Array.isArray(p.notebook)) {
      p.notebook = [
        {
          id: `nb-${Date.now()}`,
          title: 'Analysis Cell 1',
          lang: 'python',
          code: '# Python / R analysis or research notes\nprint("Research project ready")',
          output: ''
        }
      ];
    }
    if (!p.binder || typeof p.binder !== 'object') {
      p.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(p.binder.tags)) p.binder.tags = [];
    if (!p.binder.itemTags || typeof p.binder.itemTags !== 'object') p.binder.itemTags = {};
    return p;
  }

  function addPaperToProject(project, paperId, initialAnnotation = '') {
    ensureProjectShape(project);
    if (project.bibliography.some((e) => e.paperId === paperId)) return false;
    project.bibliography.unshift({
      paperId,
      annotation: initialAnnotation,
      addedAt: new Date().toISOString()
    });
    return true;
  }

  function collectProjectAssets(proj, store) {
    const assets = [];

    // 1. Papers (Bibliography)
    for (const entry of proj.bibliography || []) {
      const paper = (store.papers || []).find((x) => x.id === entry.paperId);
      assets.push({
        key: `paper:${entry.paperId}`,
        id: entry.paperId,
        type: 'Paper',
        icon: '📄',
        title: paper ? paper.title : '[Removed Library Paper]',
        subtitle: paper ? `${paper.authors || 'Unknown Authors'} • ${(paper.domains || []).join(', ')}` : '',
        tab: 'bibliography'
      });
    }

    // 2. Documents
    for (const doc of proj.documents || []) {
      assets.push({
        key: `doc:${doc.id}`,
        id: doc.id,
        type: 'Document',
        icon: '📝',
        title: doc.title || 'Untitled Document',
        subtitle: 'Word / LaTeX Manuscript',
        tab: 'documents'
      });
    }

    // 3. Spreadsheets
    for (const sh of proj.spreadsheets || []) {
      assets.push({
        key: `sheet:${sh.id}`,
        id: sh.id,
        type: 'Spreadsheet',
        icon: '📊',
        title: sh.title || 'Untitled Spreadsheet',
        subtitle: `${(sh.rows || []).length} rows`,
        tab: 'spreadsheets'
      });
    }

    // 4. Presentations / Slides
    for (const pres of proj.presentations || []) {
      assets.push({
        key: `slide:${pres.id}`,
        id: pres.id,
        type: 'Presentation',
        icon: '📽️',
        title: pres.title || 'Untitled Presentation',
        subtitle: `${(pres.slides || []).length || 1} slides`,
        tab: 'presentations'
      });
    }

    // 5. Notebook Cells
    for (const cell of proj.notebook || []) {
      assets.push({
        key: `nb:${cell.id}`,
        id: cell.id,
        type: 'Notebook',
        icon: '📓',
        title: cell.title || `${(cell.lang || 'python').toUpperCase()} Cell`,
        subtitle: `Language: ${(cell.lang || 'python').toUpperCase()}`,
        tab: 'notebook'
      });
    }

    return assets;
  }

  function render(container) {
    const store = StudioStore.get();
    if (!Array.isArray(store.projects)) store.projects = [];
    if (!store.projects.length) {
      store.projects.push(
        ensureProjectShape({
          id: `proj-${Date.now()}`,
          title: 'Primary Research Project',
          description: 'Interdisciplinary research workspace.'
        })
      );
      StudioStore.saveNow();
    }

    if (!activeProjectId || !store.projects.some((p) => p.id === activeProjectId)) {
      activeProjectId = store.projects[0].id;
    }
    const proj = ensureProjectShape(store.projects.find((p) => p.id === activeProjectId));

    const badge = document.getElementById('badge-projects');
    if (badge) badge.textContent = store.projects.length;

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;justify-content:space-between;">
        <div class="row">
          <select id="pr-sel" style="min-width:220px;font-weight:700;">
            ${store.projects.map((p) => `<option value="${p.id}" ${p.id === proj.id ? 'selected' : ''}>${p.title}</option>`).join('')}
          </select>
          <input id="pr-title" value="${(proj.title || '').replace(/"/g, '"')}" style="min-width:230px;font-weight:700;" />
          <button type="button" class="btn" id="pr-new">+ New Project</button>
          <button type="button" class="btn secondary" id="pr-save">Save Project</button>
        </div>
        ${store.projects.length > 1 ? `<button type="button" class="btn danger" id="pr-del">Delete Project</button>` : ''}
      </div>

      <div class="subtabs">
        ${[
          ['binder', `🗂️ Binder (${proj.binder.tags.length} Tags)`],
          ['notebook', `📓 Notebook (${proj.notebook.length})`],
          ['bibliography', `📚 Bibliography (${proj.bibliography.length})`],
          ['documents', `📝 Documents (${proj.documents.length})`],
          ['spreadsheets', `📊 Spreadsheets (${proj.spreadsheets.length})`],
          ['presentations', `📽️ Presentations (${proj.presentations.length})`],
          ['find', '🔍 Find Papers']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ptab="${k}">${lbl}</button>`)
          .join('')}
      </div>

      <div id="pr-body"></div>
    `;

    container.querySelector('#pr-sel').onchange = (e) => {
      activeProjectId = e.target.value;
      render(container);
    };
    container.querySelector('#pr-title').oninput = (e) => {
      proj.title = e.target.value;
      const opt = container.querySelector(`#pr-sel option[value="${proj.id}"]`);
      if (opt) opt.textContent = proj.title;
      StudioStore.commit();
    };
    container.querySelector('#pr-save').onclick = () => StudioStore.saveNow();
    container.querySelector('#pr-new').onclick = () => {
      const np = ensureProjectShape({
        id: `proj-${Date.now()}`,
        title: `Research Project ${store.projects.length + 1}`
      });
      store.projects.unshift(np);
      activeProjectId = np.id;
      StudioStore.saveNow();
      render(container);
    };
    const delBtn = container.querySelector('#pr-del');
    if (delBtn) {
      delBtn.onclick = () => {
        store.projects = store.projects.filter((p) => p.id !== proj.id);
        activeProjectId = store.projects[0].id;
        StudioStore.saveNow();
        render(container);
      };
    }

    container.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ptab;
        render(container);
      };
    });

    const body = container.querySelector('#pr-body');

    if (activeTab === 'binder') {
      renderBinderTab(body, container, proj, store);
    } else if (activeTab === 'notebook') {
      renderNotebookTab(body, proj);
    } else if (activeTab === 'bibliography') {
      renderBibliographyTab(body, container, proj, store);
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, proj);
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, proj);
    } else if (activeTab === 'presentations') {
      StudioOffice.renderPowerPointEditor(body, proj);
    } else if (activeTab === 'find') {
      StudioScholar.renderFindPapers(body, {
        targetProjectId: proj.id,
        onPaperAttached: () => {
          activeTab = 'bibliography';
          render(container);
        }
      });
    }
  }

  // ==================== PROJECT BINDER (SORT BY LINGUISTIC FEATURES, SEMIOTICS & CUSTOM KEYWORDS) ====================
  function renderBinderTab(body, outerContainer, proj, store) {
    const lingFeatures = (window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).filter((e) => e.kind === 'Linguistic Feature');
    const semFeatures = (window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).filter((e) => e.kind === 'Social Norm & Semiotics');
    const assets = collectProjectAssets(proj, store);

    const addBinderTag = (label, category) => {
      const clean = String(label || '').trim();
      if (!clean) return;
      if (!proj.binder.tags.some((t) => t.label.toLowerCase() === clean.toLowerCase())) {
        proj.binder.tags.push({
          id: `btag-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          label: clean,
          category // 'Linguistic Feature' | 'Semiotics & Norms' | 'Custom Keyword'
        });
        StudioStore.saveNow();
      }
      renderBinderTab(body, outerContainer, proj, store);
    };

    const assignTagToAsset = (assetKey, tagLabel) => {
      if (!tagLabel) return;
      if (!Array.isArray(proj.binder.itemTags[assetKey])) proj.binder.itemTags[assetKey] = [];
      if (!proj.binder.itemTags[assetKey].includes(tagLabel)) {
        proj.binder.itemTags[assetKey].push(tagLabel);
        StudioStore.saveNow();
        renderBinderTab(body, outerContainer, proj, store);
      }
    };

    const removeTagFromAsset = (assetKey, tagLabel) => {
      if (!Array.isArray(proj.binder.itemTags[assetKey])) return;
      proj.binder.itemTags[assetKey] = proj.binder.itemTags[assetKey].filter((t) => t !== tagLabel);
      StudioStore.saveNow();
      renderBinderTab(body, outerContainer, proj, store);
    };

    const openAsset = (asset) => {
      if (asset.type === 'Paper') {
        StudioPdfReader.openPaperModal(asset.id);
      } else {
        activeTab = asset.tab;
        render(outerContainer);
      }
    };

    const filteredAssets = assets.filter((a) => {
      if (binderTypeFilter !== 'ALL' && a.type !== binderTypeFilter) return false;
      if (binderSearch) {
        const tags = (proj.binder.itemTags[a.key] || []).join(' ');
        if (!`${a.title} ${a.subtitle} ${a.type} ${tags}`.toLowerCase().includes(binderSearch)) return false;
      }
      return true;
    });

    body.innerHTML = `
      <!-- Binder Divider / Keyword Creator -->
      <div class="card" style="border-left:4px solid #38bdf8;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🗂️ ${proj.title} — Research Binder</h3>
            <div style="font-size:12px;color:var(--muted);">Organize papers, documents, spreadsheets, slides, and notebook cells by Linguistic Features, Semiotics, or custom keywords.</div>
          </div>
          <div class="row">
            <button type="button" class="btn ${binderViewMode === 'grouped' ? '' : 'ghost'}" id="bd-view-grouped">📑 Grouped by Feature / Keyword</button>
            <button type="button" class="btn ${binderViewMode === 'items' ? '' : 'ghost'}" id="bd-view-items">📋 All Project Items (${assets.length})</button>
          </div>
        </div>

        <div class="grid-3" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Add Linguistic Feature Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <select id="bd-ling-sel" style="flex:1;min-width:0;">
                ${lingFeatures.map((f) => `<option value="${f.name.replace(/"/g, '"')}">${f.area}: ${f.name}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="bd-add-ling">+ Add</button>
            </div>
          </div>

          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Add Semiotics / Social Norm Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <select id="bd-sem-sel" style="flex:1;min-width:0;">
                ${semFeatures.map((s) => `<option value="${s.name.replace(/"/g, '"')}">${s.area}: ${s.name}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="bd-add-sem">+ Add</button>
            </div>
          </div>

          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Write Custom Keyword Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <input id="bd-custom-in" placeholder="e.g., EEG Design 2, Chapter 1..." style="flex:1;min-width:0;" />
              <button type="button" class="btn" id="bd-add-custom">+ Add</button>
            </div>
          </div>
        </div>

        <!-- Active Binder Tags Bar -->
        <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--td-border);">
          <strong style="font-size:12px;">Active Binder Dividers (${proj.binder.tags.length}):</strong>
          <div class="row" style="margin-top:4px;gap:5px;">
            ${
              proj.binder.tags.length
                ? proj.binder.tags
                    .map(
                      (t, idx) => `
                  <span class="pill" style="border-color:${
                    t.category === 'Linguistic Feature' ? '#38bdf8' : t.category === 'Semiotics & Norms' ? '#a855f7' : '#f59e0b'
                  };">
                    ${t.category === 'Linguistic Feature' ? '🧩' : t.category === 'Semiotics & Norms' ? '🎭' : '🏷️'} ${t.label}
                    <button type="button" class="bd-del-tag" data-i="${idx}" style="background:none;border:none;color:inherit;font-weight:700;cursor:pointer;margin-left:4px;">×</button>
                  </span>`
                    )
                    .join('')
                : '<span style="font-size:12px;color:var(--muted);">No dividers added yet. Add a Linguistic Feature, Semiotic concept, or custom keyword above.</span>'
            }
          </div>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="card" style="padding:10px 14px;">
        <div class="row">
          <select id="bd-type-filter">
            <option value="ALL" ${binderTypeFilter === 'ALL' ? 'selected' : ''}>All Asset Types (${assets.length})</option>
            <option value="Paper" ${binderTypeFilter === 'Paper' ? 'selected' : ''}>📄 Papers</option>
            <option value="Document" ${binderTypeFilter === 'Document' ? 'selected' : ''}>📝 Documents</option>
            <option value="Spreadsheet" ${binderTypeFilter === 'Spreadsheet' ? 'selected' : ''}>📊 Spreadsheets</option>
            <option value="Presentation" ${binderTypeFilter === 'Presentation' ? 'selected' : ''}>📽️ Presentations</option>
            <option value="Notebook" ${binderTypeFilter === 'Notebook' ? 'selected' : ''}>📓 Notebook Cells</option>
          </select>
          <input id="bd-search" value="${binderSearch.replace(/"/g, '"')}" placeholder="Filter binder items by title, type, or feature/keyword..." style="flex:1;" />
        </div>
      </div>

      <div id="bd-content-host"></div>
    `;

    body.querySelector('#bd-view-grouped').onclick = () => { binderViewMode = 'grouped'; renderBinderTab(body, outerContainer, proj, store); };
    body.querySelector('#bd-view-items').onclick = () => { binderViewMode = 'items'; renderBinderTab(body, outerContainer, proj, store); };
    body.querySelector('#bd-add-ling').onclick = () => addBinderTag(body.querySelector('#bd-ling-sel').value, 'Linguistic Feature');
    body.querySelector('#bd-add-sem').onclick = () => addBinderTag(body.querySelector('#bd-sem-sel').value, 'Semiotics & Norms');
    body.querySelector('#bd-add-custom').onclick = () => addBinderTag(body.querySelector('#bd-custom-in').value, 'Custom Keyword');
    body.querySelector('#bd-custom-in').onkeydown = (e) => {
      if (e.key === 'Enter') addBinderTag(e.target.value, 'Custom Keyword');
    };
    body.querySelectorAll('.bd-del-tag').forEach((btn) => {
      btn.onclick = () => {
        const removed = proj.binder.tags.splice(Number(btn.dataset.i), 1)[0];
        if (removed) {
          for (const k of Object.keys(proj.binder.itemTags)) {
            proj.binder.itemTags[k] = (proj.binder.itemTags[k] || []).filter((x) => x !== removed.label);
          }
        }
        StudioStore.saveNow();
        renderBinderTab(body, outerContainer, proj, store);
      };
    });

    body.querySelector('#bd-type-filter').onchange = (e) => {
      binderTypeFilter = e.target.value;
      renderBinderTab(body, outerContainer, proj, store);
    };
    body.querySelector('#bd-search').oninput = (e) => {
      binderSearch = e.target.value.toLowerCase();
      renderBinderTab(body, outerContainer, proj, store);
    };

    const host = body.querySelector('#bd-content-host');

    const renderAssetRow = (asset) => {
      const assigned = proj.binder.itemTags[asset.key] || [];
      const availableToAssign = proj.binder.tags.filter((t) => !assigned.includes(t.label));
      return `
        <div class="row" style="justify-content:space-between;padding:8px 10px;border-bottom:1px solid var(--td-border);">
          <div style="flex:1;min-width:220px;">
            <div>
              <span>${asset.icon}</span>
              <strong>${asset.title}</strong>
              <span class="pill">${asset.type}</span>
            </div>
            ${asset.subtitle ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${asset.subtitle}</div>` : ''}
            <div class="row" style="margin-top:4px;gap:4px;">
              ${assigned
                .map(
                  (lbl) =>
                    `<span class="pill" style="font-size:10.5px;">${lbl} <button type="button" class="bd-untag" data-akey="${asset.key}" data-lbl="${lbl.replace(/"/g, '"')}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;">×</button></span>`
                )
                .join('')}
            </div>
          </div>
          <div class="row" style="gap:6px;">
            ${
              availableToAssign.length
                ? `<select class="bd-assign-sel" data-akey="${asset.key}" style="font-size:11.5px;padding:4px 6px;max-width:190px;">
                    <option value="">+ Tag with Feature/Keyword...</option>
                    ${availableToAssign.map((t) => `<option value="${t.label.replace(/"/g, '"')}">${t.label}</option>`).join('')}
                  </select>`
                : ''
            }
            <button type="button" class="btn ghost bd-open-asset" data-akey="${asset.key}" style="padding:4px 9px;font-size:11.5px;">Open →</button>
          </div>
        </div>`;
    };

    if (binderViewMode === 'grouped') {
      const sections = [];

      for (const tag of proj.binder.tags) {
        const matching = filteredAssets.filter((a) => (proj.binder.itemTags[a.key] || []).includes(tag.label));
        sections.push(`
          <div class="card" style="border-left:4px solid ${
            tag.category === 'Linguistic Feature' ? '#38bdf8' : tag.category === 'Semiotics & Norms' ? '#a855f7' : '#f59e0b'
          };padding:12px;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div>
                <strong style="font-size:14px;">${tag.category === 'Linguistic Feature' ? '🧩' : tag.category === 'Semiotics & Norms' ? '🎭' : '🏷️'} ${tag.label}</strong>
                <span class="pill">${tag.category}</span>
              </div>
              <span class="pill">${matching.length} items</span>
            </div>
            ${
              matching.length
                ? matching.map(renderAssetRow).join('')
                : `<div style="font-size:12px;color:var(--muted);padding:6px 0;">No items tagged with "${tag.label}" yet. Switch to <strong>All Project Items</strong> or tag items below.</div>`
            }
          </div>
        `);
      }

      const untagged = filteredAssets.filter((a) => !(proj.binder.itemTags[a.key] || []).length);
      sections.push(`
        <div class="card" style="padding:12px;opacity:0.95;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong>📂 Unsorted / Untagged Project Items</strong>
            <span class="pill">${untagged.length} items</span>
          </div>
          ${untagged.length ? untagged.map(renderAssetRow).join('') : '<div style="font-size:12px;color:var(--muted);">All project items are sorted into binder dividers.</div>'}
        </div>
      `);

      host.innerHTML = sections.join('');
    } else {
      host.innerHTML = `
        <div class="card" style="padding:12px;">
          <h4 style="margin:0 0 8px 0;">All Project Assets (${filteredAssets.length})</h4>
          ${filteredAssets.length ? filteredAssets.map(renderAssetRow).join('') : '<p style="color:var(--muted);">No project items match this filter.</p>'}
        </div>
      `;
    }

    host.querySelectorAll('.bd-assign-sel').forEach((sel) => {
      sel.onchange = () => {
        if (sel.value) assignTagToAsset(sel.dataset.akey, sel.value);
      };
    });
    host.querySelectorAll('.bd-untag').forEach((btn) => {
      btn.onclick = () => removeTagFromAsset(btn.dataset.akey, btn.dataset.lbl);
    });
    host.querySelectorAll('.bd-open-asset').forEach((btn) => {
      btn.onclick = () => {
        const asset = assets.find((a) => a.key === btn.dataset.akey);
        if (asset) openAsset(asset);
      };
    });
  }

  // ==================== NOTEBOOK TAB (PYTHON / R / MARKDOWN CELLS) ====================
  function renderNotebookTab(body, proj) {
    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;">
          <h3 style="margin:0;">📓 Interactive Research Notebook (Python, R & Notes)</h3>
          <div class="row">
            <button type="button" class="btn" id="nb-add-py">+ Python Cell</button>
            <button type="button" class="btn secondary" id="nb-add-r">+ R Cell</button>
            <button type="button" class="btn ghost" id="nb-add-md">+ Notes Cell</button>
          </div>
        </div>
      </div>
      <div id="nb-cells">
        ${proj.notebook
          .map(
            (cell, idx) => `
          <div class="card" style="border-left:4px solid ${cell.lang === 'r' ? '#2563eb' : cell.lang === 'markdown' ? '#eab308' : '#16a34a'};">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div class="row" style="flex:1;">
                <span class="pill">${(cell.lang || 'python').toUpperCase()}</span>
                <input class="nb-title" data-i="${idx}" value="${(cell.title || '').replace(/"/g, '"')}" style="font-weight:700;flex:1;" />
              </div>
              <div class="row">
                ${cell.lang !== 'markdown' ? `<button type="button" class="btn nb-run" data-i="${idx}">▶ Run</button>` : ''}
                <button type="button" class="btn danger nb-del" data-i="${idx}">Delete</button>
              </div>
            </div>
            <textarea class="nb-code mono" data-i="${idx}" rows="5" style="width:100%;">${cell.code || ''}</textarea>
            ${cell.output ? `<pre class="mono" style="margin-top:8px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;overflow:auto;">${cell.output}</pre>` : ''}
          </div>`
          )
          .join('')}
      </div>
    `;

    const addCell = (lang) => {
      proj.notebook.push({
        id: `nb-${Date.now()}`,
        title: `${lang.toUpperCase()} Cell ${proj.notebook.length + 1}`,
        lang,
        code: '',
        output: ''
      });
      StudioStore.saveNow();
      renderNotebookTab(body, proj);
    };

    body.querySelector('#nb-add-py').onclick = () => addCell('python');
    body.querySelector('#nb-add-r').onclick = () => addCell('r');
    body.querySelector('#nb-add-md').onclick = () => addCell('markdown');

    body.querySelectorAll('.nb-title').forEach((el) => (el.oninput = () => { proj.notebook[Number(el.dataset.i)].title = el.value; StudioStore.commit(); }));
    body.querySelectorAll('.nb-code').forEach((el) => (el.oninput = () => { proj.notebook[Number(el.dataset.i)].code = el.value; StudioStore.commit(); }));
    body.querySelectorAll('.nb-del').forEach((b) => (b.onclick = () => { proj.notebook.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); renderNotebookTab(body, proj); }));
    body.querySelectorAll('.nb-run').forEach((b) => {
      b.onclick = async () => {
        const cell = proj.notebook[Number(b.dataset.i)];
        b.textContent = 'Running...';
        try {
          if (cell.lang === 'python' && window.CodeRunner?.runPython) {
            cell.output = await window.CodeRunner.runPython(cell.code);
          } else if (cell.lang === 'r' && window.CodeRunner?.runR) {
            cell.output = await window.CodeRunner.runR(cell.code);
          } else if (cell.lang === 'r' && window.typologyDesktop?.runR) {
            const res = await window.typologyDesktop.runR(cell.code);
            cell.output = res.stdout || res.stderr || JSON.stringify(res);
          } else {
            cell.output = 'Runtime bridge not available for this cell language.';
          }
        } catch (err) {
          cell.output = `Error: ${err.message}`;
        }
        StudioStore.saveNow();
        renderNotebookTab(body, proj);
      };
    });
  }

  // ==================== BIBLIOGRAPHY TAB ====================
  function renderBibliographyTab(body, outerContainer, proj, store) {
    const attachedIds = new Set(proj.bibliography.map((b) => b.paperId));
    const available = (store.papers || []).filter((p) => !attachedIds.has(p.id));

    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">📚 Project Bibliography (${proj.bibliography.length})</h3>
          <button type="button" class="btn ghost" id="bib-goto-find">+ Find New Papers</button>
        </div>
        <div class="row">
          <select id="bib-lib-sel" style="flex:1;">
            ${
              available.length
                ? available.map((p) => `<option value="${p.id}">${p.title} (${p.authors || 'Unknown'})</option>`).join('')
                : '<option value="">All Library papers are already in this bibliography</option>'
            }
          </select>
          <button type="button" class="btn" id="bib-add" ${available.length ? '' : 'disabled'}>+ Add from Library</button>
        </div>
      </div>

      ${
        proj.bibliography.length
          ? proj.bibliography
              .map((entry, idx) => {
                const p = (store.papers || []).find((x) => x.id === entry.paperId);
                return `
                <div class="card" style="border-left:4px solid #0284c7;">
                  <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                    <strong>${p ? p.title : '[Removed Library Paper]'}</strong>
                    <div class="row">
                      ${p ? `<button type="button" class="btn secondary bib-open" data-pid="${p.id}">Open Scanned PDF & Quotes</button>` : ''}
                      <button type="button" class="btn danger bib-rem" data-i="${idx}">Remove</button>
                    </div>
                  </div>
                  ${p ? `<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">${p.authors || 'Unknown Authors'} • ${(p.domains || []).join(', ')}</div>` : ''}
                  <textarea class="bib-ann" data-i="${idx}" rows="2" style="width:100%;" placeholder="Project-specific annotation...">${entry.annotation || ''}</textarea>
                </div>`;
              })
              .join('')
          : '<div class="card" style="color:var(--muted);">No papers in this project bibliography yet.</div>'
      }
    `;

    body.querySelector('#bib-goto-find').onclick = () => {
      activeTab = 'find';
      render(outerContainer);
    };
    body.querySelector('#bib-add').onclick = () => {
      const pid = body.querySelector('#bib-lib-sel').value;
      if (!pid) return;
      addPaperToProject(proj, pid);
      StudioStore.saveNow();
      render(outerContainer);
    };
    body.querySelectorAll('.bib-open').forEach((b) => (b.onclick = () => StudioPdfReader.openPaperModal(b.dataset.pid)));
    body.querySelectorAll('.bib-ann').forEach((ta) => (ta.oninput = () => { proj.bibliography[Number(ta.dataset.i)].annotation = ta.value; StudioStore.commit(); }));
    body.querySelectorAll('.bib-rem').forEach((b) => (b.onclick = () => { proj.bibliography.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); render(outerContainer); }));
  }

  return { render, addPaperToProject };
})();