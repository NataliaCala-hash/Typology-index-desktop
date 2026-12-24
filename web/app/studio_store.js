// web/app/studio_store.js
// Central Persistent Store for Linguistic & Ontology OS:
// Manages conlangs, customTerms (Terms & Atlas catalog), items (submitted pages/artifacts),
// ontologies, library/papers, shortcuts, and debounced/immediate disk + localStorage sync.

window.StudioStore = (() => {
  const STORAGE_KEY = 'linguistic_ontology_os_store_v2_4';
  let saveTimer = null;

  function createDefaultState() {
    return {
      version: '2.4',
      updatedAt: new Date().toISOString(),
      conlangs: [],
      customTerms: [],
      items: [],
      ontologies: [],
      library: [],
      projects: [],
      shortcuts: [
        { id: 'sc-tree', label: 'Insert Forest Tree', keys: 'Alt+T' },
        { id: 'sc-rrg', label: 'Insert RRG Clause', keys: 'Alt+R' },
        { id: 'sc-avm', label: 'Insert HPSG AVM', keys: 'Alt+A' },
        { id: 'sc-gloss', label: 'Insert Interlinear Gloss', keys: 'Alt+G' },
        { id: 'sc-graph', label: 'Insert TikZ Graph', keys: 'Alt+N' },
        { id: 'sc-bar', label: 'Insert Bar Graph', keys: 'Alt+B' }
      ]
    };
  }

  function normalizeState(raw) {
    const base = createDefaultState();
    const st = raw && typeof raw === 'object' ? { ...base, ...raw } : base;

    if (!Array.isArray(st.conlangs)) st.conlangs = [];
    if (!Array.isArray(st.customTerms)) st.customTerms = [];
    if (!Array.isArray(st.items)) st.items = [];
    if (!Array.isArray(st.ontologies)) st.ontologies = [];
    if (!Array.isArray(st.library)) st.library = [];
    if (!Array.isArray(st.projects)) st.projects = [];
    if (!Array.isArray(st.shortcuts) || !st.shortcuts.length) st.shortcuts = base.shortcuts;

    // Ensure every conlang preserves its languagePage, phonologyLab, documents & spreadsheets
    for (const cl of st.conlangs) {
      if (!cl || typeof cl !== 'object') continue;
      if (!Array.isArray(cl.documents)) cl.documents = [];
      if (!Array.isArray(cl.spreadsheets)) cl.spreadsheets = [];
      if (!Array.isArray(cl.lexicon)) cl.lexicon = [];
      if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
      if (!cl.languagePage || typeof cl.languagePage !== 'object') {
        cl.languagePage = {
          title: `${cl.name || 'Conlang'} — Language Page`,
          summary: cl.morphosyntaxSummary || cl.phonologySummary || '',
          body: '',
          appliedDocIds: [],
          appliedSpreadsheetIds: [],
          referencedSourceIds: [],
          catalogItemId: '',
          submittedAt: ''
        };
      }
      if (!Array.isArray(cl.languagePage.appliedDocIds)) cl.languagePage.appliedDocIds = [];
      if (!Array.isArray(cl.languagePage.appliedSpreadsheetIds)) cl.languagePage.appliedSpreadsheetIds = [];
      if (!Array.isArray(cl.languagePage.referencedSourceIds)) cl.languagePage.referencedSourceIds = [];
    }

    return st;
  }

  let state = (() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeState(JSON.parse(saved));
    } catch {}
    return createDefaultState();
  })();

  function get() {
    return state;
  }

  function replace(nextState) {
    state = normalizeState(nextState);
    saveNow();
    return state;
  }

  function updateStatusBadge(tsLabel) {
    const el = document.getElementById('disk-sync-status');
    if (el) el.textContent = `Disk Sync: Saved (${tsLabel})`;
  }

  function saveNow() {
    state.updatedAt = new Date().toISOString();
    const serialized = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {}

    if (window.typologyDesktop?.saveState) {
      try {
        window.typologyDesktop.saveState(serialized);
      } catch {}
    }

    const nowStr = new Date().toLocaleTimeString();
    updateStatusBadge(nowStr);
    window.dispatchEvent(new CustomEvent('studiostore:saved', { detail: { updatedAt: state.updatedAt } }));
  }

  function commit(delayMs = 450) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveNow();
    }, delayMs);
  }

  function getSubmittedConlangPages() {
    const fromTerms = (state.customTerms || []).filter((t) => t && t.isConlangPage);
    const fromItems = (state.items || []).filter((it) => it && it.type === 'conlang-page');
    return {
      catalogEntries: fromTerms,
      items: fromItems
    };
  }

  function upsertItem(itemRecord) {
    if (!itemRecord || !itemRecord.id) return null;
    if (!Array.isArray(state.items)) state.items = [];
    const idx = state.items.findIndex((x) => x.id === itemRecord.id);
    const stamped = { ...itemRecord, updatedAt: new Date().toISOString() };
    if (idx >= 0) state.items[idx] = { ...state.items[idx], ...stamped };
    else state.items.unshift(stamped);
    saveNow();
    return stamped;
  }

  return {
    get,
    replace,
    saveNow,
    commit,
    getSubmittedConlangPages,
    upsertItem
  };
})();