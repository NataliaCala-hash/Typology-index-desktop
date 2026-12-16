// web/app/studio_app.js
// Main Application Shell, Workspace Router (Workspaces 1–10), Theme Switcher,
// Status Indicators, Extended LaTeX Key & Settings/Backup Modal.
window.StudioApp = (() => {
  let activeWorkspace = 'library';
  let activeMathCatTab = 'math'; // 'math' | 'category'

  const WORKSPACE_META = {
    library: {
      title: '📚 1. Library — Interdisciplinary Papers & Dual-Domain Annotations',
      desc: '📁 Interdisciplinary Library • Auto-Categorized across 7 Academic Domains',
      icons: '📂 📄 🏷️ 🖊️ 📑'
    },
    find: {
      title: '🔍 2. Find Papers — Google Scholar Search & 7-Domain PDF Import',
      desc: '🔎 Structured Scholar Queries • Automatic Single & Dual-Border Domain Tagging',
      icons: '🔍 🎓 📥 🏷️ 📚'
    },
    projects: {
      title: '🧪 3. Research Projects — Binder, Notebook, Bibliography & Office Suite',
      desc: '🗂️ Project Binder • Sort Papers, Docs, Sheets, Slides & Notebook Cells by Features or Keywords',
      icons: '🗂️ 🧪 📓 📊 📽️'
    },
    conlangs: {
      title: '🗣️ 4. Conlangs — Typology, Semiotics, Lexicon & Formal .OTF Font Creator',
      desc: '✍️ Conlang Studio • WALS/APiCS Features, Semiotics & OpenType (.otf) Font Compiler',
      icons: '🗣️ ✍️ ✒️ 🧩 📜'
    },
    courses: {
      title: '🎓 5. Courses — Syllabi, Lecture Notes & Reading Lists',
      desc: '🎓 Course Organizer • Track Semesters, Readings & Assignments',
      icons: '🎓 📖 🗓️ ✏️ 📋'
    },
    ontology: {
      title: '🧠 6. Ontology Reasoner — BFO 2020, CCO, DUL, DLP & Visual Graph Creator',
      desc: '🧠 Formal Ontology Studio • .TTL Loader, Hierarchy Inspector & Visual Ontology Modeler',
      icons: '🧠 🟠 🔹 🔗 📐'
    },
    terms: {
      title: '🌍 7. Terms & Atlas — Modular Typology, Semiotics & Ontology Knowledge Atlas',
      desc: '🌍 Cross-Linked Knowledge Atlas • Languages, Ontologies, Features & Social Norms/Semiotics',
      icons: '🌍 🌳 🎭 🧩 🟠'
    },
    worldbuilding: {
      title: '🗺️ 8. Worldbuilding — Cartography, Polities, History & Social Semiotics',
      desc: '🗺️ Worldbuilding Studio • Visual Map Creator, Timelines, Gazetteer & Socio-Semiotic Systems',
      icons: '🗺️ 👑 ⏳ 🏛️ 🎭'
    },
    mathcat: {
      title: '∑ 9. Math & Category Studio — Bidirectional Visual Models ↔ LaTeX',
      desc: '∑ Formal Math & Category Theory • Visual Function Plotter & Commutative Diagram (tikz-cd) Builder',
      icons: '∑ ∫ ∘ ⟹ 📐'
    },
    langstudy: {
      title: '📘 10. Language Study — Per-Language Typology, Semiotics, Grammar & Binder',
      desc: '📘 Language Page Workspace • Typology, Semiotics, Lexicon, AVM/Tree Sketch, Voice Practice & Binder',
      icons: '📘 🧩 🎭 🎙️ 🌲'
    }
  };

  function updateBadges() {
    const store = window.StudioStore?.get?.() || {};
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val ?? 0);
    };
    set('badge-library', (store.papers || []).length);
    set('badge-projects', (store.projects || []).length);
    set('badge-conlangs', (store.conlangs || []).length);
    set('badge-courses', (store.courses || []).length);
    set('badge-worlds', (store.worlds || []).length);
    set('badge-langstudy', (store.languagePages || []).length);
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'aero';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('typology_theme', t); } catch {}
    const sel = document.getElementById('theme-switcher');
    if (sel && sel.value !== t) sel.value = t;
  }

  function renderMathCategoryWorkspace(view) {
    const store = StudioStore.get();
    if (!store.mathModel && window.VisualMathStudio?.createDefaultModel) {
      store.mathModel = window.VisualMathStudio.createDefaultModel();
    }
    if (!store.categoryDiagram && window.VisualCategoryStudio?.createDefaultDiagram) {
      store.categoryDiagram = window.VisualCategoryStudio.createDefaultDiagram();
    }

    view.innerHTML = `
      <div class="subtabs">
        <button type="button" class="subtab-btn ${activeMathCatTab === 'math' ? 'active' : ''}" id="mc-tab-math">∑ Math Function Creator (Visual ↔ LaTeX)</button>
        <button type="button" class="subtab-btn ${activeMathCatTab === 'category' ? 'active' : ''}" id="mc-tab-cat">∘ Category Theory Model Creator (Diagram ↔ tikz-cd)</button>
      </div>
      <div id="mc-host"></div>
    `;

    const host = view.querySelector('#mc-host');

    const drawActive = () => {
      if (activeMathCatTab === 'math' && window.VisualMathStudio) {
        window.VisualMathStudio.render(host, store.mathModel, (updatedModel) => {
          store.mathModel = updatedModel;
          StudioStore.commit();
        });
      } else if (activeMathCatTab === 'category' && window.VisualCategoryStudio) {
        window.VisualCategoryStudio.render(host, store.categoryDiagram, (updatedDiag) => {
          store.categoryDiagram = updatedDiag;
          StudioStore.commit();
        });
      }
    };

    view.querySelector('#mc-tab-math').onclick = () => {
      activeMathCatTab = 'math';
      renderMathCategoryWorkspace(view);
    };
    view.querySelector('#mc-tab-cat').onclick = () => {
      activeMathCatTab = 'category';
      renderMathCategoryWorkspace(view);
    };

    drawActive();
  }

  function switchWorkspace(ws) {
    activeWorkspace = ws;
    document.querySelectorAll('.nav-btn[data-ws]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ws === ws);
    });

    const meta = WORKSPACE_META[ws] || WORKSPACE_META.library;
    const titleEl = document.getElementById('topbar-title');
    const descEl = document.getElementById('ws-clipart-desc');
    const iconsEl = document.getElementById('ws-clipart-icons');
    if (titleEl) titleEl.textContent = meta.title;
    if (descEl) descEl.textContent = meta.desc;
    if (iconsEl) iconsEl.textContent = meta.icons;

    const view = document.getElementById('workspace-view');
    if (!view) return;
    view.innerHTML = '';

    updateBadges();

    if (ws === 'library') {
      window.StudioScholar?.renderLibrary?.(view);
    } else if (ws === 'find') {
      window.StudioScholar?.renderFindPapers?.(view);
    } else if (ws === 'projects') {
      window.StudioProject?.render?.(view);
    } else if (ws === 'conlangs') {
      window.StudioConlang?.render?.(view);
    } else if (ws === 'courses') {
      window.StudioCourses?.render?.(view);
    } else if (ws === 'ontology') {
      window.StudioOnto?.render?.(view);
    } else if (ws === 'terms') {
      window.StudioTerms?.render?.(view);
    } else if (ws === 'worldbuilding') {
      window.StudioWorldbuilding?.render?.(view);
    } else if (ws === 'mathcat') {
      renderMathCategoryWorkspace(view);
    } else if (ws === 'langstudy') {
      window.StudioLanguageWorkspace?.render?.(view);
    }
  }

  function openSettingsModal() {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:680px;height:auto;max-height:82vh;">
        <div id="topbar">
          <strong>⚙ Settings, Shortcuts & Workspace Backup</strong>
          <button type="button" class="btn danger" id="st-close">Close</button>
        </div>
        <div style="padding:16px;overflow:auto;">
          <div class="card">
            <h3 style="margin-top:0;">Keyboard Shortcuts</h3>
            <table>
              <tbody>
                <tr><td><code>Ctrl + Shift + L</code></td><td>Open Extended LaTeX / IPA / Logic Symbol Key</td></tr>
                <tr><td><code>Ctrl + S</code></td><td>Force immediate Disk Sync of all workspaces</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card">
            <h3 style="margin-top:0;">Workspace Data Backup</h3>
            <div class="row">
              <button type="button" class="btn" id="st-save-now">💾 Force Save to Disk Now</button>
              <button type="button" class="btn secondary" id="st-export-json">📤 Export Full Backup (.json)</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#st-close').onclick = () => modal.remove();
    modal.querySelector('#st-save-now').onclick = async () => {
      await StudioStore.saveNow();
      modal.remove();
    };
    modal.querySelector('#st-export-json').onclick = () => {
      const json = JSON.stringify(StudioStore.get(), null, 2);
      if (window.typologyDesktop?.exportFile) {
        window.typologyDesktop.exportFile({
          defaultName: `typology_studio_backup_${new Date().toISOString().slice(0, 10)}.json`,
          content: json,
          isBase64: false
        });
      } else {
        const blob = new Blob([json], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'typology_studio_backup.json';
        a.click();
      }
    };
  }

  async function init() {
    let savedTheme = 'aero';
    try { savedTheme = localStorage.getItem('typology_theme') || 'aero'; } catch {}
    applyTheme(savedTheme);

    const themeSel = document.getElementById('theme-switcher');
    if (themeSel) themeSel.onchange = (e) => applyTheme(e.target.value);

    if (window.StudioStore?.init) {
      await window.StudioStore.init();
    } else if (window.StudioStore?.load) {
      await window.StudioStore.load();
    }

    const rEl = document.getElementById('r-status');
    if (rEl) {
      if (window.typologyDesktop?.checkR) {
        try {
          const info = await window.typologyDesktop.checkR();
          rEl.textContent = info?.available ? '📊 R / RStudio: Ready' : '📊 R / RStudio: Not Detected';
        } catch {
          rEl.textContent = '📊 R / RStudio: Offline';
        }
      } else {
        rEl.textContent = '📊 R / RStudio: Browser Mode';
      }
    }

    document.querySelectorAll('.nav-btn[data-ws]').forEach((btn) => {
      btn.onclick = () => switchWorkspace(btn.dataset.ws);
    });

    const latexBtn = document.getElementById('btn-latex-key');
    if (latexBtn) {
      latexBtn.onclick = () => {
        if (window.StudioLatex?.openExtendedKeyModal) window.StudioLatex.openExtendedKeyModal();
        else if (window.StudioLatex?.openModal) window.StudioLatex.openModal();
      };
    }

    const settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) settingsBtn.onclick = openSettingsModal;

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (window.StudioLatex?.openExtendedKeyModal) window.StudioLatex.openExtendedKeyModal();
        else if (window.StudioLatex?.openModal) window.StudioLatex.openModal();
      } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        window.StudioStore?.saveNow?.();
      }
    });

    updateBadges();
    switchWorkspace('library');
  }

  document.addEventListener('DOMContentLoaded', init);

  return { switchWorkspace, updateBadges, applyTheme };
})();