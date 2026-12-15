// web/app/studio_store.js
window.StudioStore = (() => {
  const DEFAULT_SHORTCUTS = [
    { id: 'sc-palette', action: 'Open LaTeX Command Key', keys: 'Ctrl+Shift+L' },
    { id: 'sc-tree', action: 'Insert Syntax Tree (\\Tree)', keys: 'Alt+T' },
    { id: 'sc-rrg', action: 'Insert RRG Layered Clause Structure', keys: 'Alt+R' },
    { id: 'sc-avm', action: 'Insert HPSG Attribute-Value Matrix', keys: 'Alt+A' },
    { id: 'sc-gloss', action: 'Insert Interlinear Gloss (expex)', keys: 'Alt+G' },
    { id: 'sc-graph', action: 'Insert TikZ Graph / Network', keys: 'Alt+N' },
    { id: 'sc-bar', action: 'Insert pgfplots Bar Graph', keys: 'Alt+B' }
  ];

  const DEFAULT_SYMBOL_SETS = [
    { set: 'IPA', trigger: 'sh', symbol: 'ʃ', latex: '\\textipa{S}' },
    { set: 'IPA', trigger: 'zh', symbol: 'ʒ', latex: '\\textipa{Z}' },
    { set: 'IPA', trigger: 'ng', symbol: 'ŋ', latex: '\\textipa{N}' },
    { set: 'IPA', trigger: '?', symbol: 'ʔ', latex: '\\textipa{P}' },
    { set: 'IPA', trigger: 'schwa', symbol: 'ə', latex: '\\textipa{@}' },
    { set: 'Ontology', trigger: 'sub=', symbol: '⊑', latex: '\\sqsubseteq' },
    { set: 'Ontology', trigger: 'equiv=', symbol: '≡', latex: '\\equiv' }
  ];

  let state = {
    papers: [],        // { id, title, authors, year, field, theory, family, region, methodology, features[], pdfPath, highlights: [{ id, page, quote, note, color }] }
    projects: [],      // { id, title, notebookBlocks[], bibPaperIds[], documents[], spreadsheets[], presentations[] }
    conlangs: [],      // { id, name, family, parentId, sketch{}, lexicon[], writing{}, morphology{}, syntax{} }
    courses: [],       // { id, code, title, description, weekCount, weeks[] }
    ontologies: [],    // { id, name, baseOntologies[], ttlBody }
    customFonts: [],   // { name, glyphs: [{ codepoint, trigger, svgPath, previewDataUrl }] }
    shortcuts: DEFAULT_SHORTCUTS,
    symbolSets: DEFAULT_SYMBOL_SETS
  };

  let timer = null;
  const listeners = new Set();

  function notify() {
    document.getElementById('badge-library').textContent = state.papers.length;
    document.getElementById('badge-projects').textContent = state.projects.length;
    document.getElementById('badge-conlangs').textContent = state.conlangs.length;
    document.getElementById('badge-courses').textContent = state.courses.length;
    listeners.forEach((fn) => fn(state));
  }

 async function init() {
    if (window.typologyDesktop?.loadLibrary) {
      try {
        const loaded = await Promise.race([
          window.typologyDesktop.loadLibrary(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('IPC timeout')), 1500))
        ]);
        state = {
          ...state,
          ...loaded,
          shortcuts: loaded.shortcuts?.length ? loaded.shortcuts : DEFAULT_SHORTCUTS,
          symbolSets: loaded.symbolSets?.length ? loaded.symbolSets : DEFAULT_SYMBOL_SETS
        };
      } catch (e) {
        console.warn('Falling back to local cache:', e.message);
      }

      window.typologyDesktop.onPaperIngested?.((paper) => {
        if (!state.papers.some((p) => p.id === paper.id)) {
          state.papers.unshift({
            field: 'Syntax',
            theory: 'General / Descriptive',
            methodology: 'Corpus / Textual',
            features: [],
            highlights: [],
            ...paper
          });
          saveNow();
          notify();
        }
      });
    } else {
      const raw = localStorage.getItem('typology_studio_v3');
      if (raw) state = { ...state, ...JSON.parse(raw) };
    }
    notify();
    return state;
  }

  async function saveNow() {
    const el = document.getElementById('save-status');
    if (el) el.textContent = 'Disk Sync: Saving...';
    if (window.typologyDesktop?.saveLibrary) {
      await window.typologyDesktop.saveLibrary(state);
    } else {
      localStorage.setItem('typology_studio_v3', JSON.stringify(state));
    }
    if (el) el.textContent = `Disk Sync: Saved (${new Date().toLocaleTimeString()})`;
  }

  function commit() {
    clearTimeout(timer);
    timer = setTimeout(saveNow, 250);
    notify();
  }

  return { init, get: () => state, commit, saveNow, subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)) };
})();