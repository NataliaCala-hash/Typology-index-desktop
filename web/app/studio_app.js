// web/app/studio_app.js
window.StudioApp = (() => {
  const WORKSPACES = {
    library: (el) => StudioScholar.renderLibrary(el),
    find: (el) => StudioScholar.renderFindPapers(el),
    projects: (el) => StudioProject.render(el),
    conlangs: (el) => StudioConlang.render(el),
    courses: (el) => StudioCourses.render(el),
    ontology: (el) => StudioOnto.render(el),
    terms: (el) => StudioTerms.render(el),
    worldbuilding: (el) => StudioWorldbuilding.render(el)
  };

  const TITLES = {
    library: '📚 1. Library — Interdisciplinary Papers & Dual-Domain Annotations',
    find: '🔍 2. Find Papers — Google Scholar & Auto-Categorized PDF Import',
    projects: '🧪 3. Research Projects — Notebook, Bibliography, Docs, Sheets & Slides',
    conlangs: '🗣️ 4. Conlangs — Sketch, Features, Lexicon, Docs, Sheets & Glyph Scanner',
    courses: '🎓 5. Courses — Syllabus, Credits, Prerequisites, Papers, Videos & Slides',
    ontology: '🧠 6. Ontology Reasoner — BFO, CCO, DUL, DLP, .ttl & Bidirectional SPARQL',
    terms: '🌍 7. Terms & Atlas — Cross-Ontology & Typology Knowledge Base',
    worldbuilding: '🗺️ 8. Worldbuilding — Cartography Map Creator, Polities, Timeline & Lore'
  };

  const BANNERS = {
    library: {
      desc: '📁 Interdisciplinary Library • Auto-Categorized across Philosophy, Neuroscience/Psychology, Linguistics & Sociology/History/Anthropology',
      icons: '📂 📄 🏷️ 🖊️ 📑'
    },
    find: {
      desc: '🌐 Google Scholar Search & One-Click PDF Ingestion • Automatic Single or Dual-Domain Tagging',
      icons: '🔎 🎓 📥 🏛️ 📖'
    },
    projects: {
      desc: '🔬 Multi-Language Research Studio • Python, R, LaTeX, Word/Excel/PowerPoint & Project-Specific Bibliographies',
      icons: '🧪 📊 📈 📐 🗂️'
    },
    conlangs: {
      desc: '🧬 Constructed Language Studio • Typological Coding, Paradigm Sheets & Custom Scripts',
      icons: '🗣️ ✍️ 🔤 🧩 📜'
    },
    courses: {
      desc: '🏫 Academic Curriculum Planner • Syllabi, Credits, Prerequisites, Course Papers, Lecture Videos & Slides',
      icons: '🎓 📅 📋 🎬 📽️'
    },
    ontology: {
      desc: '🕸️ Semantic Web & Formal Ontology • Protégé Hierarchy, Turtle Editor, OWL/RDFS Reasoner & Separate .rq SPARQL Queries',
      icons: '🧠 🔗 ⚙️ 📐 💡'
    },
    terms: {
      desc: '🗺️ Global Reference Atlas • WALS, APiCS, Glottolog, BFO 2020, CCO, DUL, DLP, SKOS & RDFS',
      icons: '🌍 🧭 📚 🏛️ 🔎'
    },
    worldbuilding: {
      desc: '🗺️ Worldbuilding & Cartography OS • Interactive Map Creator (Borders, Cities, Towns & Divisional Lines), Polities, Chronology & Lore',
      icons: '🗺️ 🏰 🧭 ⏳ 📜'
    }
  };

  let currentWs = 'library';

  function applyTheme(themeName) {
    const validTheme = themeName === 'dark' ? 'dark' : 'aero';
    document.documentElement.setAttribute('data-theme', validTheme);
    try {
      localStorage.setItem('typology_ui_theme', validTheme);
    } catch {}
    const sel = document.getElementById('theme-switcher');
    if (sel && sel.value !== validTheme) sel.value = validTheme;
  }

  function refreshBadges() {
    const s = StudioStore.get();
    document.getElementById('badge-library').textContent = (s.papers || []).length;
    document.getElementById('badge-projects').textContent = (s.projects || []).length;
    document.getElementById('badge-conlangs').textContent = (s.conlangs || []).length;
    document.getElementById('badge-courses').textContent = (s.courses || []).length;
    const wBadge = document.getElementById('badge-worlds');
    if (wBadge) wBadge.textContent = (s.worlds || []).length;
  }

  function switchWorkspace(ws) {
    currentWs = ws;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.ws === ws));
    document.getElementById('topbar-title').textContent = TITLES[ws] || ws;

    const banner = BANNERS[ws];
    if (banner) {
      document.getElementById('ws-clipart-desc').textContent = banner.desc;
      document.getElementById('ws-clipart-icons').textContent = banner.icons;
    }

    const view = document.getElementById('workspace-view');
    view.innerHTML = '';
    try {
      WORKSPACES[ws](view);
    } catch (err) {
      console.error(`Workspace render error (${ws}):`, err);
      view.innerHTML = `<div class="card"><h3>Workspace Load Error (${ws})</h3><pre class="mono">${err.stack || err.message}</pre></div>`;
    }
    refreshBadges();
  }

  async function boot() {
    let savedTheme = 'aero';
    try {
      savedTheme = localStorage.getItem('typology_ui_theme') || 'aero';
    } catch {}
    applyTheme(savedTheme);

    const themeSel = document.getElementById('theme-switcher');
    if (themeSel) {
      themeSel.onchange = (e) => applyTheme(e.target.value);
    }

    await StudioStore.init();

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.onclick = () => switchWorkspace(btn.dataset.ws);
    });

    document.getElementById('btn-latex-key').onclick = () => StudioLatex.openExtendedKeyModal();
    document.getElementById('btn-settings').onclick = () => openSettingsModal();

    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        StudioLatex.openExtendedKeyModal();
      }
    });

    if (window.typologyDesktop?.onPaperIngested) {
      window.typologyDesktop.onPaperIngested((record) => {
        const s = StudioStore.get();
        if (!s.papers.some((p) => p.id === record.id)) {
          if (window.StudioScholar?.ensurePaperDomains) {
            window.StudioScholar.ensurePaperDomains(record, true);
          }
          s.papers.unshift(record);
          StudioStore.saveNow();
        }
        refreshBadges();
        if (currentWs === 'library') switchWorkspace('library');
      });
    }

    const rStatusEl = document.getElementById('r-status');
    if (window.typologyDesktop?.detectR) {
      const rInfo = await window.typologyDesktop.detectR();
      rStatusEl.textContent = rInfo.hasR
        ? `📊 R: Ready${rInfo.hasRStudio ? ' (+ RStudio)' : ''}`
        : '📊 R / RStudio: Not detected';
    } else {
      rStatusEl.textContent = '📊 R / RStudio: Desktop bridge inactive';
    }

    switchWorkspace('library');
  }

  function openSettingsModal() {
    const store = StudioStore.get();
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:760px;height:78vh;">
        <div id="topbar">
          <strong>Settings, Shortcuts & Data Persistence</strong>
          <button class="btn danger" id="st-close">Close</button>
        </div>
        <div style="padding:18px;overflow:auto;">
          <div class="card">
            <h3 style="margin-top:0;">Custom Keyboard Shortcuts</h3>
            <p style="font-size:12.5px;color:var(--muted);">Press <code>Ctrl+Shift+L</code> anywhere to open the Extended LaTeX / Unicode / Diacritic Key.</p>
            <div class="grid-3">
              <input id="sc-combo" placeholder="Shortcut (e.g., Alt+G)" />
              <input id="sc-insert" placeholder="Text/LaTeX to insert (e.g., \\textsc{})" />
              <button class="btn" id="sc-add">Add Shortcut</button>
            </div>
            <div id="sc-list" style="margin-top:10px;"></div>
          </div>
          <div class="card">
            <h3 style="margin-top:0;">Manual Disk Backup</h3>
            <button class="btn" id="st-force-save">Force Save Full Workspace State to Disk Now</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#st-close').onclick = () => modal.remove();
    modal.querySelector('#st-force-save').onclick = () => StudioStore.saveNow();

    function drawSc() {
      modal.querySelector('#sc-list').innerHTML = store.shortcuts
        .map((s, idx) => `<div class="row" style="margin-bottom:4px;"><span class="pill">${s.combo}</span> <code>${s.insert}</code> <button class="btn danger sc-del" data-i="${idx}">Delete</button></div>`)
        .join('');
      modal.querySelectorAll('.sc-del').forEach((b) => (b.onclick = () => { store.shortcuts.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); drawSc(); }));
    }

    modal.querySelector('#sc-add').onclick = () => {
      const combo = modal.querySelector('#sc-combo').value.trim();
      const insert = modal.querySelector('#sc-insert').value;
      if (!combo || !insert) return;
      store.shortcuts.push({ combo, insert });
      StudioStore.saveNow();
      drawSc();
    };
    drawSc();
  }

  window.addEventListener('DOMContentLoaded', boot);
  return { switchWorkspace, refreshBadges, applyTheme };
})();