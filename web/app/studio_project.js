// web/app/studio_project.js
// Research Project Studio Shell:
// - Manages scoped research projects in StudioStore
// - Wires mOWL corpus/walks/embeddings, Python notebook exports & LaTeX glosses
//   via MowlWorkspaceBridges.attachToProject (project:<id>)
// - Mounts AiAgentUI, notes, binder tags & StudioOffice document/sheet editors

window.StudioProject = (() => {
  let activeProjectId = null;
  let activeTab = 'overview';
  let activeSpreadsheetId = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function createDefaultProject(index = 1) {
    const id = `proj-${Date.now()}-${index}`;
    return {
      id,
      title: `Research Project ${index}`,
      summary: '',
      notes: '',
      binder: {
        tags: [{ id: 'btag-mowl', label: 'mOWL', category: 'Custom Keyword' }],
        itemTags: {}
      },
      notebook: [
        {
          id: `nb-${Date.now()}`,
          title: 'Typology & mOWL Notes',
          lang: 'python',
          code: '# Project notebook ready for mOWL walk / corpus exports\nprint("Typology Index Project")',
          output: ''
        }
      ],
      documents: [],
      spreadsheets: [],
      presentations: []
    };
  }

  function ensureProjectShape(proj) {
    if (!proj || typeof proj !== 'object') return proj;
    if (!Array.isArray(proj.notebook)) proj.notebook = [];
    if (!Array.isArray(proj.documents)) proj.documents = [];
    if (!Array.isArray(proj.spreadsheets)) proj.spreadsheets = [];
    if (!Array.isArray(proj.presentations)) proj.presentations = [];
    if (!proj.binder || typeof proj.binder !== 'object') {
      proj.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(proj.binder.tags)) proj.binder.tags = [];
    if (!proj.binder.itemTags || typeof proj.binder.itemTags !== 'object') {
      proj.binder.itemTags = {};
    }
    if (window.StudioOffice?.ensureWorkspaceBinder) {
      window.StudioOffice.ensureWorkspaceBinder(proj);
    }
    return proj;
  }

  function ensureStoreProjects() {
    const store = window.StudioStore?.get?.();
    if (!store) return [];
    if (!Array.isArray(store.projects)) store.projects = [];
    if (!store.projects.length) store.projects.push(createDefaultProject(1));
    return store.projects;
  }

  function getActiveProject() {
    const list = ensureStoreProjects();
    if (!list.length) return null;
    if (!activeProjectId || !list.some((p) => p.id === activeProjectId)) {
      activeProjectId = list[0].id;
    }
    return list.find((p) => p.id === activeProjectId) || list[0];
  }

  function getScopeKey(proj) {
    const target = proj || getActiveProject();
    const id = target?.id || 'default';
    return window.MowlCorpusStore?.makeScopeKey?.('project', id) || `project:${id}`;
  }

  function render(container) {
    if (!container) return;
    const list = ensureStoreProjects();
    const proj = getActiveProject();
    if (!proj) return;

    ensureProjectShape(proj);
    const scopeKey = getScopeKey(proj);
    const corpus = window.MowlCorpusStore?.getCorpus?.(scopeKey, {
      label: proj.title || scopeKey,
      workspaceType: 'project'
    });

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #10b981;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <select id="prj-sel" style="font-weight:700;">
              ${list.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === proj.id ? 'selected' : ''}>${escapeHtml(p.title || p.id)}</option>`).join('')}
            </select>
            <input id="prj-title" value="${escapeHtml(proj.title || '')}" placeholder="Project Title" style="min-width:200px;font-weight:700;" />
            <span class="pill mono">${escapeHtml(scopeKey)}</span>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn" id="prj-new">+ New Project</button>
            <button type="button" class="btn secondary" id="prj-save">Save</button>
          </div>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${activeTab === 'overview' ? 'active' : ''}" data-prjtab="overview">🧭 Overview & Notes</button>
        <button type="button" class="subtab-btn ${activeTab === 'mowl' ? 'active' : ''}" data-prjtab="mowl">🧠 mOWL Corpus (${(corpus?.sentences?.length || 0) + (corpus?.lexicalBindings?.length || 0)})</button>
        <button type="button" class="subtab-btn ${activeTab === 'notebook' ? 'active' : ''}" data-prjtab="notebook">📓 Notebook (${proj.notebook.length})</button>
        <button type="button" class="subtab-btn ${activeTab === 'ai' ? 'active' : ''}" data-prjtab="ai">🤖 AI Agent</button>
        <button type="button" class="subtab-btn ${activeTab === 'docs' ? 'active' : ''}" data-prjtab="docs">📄 Docs & Sheets</button>
      </div>

      <div id="prj-tab-body"></div>
    `;

    container.querySelector('#prj-sel').onchange = (e) => {
      activeProjectId = e.target.value;
      activeSpreadsheetId = null;
      render(container);
    };

    container.querySelector('#prj-title').oninput = (e) => {
      proj.title = e.target.value;
      window.StudioStore?.commit?.();
    };

    container.querySelector('#prj-new').onclick = () => {
      const nextProj = createDefaultProject(list.length + 1);
      list.unshift(nextProj);
      activeProjectId = nextProj.id;
      window.StudioStore?.saveNow?.();
      render(container);
    };

    container.querySelector('#prj-save').onclick = () => {
      window.StudioStore?.saveNow?.();
    };

    container.querySelectorAll('[data-prjtab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.prjtab;
        render(container);
      };
    });

    const body = container.querySelector('#prj-tab-body');

    if (activeTab === 'overview') {
      body.innerHTML = `
        <div class="card">
          <h3 style="margin-top:0;">Project Summary & Field Notes</h3>
          <input id="prj-sum" value="${escapeHtml(proj.summary || '')}" placeholder="Research question / typological hypothesis..." style="width:100%;margin-bottom:8px;" />
          <textarea id="prj-notes" rows="8" style="width:100%;" placeholder="Notes, glossing conventions, citations...">${escapeHtml(proj.notes || '')}</textarea>
        </div>
      `;
      body.querySelector('#prj-sum').oninput = (e) => { proj.summary = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#prj-notes').oninput = (e) => { proj.notes = e.target.value; window.StudioStore?.commit?.(); };
      return;
    }

    if (activeTab === 'mowl') {
      if (window.MowlWorkspaceBridges?.attachToProject) {
        window.MowlWorkspaceBridges.attachToProject(body, proj, {
          onProjectUpdated: () => render(container)
        });
      } else {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">MowlWorkspaceBridges is not loaded.</p></div>`;
      }
      return;
    }

    if (activeTab === 'notebook') {
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">📓 Project Notebook (${proj.notebook.length} Cells)</h3>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="prj-nb-mowl" style="padding:3px 9px;font-size:11px;">+ mOWL Python Cell</button>
              <button type="button" class="btn" id="prj-nb-add" style="padding:3px 9px;font-size:11px;">+ Cell</button>
            </div>
          </div>
          ${
            proj.notebook
              .map(
                (cell, idx) => `
                <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:3px solid #0284c7;">
                  <div class="row" style="justify-content:space-between;margin-bottom:5px;">
                    <input class="prj-nb-title" data-i="${idx}" value="${escapeHtml(cell.title || 'Cell')}" style="flex:1;font-weight:700;" />
                    <button type="button" class="btn danger prj-nb-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">×</button>
                  </div>
                  <textarea class="prj-nb-code mono" data-i="${idx}" rows="6" style="width:100%;">${escapeHtml(cell.code || '')}</textarea>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No notebook cells yet.</p>'
          }
        </div>
      `;
      body.querySelector('#prj-nb-add').onclick = () => {
        proj.notebook.unshift({ id: `nb-${Date.now()}`, title: `Cell ${proj.notebook.length + 1}`, lang: 'python', code: '', output: '' });
        window.StudioStore?.saveNow?.();
        render(container);
      };
      body.querySelector('#prj-nb-mowl').onclick = () => {
        window.MowlWorkspaceBridges?.sendParseToProjectNotebook?.(proj, scopeKey);
        render(container);
      };
      body.querySelectorAll('.prj-nb-title').forEach((inp) => {
        inp.oninput = () => { proj.notebook[Number(inp.dataset.i)].title = inp.value; window.StudioStore?.commit?.(); };
      });
      body.querySelectorAll('.prj-nb-code').forEach((ta) => {
        ta.oninput = () => { proj.notebook[Number(ta.dataset.i)].code = ta.value; window.StudioStore?.commit?.(); };
      });
      body.querySelectorAll('.prj-nb-del').forEach((btn) => {
        btn.onclick = () => { proj.notebook.splice(Number(btn.dataset.i), 1); window.StudioStore?.saveNow?.(); render(container); };
      });
      return;
    }

    if (activeTab === 'ai') {
      if (window.AiAgentUI?.render) {
        window.AiAgentUI.render(body, {
          scopeKey,
          ttlBody: window.StudioOnto?.exportTurtle?.() || '',
          onChanged: () => render(container)
        });
      } else {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">AiAgentUI is not loaded.</p></div>`;
      }
      return;
    }

    if (activeTab === 'docs') {
      body.innerHTML = `<div id="prj-docs-word"></div><div id="prj-docs-excel"></div>`;
      window.StudioOffice?.renderWordEditor?.(body.querySelector('#prj-docs-word'), proj, { workspaceLabel: proj.title });
      window.StudioOffice?.renderExcelEditor?.(body.querySelector('#prj-docs-excel'), proj, activeSpreadsheetId);
    }
  }

  return {
    render,
    getActiveProject,
    getScopeKey
  };
})();