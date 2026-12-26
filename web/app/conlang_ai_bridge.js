// web/app/conlang_ai_bridge.js
// Conlang & Natural-Language AI Bridge backed by window.AiAgentBridge.
// Keeps:
//   1. Unbounded local generation (no max_tokens cap)
//   2. Two-tier context budget (Tier 1: mOWL neighborhood; Tier 2: topic/occurrence overlap)
//   3. Strict per-language / per-conlang isolation (scopeKey, parserCode, grammarConfig, Word2Vec)
//   4. Compiled HPSG syntax guardrails (grammatical, phonotactic, information-structural)
//      injected into systemPrompt + post-generation violation check & auto-repair loop
//   5. Parser-grounded conlang Q&A + re-derived morphemes/glosses + UNK & FLEx proposal queue
//      (lexemes, senses, reversals, and inflection stem-names)
//   6. Actual-language training profiles (respond in real languages & parse fragments)
//   7. Model/subsystem delegation to AiAgentBridge (walks, Word2Vec/mOWL embeddings, parser, ASR, abort)

window.ConlangAiBridge = (() => {
  const DEFAULT_CONFIG = {
    endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
    model: 'Huihui-Qwen3.5-9B-abliterated-GGUF:Q4_K_M',
    temperature: 0.35,
    tier1MowlBudget: 24,
    tier2TopicBudget: 32,
    corpusExampleBudget: 10
  };

  function getConfig() {
    const store = window.StudioStore?.get?.() || {};
    const active = window.AiAgentBridge?.getActiveModel?.();
    const base = {
      ...DEFAULT_CONFIG,
      ...(store.offlineAiConfig && typeof store.offlineAiConfig === 'object' ? store.offlineAiConfig : {})
    };
    if (active) {
      if (active.endpoint) base.endpoint = active.endpoint;
      if (active.modelTag || active.name) base.model = active.modelTag || active.name;
    }
    return base;
  }

  function saveConfig(patch = {}) {
    const store = window.StudioStore?.get?.();
    if (!store) return { ...DEFAULT_CONFIG, ...patch };
    store.offlineAiConfig = { ...getConfig(), ...patch };
    window.StudioStore?.saveNow?.();
    return store.offlineAiConfig;
  }

  function tokenizeWords(text) {
    return String(text || '').toLowerCase().match(/[\p{L}\p{M}’'ʼ-]+/gu) || [];
  }

  function ensureProposalQueue(cl) {
    if (!cl) return [];
    if (!Array.isArray(cl.pendingAiProposals)) cl.pendingAiProposals = [];
    return cl.pendingAiProposals;
  }

  function resolveScopeKey(cl, parser = null, langCode = '') {
    if (window.LanguageWorkspaceAiBridge?.resolveScopeKey) {
      return window.LanguageWorkspaceAiBridge.resolveScopeKey({ conlang: cl, parser });
    }
    if (parser?.mowlInfluence?.scopeKey) return parser.mowlInfluence.scopeKey;
    if (cl?.id) return `conlang:${cl.id}`;
    return `lang:${String(langCode || 'default').toLowerCase()}`;
  }

  function resolveParserCode(cl, parser = null, langCode = '') {
    if (cl && window.LanguageWorkspaceAiBridge?.ensureConlangCode) {
      return window.LanguageWorkspaceAiBridge.ensureConlangCode(cl);
    }
    return String(cl?.parserCode || parser?.parserCode || langCode || cl?.id || 'default').toLowerCase();
  }

  function isYucatecCode(langCode) {
    return /^(yua|yucatec)$/i.test(String(langCode || '').trim());
  }

  function buildGuardrailPromptBlock(parser = null) {
    if (!parser) return '';
    if (window.AiAgentBridge?.getGuardrailSummary) {
      const summary = window.AiAgentBridge.getGuardrailSummary(parser);
      if (summary) return summary;
    }
    if (window.HpsgConstraintCompiler?.summarizeGuardrailsForPrompt) {
      const block = window.HpsgConstraintCompiler.summarizeGuardrailsForPrompt(parser);
      if (block) return `ACTIVE HPSG LANGUAGE GUARDRAILS (MUST OBEY):\n${block}`;
    }

    const lines = [];
    const gram = (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false);
    const phon = (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false);
    const info = (parser.infoStructConstraints || []).filter((c) => c.enabled !== false);

    if (gram.length) {
      lines.push(
        `Grammatical HPSG Guardrails (${gram.length}): ` +
          gram
            .slice(0, 12)
            .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name}${c.requiredFeatures?.length ? ` (req:${c.requiredFeatures.join('.')})` : ''}`)
            .join('; ')
      );
    }
    if (phon.length) {
      lines.push(
        `Phonotactic HPSG Guardrails (${phon.length}): ` +
          phon
            .slice(0, 10)
            .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name}${c.syllableTemplate ? ` (syll:${c.syllableTemplate})` : ''}${c.pattern ? ` (/${c.pattern}/)` : ''}`)
            .join('; ')
      );
    }
    if (info.length) {
      lines.push(
        `Information-Structure HPSG Guardrails (${info.length}): ` +
          info
            .slice(0, 10)
            .map((c) => `[${c.operator || 'REQUIRE'}] ${c.name} (${c.role || 'FOCUS'}${c.position ? `@${c.position}` : ''})`)
            .join('; ')
      );
    }

    return lines.length ? `ACTIVE HPSG LANGUAGE GUARDRAILS (MUST OBEY):\n${lines.join('\n')}` : '';
  }

  function formatGuardrailRepairNote(unknownTokens = [], violations = []) {
    const parts = [];
    if (unknownTokens.length) {
      parts.push(`Unknown tokens in FST: ${unknownTokens.join(', ')}. Use known stems/affixes or include clear proposals.`);
    }
    if (violations.length) {
      const vLines = violations.map((v, idx) => {
        const dom = String(v.domain || 'grammar').toUpperCase();
        const name = v.constraintName || v.constraintId || 'Constraint';
        const hint = v.repairHint ? ` Repair hint: ${v.repairHint}` : '';
        return `${idx + 1}. [${dom}] ${name}: ${v.message}${hint}`;
      });
      parts.push(`HPSG Guardrail Violations (MUST FIX):\n${vLines.join('\n')}`);
    }
    return parts.join('\n\n');
  }

  function normalizeProposalType(raw = {}) {
    const explicit = String(raw.proposalType || raw.kind || raw.type || '').trim().toLowerCase();
    if (/stem/.test(explicit) || (raw.stemName && raw.stemForm)) return 'stem-name';
    if (/rev/.test(explicit) || (raw.reversalForm && (raw.targetForm || raw.form))) return 'reversal';
    if (/sense/.test(explicit) || (raw.senseGloss && (raw.targetForm || raw.form))) return 'sense';
    return 'lexeme';
  }

  function makeProposalDedupKey(p) {
    const pType = normalizeProposalType(p);
    const baseForm = String(p.targetForm || p.form || '').trim().toLowerCase();
    if (pType === 'stem-name') {
      return `stem-name:${baseForm}:${String(p.stemName || '').toLowerCase()}:${String(p.stemForm || '').toLowerCase()}`;
    }
    if (pType === 'reversal') {
      return `reversal:${baseForm}:${String(p.reversalLang || 'en').toLowerCase()}:${String(p.reversalForm || '').toLowerCase()}`;
    }
    if (pType === 'sense') {
      return `sense:${baseForm}:${String(p.senseGloss || p.gloss || '').toLowerCase()}`;
    }
    return `lexeme:${baseForm}`;
  }

  function normalizeStructuredProposal(raw = {}, utterance = '') {
    const proposalType = normalizeProposalType(raw);
    const form = String(raw.form || raw.targetForm || '').trim();
    if (!form) return null;

    if (proposalType === 'stem-name') {
      const stemName = String(raw.stemName || 'Allomorph Stem').trim();
      const stemForm = String(raw.stemForm || '').trim();
      if (!stemForm) return null;
      const features = Array.isArray(raw.features)
        ? raw.features.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
        : String(raw.features || '').split(/[\s,;]+/).map((f) => f.trim().toUpperCase()).filter(Boolean);
      return {
        id: `prop-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        proposalType: 'stem-name',
        form,
        targetForm: form,
        stemName,
        stemForm,
        features,
        pos: String(raw.pos || 'V').toUpperCase(),
        gloss: String(raw.gloss || `${stemName}:${stemForm}`).trim(),
        definition: String(raw.definition || raw.notes || `Stem name "${stemName}" -> ${stemForm}`).trim(),
        sourceUtterance: utterance,
        createdAt: new Date().toISOString()
      };
    }

    if (proposalType === 'reversal') {
      const reversalForm = String(raw.reversalForm || raw.gloss || '').trim();
      if (!reversalForm) return null;
      const reversalLang = String(raw.reversalLang || raw.lang || 'en').trim().toLowerCase();
      return {
        id: `prop-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        proposalType: 'reversal',
        form,
        targetForm: form,
        reversalForm,
        reversalLang,
        pos: String(raw.pos || 'LEX').toUpperCase(),
        gloss: reversalForm,
        definition: String(raw.definition || `Reversal (${reversalLang}): ${reversalForm} -> ${form}`).trim(),
        sourceUtterance: utterance,
        createdAt: new Date().toISOString()
      };
    }

    if (proposalType === 'sense') {
      const senseGloss = String(raw.senseGloss || raw.gloss || '').trim();
      if (!senseGloss) return null;
      return {
        id: `prop-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        proposalType: 'sense',
        form,
        targetForm: form,
        senseGloss,
        pos: String(raw.pos || 'LEX').toUpperCase(),
        gloss: senseGloss,
        definition: String(raw.definition || senseGloss).trim(),
        semanticDomain: raw.semanticDomain || null,
        ontoClass: String(raw.ontoClass || '').trim(),
        sourceUtterance: utterance,
        createdAt: new Date().toISOString()
      };
    }

    return {
      id: `prop-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      proposalType: 'lexeme',
      form,
      lemma: String(raw.lemma || form).trim(),
      pos: String(raw.pos || 'N').toUpperCase(),
      elementType: String(raw.elementType || 'pos').toLowerCase(),
      attachment: String(raw.attachment || ''),
      gloss: String(raw.gloss || form.toUpperCase()).trim(),
      definition: String(raw.definition || 'Auto-proposed from AI bridge').trim(),
      ontoClass: String(raw.ontoClass || '').trim(),
      semanticDomain: raw.semanticDomain || null,
      reversalForm: String(raw.reversalForm || '').trim(),
      reversalLang: String(raw.reversalLang || 'en').trim().toLowerCase(),
      stemName: String(raw.stemName || '').trim(),
      stemForm: String(raw.stemForm || '').trim(),
      features: Array.isArray(raw.features) ? raw.features : [],
      morphemeHint: String(raw.morphemeHint || form).trim(),
      sourceUtterance: utterance,
      createdAt: new Date().toISOString()
    };
  }

  // ==================== ACTUAL-LANGUAGE TRAINING & FRAGMENT PARSING ====================
  function ensureNaturalLangStore() {
    const store = window.StudioStore?.get?.();
    if (!store) return {};
    if (!store.naturalLanguageProfiles || typeof store.naturalLanguageProfiles !== 'object') {
      store.naturalLanguageProfiles = {};
    }
    return store.naturalLanguageProfiles;
  }

  function getNaturalLanguageProfile(langCode) {
    const key = String(langCode || 'en').trim().toLowerCase();
    const map = ensureNaturalLangStore();
    if (!map[key]) {
      map[key] = {
        langCode: key,
        label: key,
        samples: [],
        lexiconHints: [],
        updatedAt: null
      };
    }
    return map[key];
  }

  function trainNaturalLanguageProfile(langCode, { label = '', samples = [], lexiconHints = [] } = {}) {
    const key = String(langCode || 'en').trim().toLowerCase();
    const prof = getNaturalLanguageProfile(key);
    if (label) prof.label = label;

    const existingTexts = new Set(prof.samples.map((s) => s.text.toLowerCase()));
    for (const s of samples) {
      const text = String(s?.text || s || '').trim();
      if (!text || existingTexts.has(text.toLowerCase())) continue;
      existingTexts.add(text.toLowerCase());
      prof.samples.push({
        text,
        gloss: String(s?.gloss || '').trim(),
        translation: String(s?.translation || '').trim(),
        notes: String(s?.notes || '').trim()
      });
    }

    const existingForms = new Set(prof.lexiconHints.map((x) => String(x.form || '').toLowerCase()));
    for (const h of lexiconHints) {
      const form = String(h?.form || '').trim();
      if (!form || existingForms.has(form.toLowerCase())) continue;
      existingForms.add(form.toLowerCase());
      prof.lexiconHints.push({
        form,
        pos: String(h?.pos || 'LEX').toUpperCase(),
        gloss: String(h?.gloss || form).trim()
      });
    }

    prof.updatedAt = new Date().toISOString();
    window.StudioStore?.saveNow?.();
    return prof;
  }

  async function callLocalChat(messages, overrides = {}) {
    const cfg = { ...getConfig(), ...overrides };
    const agent = window.AiAgentBridge;
    const active = agent?.getActiveModel?.();
    const endpoint = overrides.endpoint || active?.endpoint || cfg.endpoint;
    const model = overrides.model || active?.modelTag || active?.name || cfg.model;
    const runId = overrides.runId || `conlang-ai-${Date.now()}`;

    if (agent?.runAgentTurn && !overrides.bypassAgentBridge) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
      const prior = messages.filter((m) => m.role !== 'system').slice(0, -1);
      const res = await agent.runAgentTurn({
        runId,
        message: lastUser,
        history: prior,
        scopeKey: overrides.scopeKey || '',
        conlang: overrides.conlang || null,
        parser: overrides.parser || null,
        langCode: overrides.langCode || '',
        ttlBody: overrides.ttlBody || '',
        mode: overrides.mode || 'conlang-qa'
      });
      if (res?.reply !== undefined) return res.reply;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: overrides.signal,
      body: JSON.stringify({
        model,
        temperature: Number.isFinite(cfg.temperature) ? cfg.temperature : DEFAULT_CONFIG.temperature,
        messages
      })
    });
    if (!res.ok) {
      throw new Error(`Local chat HTTP ${res.status}`);
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || data?.response || '';
  }

  async function generateNaturalLanguageTurn({ langCode, prompt, mode = 'respond', history = [], page = null, parser = null }) {
    const prof = getNaturalLanguageProfile(langCode);
    const scopeKey = page?.id ? `lang:${page.id}` : `lang:${prof.langCode}`;
    const sampleBlock = prof.samples
      .slice(-12)
      .map((s) => `- ${s.text}${s.gloss ? ` | Gloss: ${s.gloss}` : ''}${s.translation ? ` | En: ${s.translation}` : ''}`)
      .join('\n');
    const hintBlock = prof.lexiconHints
      .slice(-40)
      .map((h) => `${h.form}(${h.pos})=${h.gloss}`)
      .join(', ');

    const gCfg = page?.grammarConfig || parser?.syntaxConfig;
    const grammarBlock = gCfg
      ? `Grammar Config: wordOrder=${gCfg.wordOrder || 'unset'}, syllable=${gCfg.syllableTemplate || 'unset'}, phonotactics=${gCfg.phonotacticsRules || 'none'}`
      : '';
    const guardrailBlock = buildGuardrailPromptBlock(parser);

    const systemPrompt = [
      `You are a native-level speaker and linguist trained on real-language samples for "${prof.label}" (${prof.langCode}).`,
      grammarBlock,
      guardrailBlock,
      mode === 'parse-fragment'
        ? 'Task: Parse the user text fragment into morphemes, POS/UD tags, interlinear gloss, and translation.'
        : `Task: Respond naturally in ${prof.label} (${prof.langCode}) while also providing an interlinear gloss and English translation.`,
      sampleBlock ? `Trained Samples:\n${sampleBlock}` : '',
      hintBlock ? `Trained Lexicon Hints: ${hintBlock}` : '',
      'Return JSON: {"utterance":"...","morphemes":"...","gloss":"...","translation":"...","notes":"..."}'
    ].filter(Boolean).join('\n');

    const raw = await callLocalChat(
      [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: prompt }
      ],
      { scopeKey, parser, langCode: prof.langCode, mode: mode === 'parse-fragment' ? 'gloss-syntax' : 'agent' }
    );
    const parsed = safeParseJson(raw) || { utterance: String(raw || '').trim(), gloss: '', translation: '' };

    const targetText = parsed.utterance || prompt;
    const fstCheck =
      window.AiAgentBridge?.parseAndGloss?.(targetText, {
        parser,
        langCode: prof.langCode,
        scopeKey
      }) ||
      (isYucatecCode(prof.langCode) && window.ApertiumYuaImporter?.glossYucatecText
        ? window.ApertiumYuaImporter.glossYucatecText(targetText, parser || null)
        : null);

    const guardrailReport =
      fstCheck?.guardrailReport ||
      (parser && fstCheck && window.AiAgentBridge?.evaluateGuardrailReport
        ? window.AiAgentBridge.evaluateGuardrailReport(parser, fstCheck)
        : null);

    return { ...parsed, scopeKey, fstCheck, guardrailReport, profile: prof };
  }

  // ==================== TWO-TIER CONTEXT + PARSER VERIFICATION ====================
  function getMowlNeighborhood(cl, parser, topicTokens, scopeKey = '') {
    const out = new Set();
    const effScope = scopeKey || resolveScopeKey(cl, parser);
    const corpus = window.MowlCorpusStore?.getCorpus?.(effScope);
    for (const b of corpus?.lexicalBindings || []) {
      const f = String(b.form || '').toLowerCase();
      const g = String(b.gloss || '').toLowerCase();
      const c = String(b.ontoClass || '').toLowerCase();
      if (topicTokens.has(f) || [...topicTokens].some((t) => g.includes(t) || c.includes(t))) {
        if (b.ontoClass) out.add(c);
        if (b.ontoProperty) out.add(String(b.ontoProperty).toLowerCase());
        if (f) out.add(f);
      }
    }

    const embCtx = window.AiAgentBridge?.getEmbeddingContext?.(effScope, parser, [...topicTokens]);
    if (embCtx?.neighbors) {
      for (const hits of Object.values(embCtx.neighbors)) {
        for (const h of hits || []) {
          const rawItem = h?.item ?? h;
          const term = typeof rawItem === 'string' ? rawItem : rawItem?.symbol || rawItem?.term || rawItem?.label;
          if (term) out.add(String(term).toLowerCase());
        }
      }
    }
    return [...out];
  }

  function buildTwoTierContext(cl, parser, { topicText = '', budget = {}, scopeKey = '' } = {}) {
    const cfg = getConfig();
    const t1Cap = Math.max(0, Number(budget.tier1MowlBudget ?? cfg.tier1MowlBudget));
    const t2Cap = Math.max(0, Number(budget.tier2TopicBudget ?? cfg.tier2TopicBudget));
    const corpCap = Math.max(0, Number(budget.corpusExampleBudget ?? cfg.corpusExampleBudget));

    const effScope = scopeKey || resolveScopeKey(cl, parser);
    const topicTokens = new Set(tokenizeWords(topicText));
    const mowlNeighborhood = getMowlNeighborhood(cl, parser, topicTokens, effScope);
    const mowlSet = new Set(mowlNeighborhood);

    const occMap = new Map();
    const corpusLines = [
      ...(cl?.textCorpusLines || []).map((t) => ({ text: t, translation: '' })),
      ...(cl?.parallelCorpus || []),
      ...(parser?.corpusTexts || [])
    ];
    for (const doc of corpusLines) {
      for (const tok of tokenizeWords(doc.text || '')) occMap.set(tok, (occMap.get(tok) || 0) + 1);
    }

    const pool = Array.isArray(cl?.lexicon) && cl.lexicon.length ? cl.lexicon : parser?.lexicon || [];
    const tier1 = [];
    const tier2 = [];

    for (const entry of pool) {
      const form = String(entry.form || entry.lemma || '').trim();
      if (!form) continue;
      const fLow = form.toLowerCase();
      const gToks = tokenizeWords(`${entry.gloss || ''} ${entry.definition || ''}`);
      const occ = occMap.get(fLow) || Number(entry.occurrences || 0);
      const inMowl =
        mowlSet.has(fLow) ||
        (entry.ontoClass && mowlSet.has(String(entry.ontoClass).toLowerCase())) ||
        gToks.some((t) => mowlSet.has(t));
      const overlap = (topicTokens.has(fLow) ? 6 : 0) + gToks.filter((t) => topicTokens.has(t)).length * 2.5;
      const scored = { entry, score: overlap * 10 + occ * 2 + (inMowl ? 20 : 0) };
      if (inMowl) tier1.push(scored);
      else tier2.push(scored);
    }

    tier1.sort((a, b) => b.score - a.score);
    tier2.sort((a, b) => b.score - a.score);

    const picked1 = tier1.slice(0, t1Cap);
    const picked2 = tier2.slice(0, t2Cap + Math.max(0, t1Cap - picked1.length));

    const corpus = corpusLines
      .map((c) => ({ c, hits: [...topicTokens].filter((t) => `${c.text || ''} ${c.translation || ''}`.toLowerCase().includes(t)).length }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, corpCap)
      .map((x) => x.c);

    return {
      scopeKey: effScope,
      tier1: picked1.map((x) => x.entry),
      tier2: picked2.map((x) => x.entry),
      corpus,
      mowlNeighborhood,
      stats: { tier1Used: picked1.length, tier1Budget: t1Cap, tier2Used: picked2.length, tier2Budget: t2Cap, corpusUsed: corpus.length }
    };
  }

  function verifyWithMultilevelParser(cl, parser, utterance, modelProposals = []) {
    const scopeKey = resolveScopeKey(cl, parser);
    const parserCode = resolveParserCode(cl, parser);
    const bridged = window.AiAgentBridge?.parseAndGloss?.(utterance, {
      conlang: cl,
      parser,
      langCode: parserCode,
      scopeKey
    });
    const parseRes =
      bridged?.tokens && window.ConlangParserCore?.parseMultilevel
        ? window.ConlangParserCore.parseMultilevel(parser, utterance)
        : bridged || null;

    const guardrailReport =
      parseRes?.guardrailReport ||
      (parser && parseRes && window.AiAgentBridge?.evaluateGuardrailReport
        ? window.AiAgentBridge.evaluateGuardrailReport(parser, parseRes)
        : null);

    if (parseRes && guardrailReport && !parseRes.guardrailReport) {
      parseRes.guardrailReport = guardrailReport;
    }

    const hintMap = new Map();
    const structuredModelProposals = [];
    for (const rawProp of Array.isArray(modelProposals) ? modelProposals : []) {
      const norm = normalizeStructuredProposal(rawProp, utterance);
      if (!norm) continue;
      if (norm.proposalType === 'lexeme') {
        hintMap.set(norm.form.toLowerCase(), norm);
      } else {
        structuredModelProposals.push(norm);
      }
    }

    const unknownTokens = [];
    const newProposals = [];
    const seenDedup = new Set();

    // 1. Flag UNK tokens from parser and merge any matching lexeme hints
    for (const tok of parseRes?.tokens || []) {
      if (tok.pos === 'PUNCT') continue;
      if (tok.pos !== 'UNK' && !(tok.tags || []).includes('UNK')) continue;
      const surface = String(tok.surface || '').trim();
      const key = surface.toLowerCase();
      if (!surface || unknownTokens.includes(key)) continue;
      unknownTokens.push(key);
      const hint = hintMap.get(key) || {};
      const prop = normalizeStructuredProposal(
        {
          ...hint,
          proposalType: 'lexeme',
          form: surface,
          lemma: String(hint.lemma || surface).trim(),
          pos: String(hint.pos || 'N').toUpperCase(),
          elementType: String(hint.elementType || 'pos').toLowerCase(),
          attachment: String(hint.attachment || ''),
          gloss: String(hint.gloss || key.toUpperCase()).trim(),
          definition: String(hint.definition || 'Auto-proposed from AI bridge').trim(),
          morphemeHint: (tok.morphemes || []).join('-')
        },
        utterance
      );
      if (prop) {
        const dk = makeProposalDedupKey(prop);
        seenDedup.add(dk);
        newProposals.push(prop);
      }
    }

    // 2. Also accept explicit FLEx sense, reversal, stem-name, or standalone lexeme proposals
    for (const sp of structuredModelProposals) {
      const dk = makeProposalDedupKey(sp);
      if (seenDedup.has(dk)) continue;
      seenDedup.add(dk);
      newProposals.push(sp);
    }

    for (const [k, hint] of hintMap.entries()) {
      if (unknownTokens.includes(k)) continue;
      const dk = makeProposalDedupKey(hint);
      if (seenDedup.has(dk)) continue;
      seenDedup.add(dk);
      newProposals.push(hint);
    }

    return {
      parseRes,
      guardrailReport,
      phoneticSegmentation: parseRes?.phoneticSegmentation || '',
      morphemeLine: parseRes?.morphemeLine || '',
      glossLine: parseRes?.glossLine || '',
      translationLine: parseRes?.translationLine || '',
      syntaxTree: parseRes?.syntaxTree || null,
      spans: parseRes?.spans || { idioms: [], constructions: [], speechActs: [] },
      unknownTokens,
      newProposals
    };
  }

  function enqueueProposals(cl, proposals = []) {
    const queue = ensureProposalQueue(cl);
    const existingLexForms = new Set(
      (cl.lexicon || []).map((x) => `lexeme:${String(x.form || '').toLowerCase()}`)
    );
    const queuedKeys = new Set(queue.map((q) => makeProposalDedupKey(q)));
    const added = [];

    for (const raw of proposals) {
      const p = raw?.proposalType ? raw : normalizeStructuredProposal(raw, raw?.sourceUtterance || '');
      if (!p) continue;
      const dk = makeProposalDedupKey(p);
      if (queuedKeys.has(dk)) continue;
      if (p.proposalType === 'lexeme' && existingLexForms.has(dk)) continue;
      queuedKeys.add(dk);
      queue.unshift(p);
      added.push(p);
    }
    if (added.length) window.StudioStore?.saveNow?.();
    return added;
  }

  function findLexiconEntry(cl, targetForm) {
    const low = String(targetForm || '').trim().toLowerCase();
    if (!low || !Array.isArray(cl?.lexicon)) return null;
    return (
      cl.lexicon.find((e) => String(e.form || '').trim().toLowerCase() === low) ||
      cl.lexicon.find((e) => String(e.lemma || '').trim().toLowerCase() === low) ||
      null
    );
  }

  function approveProposal(cl, parser, proposalId, overrides = {}) {
    const queue = ensureProposalQueue(cl);
    const idx = queue.findIndex((p) => p.id === proposalId);
    if (idx < 0) return null;
    const prop = { ...queue[idx], ...overrides };
    queue.splice(idx, 1);

    const flexCore = window.FlexDictionaryCore;
    flexCore?.ensureTargetState?.(cl);
    const pType = normalizeProposalType(prop);

    // Handle FLEx Sense, Reversal, or Stem-Name proposals on an existing (or newly scaffolded) entry
    if (pType === 'sense' || pType === 'reversal' || pType === 'stem-name') {
      let targetEntry = findLexiconEntry(cl, prop.targetForm || prop.form);
      if (!targetEntry) {
        targetEntry = {
          id: `lx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          form: prop.targetForm || prop.form,
          lemma: (prop.targetForm || prop.form).replace(/^-+|-+$|^=+|=+$/g, ''),
          ipa: '',
          variants: [],
          elementType: 'pos',
          attachment: '',
          pos: (prop.pos || 'LEX').toUpperCase(),
          rrg: { syntacticNode: null, rrgLayer: 'CORE', macrorole: 'NONE', peripheryType: null },
          gloss: prop.senseGloss || prop.reversalForm || prop.gloss || prop.form,
          definition: prop.definition || '',
          ontoClass: prop.ontoClass || '',
          ontoProperty: '',
          glossSpec: { partOfSpeech: (prop.pos || 'LEX').toUpperCase() },
          avm: { type: 'pos', tag: '', rows: [] }
        };
        cl.lexicon.unshift(targetEntry);
      }

      const fm = flexCore?.ensureEntryFlexMeta
        ? flexCore.ensureEntryFlexMeta(targetEntry)
        : (targetEntry.flexMeta = targetEntry.flexMeta || { senses: [], stemNames: [], etymology: {}, cvPattern: '', mediaRefs: [], customFields: [] });

      if (pType === 'sense') {
        const sGloss = String(prop.senseGloss || prop.gloss || '').trim();
        const nextNum = (fm.senses?.length || 0) + 1;
        fm.senses.push({
          id: `sns-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          senseNumber: nextNum,
          gloss: sGloss,
          definition: String(prop.definition || sGloss).trim(),
          pos: String(prop.pos || targetEntry.pos || 'LEX').toUpperCase(),
          semanticDomains: prop.semanticDomain
            ? [prop.semanticDomain]
            : prop.ontoClass
            ? [{ code: '0', name: prop.ontoClass, owlClass: prop.ontoClass }]
            : [],
          reversals: sGloss ? [{ lang: 'en', form: sGloss }] : [],
          examples: []
        });
        if (!targetEntry.gloss) targetEntry.gloss = sGloss;
      } else if (pType === 'reversal') {
        const revForm = String(prop.reversalForm || prop.gloss || '').trim();
        const revLang = String(prop.reversalLang || 'en').trim().toLowerCase();
        if (!fm.senses.length) {
          fm.senses.push({
            id: `sns-${Date.now()}`,
            senseNumber: 1,
            gloss: targetEntry.gloss || revForm,
            definition: targetEntry.definition || '',
            pos: targetEntry.pos || 'LEX',
            semanticDomains: [],
            reversals: [],
            examples: []
          });
        }
        if (revForm && !fm.senses[0].reversals.some((r) => r.form.toLowerCase() === revForm.toLowerCase() && (r.lang || 'en') === revLang)) {
          fm.senses[0].reversals.push({ lang: revLang, form: revForm });
        }
      } else if (pType === 'stem-name') {
        const sName = String(prop.stemName || 'Allomorph Stem').trim();
        const sForm = String(prop.stemForm || '').trim();
        const sFeats = Array.isArray(prop.features)
          ? prop.features
          : String(prop.features || '').split(/[\s,;]+/).filter(Boolean);
        if (flexCore?.addStemName) {
          flexCore.addStemName(cl, targetEntry, {
            name: sName,
            stemForm: sForm,
            features: sFeats,
            notes: prop.definition || ''
          });
        } else {
          fm.stemNames.push({
            id: `stem-${Date.now()}`,
            name: sName,
            stemForm: sForm,
            features: sFeats.map((f) => f.toUpperCase()),
            notes: prop.definition || ''
          });
        }
      }

      if (parser && window.ConlangMorphLexiconFst?.addLexeme) {
        window.ConlangMorphLexiconFst.addLexeme(parser, targetEntry);
        cl.parserState = parser;
      }
      window.ConlangLexiconUI?.syncLexemeToMowl?.(cl, targetEntry);
      window.StudioStore?.saveNow?.();
      return targetEntry;
    }

    // Default: Full Lexeme proposal (with optional embedded FLEx fields)
    const entry = {
      id: `lx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      form: prop.form,
      lemma: prop.lemma || prop.form,
      ipa: '',
      variants: [],
      elementType: prop.elementType || 'pos',
      attachment: prop.attachment || '',
      pos: (prop.pos || 'N').toUpperCase(),
      rrg: { syntacticNode: null, rrgLayer: 'CORE', macrorole: 'NONE', peripheryType: null },
      gloss: prop.gloss || prop.form,
      definition: prop.definition || '',
      ontoClass: prop.ontoClass || '',
      ontoProperty: '',
      glossSpec: { partOfSpeech: (prop.pos || 'N').toUpperCase() },
      avm: { type: prop.elementType || 'pos', tag: '', rows: [] }
    };

    if (flexCore?.ensureEntryFlexMeta) {
      const fm = flexCore.ensureEntryFlexMeta(entry);
      if (prop.reversalForm) {
        fm.senses[0].reversals.push({ lang: prop.reversalLang || 'en', form: prop.reversalForm });
      }
      if (prop.semanticDomain) {
        fm.senses[0].semanticDomains.push(prop.semanticDomain);
      }
      if (prop.stemName && prop.stemForm) {
        flexCore.addStemName(cl, entry, {
          name: prop.stemName,
          stemForm: prop.stemForm,
          features: prop.features || []
        });
      }
    }

    cl.lexicon.unshift(entry);
    if (parser && window.ConlangMorphLexiconFst?.addLexeme) {
      window.ConlangMorphLexiconFst.addLexeme(parser, entry);
      cl.parserState = parser;
    }
    window.ConlangLexiconUI?.syncLexemeToMowl?.(cl, entry);
    window.StudioStore?.saveNow?.();
    return entry;
  }

  function rejectProposal(cl, proposalId) {
    const queue = ensureProposalQueue(cl);
    const before = queue.length;
    cl.pendingAiProposals = queue.filter((p) => p.id !== proposalId);
    if (cl.pendingAiProposals.length !== before) {
      window.StudioStore?.saveNow?.();
      return true;
    }
    return false;
  }

  async function generateConlangTurn({ cl, parser, mode = 'ask-question', userInput = '', history = [], budget = {}, maxRetries = 2 }) {
    const scopeKey = resolveScopeKey(cl, parser);
    const parserCode = resolveParserCode(cl, parser);
    const gCfg = cl?.grammarConfig || parser?.syntaxConfig || {};
    const guardrailBlock = buildGuardrailPromptBlock(parser);
    const ctx = buildTwoTierContext(cl, parser, {
      topicText: `${userInput} ${history.slice(-2).map((m) => m.content).join(' ')}`,
      budget,
      scopeKey
    });
    const userParse = userInput ? verifyWithMultilevelParser(cl, parser, userInput) : null;
    if (userParse?.newProposals?.length) enqueueProposals(cl, userParse.newProposals);

    const systemPrompt = [
      `You are an offline conlang tutor for "${cl?.name || parser?.name || 'Conlang'}" [${parserCode} | ${scopeKey}]. Mode: ${mode}.`,
      `Grammar Config: wordOrder=${gCfg.wordOrder || 'unset'}, syllable=${gCfg.syllableTemplate || 'unset'}, phonotactics=${gCfg.phonotacticsRules || 'none'}.`,
      guardrailBlock,
      `Tier-1 Lexicon (mOWL): ${ctx.tier1.map((e) => `${e.form}:${e.pos}=${e.gloss}`).join(' | ') || 'none'}`,
      `Tier-2 Lexicon (Topic/Freq): ${ctx.tier2.map((e) => `${e.form}:${e.pos}=${e.gloss}`).join(' | ') || 'none'}`,
      `Corpus: ${ctx.corpus.map((c) => `${c.text} => ${c.translation || ''}`).join(' | ') || 'none'}`,
      'Return JSON: {"utterance":"...","translation":"...","proposals":[{"proposalType":"lexeme|sense|reversal|stem-name","form":"...","pos":"N","gloss":"...","senseGloss":"...","reversalForm":"...","stemName":"...","stemForm":"...","features":["IRR"]}]}'
    ].filter(Boolean).join('\n');

    let repairNote = '';
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const raw = await callLocalChat(
        [
          { role: 'system', content: systemPrompt },
          ...history,
          ...(userInput ? [{ role: 'user', content: userInput }] : []),
          ...(repairNote ? [{ role: 'user', content: repairNote }] : [])
        ],
        { scopeKey, conlang: cl, parser, langCode: parserCode, mode: 'conlang-qa' }
      );
      const draft = safeParseJson(raw) || { utterance: String(raw || '').trim(), translation: '', proposals: [] };
      if (!draft.utterance) continue;

      const verified = verifyWithMultilevelParser(cl, parser, draft.utterance, draft.proposals);
      const guardrailViolations = verified.parseRes?.guardrailReport?.violations || verified.guardrailReport?.violations || [];
      const hasUnk = verified.unknownTokens.length > 0;
      const hasGuardrailErrors = guardrailViolations.length > 0;

      if ((!hasUnk && !hasGuardrailErrors) || attempt === maxRetries) {
        const queued = enqueueProposals(cl, verified.newProposals);
        return {
          scopeKey,
          parserCode,
          utterance: draft.utterance,
          translation: draft.translation || verified.translationLine,
          verified,
          guardrailReport: verified.parseRes?.guardrailReport || verified.guardrailReport || null,
          attempts: attempt + 1,
          userParse,
          queuedProposals: queued,
          contextStats: ctx.stats
        };
      }

      repairNote = formatGuardrailRepairNote(verified.unknownTokens, guardrailViolations);
    }
    return null;
  }

  async function chatAsWorkspaceAgent({ message, history = [], activeConlang = null, activeParser = null, budget = {} }) {
    const store = window.StudioStore?.get?.() || {};
    const scopeKey = activeConlang ? resolveScopeKey(activeConlang, activeParser) : '';
    const parserCode = activeConlang ? resolveParserCode(activeConlang, activeParser) : '';
    const ctx = activeConlang ? buildTwoTierContext(activeConlang, activeParser, { topicText: message, budget, scopeKey }) : null;
    const guardrailBlock = buildGuardrailPromptBlock(activeParser);
    const systemPrompt = [
      'You are the AI agent inside Typology Index Desktop.',
      `Conlangs: ${(store.conlangs || []).map((c) => c.name).join(', ') || 'none'}.`,
      activeConlang
        ? `Active Conlang: ${activeConlang.name} [${parserCode} | ${scopeKey}]. Tier-1 mOWL: ${ctx.tier1.map((e) => e.form).join(', ')}. Tier-2 Topic: ${ctx.tier2.map((e) => e.form).join(', ')}.`
        : '',
      guardrailBlock
    ].filter(Boolean).join('\n');

    const reply = await callLocalChat(
      [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: message }
      ],
      { scopeKey, conlang: activeConlang, parser: activeParser, langCode: parserCode, mode: 'agent' }
    );

    let queuedProposals = [];
    const embeddedJson = safeParseJson(reply);
    if (activeConlang && Array.isArray(embeddedJson?.proposals) && embeddedJson.proposals.length) {
      const normalized = embeddedJson.proposals
        .map((p) => normalizeStructuredProposal(p, message.slice(0, 120)))
        .filter(Boolean);
      queuedProposals = enqueueProposals(activeConlang, normalized);
    }

    return { reply, scopeKey, parserCode, queuedProposals, contextStats: ctx?.stats || null };
  }

  function cancelRun(runId) {
    return window.AiAgentBridge?.cancelRun?.(runId) || false;
  }

  function safeParseJson(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch { return null; }
  }

  return {
    DEFAULT_CONFIG,
    getConfig,
    saveConfig,
    ensureProposalQueue,
    resolveScopeKey,
    resolveParserCode,
    buildGuardrailPromptBlock,
    formatGuardrailRepairNote,
    normalizeProposalType,
    normalizeStructuredProposal,
    getNaturalLanguageProfile,
    trainNaturalLanguageProfile,
    generateNaturalLanguageTurn,
    buildTwoTierContext,
    verifyWithMultilevelParser,
    enqueueProposals,
    approveProposal,
    rejectProposal,
    generateConlangTurn,
    chatAsWorkspaceAgent,
    cancelRun
  };
})();