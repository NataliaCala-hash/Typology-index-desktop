// web/app/ai_agent_bridge.js
// Model-agnostic AI Agent & Import Bridge.
// Works even before any AI model is downloaded on the PC, and binds:
//   1. mOWL random walks (MowlRandomWalker / MowlGraphProjector)
//   2. Word2Vec + mOWL embeddings (ConlangParserCore / SharedLanguageStudioCore / MowlEmbeddingTrainer)
//   3. Parsing (interlinear glossing + syntax via ConlangParserCore / ConlangFstCgParser / gated ApertiumYuaImporter)
//   4. HPSG Syntax Guardrails (grammatical, phonotactic & information-structural constraints via HpsgConstraintCompiler)
//   5. ASR & phone/word alignment transcription models (pluggable Electron IPC / HTTP adapters with AbortSignal)
//   6. FLEx dictionary metadata summaries (senses, reversals, semantic domains, LIFT/SFM, concordance)

window.AiAgentBridge = (() => {
  const STORAGE_KEY = 'typology_ai_agent_registry_v1';
  const activeControllers = new Map(); // runId -> AbortController

  const DEFAULT_REGISTRY = {
    activeModelId: null,
    models: [],
    bindings: {
      mowlWalks: {
        enabled: true,
        walker: 'MowlRandomWalker',
        projector: 'MowlGraphProjector',
        config: { numWalks: 15, walkLength: 10, seed: 42 }
      },
      embeddings: {
        enabled: true,
        wordSource: 'ConlangParserCore',
        mowlSource: 'MowlEmbeddingTrainer'
      },
      parser: {
        enabled: true,
        conlangParser: 'ConlangFstCgParser',
        yucatecImporter: 'ApertiumYuaImporter',
        rederiveGloss: true
      },
      syntaxGuardrails: {
        enabled: true,
        enforceGrammar: true,
        enforcePhonotactics: true,
        enforceInfoStructure: true,
        strictRepair: true
      },
      asr: {
        enabled: true,
        providerId: null,
        mode: 'external-adapter'
      },
      phoneAlignment: {
        enabled: true,
        providerId: null,
        mode: 'textgrid-or-adapter'
      },
      flexDictionary: {
        enabled: true,
        core: 'FlexDictionaryCore',
        layoutMode: 'lexeme'
      }
    }
  };

  let state = loadRegistry();

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeRegistry(saved) {
    return {
      ...structuredCloneSafe(DEFAULT_REGISTRY),
      ...(saved || {}),
      models: Array.isArray(saved?.models) ? saved.models : [],
      bindings: {
        ...structuredCloneSafe(DEFAULT_REGISTRY.bindings),
        ...(saved?.bindings || {}),
        mowlWalks: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.mowlWalks),
          ...(saved?.bindings?.mowlWalks || {}),
          config: {
            ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.mowlWalks.config),
            ...(saved?.bindings?.mowlWalks?.config || {})
          }
        },
        embeddings: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.embeddings),
          ...(saved?.bindings?.embeddings || {})
        },
        parser: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.parser),
          ...(saved?.bindings?.parser || {})
        },
        syntaxGuardrails: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.syntaxGuardrails),
          ...(saved?.bindings?.syntaxGuardrails || {})
        },
        asr: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.asr),
          ...(saved?.bindings?.asr || {})
        },
        phoneAlignment: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.phoneAlignment),
          ...(saved?.bindings?.phoneAlignment || {})
        },
        flexDictionary: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.flexDictionary),
          ...(saved?.bindings?.flexDictionary || {})
        }
      }
    };
  }

  function loadRegistry() {
    try {
      const store = window.StudioStore?.get?.();
      if (store?.aiAgentRegistry && typeof store.aiAgentRegistry === 'object') {
        return mergeRegistry(store.aiAgentRegistry);
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return mergeRegistry(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return structuredCloneSafe(DEFAULT_REGISTRY);
  }

  function saveRegistry() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
    const store = window.StudioStore?.get?.();
    if (store) {
      store.aiAgentRegistry = structuredCloneSafe(state);
      window.StudioStore?.saveNow?.();
    }
  }

  function resolveLangKey({ conlang = null, parser = null, scopeKey = '', langCode = '' } = {}) {
    if (window.SharedLanguageStudioCore?.resolveLanguageKey) {
      const key = window.SharedLanguageStudioCore.resolveLanguageKey(conlang || { parserCode: langCode }, parser);
      if (key && key !== 'default') return key;
    }
    if (langCode) return String(langCode).trim().toLowerCase();
    if (parser?.languageCode) return String(parser.languageCode).trim().toLowerCase();
    if (parser?.conlangId) return String(parser.conlangId).trim().toLowerCase();
    if (scopeKey) return String(scopeKey).trim().toLowerCase();
    return 'default';
  }

  function resolveScopeKey({ conlang = null, parser = null, scopeKey = '', langCode = '' } = {}) {
    if (scopeKey) return String(scopeKey).trim();
    if (parser?.mowlInfluence?.scopeKey) return String(parser.mowlInfluence.scopeKey).trim();
    if (conlang?.id) return `conlang:${conlang.id}`;
    const key = resolveLangKey({ conlang, parser, scopeKey, langCode });
    return `lang:${key}`;
  }

  function resolveActiveParser({ conlang = null, parser = null, langKey = '', scopeKey = '' } = {}) {
    if (parser) return parser;
    if (conlang && window.ConlangFstCgParser?.getParserForConlang) {
      return window.ConlangFstCgParser.getParserForConlang(conlang.id, {
        name: conlang.name,
        languageCode: langKey,
        scopeKey
      });
    }
    if (conlang && window.ConlangParserCore?.getParserForConlang) {
      return window.ConlangParserCore.getParserForConlang(conlang.id, {
        name: conlang.name,
        languageCode: langKey,
        scopeKey
      });
    }
    return null;
  }

  // ==================== MODEL REGISTRY & BINDINGS ====================

  function listModels() {
    return [...state.models];
  }

  function getActiveModel() {
    return state.models.find((m) => m.id === state.activeModelId) || null;
  }

  function setActiveModel(modelId) {
    if (!modelId) {
      state.activeModelId = null;
      saveRegistry();
      return null;
    }
    if (state.models.some((m) => m.id === modelId)) {
      state.activeModelId = modelId;
      saveRegistry();
      return getActiveModel();
    }
    return null;
  }

  function importAiModel(manifest = {}) {
    const id = String(manifest.id || `ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const record = {
      id,
      name: String(manifest.name || manifest.modelTag || 'Imported AI').trim(),
      provider: String(manifest.provider || 'openai-compatible').trim(),
      endpoint: String(manifest.endpoint || '').trim(),
      alignmentEndpoint: String(manifest.alignmentEndpoint || '').trim(),
      modelTag: String(manifest.modelTag || manifest.name || '').trim(),
      localPath: String(manifest.localPath || '').trim(),
      capabilities: {
        chat: manifest.capabilities?.chat !== false,
        gloss: manifest.capabilities?.gloss !== false,
        syntax: manifest.capabilities?.syntax !== false,
        asr: Boolean(manifest.capabilities?.asr),
        phoneAlignment: Boolean(manifest.capabilities?.phoneAlignment),
        embeddings: Boolean(manifest.capabilities?.embeddings),
        flexDictionary: manifest.capabilities?.flexDictionary !== false
      },
      importedAt: new Date().toISOString(),
      meta: manifest.meta || {}
    };

    const idx = state.models.findIndex((m) => m.id === id);
    if (idx >= 0) state.models[idx] = record;
    else state.models.unshift(record);

    if (!state.activeModelId) state.activeModelId = id;
    if (record.capabilities.asr && !state.bindings.asr.providerId) {
      state.bindings.asr.providerId = id;
    }
    if (record.capabilities.phoneAlignment && !state.bindings.phoneAlignment.providerId) {
      state.bindings.phoneAlignment.providerId = id;
    }
    saveRegistry();
    return record;
  }

  function removeModel(modelId) {
    state.models = state.models.filter((m) => m.id !== modelId);
    if (state.activeModelId === modelId) {
      state.activeModelId = state.models[0]?.id || null;
    }
    if (state.bindings.asr.providerId === modelId) {
      state.bindings.asr.providerId = null;
    }
    if (state.bindings.phoneAlignment.providerId === modelId) {
      state.bindings.phoneAlignment.providerId = null;
    }
    saveRegistry();
  }

  function setAsrProvider(modelId) {
    state.bindings.asr.providerId = modelId || null;
    saveRegistry();
    return getBindings().asr;
  }

  function setPhoneAlignmentProvider(modelId) {
    state.bindings.phoneAlignment.providerId = modelId || null;
    saveRegistry();
    return getBindings().phoneAlignment;
  }

  function getBindings() {
    return structuredCloneSafe(state.bindings);
  }

  function updateBindings(patch = {}) {
    state.bindings = mergeRegistry({ bindings: { ...state.bindings, ...patch } }).bindings;
    saveRegistry();
    return getBindings();
  }

  // ==================== RUN CANCELLATION ====================

  function cancelRun(runId) {
    const ctrl = activeControllers.get(runId);
    if (ctrl) {
      ctrl.abort();
      activeControllers.delete(runId);
      return true;
    }
    return false;
  }

  function cancelAllRuns() {
    let count = 0;
    for (const [id, ctrl] of activeControllers.entries()) {
      ctrl.abort();
      activeControllers.delete(id);
      count++;
    }
    return count;
  }

  function listActiveRuns() {
    return [...activeControllers.keys()];
  }

  // ==================== HPSG SYNTAX GUARDRAILS ====================

  /**
   * Serializes active HPSG grammatical, phonotactic, and information-structural
   * constraints from a per-language parser into deterministic system-prompt rules.
   */
  function getGuardrailSummary(parser = null, overrides = {}) {
    const cfg = { ...state.bindings.syntaxGuardrails, ...overrides };
    if (!cfg.enabled || !parser) return '';

    if (window.HpsgConstraintCompiler?.summarizeGuardrailsForPrompt) {
      const promptBlock = window.HpsgConstraintCompiler.summarizeGuardrailsForPrompt(parser, {
        enforceGrammar: cfg.enforceGrammar,
        enforcePhonotactics: cfg.enforcePhonotactics,
        enforceInfoStructure: cfg.enforceInfoStructure
      });
      if (promptBlock) {
        return `ACTIVE HPSG LANGUAGE GUARDRAILS (MUST OBEY):\n${promptBlock}`;
      }
      return '';
    }

    const lines = [];
    if (cfg.enforceGrammar) {
      const gram = (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false);
      if (gram.length) {
        lines.push(
          `Grammatical HPSG Guardrails (${gram.length}): ` +
            gram
              .slice(0, 12)
              .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name}${c.requiredFeatures?.length ? ` (req:${c.requiredFeatures.join('.')})` : ''}`)
              .join('; ')
        );
      }
    }
    if (cfg.enforcePhonotactics) {
      const phon = (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false);
      if (phon.length) {
        lines.push(
          `Phonotactic HPSG Guardrails (${phon.length}): ` +
            phon
              .slice(0, 10)
              .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name}${c.syllableTemplate ? ` (syll:${c.syllableTemplate})` : ''}${c.pattern ? ` (/${c.pattern}/)` : ''}`)
              .join('; ')
        );
      }
    }
    if (cfg.enforceInfoStructure) {
      const info = (parser.infoStructConstraints || []).filter((c) => c.enabled !== false);
      if (info.length) {
        lines.push(
          `Information-Structure HPSG Guardrails (${info.length}): ` +
            info
              .slice(0, 10)
              .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name} (${c.role || 'FOCUS'}${c.position ? `@${c.position}` : ''})`)
              .join('; ')
        );
      }
    }
    return lines.length ? `ACTIVE HPSG LANGUAGE GUARDRAILS (MUST OBEY):\n${lines.join('\n')}` : '';
  }

  function evaluateGuardrailReport(parser, parseResult, overrides = {}) {
    const cfg = { ...state.bindings.syntaxGuardrails, ...overrides };
    if (!cfg.enabled || !parser || !parseResult) {
      return {
        enabled: Boolean(cfg.enabled),
        passed: true,
        activeCounts: { grammar: 0, phonotactics: 0, infoStructure: 0, total: 0 },
        violations: []
      };
    }

    const rawReport = window.HpsgConstraintCompiler?.validateParseAgainstGuardrails
      ? window.HpsgConstraintCompiler.validateParseAgainstGuardrails(parser, parseResult)
      : parseResult.guardrailReport || {
          passed: true,
          activeCounts: { grammar: 0, phonotactics: 0, infoStructure: 0, total: 0 },
          violations: []
        };

    const filteredViolations = (rawReport.violations || []).filter((v) => {
      if (v.domain === 'grammar' && !cfg.enforceGrammar) return false;
      if (v.domain === 'phonotactics' && !cfg.enforcePhonotactics) return false;
      if (v.domain === 'info-structure' && !cfg.enforceInfoStructure) return false;
      return true;
    });

    return {
      enabled: true,
      passed: filteredViolations.length === 0,
      activeCounts: rawReport.activeCounts || { grammar: 0, phonotactics: 0, infoStructure: 0, total: 0 },
      violations: filteredViolations
    };
  }

  // ==================== FLEX DICTIONARY SUMMARY ====================

  function getFlexDictionaryContext(conlang = null, parser = null, analysisLang = 'en') {
    const flexCore = window.FlexDictionaryCore;
    const target = conlang || parser || null;
    const entries = Array.isArray(conlang?.lexicon)
      ? conlang.lexicon
      : Array.isArray(parser?.lexicon)
      ? parser.lexicon
      : [];

    let reversalCount = 0;
    let domainCount = 0;
    let stemNameCount = 0;
    let senseCount = 0;
    const domainKeys = new Set();
    const reversalKeys = new Set();

    if (flexCore?.buildReversalIndex && entries.length) {
      const revIndex = flexCore.buildReversalIndex({ lexicon: entries, dictionaryConfig: { analysisLang } }, analysisLang);
      reversalCount = revIndex.length;
    }

    for (const e of entries) {
      const fm = e?.flexMeta;
      const senses = Array.isArray(fm?.senses) ? fm.senses : [];
      senseCount += senses.length || (e?.gloss ? 1 : 0);
      stemNameCount += Array.isArray(fm?.stemNames) ? fm.stemNames.length : 0;

      for (const s of senses) {
        for (const r of s?.reversals || []) {
          if (r?.form) reversalKeys.add(`${r.lang || analysisLang}:${String(r.form).toLowerCase()}`);
        }
        for (const d of s?.semanticDomains || []) {
          const dk = `${d?.code || ''}|${d?.name || ''}|${d?.owlClass || ''}`.toLowerCase();
          if (dk.replace(/\|/g, '')) domainKeys.add(dk);
        }
      }
      if (e?.ontoClass) domainKeys.add(String(e.ontoClass).toLowerCase());
    }

    if (!reversalCount) reversalCount = reversalKeys.size;
    domainCount = domainKeys.size;

    const interlinearCount = Array.isArray(conlang?.interlinearTexts) ? conlang.interlinearTexts.length : 0;
    const layoutMode = conlang?.dictionaryConfig?.layoutMode || state.bindings.flexDictionary.layoutMode || 'lexeme';

    return {
      enabled: Boolean(state.bindings.flexDictionary.enabled),
      available: Boolean(flexCore),
      layoutMode,
      entryCount: entries.length,
      senseCount,
      reversalCount,
      domainCount,
      stemNameCount,
      interlinearCount,
      hasTarget: Boolean(target)
    };
  }

  // ==================== BOUND SUBSYSTEM HOOKS ====================

  function runMowlWalks(ttlOrGraph, opts = {}) {
    if (!state.bindings.mowlWalks.enabled) return { enabled: false, walks: [], stats: null };
    const cfg = { ...state.bindings.mowlWalks.config, ...opts };
    let graph = ttlOrGraph;
    if (typeof ttlOrGraph === 'string' && window.MowlGraphProjector?.projectFromTurtle) {
      graph = window.MowlGraphProjector.projectFromTurtle(ttlOrGraph, {
        ontologyName: opts.scopeKey || 'active-ontology',
        scopeKey: opts.scopeKey || 'default',
        bidirectional: true
      });
    }
    if (!graph || !window.MowlRandomWalker?.generateWalks) {
      return { enabled: true, available: false, walks: [], stats: null };
    }
    const result = window.MowlRandomWalker.generateWalks(graph, cfg);
    return { enabled: true, available: true, ...result };
  }

  function getEmbeddingContext(scopeKey, parser = null, tokens = []) {
    if (!state.bindings.embeddings.enabled) return { enabled: false, wordVectors: 0, mowlReady: false };
    const vectors = parser?.embeddings?.vectors || {};
    const wordVectors = Object.keys(vectors).length;
    const trainer = window.MowlEmbeddingTrainer;
    const mowlReady = Boolean(trainer && scopeKey && trainer.getModel?.(scopeKey));
    const neighbors = {};

    const core = window.ConlangParserCore;
    for (const tok of (tokens || []).slice(0, 8)) {
      const low = String(tok || '').toLowerCase();
      if (!low) continue;
      const hits = [];

      if (mowlReady && trainer?.nearestNeighbors) {
        const mowlHits = trainer.nearestNeighbors(scopeKey, low, 3) || [];
        for (const h of mowlHits) hits.push({ source: 'mowl', item: h });
      }

      if (vectors[low] && core?.cosineSimilarity) {
        const scored = Object.entries(vectors)
          .filter(([k]) => k !== low)
          .map(([k, v]) => ({ term: k, score: core.cosineSimilarity(vectors[low], v) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 3);
        for (const s of scored) hits.push({ source: 'word2vec', item: s });
      }
      neighbors[low] = hits;
    }

    return { enabled: true, scopeKey, wordVectors, mowlReady, neighbors };
  }

  function parseAndGloss(text, { conlang = null, parser = null, langCode = '', scopeKey = '', alignments = null, features = null } = {}) {
    const langKey = resolveLangKey({ conlang, parser, scopeKey, langCode });
    const effectiveScope = resolveScopeKey({ conlang, parser, scopeKey, langCode });
    if (!state.bindings.parser.enabled) return { enabled: false, langKey, scopeKey: effectiveScope, input: text };

    // Strictly gate ApertiumYuaImporter to Yucatec Maya (yua) when no custom conlang overrides it
    if (!conlang && /^(yua|yucatec)$/i.test(langKey) && window.ApertiumYuaImporter?.glossYucatecText) {
      const yua = window.ApertiumYuaImporter.glossYucatecText(text, parser || null);
      return { engine: 'ApertiumYuaImporter', langKey, scopeKey: effectiveScope, input: text, ...yua };
    }

    const core = window.ConlangParserCore;
    const fstApi = window.ConlangFstCgParser;
    const activeParser = resolveActiveParser({ conlang, parser, langKey, scopeKey: effectiveScope });

    if (activeParser && core?.parseMultilevel) {
      const parsed = core.parseMultilevel(activeParser, text, { alignments, features });
      const unknownTokens = (parsed?.tokens || [])
        .filter((t) => t.pos === 'UNK' || (t.tags || []).includes('UNK'))
        .map((t) => t.surface);
      return { engine: 'ConlangParserCore', langKey, scopeKey: effectiveScope, unknownTokens, ...parsed };
    }

    if (activeParser && fstApi?.parseAndGloss) {
      const parsed = fstApi.parseAndGloss(activeParser, text);
      const unknownTokens = (parsed?.tokens || [])
        .filter((t) => t.pos === 'UNK' || (t.tags || []).includes('UNK'))
        .map((t) => t.surface);
      return { engine: 'ConlangFstCgParser', langKey, scopeKey: effectiveScope, input: text, unknownTokens, ...parsed };
    }

    const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
    return { engine: 'fallback-tokenizer', langKey, scopeKey: effectiveScope, input: text, tokens, unknownTokens: tokens };
  }

  async function transcribeAudio({ audioRef = null, interval = null, langKey = '', signal = null } = {}) {
    if (!state.bindings.asr.enabled) {
      return { ok: false, disabled: true, langKey, reason: 'ASR binding is disabled.' };
    }
    const asrCfg = state.bindings.asr;
    const asrModel = state.models.find((m) => m.id === asrCfg.providerId) || getActiveModel();

    if (typeof window.typologyDesktop?.transcribeAudio === 'function') {
      return window.typologyDesktop.transcribeAudio({ audioRef, interval, langKey, model: asrModel });
    }

    if (asrModel?.endpoint && asrModel?.capabilities?.asr) {
      const res = await fetch(asrModel.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ model: asrModel.modelTag, langKey, audioRef, interval })
      });
      if (!res.ok) {
        return { ok: false, langKey, error: `ASR HTTP ${res.status}` };
      }
      return res.json();
    }

    return {
      ok: false,
      offlineStub: true,
      langKey,
      reason: 'No ASR model or Electron transcriber is currently downloaded/bound on this PC.',
      interval: interval || null
    };
  }

  async function alignPhonesAndWords({ audioRef = null, transcript = '', rawTextGrid = '', langKey = '', signal = null } = {}) {
    if (!state.bindings.phoneAlignment.enabled) {
      return { ok: false, disabled: true, langKey, alignments: [], reason: 'Phone alignment binding is disabled.' };
    }
    const alignCfg = state.bindings.phoneAlignment;
    const alignModel = state.models.find((m) => m.id === alignCfg.providerId) || getActiveModel();

    if (rawTextGrid && window.SharedLanguageStudioCore?.parseTextGrid) {
      const rows = window.SharedLanguageStudioCore.parseTextGrid(rawTextGrid);
      const alignments = rows.map((r, i) => ({
        index: i,
        unit: r.l2 || r.gloss || `seg-${i}`,
        kind: 'word',
        xmin: r.xmin,
        xmax: r.xmax,
        confidence: 1
      }));
      return { ok: true, source: 'textgrid', langKey, alignments };
    }

    if (typeof window.typologyDesktop?.alignPhones === 'function') {
      return window.typologyDesktop.alignPhones({ audioRef, transcript, langKey, model: alignModel });
    }

    const endpoint = alignModel?.alignmentEndpoint || (alignModel?.capabilities?.phoneAlignment ? alignModel?.endpoint : '');
    if (endpoint) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ model: alignModel?.modelTag || alignModel?.name, langKey, audioRef, transcript })
      });
      if (!res.ok) {
        return { ok: false, langKey, alignments: [], error: `Alignment HTTP ${res.status}` };
      }
      return res.json();
    }

    return {
      ok: false,
      offlineStub: true,
      langKey,
      alignments: [],
      reason: 'No phone/word alignment adapter or TextGrid is bound on this PC.'
    };
  }

  // ==================== UNIFIED AGENT EXECUTION ====================

  async function runAgentTurn({
    runId = `run-${Date.now()}`,
    message = '',
    history = [],
    scopeKey = '',
    conlang = null,
    parser = null,
    langCode = '',
    ttlBody = '',
    audioInterval = null,
    alignments = null,
    guardrailOverrides = null,
    mode = 'agent'
  }) {
    const controller = new AbortController();
    activeControllers.set(runId, controller);
    const langKey = resolveLangKey({ conlang, parser, scopeKey, langCode });
    const effectiveScope = resolveScopeKey({ conlang, parser, scopeKey, langCode });
    const activeParser = resolveActiveParser({ conlang, parser, langKey, scopeKey: effectiveScope });
    const flexContext = getFlexDictionaryContext(conlang, activeParser);

    try {
      let transcript = message;
      let asrResult = null;
      if (audioInterval || mode === 'asr-gloss') {
        asrResult = await transcribeAudio({
          interval: audioInterval,
          langKey,
          signal: controller.signal
        });
        if (asrResult?.text) transcript = asrResult.text;
      }

      let alignmentResult = null;
      let effectiveAlignments = Array.isArray(alignments) ? alignments : null;
      if (mode === 'align-phones' || (audioInterval && state.bindings.phoneAlignment.enabled && !effectiveAlignments)) {
        alignmentResult = await alignPhonesAndWords({
          audioRef: audioInterval?.audioRef || null,
          transcript,
          langKey,
          signal: controller.signal
        });
        if (Array.isArray(alignmentResult?.alignments) && alignmentResult.alignments.length) {
          effectiveAlignments = alignmentResult.alignments;
        }
      }

      const parseResult = parseAndGloss(transcript, {
        conlang,
        parser: activeParser,
        langCode: langKey,
        scopeKey: effectiveScope,
        alignments: effectiveAlignments
      });
      const inputGuardrailReport = evaluateGuardrailReport(activeParser, parseResult, guardrailOverrides || {});
      const guardrailPrompt = getGuardrailSummary(activeParser, guardrailOverrides || {});
      const walkResult = ttlBody
        ? runMowlWalks(ttlBody, { scopeKey: effectiveScope })
        : { enabled: state.bindings.mowlWalks.enabled, walks: [] };
      const embContext = getEmbeddingContext(effectiveScope, activeParser, parseResult?.unknownTokens || []);

      const model = getActiveModel();
      if (!model || !model.endpoint) {
        return {
          ok: false,
          runId,
          langKey,
          scopeKey: effectiveScope,
          noModelDownloaded: true,
          reply: `No AI model is currently imported/reachable on this PC. Per-language parser (${langKey}), HPSG syntax guardrails (${inputGuardrailReport.activeCounts?.total || 0} active), Word2Vec/mOWL embeddings (${embContext.wordVectors || 0} terms), FLEx dictionary (${flexContext.entryCount} entries, ${flexContext.reversalCount} reversals, ${flexContext.domainCount} domains), and ASR/alignment bindings remain active.`,
          asrResult,
          alignmentResult,
          flexContext,
          parseResult,
          guardrailReport: inputGuardrailReport,
          walkResult,
          embContext
        };
      }

      const systemPrompt = [
        'You are the Typology Index Desktop AI Agent.',
        `Active Language Scope: ${langKey} (${effectiveScope}).`,
        `Bound subsystems -> mOWL walks: ${walkResult.stats?.totalSequences || 0} seqs, word embeddings: ${embContext.wordVectors || 0} terms, FLEx dictionary: ${flexContext.entryCount} entries / ${flexContext.reversalCount} reversals / ${flexContext.domainCount} domains, parser UNKs: ${(parseResult.unknownTokens || []).join(', ') || 'none'}.`,
        guardrailPrompt,
        parseResult.glossLine ? `Parser morphemes/gloss: ${parseResult.morphemeLine || ''} // ${parseResult.glossLine}` : ''
      ].filter(Boolean).join('\n');

      const payload = {
        model: model.modelTag || model.name,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history,
          { role: 'user', content: transcript }
        ]
      };

      const res = await fetch(model.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error(`Model endpoint returned HTTP ${res.status}`);
      }
      const data = await res.json();
      const reply = data?.choices?.[0]?.message?.content || data?.response || '';

      const postParse = state.bindings.parser.rederiveGloss
        ? parseAndGloss(reply, { conlang, parser: activeParser, langCode: langKey, scopeKey: effectiveScope })
        : null;

      const guardrailReport = postParse
        ? evaluateGuardrailReport(activeParser, postParse, guardrailOverrides || {})
        : inputGuardrailReport;

      return {
        ok: true,
        runId,
        langKey,
        scopeKey: effectiveScope,
        model,
        reply,
        asrResult,
        alignmentResult,
        flexContext,
        parseResult,
        postParse,
        guardrailReport,
        walkResult,
        embContext
      };
    } catch (err) {
      return {
        ok: false,
        runId,
        langKey,
        scopeKey: effectiveScope,
        aborted: err?.name === 'AbortError',
        error: String(err?.message || err)
      };
    } finally {
      activeControllers.delete(runId);
    }
  }

  function getStatusSummary(scopeKey = '', parser = null, conlang = null) {
    const active = getActiveModel();
    const langKey = resolveLangKey({ conlang, parser, scopeKey });
    const effectiveScope = resolveScopeKey({ conlang, parser, scopeKey });
    const activeParser = resolveActiveParser({ conlang, parser, langKey, scopeKey: effectiveScope });
    const flexDictionary = getFlexDictionaryContext(conlang, activeParser);
    const gramCount = (activeParser?.hpsgAvmConstraints || []).filter((c) => c.enabled !== false).length;
    const phonCount = (activeParser?.phonotacticsConstraints || []).filter((c) => c.enabled !== false).length;
    const infoCount = (activeParser?.infoStructConstraints || []).filter((c) => c.enabled !== false).length;

    return {
      hasImportedModel: Boolean(active),
      activeModel: active,
      langKey,
      scopeKey: effectiveScope,
      modelCount: state.models.length,
      activeRuns: activeControllers.size,
      bindings: getBindings(),
      embeddings: getEmbeddingContext(effectiveScope, activeParser),
      flexDictionary,
      syntaxGuardrails: {
        enabled: Boolean(state.bindings.syntaxGuardrails.enabled),
        grammarCount: gramCount,
        phonotacticsCount: phonCount,
        infoStructureCount: infoCount,
        totalActive: gramCount + phonCount + infoCount
      },
      capabilities: {
        chat: Boolean(active?.capabilities?.chat ?? true),
        gloss: Boolean(state.bindings.parser.enabled),
        syntax: Boolean(window.ConlangParserCore || window.ConlangFstCgParser),
        syntaxGuardrails: Boolean(state.bindings.syntaxGuardrails.enabled && window.HpsgConstraintCompiler),
        asr: Boolean(state.bindings.asr.enabled && (state.bindings.asr.providerId || active?.capabilities?.asr || typeof window.typologyDesktop?.transcribeAudio === 'function')),
        phoneAlignment: Boolean(state.bindings.phoneAlignment.enabled && (state.bindings.phoneAlignment.providerId || active?.capabilities?.phoneAlignment || typeof window.typologyDesktop?.alignPhones === 'function' || window.SharedLanguageStudioCore?.parseTextGrid)),
        embeddings: Boolean(state.bindings.embeddings.enabled),
        mowlWalks: Boolean(state.bindings.mowlWalks.enabled && window.MowlRandomWalker),
        flexDictionary: flexDictionary.available
      },
      modules: {
        SharedLanguageStudioCore: Boolean(window.SharedLanguageStudioCore),
        ConlangParserCore: Boolean(window.ConlangParserCore),
        ConlangFstCgParser: Boolean(window.ConlangFstCgParser),
        HpsgConstraintCompiler: Boolean(window.HpsgConstraintCompiler),
        MowlRandomWalker: Boolean(window.MowlRandomWalker),
        MowlEmbeddingTrainer: Boolean(window.MowlEmbeddingTrainer),
        ApertiumYuaImporter: Boolean(window.ApertiumYuaImporter),
        FlexDictionaryCore: Boolean(window.FlexDictionaryCore)
      }
    };
  }

  return {
    importAiModel,
    removeModel,
    listModels,
    getActiveModel,
    setActiveModel,
    setAsrProvider,
    setPhoneAlignmentProvider,
    getBindings,
    updateBindings,
    resolveLangKey,
    resolveScopeKey,
    getGuardrailSummary,
    evaluateGuardrailReport,
    getFlexDictionaryContext,
    runMowlWalks,
    getEmbeddingContext,
    parseAndGloss,
    transcribeAudio,
    alignPhonesAndWords,
    runAgentTurn,
    cancelRun,
    cancelAllRuns,
    listActiveRuns,
    getStatusSummary
  };
})();