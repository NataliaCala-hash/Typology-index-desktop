// web/app/ai_agent_bridge.js
// Model-agnostic AI Agent & Import Bridge.
// Works even before any AI model is downloaded on the PC, and binds:
//   1. mOWL random walks (MowlRandomWalker / MowlGraphProjector)
//   2. Word2Vec + mOWL embeddings (ConlangParserCore / SharedLanguageStudioCore / MowlEmbeddingTrainer)
//   3. Parsing (interlinear glossing + syntax via ConlangParserCore / ConlangFstCgParser / gated ApertiumYuaImporter)
//   4. ASR transcription models (pluggable Electron IPC / HTTP adapters with AbortSignal)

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
      asr: {
        enabled: true,
        providerId: null,
        mode: 'external-adapter'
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
        asr: {
          ...structuredCloneSafe(DEFAULT_REGISTRY.bindings.asr),
          ...(saved?.bindings?.asr || {})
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
      modelTag: String(manifest.modelTag || manifest.name || '').trim(),
      localPath: String(manifest.localPath || '').trim(),
      capabilities: {
        chat: manifest.capabilities?.chat !== false,
        gloss: manifest.capabilities?.gloss !== false,
        syntax: manifest.capabilities?.syntax !== false,
        asr: Boolean(manifest.capabilities?.asr),
        embeddings: Boolean(manifest.capabilities?.embeddings)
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
    saveRegistry();
  }

  function setAsrProvider(modelId) {
    state.bindings.asr.providerId = modelId || null;
    saveRegistry();
    return getBindings().asr;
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

  function parseAndGloss(text, { conlang = null, parser = null, langCode = '', scopeKey = '' } = {}) {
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
    const activeParser =
      parser ||
      (conlang && fstApi?.getParserForConlang
        ? fstApi.getParserForConlang(conlang.id, { name: conlang.name, languageCode: langKey, scopeKey: effectiveScope })
        : null);

    if (activeParser && core?.parseMultilevel) {
      const parsed = core.parseMultilevel(activeParser, text);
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
    mode = 'agent'
  }) {
    const controller = new AbortController();
    activeControllers.set(runId, controller);
    const langKey = resolveLangKey({ conlang, parser, scopeKey, langCode });
    const effectiveScope = resolveScopeKey({ conlang, parser, scopeKey, langCode });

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

      const parseResult = parseAndGloss(transcript, {
        conlang,
        parser,
        langCode: langKey,
        scopeKey: effectiveScope
      });
      const walkResult = ttlBody
        ? runMowlWalks(ttlBody, { scopeKey: effectiveScope })
        : { enabled: state.bindings.mowlWalks.enabled, walks: [] };
      const embContext = getEmbeddingContext(effectiveScope, parser, parseResult?.unknownTokens || []);

      const model = getActiveModel();
      if (!model || !model.endpoint) {
        return {
          ok: false,
          runId,
          langKey,
          scopeKey: effectiveScope,
          noModelDownloaded: true,
          reply: `No AI model is currently imported/reachable on this PC. Per-language parser (${langKey}), Word2Vec/mOWL embeddings (${embContext.wordVectors || 0} terms), and ASR bindings remain active.`,
          asrResult,
          parseResult,
          walkResult,
          embContext
        };
      }

      const systemPrompt = [
        'You are the Typology Index Desktop AI Agent.',
        `Active Language Scope: ${langKey} (${effectiveScope}).`,
        `Bound subsystems -> mOWL walks: ${walkResult.stats?.totalSequences || 0} seqs, word embeddings: ${embContext.wordVectors || 0} terms, parser UNKs: ${(parseResult.unknownTokens || []).join(', ') || 'none'}.`,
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
        ? parseAndGloss(reply, { conlang, parser, langCode: langKey, scopeKey: effectiveScope })
        : null;

      return {
        ok: true,
        runId,
        langKey,
        scopeKey: effectiveScope,
        model,
        reply,
        asrResult,
        parseResult,
        postParse,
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
    return {
      hasImportedModel: Boolean(active),
      activeModel: active,
      langKey,
      scopeKey: effectiveScope,
      modelCount: state.models.length,
      activeRuns: activeControllers.size,
      bindings: getBindings(),
      embeddings: getEmbeddingContext(effectiveScope, parser),
      modules: {
        SharedLanguageStudioCore: Boolean(window.SharedLanguageStudioCore),
        ConlangParserCore: Boolean(window.ConlangParserCore),
        ConlangFstCgParser: Boolean(window.ConlangFstCgParser),
        MowlRandomWalker: Boolean(window.MowlRandomWalker),
        MowlEmbeddingTrainer: Boolean(window.MowlEmbeddingTrainer),
        ApertiumYuaImporter: Boolean(window.ApertiumYuaImporter)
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
    getBindings,
    updateBindings,
    resolveLangKey,
    resolveScopeKey,
    runMowlWalks,
    getEmbeddingContext,
    parseAndGloss,
    transcribeAudio,
    runAgentTurn,
    cancelRun,
    cancelAllRuns,
    listActiveRuns,
    getStatusSummary
  };
})();