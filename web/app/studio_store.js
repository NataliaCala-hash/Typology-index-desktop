// web/app/studio_store.js
// Central Persistent Store for Linguistic & Ontology OS:
// Manages conlangs, languagePages, customTerms (Terms & Atlas catalog),
// items (submitted pages/artifacts), ontologies, papers/library, projects,
// courses, worlds, shortcuts, syntaxDocuments (on conlangs, languagePages &
// research projects), aiAgentRegistry.bindings.syntaxGuardrails, and
// debounced/immediate disk + localStorage sync.

window.StudioStore = (() => {
  const STORAGE_KEY = 'linguistic_ontology_os_store_v2_6';
  let saveTimer = null;

  const DEFAULT_SYNTAX_GUARDRAILS = {
    enabled: true,
    enforceGrammar: true,
    enforcePhonotactics: true,
    enforceInfoStructure: true,
    strictRepair: true
  };

  function createDefaultState() {
    return {
      version: '2.6',
      updatedAt: new Date().toISOString(),
      conlangs: [],
      languagePages: [],
      customTerms: [],
      items: [],
      ontologies: [],
      papers: [],
      library: [],
      projects: [],
      courses: [],
      programs: [],
      worlds: [],
      aiAgentRegistry: {
        activeModelId: null,
        models: [],
        bindings: {
          syntaxGuardrails: { ...DEFAULT_SYNTAX_GUARDRAILS }
        }
      },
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

  function normalizeBinder(record) {
    if (!record || typeof record !== 'object') return;
    if (!record.binder || typeof record.binder !== 'object') {
      record.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(record.binder.tags)) record.binder.tags = [];
    if (!record.binder.itemTags || typeof record.binder.itemTags !== 'object') {
      record.binder.itemTags = {};
    }
  }

  function normalizeOfficeCollections(record) {
    if (!record || typeof record !== 'object') return;
    if (!Array.isArray(record.documents)) record.documents = [];
    if (!Array.isArray(record.spreadsheets)) record.spreadsheets = [];
    normalizeBinder(record);
  }

  function hydrateSyntaxDocument(doc) {
    if (!doc || typeof doc !== 'object') return null;
    if (window.VisualSyntaxSchema?.createDocument) {
      return window.VisualSyntaxSchema.createDocument(doc);
    }
    return {
      schemaVersion: doc.schemaVersion || '2.0.0',
      id: String(doc.id || `sdoc-${Date.now()}`),
      title: String(doc.title || 'Untitled Syntax Document'),
      formalism: String(doc.formalism || 'hpsg'),
      scopeKey: String(doc.scopeKey || ''),
      languageCode: String(doc.languageCode || ''),
      rootId: doc.rootId ?? null,
      nodes: Array.isArray(doc.nodes) ? doc.nodes : [],
      edges: Array.isArray(doc.edges) ? doc.edges : [],
      fusionalMorphology: Array.isArray(doc.fusionalMorphology) ? doc.fusionalMorphology : [],
      constraintMeta: doc.constraintMeta && typeof doc.constraintMeta === 'object' ? doc.constraintMeta : { isConstraint: false, domain: 'grammar' },
      notes: String(doc.notes || ''),
      createdAt: doc.createdAt || new Date().toISOString(),
      updatedAt: doc.updatedAt || new Date().toISOString()
    };
  }

  function normalizeSyntaxDocuments(record) {
    if (!record || typeof record !== 'object') return;
    if (!Array.isArray(record.syntaxDocuments)) {
      record.syntaxDocuments = [];
    } else {
      record.syntaxDocuments = record.syntaxDocuments
        .map(hydrateSyntaxDocument)
        .filter(Boolean);
    }

    // Hydrate parserState syntax/constraint buckets if present on conlangs or languagePages
    if (record.parserState && typeof record.parserState === 'object') {
      if (!Array.isArray(record.parserState.syntaxDocuments)) {
        record.parserState.syntaxDocuments = [];
      } else {
        record.parserState.syntaxDocuments = record.parserState.syntaxDocuments
          .map(hydrateSyntaxDocument)
          .filter(Boolean);
      }
      if (!Array.isArray(record.parserState.phonotacticsConstraints)) {
        record.parserState.phonotacticsConstraints = [];
      }
      if (!Array.isArray(record.parserState.infoStructConstraints)) {
        record.parserState.infoStructConstraints = [];
      }
      if (!Array.isArray(record.parserState.fusionalTemplates)) {
        record.parserState.fusionalTemplates = [];
      }
    }
  }

  function normalizeAiAgentRegistry(st) {
    if (!st || typeof st !== 'object') return;
    if (!st.aiAgentRegistry || typeof st.aiAgentRegistry !== 'object') {
      st.aiAgentRegistry = {
        activeModelId: null,
        models: [],
        bindings: {
          syntaxGuardrails: { ...DEFAULT_SYNTAX_GUARDRAILS }
        }
      };
      return;
    }
    if (!Array.isArray(st.aiAgentRegistry.models)) st.aiAgentRegistry.models = [];
    if (!st.aiAgentRegistry.bindings || typeof st.aiAgentRegistry.bindings !== 'object') {
      st.aiAgentRegistry.bindings = {};
    }
    st.aiAgentRegistry.bindings.syntaxGuardrails = {
      ...DEFAULT_SYNTAX_GUARDRAILS,
      ...(st.aiAgentRegistry.bindings.syntaxGuardrails && typeof st.aiAgentRegistry.bindings.syntaxGuardrails === 'object'
        ? st.aiAgentRegistry.bindings.syntaxGuardrails
        : {})
    };
  }

  function normalizeSingleLanguageRecord(record, kindLabel) {
    if (!record || typeof record !== 'object') return;
    normalizeOfficeCollections(record);
    normalizeSyntaxDocuments(record);
    if (!Array.isArray(record.lexicon)) record.lexicon = [];
    if (!Array.isArray(record.glyphs)) record.glyphs = [];

    const displayName = record.name || record.languageName || kindLabel;
    if (!record.languagePage || typeof record.languagePage !== 'object') {
      record.languagePage = {
        title: `${displayName} — Language Page`,
        summary: record.morphosyntaxSummary || record.phonologySummary || '',
        body: '',
        appliedDocIds: [],
        appliedSpreadsheetIds: [],
        referencedSourceIds: [],
        catalogItemId: '',
        submittedAt: ''
      };
    }
    if (!Array.isArray(record.languagePage.appliedDocIds)) record.languagePage.appliedDocIds = [];
    if (!Array.isArray(record.languagePage.appliedSpreadsheetIds)) record.languagePage.appliedSpreadsheetIds = [];
    if (!Array.isArray(record.languagePage.referencedSourceIds)) record.languagePage.referencedSourceIds = [];
  }

  function normalizeState(raw) {
    const base = createDefaultState();
    const st = raw && typeof raw === 'object' ? { ...base, ...raw } : base;

    if (!Array.isArray(st.conlangs)) st.conlangs = [];
    if (!Array.isArray(st.languagePages)) st.languagePages = [];
    if (!Array.isArray(st.customTerms)) st.customTerms = [];
    if (!Array.isArray(st.items)) st.items = [];
    if (!Array.isArray(st.ontologies)) st.ontologies = [];
    if (!Array.isArray(st.papers)) st.papers = [];
    if (!Array.isArray(st.library)) st.library = [];
    if (!Array.isArray(st.projects)) st.projects = [];
    if (!Array.isArray(st.courses)) st.courses = [];
    if (!Array.isArray(st.programs)) st.programs = [];
    if (!Array.isArray(st.worlds)) st.worlds = [];
    if (!Array.isArray(st.shortcuts) || !st.shortcuts.length) st.shortcuts = base.shortcuts;

    normalizeAiAgentRegistry(st);

    // Single-language records: preserve binder, documents, spreadsheets, syntaxDocuments, and languagePage
    for (const cl of st.conlangs) {
      normalizeSingleLanguageRecord(cl, 'Conlang');
    }
    for (const lp of st.languagePages) {
      normalizeSingleLanguageRecord(lp, 'Language');
    }

    // Research projects: preserve binder, documents, spreadsheets, and syntaxDocuments (WITHOUT languagePage)
    for (const proj of st.projects) {
      normalizeOfficeCollections(proj);
      normalizeSyntaxDocuments(proj);
      if (proj && typeof proj === 'object') delete proj.languagePage;
    }

    // Other multi-language / non-language workspaces: preserve binder, documents & spreadsheets
    // WITHOUT injecting languagePage
    for (const crs of st.courses) {
      normalizeOfficeCollections(crs);
      if (crs && typeof crs === 'object') delete crs.languagePage;
    }
    for (const w of st.worlds) {
      normalizeOfficeCollections(w);
      if (w && typeof w === 'object') delete w.languagePage;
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