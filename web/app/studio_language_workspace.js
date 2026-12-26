// web/app/studio_language_workspace.js
// Dedicated Language Learning & Study Workspace:
// - apertium-yua (.lexc, .twol, .rlx, .spellrelax, .udx) is strictly scoped to Yucatec Maya (yua).
// - Per-page parser sync & updates mirror StudioConlang's ensureConlangParser / persistConlangParser
//   via buildParserProxyForPage(page) with isolated scopeKey: lang:<pageId>.
// - Grammar Sketch and Parser subtabs embed VisualSyntaxStudio (all 7 formalisms) per language page,
//   compiling HPSG grammatical, phonotactic & information-structural constraints into that page's
//   isolated parser so Practice Mode Q&A, glossing, and AiAgentBridge.parseAndGloss enforce them.
// - Language codes stay synced across page, profile (voiceLang), and parser (parserCode) via
//   LanguageWorkspaceAiBridge.
// - Preserves FLEx dictionary/interlinear/LIFT/SFM/concordance subtabs, Practice Mode,
//   AI Agent UI, Word2Vec/mOWL sync, and StudioOffice editors.
window.StudioLanguageWorkspace = (() => {
  let activeLangPageId = null;
  let activeTab = 'overview';
  let activeLexSubTab = 'lexicon'; // 'lexicon' | 'flex-dict'
  let activeParserSubTab = 'parser'; // 'parser' | 'visual-syntax' | 'interlinear'
  let activeGrammarModel = 'visual-syntax'; // 'visual-syntax' | 'avm' | 'hpsg' | 'syntaxtree' | 'parser'
  let activeSpreadsheetId = null;
  let activePresId = null;
  let binderFilterTag = '';
  let activeAudio = null;
  let lastVoiceDiag = '';
  let selectedTreeNodeId = 'n-root';
  let typeAnimTimer = null;
  let pendingVisualDoc = null;
  let activeSyntaxCtrl = null;

  const LANGUAGE_VOICE_PRESETS = [
    { code: 'es', label: 'Español — Mesoamerica fallback (es)' },
    { code: 'fr', label: 'Français (fr)' },
    { code: 'de', label: 'Deutsch (de)' },
    { code: 'it', label: 'Italiano (it)' },
    { code: 'pt', label: 'Português (pt)' },
    { code: 'ja', label: '日本語 (ja)' },
    { code: 'ko', label: '한국어 (ko)' },
    { code: 'zh-CN', label: '中文 普通话 (zh-CN)' },
    { code: 'ar', label: 'العربية (ar)' },
    { code: 'hi', label: 'हिन्दी (hi)' },
    { code: 'ru', label: 'Русский (ru)' },
    { code: 'la', label: 'Latina (la)' },
    { code: 'en', label: 'English (en)' }
  ];

  const DEFAULT_PROMPTS_BY_LANG = {
    fr: [
      'Bonjour ! Comment t’appelles-tu et qu’est-ce que tu étudies aujourd’hui ?',
      'Peux-tu décrire une phrase complexe avec une proposition subordonnée ?'
    ],
    es: [
      '¡Hola! ¿Cómo describes el orden de palabras y la concordancia en tu oración?',
      '¿Puedes dar un ejemplo de modo subjuntivo en contexto?'
    ],
    de: [
      'Hallo! Wie funktioniert die Verbstellung im Hauptsatz und Nebensatz?',
      'Kannst du ein Beispiel mit Kasusmarkierung bilden?'
    ],
    en: [
      'Hello! Describe a key typological or morphosyntactic pattern in the language you are studying.',
      'Give an example sentence and explain how its arguments and tense/aspect are marked.'
    ]
  };

  const TRANSLATION_CORPUS_SOURCES = [
    { name: 'ELAR (Endangered Languages Archive)', url: 'https://www.elararchive.org/', role: 'Archival audio/video recordings, ELAN annotations, and glossed texts.' },
    { name: 'Pangloss Collection (CNRS)', url: 'https://pangloss.cnrs.fr/?lang=en', role: 'Time-aligned audio/text transcriptions and interlinear glosses.' },
    { name: 'OLAC (Open Language Archives Community)', url: 'http://www.language-archives.org/', role: 'ISO-639-3 language archive discovery metadata.' },
    { name: 'TalkBank / CLARIN / ORTOLANG', url: 'https://talkbank.org/', role: 'Spoken discourse corpora and linguistic repositories.' },
    { name: 'Sketch Engine / GloWbE / Common Voice / OpenSLR / LDC', url: 'https://www.sketchengine.eu/', role: 'Corpus concordances, web dialects, and speech/text datasets.' }
  ];

  const YUCATEC_APERTIUM_SOURCE = {
    name: 'apertium-yua (Yucatec Maya Only)',
    url: 'https://github.com/apertium/apertium-yua.git',
    role: 'Morphotactics (.lexc), morphophonology (.twol), CG rules (.rlx), spellrelax, and UD tags (.udx).'
  };

  function escapeAttr(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function destroyActiveSyntaxCtrl() {
    if (activeSyntaxCtrl) {
      activeSyntaxCtrl.destroy?.();
      activeSyntaxCtrl = null;
    }
  }

  function resolvePageScopeKey(page) {
    if (!page?.id) return 'lang:default';
    return window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
  }

  function isYucatecMayaPage(page) {
    if (!page) return false;
    if (page.id === 'lang-page-yucatec-maya-yua') return true;
    const code = String(page.glottocodeOrIso || page.languageCode || '').trim().toLowerCase();
    if (code === 'yua') return true;
    const hay = `${page.languageName || ''} ${page.familyCode || ''}`.toLowerCase();
    return /\b(yucatec|maya|maaya t’aan|maaya t'aan)\b/.test(hay);
  }

  function getYucatecImporter(page) {
    if (!isYucatecMayaPage(page)) return null;
    return window.ApertiumYuaImporter || null;
  }

  function normalizeGtLangCode(langCode) {
    const raw = String(langCode || 'es').trim();
    if (!raw) return 'es';
    const low = raw.toLowerCase();
    if (low === 'yua') return 'es';
    if (low === 'zh-cn' || low === 'zh') return 'zh-CN';
    return raw.split('-')[0].toLowerCase();
  }

  function detectLangCodeFromPage(page) {
    if (isYucatecMayaPage(page)) return 'yua';
    const hay = `${page.languageName || ''} ${page.glottocodeOrIso || ''} ${page.familyCode || ''}`.toLowerCase();
    if (/\b(fr|french|français)\b/.test(hay)) return 'fr';
    if (/\b(es|spanish|español)\b/.test(hay)) return 'es';
    if (/\b(de|german|deutsch)\b/.test(hay)) return 'de';
    if (/^[a-z]{2,3}(-[A-Z]{2})?$/.test((page.glottocodeOrIso || '').trim())) {
      return page.glottocodeOrIso.trim().toLowerCase();
    }
    return 'en';
  }

  function syncPageCodes(page) {
    if (!page) return { code: 'und', profileCode: 'und', parserCode: 'und-parser' };
    if (window.LanguageWorkspaceAiBridge?.ensureLanguageCodes) {
      return window.LanguageWorkspaceAiBridge.ensureLanguageCodes(page);
    }
    const code = String(page.glottocodeOrIso || page.languageCode || detectLangCodeFromPage(page) || 'und').trim();
    page.glottocodeOrIso = code;
    page.languageCode = code;
    if (!page.practiceSession) page.practiceSession = { voiceLang: code, history: [] };
    if (!page.practiceSession.voiceLang) page.practiceSession.voiceLang = code;
    if (!page.parserCode) page.parserCode = `${code}-parser`;
    return { code, profileCode: page.practiceSession.voiceLang, parserCode: page.parserCode };
  }

  function syncActiveSpreadsheetId(page) {
    if (!Array.isArray(page?.spreadsheets) || !page.spreadsheets.length) {
      activeSpreadsheetId = null;
      return;
    }
    if (!activeSpreadsheetId || !page.spreadsheets.some((s) => s.id === activeSpreadsheetId)) {
      activeSpreadsheetId = page.spreadsheets[0].id;
    }
  }

  // ==================== PER-PAGE ISOLATED PARSER & PROXY ====================
  function ensureLanguageParser(page) {
    if (!page) return null;
    const codes = syncPageCodes(page);
    const scopeKey = resolvePageScopeKey(page);
    const fstApi = window.ConlangFstCgParser;
    const core = window.ConlangParserCore;

    let parser = core?.getParserForConlang
      ? core.getParserForConlang(page.id, {
          name: page.languageName,
          languageCode: codes.code,
          parserCode: codes.parserCode,
          scopeKey
        })
      : fstApi?.getParserForConlang
      ? fstApi.getParserForConlang(page.id, { name: page.languageName })
      : page.parserState || {
          conlangId: page.id,
          name: page.languageName,
          lexicon: [],
          hpsgAvmConstraints: [],
          phonotacticsConstraints: [],
          infoStructConstraints: [],
          fusionalTemplates: [],
          syntaxDocuments: [],
          rrgPatterns: [],
          corpusTexts: [],
          embeddings: { vectors: {} }
        };

    if (
      page.parserState &&
      typeof page.parserState === 'object' &&
      (!parser.lexicon || parser.lexicon.length === 0) &&
      (page.parserState.lexicon?.length ||
        page.parserState.hpsgAvmConstraints?.length ||
        page.parserState.phonotacticsConstraints?.length ||
        page.parserState.infoStructConstraints?.length ||
        page.parserState.fusionalTemplates?.length ||
        page.parserState.syntaxDocuments?.length ||
        page.parserState.rrgPatterns?.length ||
        page.parserState.corpusTexts?.length)
    ) {
      const mergedSpec = { ...parser, ...page.parserState, conlangId: page.id, name: page.languageName };
      parser = core?.setParserForConlang
        ? core.setParserForConlang(page.id, mergedSpec)
        : fstApi?.setParserForConlang
        ? fstApi.setParserForConlang(page.id, mergedSpec)
        : mergedSpec;
    }

    if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
    if (!Array.isArray(parser.phonotacticsConstraints)) parser.phonotacticsConstraints = [];
    if (!Array.isArray(parser.infoStructConstraints)) parser.infoStructConstraints = [];
    if (!Array.isArray(parser.fusionalTemplates)) parser.fusionalTemplates = [];
    if (!Array.isArray(parser.syntaxDocuments)) parser.syntaxDocuments = [];

    if (!Array.isArray(page.syntaxDocuments)) page.syntaxDocuments = [];
    if (!page.syntaxDocuments.length && parser.syntaxDocuments.length) {
      page.syntaxDocuments = JSON.parse(JSON.stringify(parser.syntaxDocuments));
    } else if (page.syntaxDocuments.length && !parser.syntaxDocuments.length) {
      parser.syntaxDocuments = JSON.parse(JSON.stringify(page.syntaxDocuments));
    }

    if (window.ConlangMorphLexiconFst?.addLexeme) {
      for (const lx of page.lexicon || []) {
        window.ConlangMorphLexiconFst.addLexeme(parser, lx);
      }
    } else if (fstApi?.addLexiconEntry) {
      for (const lx of page.lexicon || []) {
        fstApi.addLexiconEntry(parser, {
          id: lx.id,
          form: lx.form,
          lemma: lx.lemma || lx.form,
          variants: Array.isArray(lx.variants) ? lx.variants : [],
          elementType: lx.elementType || 'pos',
          attachment: lx.attachment || '',
          pos: lx.pos || 'LEX',
          gloss: lx.gloss || lx.form,
          definition: lx.definition || '',
          flexMeta: lx.flexMeta || null,
          tags: lx.tags || []
        });
      }
    }

    if (fstApi?.addConlangFeature) {
      for (const af of page.assignedFeatures || []) {
        fstApi.addConlangFeature(parser, {
          id: `feat-${af.id}`,
          code: af.id,
          name: af.name,
          category: af.area || 'morphosyntax',
          value: af.value || 'Present',
          description: `${af.value || ''} ${af.notes || ''}`.trim()
        });
      }
    }

    const histTexts = (page.practiceSession?.history || []).map((h, i) => ({
      id: h.id || `hist-${i}`,
      title: `Turn #${i + 1}`,
      text: `${h.question || ''} ${h.response || ''}`.trim()
    }));
    if (histTexts.length) parser.corpusTexts = histTexts;

    parser.mowlInfluence = {
      ...(parser.mowlInfluence || {}),
      scopeKey,
      weight: parser.mowlInfluence?.weight ?? 1.35,
      classVectors: parser.mowlInfluence?.classVectors || {}
    };

    if (core && !parser.embeddings) parser.embeddings = { vectors: {} };
    parser.languageCode = codes.code;
    parser.parserCode = codes.parserCode;
    page.parserState = parser;
    return parser;
  }

  /**
   * Builds/returns the isolated per-page parser proxy used by Practice Mode Q&A,
   * glossing, VisualSyntaxStudio constraint compilation, and AiAgentBridge.parseAndGloss.
   */
  function buildParserProxyForPage(page) {
    if (!page) return null;
    ensurePageShape(page);
    const parser = ensureLanguageParser(page);
    const scopeKey = resolvePageScopeKey(page);
    const codes = syncPageCodes(page);

    if (parser) {
      parser.languageCode = codes.code;
      parser.parserCode = codes.parserCode;
      parser.mowlInfluence = { ...(parser.mowlInfluence || {}), scopeKey };
      if (page.grammarConfig && typeof page.grammarConfig === 'object') {
        parser.syntaxConfig = { ...(parser.syntaxConfig || {}), ...page.grammarConfig };
      }
      if (window.ConlangParserCore?.setParserForConlang) {
        window.ConlangParserCore.setParserForConlang(page.id, parser);
      }
      if (window.ConlangFstCgParser?.setParserForConlang) {
        window.ConlangFstCgParser.setParserForConlang(page.id, parser);
      }
    }
    return parser;
  }

  function persistLanguageParser(page, parser) {
    if (!page || !parser) return;
    const codes = syncPageCodes(page);
    const scopeKey = resolvePageScopeKey(page);
    parser.name = page.languageName;
    parser.languageCode = codes.code;
    parser.parserCode = codes.parserCode;
    parser.mowlInfluence = { ...(parser.mowlInfluence || {}), scopeKey };
    if (Array.isArray(page.syntaxDocuments)) {
      parser.syntaxDocuments = JSON.parse(JSON.stringify(page.syntaxDocuments));
    }
    page.parserState = parser;
    if (window.ConlangParserCore?.setParserForConlang) {
      window.ConlangParserCore.setParserForConlang(page.id, parser);
    }
    if (window.ConlangFstCgParser?.setParserForConlang) {
      window.ConlangFstCgParser.setParserForConlang(page.id, parser);
    }
    window.SharedLanguageStudioCore?.syncAllSubsystems?.(page, parser, scopeKey);
    window.StudioStore?.commit?.();
  }

  function getGuardrailCounts(parser) {
    const g = (parser?.hpsgAvmConstraints || []).filter((c) => c.enabled !== false).length;
    const p = (parser?.phonotacticsConstraints || []).filter((c) => c.enabled !== false).length;
    const i = (parser?.infoStructConstraints || []).filter((c) => c.enabled !== false).length;
    return { grammar: g, phonotactics: p, infoStructure: i, total: g + p + i };
  }

  function createDefaultSyntaxTree() {
    return {
      id: 'n-root', label: 'CP', role: 'Clause', features: '[+FIN]', terminal: '',
      children: [
        { id: 'n-subj', label: 'DP', role: 'Subj', features: '[+NOM]', terminal: 'NP_1', children: [] },
        { id: 'n-vp', label: 'VP', role: 'Pred', features: '[+V]', terminal: 'V_HEAD', children: [] }
      ]
    };
  }
  function cloneTree(node) { return JSON.parse(JSON.stringify(node)); }
  function findNodeById(node, targetId) {
    if (!node) return null;
    if (node.id === targetId) return node;
    for (const ch of node.children || []) { const f = findNodeById(ch, targetId); if (f) return f; }
    return null;
  }
  function findParentAndIndex(root, targetId, parent = null) {
    if (!root) return null;
    if (root.id === targetId) return { parent, node: root };
    for (let i = 0; i < (root.children || []).length; i++) { const res = findParentAndIndex(root.children[i], targetId, root); if (res) return res; }
    return null;
  }
  function treeToBracketString(node) {
    if (!node) return '';
    const head = `${node.label || 'XP'}${node.features ? node.features : ''}`;
    const kids = (node.children || []).map(treeToBracketString).join(' ');
    const term = node.terminal ? ` "${node.terminal}"` : '';
    if (!kids) return `[${head}${term}]`;
    return `[${head} ${kids}${term}]`;
  }

  function renderVisualSyntaxTreeBuilder(hostEl, treeObj, onChange, titleLabel = 'Visual Syntax Tree Creator') {
    if (!hostEl) return;
    if (!treeObj || !treeObj.id) { treeObj = createDefaultSyntaxTree(); onChange?.(cloneTree(treeObj)); }
    if (!findNodeById(treeObj, selectedTreeNodeId)) selectedTreeNodeId = treeObj.id;
    const activeNode = findNodeById(treeObj, selectedTreeNodeId) || treeObj;

    hostEl.innerHTML = `
      <div class="card" style="padding:10px;margin-bottom:0;border-left:3px solid #0284c7;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <strong>🌳 ${escapeAttr(titleLabel)}</strong>
          <div class="row" style="gap:5px;">
            <button type="button" class="btn ghost" id="st-add-child" style="padding:3px 8px;font-size:11px;">+ Child</button>
            <button type="button" class="btn ghost" id="st-add-sibling" style="padding:3px 8px;font-size:11px;">+ Sibling</button>
            <button type="button" class="btn danger" id="st-del-node" style="padding:3px 8px;font-size:11px;">Delete</button>
            <button type="button" class="btn ghost" id="st-reset-tree" style="padding:3px 8px;font-size:11px;">Reset</button>
          </div>
        </div>
        <div class="mono" style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11px;overflow:auto;">${escapeAttr(treeToBracketString(treeObj))}</div>
      </div>
    `;
    const commitTree = () => { onChange?.(cloneTree(treeObj)); renderVisualSyntaxTreeBuilder(hostEl, treeObj, onChange, titleLabel); };
    hostEl.querySelector('#st-add-child').onclick = () => { const c = { id: `n-${Date.now()}-${Math.floor(Math.random() * 1000)}`, label: 'NP', role: 'Arg', features: '[+DEF]', terminal: '', children: [] }; activeNode.children.push(c); selectedTreeNodeId = c.id; commitTree(); };
    hostEl.querySelector('#st-add-sibling').onclick = () => { const info = findParentAndIndex(treeObj, activeNode.id); if (!info || !info.parent) return; const s = { id: `n-${Date.now()}-${Math.floor(Math.random() * 1000)}`, label: 'XP', role: 'Adj', features: '', terminal: '', children: [] }; info.parent.children.push(s); selectedTreeNodeId = s.id; commitTree(); };
    hostEl.querySelector('#st-del-node').onclick = () => { const info = findParentAndIndex(treeObj, activeNode.id); if (!info || !info.parent) return; info.parent.children = info.parent.children.filter((c) => c.id !== activeNode.id); selectedTreeNodeId = info.parent.id; commitTree(); };
    hostEl.querySelector('#st-reset-tree').onclick = () => { treeObj = createDefaultSyntaxTree(); selectedTreeNodeId = treeObj.id; commitTree(); };
  }

  function ensureStoreArrays(store) {
    if (!Array.isArray(store.languagePages)) store.languagePages = [];
  }

  function createYucatecMayaPage() {
    const imp = window.ApertiumYuaImporter || null;
    const parsed = imp ? imp.createDefaultParsedModel() : null;
    const firstQ = imp ? imp.generateQuestionFromParser(parsed, 0).question : 'Bix a k’aaba’?';
    const page = {
      id: 'lang-page-yucatec-maya-yua',
      languageName: 'Yucatec Maya (Maaya T’aan)',
      familyCode: 'Mayan / Yucatecan',
      glottocodeOrIso: 'yua',
      languageCode: 'yua',
      parserCode: 'yua-apertium',
      binderTags: ['yucatec-maya', 'yua', 'apertium-yua', 'mayan'],
      binder: { tags: [{ id: 'btag-yua-1', label: 'yua', category: 'Workspace Tag' }], itemTags: {} },
      importedParser: parsed,
      assignedFeatures: [],
      assignedSemiotics: [],
      lexicon: (parsed?.lexiconEntries || []).map((lx, idx) => ({ id: `lx-yua-${idx}`, form: lx.lemma, ipa: '', pos: lx.pos, gloss: lx.gloss, binderTags: ['yua'] })),
      syntaxDocuments: [],
      grammarSketch: { phonologyNotes: '', morphosyntaxNotes: '', compiledTreeLatex: '', avmPairs: [{ path: 'LANG', value: 'yua' }], hpsgConstraints: [], syntaxTree: createDefaultSyntaxTree(), binderTags: ['grammar'] },
      practiceSession: { voiceLang: 'yua', practiceKind: 'qa', currentQuestion: firstQ, userResponse: '', userGloss: '', fullGlossSourceText: 'Kin taal ti’ nah.', asrTextGridRaw: '', autoSpeakResponse: true, binderTags: ['practice'], history: [] },
      interlinearTexts: [],
      stemNameRegistry: [],
      sendReceiveLog: [],
      dictionaryConfig: window.FlexDictionaryCore?.DEFAULT_DICTIONARY_CONFIG
        ? { ...window.FlexDictionaryCore.DEFAULT_DICTIONARY_CONFIG }
        : { layoutMode: 'lexeme', analysisLang: 'en', vernacularWs: 'vern' },
      notebooks: [], documents: [], spreadsheets: [], papers: [], presentations: []
    };
    window.FlexDictionaryCore?.ensureTargetState?.(page);
    return page;
  }

  function createDefaultLanguagePage(index = 1) {
    const code = `lng-${index}`;
    const page = {
      id: `lang-page-${Date.now()}-${index}`,
      languageName: `Target Language ${index}`,
      familyCode: '',
      glottocodeOrIso: code,
      languageCode: code,
      parserCode: `${code}-parser`,
      binderTags: ['lang-study'],
      binder: { tags: [{ id: `btag-${Date.now()}`, label: 'lang-study', category: 'Workspace Tag' }], itemTags: {} },
      importedParser: null,
      assignedFeatures: [],
      assignedSemiotics: [],
      lexicon: [],
      syntaxDocuments: [],
      grammarSketch: { phonologyNotes: '', morphosyntaxNotes: '', compiledTreeLatex: '', avmPairs: [{ path: 'CAT', value: 'V' }], hpsgConstraints: [], syntaxTree: createDefaultSyntaxTree(), binderTags: ['grammar'] },
      practiceSession: { voiceLang: 'fr', practiceKind: 'qa', currentQuestion: DEFAULT_PROMPTS_BY_LANG.fr[0], userResponse: '', userGloss: '', fullGlossSourceText: '', asrTextGridRaw: '', autoSpeakResponse: true, binderTags: ['practice'], history: [] },
      interlinearTexts: [],
      stemNameRegistry: [],
      sendReceiveLog: [],
      dictionaryConfig: window.FlexDictionaryCore?.DEFAULT_DICTIONARY_CONFIG
        ? { ...window.FlexDictionaryCore.DEFAULT_DICTIONARY_CONFIG }
        : { layoutMode: 'lexeme', analysisLang: 'en', vernacularWs: 'vern' },
      notebooks: [], documents: [], spreadsheets: [], papers: [], presentations: []
    };
    window.FlexDictionaryCore?.ensureTargetState?.(page);
    return page;
  }

  function ensureYucatecProjectExists(store) {
    if (!store.languagePages.some((p) => isYucatecMayaPage(p))) {
      store.languagePages.unshift(createYucatecMayaPage());
    }
  }

  function ensurePageShape(page) {
    syncPageCodes(page);
    window.FlexDictionaryCore?.ensureTargetState?.(page);
    if (!Array.isArray(page.binderTags)) page.binderTags = ['lang-study'];
    if (window.StudioOffice?.ensureWorkspaceBinder) window.StudioOffice.ensureWorkspaceBinder(page);
    if (isYucatecMayaPage(page)) {
      if (!page.importedParser && window.ApertiumYuaImporter?.createDefaultParsedModel) {
        page.importedParser = window.ApertiumYuaImporter.createDefaultParsedModel();
      }
    } else {
      page.importedParser = null;
    }
    if (!Array.isArray(page.assignedFeatures)) page.assignedFeatures = [];
    if (!Array.isArray(page.assignedSemiotics)) page.assignedSemiotics = [];
    if (!Array.isArray(page.lexicon)) page.lexicon = [];
    if (!Array.isArray(page.syntaxDocuments)) page.syntaxDocuments = [];
    if (!Array.isArray(page.notebooks)) page.notebooks = [];
    if (!Array.isArray(page.documents)) page.documents = [];
    if (!Array.isArray(page.spreadsheets)) page.spreadsheets = [];
    if (!Array.isArray(page.papers)) page.papers = [];
    if (!Array.isArray(page.presentations)) page.presentations = [];
    if (!page.grammarSketch) page.grammarSketch = { phonologyNotes: '', morphosyntaxNotes: '', compiledTreeLatex: '', avmPairs: [], hpsgConstraints: [], syntaxTree: createDefaultSyntaxTree(), binderTags: ['grammar'] };
    if (!page.practiceSession) page.practiceSession = { voiceLang: page.glottocodeOrIso || 'fr', practiceKind: 'qa', currentQuestion: '', userResponse: '', userGloss: '', fullGlossSourceText: '', asrTextGridRaw: '', autoSpeakResponse: true, binderTags: ['practice'], history: [] };
  }

  function applyImportedParserToPage(page, parsedModel) {
    if (!page || !parsedModel || !isYucatecMayaPage(page)) return;
    page.importedParser = parsedModel;
    const existingForms = new Set((page.lexicon || []).map((w) => String(w.form || '').toLowerCase()));
    for (const lx of parsedModel.lexiconEntries || []) {
      const key = String(lx.lemma || '').toLowerCase();
      if (key && !existingForms.has(key)) {
        existingForms.add(key);
        page.lexicon.unshift({ id: `lx-imp-${Date.now()}-${Math.floor(Math.random() * 10000)}`, form: lx.lemma, ipa: '', pos: lx.pos || 'YUA', gloss: lx.gloss || 'apertium-yua entry', binderTags: ['yua', 'apertium-yua'] });
      }
    }
    const parser = buildParserProxyForPage(page);
    if (parser) {
      if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
      for (const rlx of parsedModel.rlxConstraints || []) {
        if (!parser.hpsgAvmConstraints.some((c) => c.name === rlx.name)) {
          parser.hpsgAvmConstraints.push({ id: `hc-rlx-${rlx.id}`, name: rlx.name, operator: 'REQUIRE', enabled: true });
        }
      }
      persistLanguageParser(page, parser);
    }
  }

  function buildCatalogEntityFromLanguagePage(page) {
    ensurePageShape(page);
    const codes = syncPageCodes(page);
    const isYua = isYucatecMayaPage(page);
    return {
      id: `lang-study-entity-${page.id}`,
      sourceLangPageId: page.id,
      kind: 'Language',
      area: page.familyCode || 'Language Study Workspace',
      name: page.languageName || 'Target Language',
      iso: codes.code,
      family: page.familyCode || 'Language Study',
      description: `${page.languageName} [code:${codes.code} | profile:${codes.profileCode} | parser:${codes.parserCode}]${isYua ? ' — apertium-yua scoped' : ''}.`
    };
  }

  function syncPageToCatalog(page, persist = false) {
    if (!page) return null;
    const entity = buildCatalogEntityFromLanguagePage(page);
    const store = window.StudioStore?.get?.();
    if (store) {
      if (!Array.isArray(store.customEntities)) store.customEntities = [];
      const idx = store.customEntities.findIndex((e) => e.id === entity.id || e.sourceLangPageId === page.id);
      if (idx >= 0) store.customEntities[idx] = entity;
      else store.customEntities.unshift(entity);
      if (persist) window.StudioStore?.saveNow?.();
    }
    return entity;
  }

  function syncAllPagesToCatalog() {
    const store = window.StudioStore?.get?.();
    if (!store || !Array.isArray(store.languagePages)) return;
    for (const p of store.languagePages) syncPageToCatalog(p, false);
  }

  function playAudioUrl(srcUrl, cleanAfter = false) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(srcUrl);
        activeAudio = audio;
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          if (activeAudio === audio) activeAudio = null;
          if (cleanAfter && srcUrl.startsWith('blob:')) { try { URL.revokeObjectURL(srcUrl); } catch {} }
          resolve(ok);
        };
        const timer = setTimeout(() => finish(true), 15000);
        audio.onended = () => { clearTimeout(timer); finish(true); };
        audio.onerror = () => { clearTimeout(timer); finish(false); };
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => { clearTimeout(timer); finish(false); });
      } catch { resolve(false); }
    });
  }

  function animateTypedSentenceIntoBox(boxEl, text, onDone) {
    if (typeAnimTimer) { clearInterval(typeAnimTimer); typeAnimTimer = null; }
    const full = String(text || '');
    if (!boxEl) { onDone?.(); return; }
    boxEl.value = '';
    let i = 0;
    typeAnimTimer = setInterval(() => {
      i += 1;
      boxEl.value = full.slice(0, i);
      if (i >= full.length) { clearInterval(typeAnimTimer); typeAnimTimer = null; onDone?.(); }
    }, 22);
  }

  async function speakText(text, langCode, onStatus) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return false;
    const tl = normalizeGtLangCode(langCode);
    if (activeAudio) { try { activeAudio.pause(); } catch {} activeAudio = null; }
    if (window.typologyDesktop?.synthesizeSpeech) {
      const res = await window.typologyDesktop.synthesizeSpeech({ text: cleanText, lang: tl });
      if (res?.ok && res.audioUrl) {
        const played = await playAudioUrl(res.audioUrl, false);
        if (played) { lastVoiceDiag = `${res.engine} (${res.voiceUsed})`; onStatus?.(`✅ Spoke (${tl}).`); return true; }
      }
    }
    if ('speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices?.() || [];
      const targetVoice = voices.find((v) => (v.lang || '').toLowerCase().startsWith(tl.toLowerCase()));
      if (targetVoice) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = targetVoice.lang;
        utter.voice = targetVoice;
        window.speechSynthesis.speak(utter);
        lastVoiceDiag = `Browser Voice (${targetVoice.name})`;
        onStatus?.(`✅ Spoke using ${targetVoice.name}.`);
        return true;
      }
    }
    lastVoiceDiag = `No ${tl} TTS voice available`;
    onStatus?.(`⚠️ No "${tl}" speech voice available.`);
    return false;
  }

  function parseBinderTagInput(raw) { return String(raw || '').split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean); }
  function renderBinderTagsEditor(hostId, tagsArray, onUpdate) {
    const host = document.getElementById(hostId);
    if (!host) return;
    host.innerHTML = `<div class="row" style="gap:6px;align-items:center;"><span style="font-size:11.5px;font-weight:700;">🏷️ Binder Tags:</span>${(tagsArray || []).map((tg, idx) => `<span class="pill">${escapeAttr(tg)} <button type="button" class="lw-rm-tag" data-tidx="${idx}" style="background:none;border:none;color:inherit;cursor:pointer;">×</button></span>`).join('')}<input class="lw-add-tag-inp" placeholder="+ tag (Enter)" style="width:140px;padding:3px 7px;font-size:11.5px;" /></div>`;
    host.querySelectorAll('.lw-rm-tag').forEach((btn) => { btn.onclick = () => { tagsArray.splice(Number(btn.dataset.tidx), 1); onUpdate(tagsArray); }; });
    const inp = host.querySelector('.lw-add-tag-inp');
    if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const added = parseBinderTagInput(inp.value); for (const a of added) if (!tagsArray.includes(a)) tagsArray.push(a); inp.value = ''; onUpdate(tagsArray); } };
  }

  function matchesBinderFilter(tags) {
    if (!binderFilterTag) return true;
    return (Array.isArray(tags) ? tags : []).some((t) => String(t).toLowerCase().includes(binderFilterTag));
  }

  function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function mountVisualSyntaxForPage(hostEl, page, outerContainer, opts = {}) {
    destroyActiveSyntaxCtrl();
    if (!hostEl || !page) return;
    const parser = buildParserProxyForPage(page);
    const scopeKey = resolvePageScopeKey(page);

    let initialDoc = opts.initialDoc || pendingVisualDoc || null;
    pendingVisualDoc = null;

    if (!initialDoc && (!page.syntaxDocuments || !page.syntaxDocuments.length) && page.grammarSketch?.syntaxTree && window.VisualSyntaxSchema?.migrateFromLegacyTree) {
      initialDoc = window.VisualSyntaxSchema.migrateFromLegacyTree(page.grammarSketch.syntaxTree, {
        title: `${page.languageName} — Grammar Sketch`,
        scopeKey,
        languageCode: page.glottocodeOrIso || page.languageCode || ''
      });
    }

    if (!window.VisualSyntaxStudio?.render) {
      renderVisualSyntaxTreeBuilder(hostEl, page.grammarSketch?.syntaxTree, (next) => {
        page.grammarSketch.syntaxTree = next;
        window.StudioStore?.commit?.();
      });
      return;
    }

    activeSyntaxCtrl = window.VisualSyntaxStudio.render(hostEl, {
      workspaceType: 'language',
      scopeKey,
      languageCode: page.glottocodeOrIso || page.languageCode || '',
      targetObject: page,
      parser,
      initialDoc: initialDoc || undefined,
      onConstraintCompiled: (_compiled, doc, updatedParser) => {
        if (window.SyntaxLatexExporter?.exportLatex && page.grammarSketch) {
          page.grammarSketch.compiledTreeLatex = window.SyntaxLatexExporter.exportLatex(doc);
        }
        persistLanguageParser(page, updatedParser || parser);
        syncPageToCatalog(page, false);
        window.StudioStore?.saveNow?.();
        opts.onGuardrailsUpdated?.(getGuardrailCounts(updatedParser || parser));
      },
      onSave: (doc) => {
        if (window.SyntaxLatexExporter?.exportLatex && page.grammarSketch) {
          page.grammarSketch.compiledTreeLatex = window.SyntaxLatexExporter.exportLatex(doc);
        }
        persistLanguageParser(page, parser);
        syncPageToCatalog(page, false);
      }
    });
  }

  function render(container) {
    destroyActiveSyntaxCtrl();
    const store = window.StudioStore?.get?.() || {};
    ensureStoreArrays(store);
    if (!store.languagePages.length) store.languagePages.push(createDefaultLanguagePage(1));
    ensureYucatecProjectExists(store);
    syncAllPagesToCatalog();

    if (!activeLangPageId || !store.languagePages.some((p) => p.id === activeLangPageId)) activeLangPageId = store.languagePages[0].id;
    const page = store.languagePages.find((p) => p.id === activeLangPageId);
    ensurePageShape(page);
    syncActiveSpreadsheetId(page);
    const codes = syncPageCodes(page);
    const parser = buildParserProxyForPage(page);
    syncPageToCatalog(page, false);

    const isYua = isYucatecMayaPage(page);
    const corpusCount = window.CorpusCatalogCore?.getAllEntries?.().length || 0;
    const mowlScopeKey = resolvePageScopeKey(page);
    const mowlCorpus = window.MowlCorpusStore?.getCorpus?.(mowlScopeKey, { label: page.languageName });
    const mowlCount = (mowlCorpus?.sentences?.length || 0) + (mowlCorpus?.lexicalBindings?.length || 0);
    const embVocab = Object.keys(parser?.embeddings?.vectors || {}).length;
    const grCounts = getGuardrailCounts(parser);

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;">
          <div class="row">
            <select id="lw-page-sel" style="font-weight:700;">
              ${store.languagePages.map((p) => `<option value="${p.id}" ${p.id === page.id ? 'selected' : ''}>${escapeAttr(p.languageName)}</option>`).join('')}
            </select>
            <input id="lw-lang-name" value="${escapeAttr(page.languageName)}" placeholder="Language Name" style="min-width:180px;font-weight:700;" />
            <input id="lw-lang-code" class="mono" value="${escapeAttr(codes.code)}" placeholder="Lang Code" style="width:95px;" />
            <input id="lw-parser-code" class="mono" value="${escapeAttr(codes.parserCode)}" placeholder="Parser Code" style="width:125px;" />
            <input id="lw-lang-fam" value="${escapeAttr(page.familyCode)}" placeholder="Family / Area" style="width:140px;" />
          </div>
          <div class="row">
            <button type="button" class="btn" id="lw-new-page">+ New Language Page</button>
            <button type="button" class="btn secondary" id="lw-save-page">Save</button>
          </div>
        </div>
        <div class="row" style="justify-content:space-between;gap:10px;">
          <div id="lw-page-tags-host" style="flex:1;"></div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <span class="pill" id="lw-btag-count">🏷️ ${page.binder?.tags?.length || 0} Tags</span>
            <span class="pill" id="lw-gr-count" title="Compiled HPSG Guardrails: Grammatical / Phonotactic / Info-Structure">⚖️ Guardrails: ${grCounts.total} (${grCounts.grammar}G/${grCounts.phonotactics}P/${grCounts.infoStructure}I)</span>
            <span class="pill">Page: ${escapeAttr(codes.code)}</span>
            <span class="pill">Profile: ${escapeAttr(codes.profileCode)}</span>
            <span class="pill">Parser: ${escapeAttr(codes.parserCode)}</span>
            <input id="lw-binder-filter" value="${escapeAttr(binderFilterTag)}" placeholder="Filter tag..." style="width:140px;padding:3px 7px;font-size:11.5px;" />
          </div>
        </div>
      </div>

      <div class="subtabs">
        ${[
          ['overview', `🧩 Features (${page.assignedFeatures.length + page.assignedSemiotics.length})`],
          ['lexicon', `📖 Lexicon (${page.lexicon.length})`],
          ['grammar', isYua ? '📐 Grammar & apertium-yua' : '📐 Grammar Sketch'],
          ['parser', '⚙️ FST + RRG Parser'],
          ['embeddings', `🧬 Embeddings (${embVocab})`],
          ['corpora', `📚 Corpora (${corpusCount})`],
          ['mowl', `🧠 mOWL (${mowlCount})`],
          ['practice', `🎙️ Practice (${page.practiceSession.history.length})`],
          ['notebooks', `📓 Notebooks (${page.notebooks.length})`],
          ['documents', `📄 Documents (${page.documents.length})`],
          ['spreadsheets', `📊 Spreadsheets (${page.spreadsheets.length})`],
          ['papers', `📑 Papers (${page.papers.length})`],
          ['presentations', `📽️ Presentations (${page.presentations.length})`]
        ].map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-lwtab="${k}">${lbl}</button>`).join('')}
      </div>

      <div id="lw-tab-body"></div>
    `;

    renderBinderTagsEditor('lw-page-tags-host', page.binderTags, (nextTags) => { page.binderTags = nextTags; syncPageToCatalog(page, false); render(container); });
    container.querySelector('#lw-page-sel').onchange = (e) => {
      activeLangPageId = e.target.value;
      activeSpreadsheetId = null;
      activePresId = null;
      window.LanguageWorkspacePracticeUI?.resetTurnCache?.();
      render(container);
    };
    container.querySelector('#lw-lang-name').oninput = (e) => { page.languageName = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    container.querySelector('#lw-lang-code').oninput = (e) => {
      const nextCode = e.target.value.trim();
      page.glottocodeOrIso = nextCode;
      page.languageCode = nextCode;
      if (page.practiceSession) page.practiceSession.voiceLang = nextCode || page.practiceSession.voiceLang;
      ensurePageShape(page);
      syncPageToCatalog(page, false);
      window.StudioStore?.commit?.();
    };
    container.querySelector('#lw-parser-code').oninput = (e) => {
      page.parserCode = e.target.value.trim() || `${codes.code}-parser`;
      if (page.parserState) page.parserState.parserCode = page.parserCode;
      syncPageToCatalog(page, false);
      window.StudioStore?.commit?.();
    };
    container.querySelector('#lw-lang-fam').oninput = (e) => { page.familyCode = e.target.value; ensurePageShape(page); syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    container.querySelector('#lw-new-page').onclick = () => {
      const nextPage = createDefaultLanguagePage(store.languagePages.length + 1);
      store.languagePages.unshift(nextPage);
      activeLangPageId = nextPage.id;
      activeSpreadsheetId = null;
      activeGrammarModel = 'visual-syntax';
      window.LanguageWorkspacePracticeUI?.resetTurnCache?.();
      buildParserProxyForPage(nextPage);
      syncPageToCatalog(nextPage, true);
      render(container);
    };
    container.querySelector('#lw-save-page').onclick = () => { const p = buildParserProxyForPage(page); if (p) persistLanguageParser(page, p); syncPageToCatalog(page, true); };
    container.querySelector('#lw-binder-filter').oninput = (e) => { binderFilterTag = e.target.value.trim().toLowerCase(); renderTabBody(container.querySelector('#lw-tab-body'), container, page); };
    container.querySelectorAll('[data-lwtab]').forEach((btn) => { btn.onclick = () => { activeTab = btn.dataset.lwtab; render(container); }; });
    renderTabBody(container.querySelector('#lw-tab-body'), container, page);
  }

  function renderDocumentsTab(body, outerContainer, page) {
    const updateBinderBadge = () => {
      const tagPill = outerContainer?.querySelector?.('#lw-btag-count');
      if (tagPill) tagPill.textContent = `🏷️ ${page.binder?.tags?.length || 0} Tags`;
      const docTab = outerContainer?.querySelector?.('[data-lwtab="documents"]');
      if (docTab) docTab.textContent = `📄 Documents (${page.documents.length})`;
    };

    if (window.StudioOffice?.renderWordEditor) {
      window.StudioOffice.renderWordEditor(body, page, {
        workspaceLabel: page.languageName,
        workspaceKind: 'langstudy',
        allowLanguagePageApply: true,
        onBinderChanged: () => {
          syncPageToCatalog(page, false);
          updateBinderBadge();
        }
      });
      return;
    }

    body.innerHTML = '<div class="card"><p style="color:var(--muted);">StudioOffice is not loaded.</p></div>';
  }

  function renderSpreadsheetsTab(body, outerContainer, page) {
    syncActiveSpreadsheetId(page);
    const updateBinderBadge = () => {
      const tagPill = outerContainer?.querySelector?.('#lw-btag-count');
      if (tagPill) tagPill.textContent = `🏷️ ${page.binder?.tags?.length || 0} Tags`;
      const shTab = outerContainer?.querySelector?.('[data-lwtab="spreadsheets"]');
      if (shTab) shTab.textContent = `📊 Spreadsheets (${page.spreadsheets.length})`;
    };

    if (window.StudioOffice?.renderExcelEditor) {
      window.StudioOffice.renderExcelEditor(body, page, activeSpreadsheetId, {
        workspaceLabel: page.languageName,
        workspaceKind: 'langstudy',
        allowLanguagePageApply: true,
        onBinderChanged: () => {
          const sel = body.querySelector('#so-sh-sel');
          if (sel?.value) activeSpreadsheetId = sel.value;
          syncPageToCatalog(page, false);
          updateBinderBadge();
        }
      });
      const sel = body.querySelector('#so-sh-sel');
      if (sel) {
        if (sel.value) activeSpreadsheetId = sel.value;
        sel.addEventListener('change', (e) => {
          activeSpreadsheetId = e.target.value;
        });
      }
      return;
    }

    body.innerHTML = '<div class="card"><p style="color:var(--muted);">StudioOffice is not loaded.</p></div>';
  }

  function buildFlexCallbacks(outerContainer, page) {
    const scopeKey = resolvePageScopeKey(page);
    return {
      workspaceType: 'language',
      scopeKey,
      ensureParser: () => buildParserProxyForPage(page),
      persistParser: (_t, p) => {
        persistLanguageParser(page, p);
        syncPageToCatalog(page, false);
      },
      onParserChanged: () => {
        const p = buildParserProxyForPage(page);
        persistLanguageParser(page, p);
        const grPill = outerContainer?.querySelector?.('#lw-gr-count');
        if (grPill) {
          const gr = getGuardrailCounts(p);
          grPill.textContent = `⚖️ Guardrails: ${gr.total} (${gr.grammar}G/${gr.phonotactics}P/${gr.infoStructure}I)`;
        }
      },
      onOpenBulkEdit: () => {
        activeTab = 'lexicon';
        activeLexSubTab = 'flex-dict';
        render(outerContainer);
      },
      onOpenReversal: () => {
        activeTab = 'lexicon';
        activeLexSubTab = 'flex-dict';
        render(outerContainer);
      },
      onLexiconChanged: () => {
        const p = buildParserProxyForPage(page);
        window.SharedLanguageStudioCore?.trainWord2Vec?.(page, p);
        persistLanguageParser(page, p);
        syncPageToCatalog(page, false);
      },
      onChanged: () => {
        const p = buildParserProxyForPage(page);
        persistLanguageParser(page, p);
        syncPageToCatalog(page, false);
      }
    };
  }

  function renderTabBody(body, outerContainer, page) {
    if (!body) return;
    destroyActiveSyntaxCtrl();
    const scopeKey = resolvePageScopeKey(page);

    if (activeTab === 'practice') {
      const parserProxy = buildParserProxyForPage(page);
      if (window.LanguageWorkspacePracticeUI?.renderPracticeTab) {
        window.LanguageWorkspacePracticeUI.renderPracticeTab(body, page, {
          scopeKey,
          parser: parserProxy,
          voicePresets: LANGUAGE_VOICE_PRESETS,
          isYucatecMayaPage,
          ensureLanguageParser: () => buildParserProxyForPage(page),
          buildParserProxyForPage,
          persistLanguageParser,
          syncPageToCatalog,
          matchesBinderFilter,
          renderBinderTagsEditor,
          animateTypedSentenceIntoBox,
          speakText,
          getLastVoiceDiag: () => lastVoiceDiag,
          onInspectConstraint: (doc) => {
            pendingVisualDoc = doc;
            activeTab = 'parser';
            activeParserSubTab = 'visual-syntax';
            render(outerContainer);
          }
        });
      } else {
        body.innerHTML = '<div class="card"><p style="color:var(--muted);">LanguageWorkspacePracticeUI is not loaded.</p></div>';
      }
      return;
    }

    if (activeTab === 'parser') {
      const parser = buildParserProxyForPage(page);
      const isYua = isYucatecMayaPage(page);
      body.innerHTML = `
        <div class="subtabs" style="margin-bottom:8px;">
          <button type="button" class="subtab-btn ${activeParserSubTab === 'parser' ? 'active' : ''}" data-psub="parser">⚙️ FST + RRG Parser${isYua ? ' (yua-gated)' : ''}</button>
          <button type="button" class="subtab-btn ${activeParserSubTab === 'visual-syntax' ? 'active' : ''}" data-psub="visual-syntax">🌳 Visual Syntax & LaTeX (${(page.syntaxDocuments || []).length})</button>
          <button type="button" class="subtab-btn ${activeParserSubTab === 'interlinear' ? 'active' : ''}" data-psub="interlinear">📜 Interlinear Texts & Concordance</button>
        </div>
        <div id="lw-parser-sub-body"></div>
      `;
      body.querySelectorAll('[data-psub]').forEach((btn) => {
        btn.onclick = () => {
          activeParserSubTab = btn.dataset.psub;
          renderTabBody(body, outerContainer, page);
        };
      });
      const subHost = body.querySelector('#lw-parser-sub-body');
      const callbacks = buildFlexCallbacks(outerContainer, page);

      if (activeParserSubTab === 'visual-syntax') {
        mountVisualSyntaxForPage(subHost, page, outerContainer, {
          onGuardrailsUpdated: (gr) => {
            const grPill = outerContainer?.querySelector?.('#lw-gr-count');
            if (grPill) grPill.textContent = `⚖️ Guardrails: ${gr.total} (${gr.grammar}G/${gr.phonotactics}P/${gr.infoStructure}I)`;
          }
        });
      } else if (activeParserSubTab === 'interlinear' && window.FlexDictionaryUI?.render) {
        window.FlexDictionaryUI.render(subHost, page, callbacks);
      } else {
        const pageAdapter = {
          id: page.id,
          name: page.languageName,
          parserCode: page.parserCode,
          languageCode: page.glottocodeOrIso || page.languageCode,
          lexicon: page.lexicon,
          syntaxDocuments: page.syntaxDocuments,
          parserState: parser
        };
        window.ConlangParserUI?.render?.(subHost, pageAdapter, callbacks);
      }
      return;
    }

    if (activeTab === 'embeddings') {
      const parser = buildParserProxyForPage(page);
      body.innerHTML = `<div class="card"><h3>🧬 Embeddings — ${escapeAttr(page.languageName)} (${escapeAttr(page.parserCode)})</h3><div id="lw-emb-host"></div></div>`;
      window.MowlTrainerUI?.renderTrainerAndTester?.(body.querySelector('#lw-emb-host'), scopeKey, {
        label: page.languageName,
        grammaticalParseFn: (txt) => window.LanguageWorkspaceAiBridge?.segmentText?.(txt, { page, parser })
      });
      return;
    }

    if (activeTab === 'mowl') {
      window.MowlWorkspaceBridges?.attachToLanguagePage?.(body, page, { onPageUpdated: () => syncPageToCatalog(page, false) });
      return;
    }

    if (activeTab === 'corpora') {
      const core = window.CorpusCatalogCore;
      const results = core?.searchEntries?.({ repo: 'all', query: page._corpQueryFilter || '' }) || [];
      const isYua = isYucatecMayaPage(page);
      const sources = isYua ? [YUCATEC_APERTIUM_SOURCE, ...TRANSLATION_CORPUS_SOURCES] : TRANSLATION_CORPUS_SOURCES;
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;flex-wrap:wrap;gap:6px;">
            <h3 style="margin:0;">📚 Corpora (${results.length})</h3>
            <div class="row" style="gap:5px;">
              <button type="button" class="btn secondary" id="lw-exp-lift" style="padding:3px 8px;font-size:11px;">⬇ LIFT</button>
              <button type="button" class="btn secondary" id="lw-exp-sfm" style="padding:3px 8px;font-size:11px;">⬇ SFM</button>
              <label class="btn ghost" style="padding:3px 8px;font-size:11px;cursor:pointer;">
                ⬆ Import LIFT/SFM
                <input type="file" id="lw-imp-flex-file" accept=".lift,.xml,.sfm,.db,.txt" style="display:none;" />
              </label>
            </div>
          </div>
          <div style="font-size:12px;color:var(--muted);">${sources.map((s) => `<div>• <strong>${escapeAttr(s.name)}</strong>: ${escapeAttr(s.role)}</div>`).join('')}</div>
        </div>
      `;
      body.querySelector('#lw-exp-lift')?.addEventListener('click', () => {
        const xml = window.SharedLanguageStudioCore?.exportLiftDictionary?.(page) || '';
        downloadFile(`${(page.languageCode || 'lang').replace(/\s+/g, '_')}.lift`, xml, 'application/xml;charset=utf-8');
      });
      body.querySelector('#lw-exp-sfm')?.addEventListener('click', () => {
        const sfm = window.SharedLanguageStudioCore?.exportSfmDictionary?.(page) || '';
        downloadFile(`${(page.languageCode || 'lang').replace(/\s+/g, '_')}.sfm`, sfm);
      });
      body.querySelector('#lw-imp-flex-file')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const txt = await f.text();
        const parser = buildParserProxyForPage(page);
        if (/<lift\b|<entry\b/i.test(txt)) {
          window.SharedLanguageStudioCore?.importLiftDictionary?.(page, txt, { parser, scopeKey });
        } else {
          window.SharedLanguageStudioCore?.importSfmDictionary?.(page, txt, { parser, scopeKey });
        }
        syncPageToCatalog(page, true);
        render(outerContainer);
      });
      return;
    }

    if (activeTab === 'grammar') {
      const parser = buildParserProxyForPage(page);
      const grCounts = getGuardrailCounts(parser);
      const isYua = isYucatecMayaPage(page);
      const imp = getYucatecImporter(page);
      body.innerHTML = `
        <div class="card" style="border-left:4px solid #7c3aed;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">📐 Grammar Sketch & Visual Syntax Studio (${escapeAttr(page.parserCode)})</h3>
              <div style="font-size:11.5px;color:var(--muted);">
                Scope: <span class="mono">${escapeAttr(scopeKey)}</span> •
                Compiled HPSG Guardrails: <strong id="lw-gs-gr-summary">${grCounts.total} active (${grCounts.grammar} Gram / ${grCounts.phonotactics} Phon / ${grCounts.infoStructure} Info-Str)</strong> — enforced in Practice Mode & AI glossing.
              </div>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              ${isYua && imp ? `<button type="button" class="btn" id="yua-gh-btn">🌐 Import apertium-yua</button>` : ''}
              <button type="button" class="btn ghost" id="lw-gs-open-parser" style="padding:4px 9px;font-size:11.5px;">⚙️ Test in Parser</button>
            </div>
          </div>
          <div id="lw-gs-vss-host"></div>
        </div>
      `;

      body.querySelector('#yua-gh-btn')?.addEventListener('click', async () => {
        const res = await imp.importFromGitHubRaw();
        applyImportedParserToPage(page, res.model);
        syncPageToCatalog(page, true);
        render(outerContainer);
      });

      body.querySelector('#lw-gs-open-parser')?.addEventListener('click', () => {
        activeTab = 'parser';
        activeParserSubTab = 'parser';
        render(outerContainer);
      });

      mountVisualSyntaxForPage(body.querySelector('#lw-gs-vss-host'), page, outerContainer, {
        onGuardrailsUpdated: (gr) => {
          const summaryEl = body.querySelector('#lw-gs-gr-summary');
          if (summaryEl) summaryEl.textContent = `${gr.total} active (${gr.grammar} Gram / ${gr.phonotactics} Phon / ${gr.infoStructure} Info-Str)`;
          const grPill = outerContainer?.querySelector?.('#lw-gr-count');
          if (grPill) grPill.textContent = `⚖️ Guardrails: ${gr.total} (${gr.grammar}G/${gr.phonotactics}P/${gr.infoStructure}I)`;
        }
      });
      return;
    }

    if (activeTab === 'documents') {
      renderDocumentsTab(body, outerContainer, page);
      return;
    }

    if (activeTab === 'spreadsheets') {
      renderSpreadsheetsTab(body, outerContainer, page);
      return;
    }

    if (activeTab === 'lexicon') {
      body.innerHTML = `
        <div class="subtabs" style="margin-bottom:8px;">
          <button type="button" class="subtab-btn ${activeLexSubTab === 'lexicon' ? 'active' : ''}" data-lsub="lexicon">📖 Lexicon (${page.lexicon.length})</button>
          <button type="button" class="subtab-btn ${activeLexSubTab === 'flex-dict' ? 'active' : ''}" data-lsub="flex-dict">📘 FLEx Dictionary & Reversals</button>
        </div>
        <div id="lw-lex-sub-body"></div>
      `;
      body.querySelectorAll('[data-lsub]').forEach((btn) => {
        btn.onclick = () => {
          activeLexSubTab = btn.dataset.lsub;
          renderTabBody(body, outerContainer, page);
        };
      });
      const subHost = body.querySelector('#lw-lex-sub-body');
      const callbacks = buildFlexCallbacks(outerContainer, page);
      if (activeLexSubTab === 'flex-dict' && window.FlexDictionaryUI?.render) {
        window.FlexDictionaryUI.render(subHost, page, callbacks);
      } else {
        subHost.innerHTML = `<div class="card"><h3>📖 Lexicon (${page.lexicon.length})</h3><table><thead><tr><th>Form</th><th>POS</th><th>Gloss</th></tr></thead><tbody>${page.lexicon.map((w) => `<tr><td><strong>${escapeAttr(w.form)}</strong></td><td>${escapeAttr(w.pos || '')}</td><td>${escapeAttr(w.gloss || '')}</td></tr>`).join('')}</tbody></table></div>`;
      }
      return;
    }

    body.innerHTML = `<div class="card"><h3>${escapeAttr(page.languageName)} — ${escapeAttr(activeTab)}</h3><p style="color:var(--muted);font-size:12px;">Code: <code>${escapeAttr(page.glottocodeOrIso)}</code> • Parser: <code>${escapeAttr(page.parserCode)}</code></p></div>`;
  }

  return {
    render,
    syncAllPagesToCatalog,
    syncPageToCatalog,
    ensureLanguageParser,
    buildParserProxyForPage,
    persistLanguageParser
  };
})();