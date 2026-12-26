// web/app/language_workspace_ai_bridge.js
// Seamless AI integration helper for Conlang Studio & Language Learning Workspace.
// Ensures:
//   1. Every conlang has a persisted parser/language code (cl.parserCode / cl.languageCode).
//   2. Every natural language page keeps its code synced across page, profile (voiceLang),
//      parser (parserCode), SharedLanguageStudioCore config, and mOWL scopeKey.
//   3. Compiled HPSG constraints (grammatical, phonotactic, information-structural) from
//      each language page's isolated parser are forwarded into
//      ConlangAiBridge.generateNaturalLanguageTurn() and AiAgentBridge.runAgentTurn().
//   4. ApertiumYuaImporter is never invoked for non-Yucatec languages or custom conlangs.
//   5. Shared practice turns, glossing, morphemic/phonetic segmentation, guardrail
//      verification, and ASR/TextGrid alignment stay strictly per-language.

window.LanguageWorkspaceAiBridge = (() => {
  function slugCode(raw, fallback = 'lng') {
    const clean = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return clean || fallback;
  }

  function isYucatecMaya(pageOrConlang) {
    if (!pageOrConlang || typeof pageOrConlang !== 'object') return false;
    if (pageOrConlang.id === 'lang-page-yucatec-maya-yua') return true;
    const code = String(pageOrConlang.glottocodeOrIso || pageOrConlang.languageCode || '')
      .trim()
      .toLowerCase();
    if (code === 'yua') return true;
    const hay = `${pageOrConlang.languageName || ''} ${pageOrConlang.name || ''} ${pageOrConlang.familyCode || ''}`.toLowerCase();
    return /\b(yucatec|maya|maaya t’aan|maaya t'aan)\b/.test(hay);
  }

  function resolveScopeKey({ page = null, conlang = null, parser = null } = {}) {
    if (conlang?.id) {
      return window.MowlCorpusStore?.makeScopeKey?.('conlang', conlang.id) || `conlang:${conlang.id}`;
    }
    if (page?.id) {
      return window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    }
    if (parser?.mowlInfluence?.scopeKey) return parser.mowlInfluence.scopeKey;
    if (parser?.conlangId) return `conlang:${parser.conlangId}`;
    return 'lang:default';
  }

  function resolveActiveParser({ page = null, conlang = null, parser = null } = {}) {
    if (parser) return parser;
    if (conlang) {
      if (window.StudioConlang?.ensureConlangParser) {
        return window.StudioConlang.ensureConlangParser(conlang);
      }
      if (conlang.parserState) return conlang.parserState;
      if (window.ConlangParserCore?.getParserForConlang) {
        return window.ConlangParserCore.getParserForConlang(conlang.id, {
          name: conlang.name,
          languageCode: conlang.parserCode || conlang.languageCode,
          scopeKey: resolveScopeKey({ conlang })
        });
      }
    }
    if (page) {
      if (window.StudioLanguageWorkspace?.buildParserProxyForPage) {
        return window.StudioLanguageWorkspace.buildParserProxyForPage(page);
      }
      if (window.StudioLanguageWorkspace?.ensureLanguageParser) {
        return window.StudioLanguageWorkspace.ensureLanguageParser(page);
      }
      if (page.parserState) return page.parserState;
      if (window.ConlangParserCore?.getParserForConlang) {
        return window.ConlangParserCore.getParserForConlang(page.id, {
          name: page.languageName,
          languageCode: page.glottocodeOrIso || page.languageCode,
          parserCode: page.parserCode,
          scopeKey: resolveScopeKey({ page })
        });
      }
    }
    return null;
  }

  function getCompiledHpsgConstraints(parser = null) {
    if (!parser) {
      return {
        grammar: [],
        phonotactics: [],
        infoStructure: [],
        totalActive: 0,
        promptSummary: ''
      };
    }
    const grammar = (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false);
    const phonotactics = (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false);
    const infoStructure = (parser.infoStructConstraints || []).filter((c) => c.enabled !== false);
    const promptSummary =
      window.AiAgentBridge?.getGuardrailSummary?.(parser) ||
      window.HpsgConstraintCompiler?.summarizeGuardrailsForPrompt?.(parser) ||
      '';

    return {
      grammar,
      phonotactics,
      infoStructure,
      totalActive: grammar.length + phonotactics.length + infoStructure.length,
      promptSummary
    };
  }

  function ensureConlangCode(cl) {
    if (!cl || typeof cl !== 'object') return 'conlang';
    window.SharedLanguageStudioCore?.ensureConfig?.(cl);

    if (!cl.parserCode) {
      cl.parserCode = slugCode(cl.code || cl.iso || cl.name, `cl-${String(cl.id || 'x').slice(-6)}`);
    }
    if (!cl.languageCode) cl.languageCode = cl.parserCode;
    if (cl.word2vec && typeof cl.word2vec === 'object') {
      cl.word2vec.langKey = cl.parserCode;
    }
    if (cl.parserState && typeof cl.parserState === 'object') {
      cl.parserState.languageCode = cl.languageCode;
      cl.parserState.parserCode = cl.parserCode;
      cl.parserState.mowlInfluence = {
        ...(cl.parserState.mowlInfluence || {}),
        scopeKey: resolveScopeKey({ conlang: cl, parser: cl.parserState })
      };
    }
    return cl.parserCode;
  }

  function ensureLanguageCodes(page) {
    if (!page || typeof page !== 'object') {
      return { code: 'und', profileCode: 'und', parserCode: 'und-parser', scopeKey: 'lang:default' };
    }
    window.SharedLanguageStudioCore?.ensureConfig?.(page);

    const isYua = isYucatecMaya(page);
    const code =
      String(page.glottocodeOrIso || page.languageCode || (isYua ? 'yua' : '')).trim() ||
      slugCode(page.languageName, 'und');

    page.glottocodeOrIso = code;
    page.languageCode = code;

    if (!page.practiceSession || typeof page.practiceSession !== 'object') {
      page.practiceSession = { voiceLang: code, history: [] };
    }
    if (!page.practiceSession.voiceLang) {
      page.practiceSession.voiceLang = code;
    }

    const profileCode = page.practiceSession.voiceLang || code;
    const parserCode = page.parserCode || `${slugCode(code, 'und')}-parser`;
    page.parserCode = parserCode;

    if (page.word2vec && typeof page.word2vec === 'object') {
      page.word2vec.langKey = code;
    }

    const scopeKey = resolveScopeKey({ page, parser: page.parserState });
    if (page.parserState && typeof page.parserState === 'object') {
      page.parserState.languageCode = code;
      page.parserState.parserCode = parserCode;
      page.parserState.mowlInfluence = {
        ...(page.parserState.mowlInfluence || {}),
        scopeKey
      };
    }

    if (window.ConlangAiBridge?.getNaturalLanguageProfile) {
      const prof = window.ConlangAiBridge.getNaturalLanguageProfile(profileCode);
      if (page.languageName && (!prof.label || prof.label === prof.langCode)) {
        prof.label = page.languageName;
      }
    }

    return { code, profileCode, parserCode, scopeKey };
  }

  function segmentText(text, { page = null, conlang = null, parser = null } = {}) {
    const raw = String(text || '').trim();
    const isConlang = Boolean(conlang);
    const isYua = !isConlang && isYucatecMaya(page);
    const activeParser = resolveActiveParser({ page, conlang, parser });
    const langCode = isConlang
      ? ensureConlangCode(conlang)
      : page
      ? ensureLanguageCodes(page).code
      : 'und';
    const scopeKey = resolveScopeKey({ page, conlang, parser: activeParser });

    const bridgeParse = window.AiAgentBridge?.parseAndGloss?.(raw, {
      conlang,
      parser: activeParser,
      langCode: isYua ? 'yua' : langCode,
      scopeKey
    });

    const core = window.ConlangParserCore;
    const mult = core?.parseMultilevel && activeParser ? core.parseMultilevel(activeParser, raw) : null;

    const tokens = mult?.tokens || bridgeParse?.tokens || [];
    const morphemes =
      mult?.morphemeLine ||
      bridgeParse?.morphemeLine ||
      tokens.map((t) => (Array.isArray(t.morphemes) ? t.morphemes.join('-') : t.morphemes || t.surface)).join(' ');

    const phonetic =
      mult?.phoneticSegmentation ||
      bridgeParse?.phoneticSegmentation ||
      tokens
        .filter((t) => t.pos !== 'PUNCT')
        .map((t) => t.phonology?.ipa || t.surface)
        .join(' ');

    const gloss =
      mult?.glossLine ||
      bridgeParse?.glossLine ||
      tokens.map((t) => (Array.isArray(t.glossParts) ? t.glossParts.join('.') : t.gloss || t.surface)).join(' ');

    const unknownTokens = tokens
      .filter((t) => t.pos === 'UNK' || (t.tags || []).includes('UNK'))
      .map((t) => t.surface);

    const target = conlang || page;
    const translationLine =
      mult?.translationLine ||
      bridgeParse?.translationLine ||
      (target && window.SharedLanguageStudioCore?.translateBidirectional
        ? window.SharedLanguageStudioCore.translateBidirectional(target, activeParser, raw, 'l2-to-en').output
        : '');

    const guardrailReport =
      mult?.guardrailReport ||
      bridgeParse?.guardrailReport ||
      (activeParser && window.AiAgentBridge?.evaluateGuardrailReport
        ? window.AiAgentBridge.evaluateGuardrailReport(activeParser, mult || bridgeParse)
        : null);

    return {
      langCode,
      scopeKey,
      input: raw,
      morphemeLine: morphemes,
      phoneticSegmentation: phonetic,
      glossLine: gloss,
      translationLine,
      unknownTokens,
      tokens,
      guardrailReport,
      syntaxTreesByFormalism: mult?.syntaxTreesByFormalism || bridgeParse?.syntaxTreesByFormalism || null,
      rawBridge: bridgeParse,
      rawMultilevel: mult
    };
  }

  async function alignAsrTextGrid({
    intervals = [],
    rawTextGrid = '',
    page = null,
    conlang = null,
    parser = null,
    feedWord2Vec = true,
    signal = null
  } = {}) {
    const target = conlang || page;
    const activeParser = resolveActiveParser({ page, conlang, parser });
    const scopeKey = resolveScopeKey({ page, conlang, parser: activeParser });
    const langKey = conlang
      ? ensureConlangCode(conlang)
      : page
      ? ensureLanguageCodes(page).code
      : 'und';

    const shared = window.SharedLanguageStudioCore;
    let parsedIntervals = Array.isArray(intervals) ? [...intervals] : [];
    if (!parsedIntervals.length && rawTextGrid && shared?.parseTextGrid) {
      parsedIntervals = shared.parseTextGrid(rawTextGrid).map((r) => ({
        xmin: r.xmin,
        xmax: r.xmax,
        tier: 'tx',
        text: r.l2,
        gloss: r.gloss,
        en: r.en
      }));
    }

    if (feedWord2Vec && target && rawTextGrid && shared?.importTextGridAsCorpus) {
      shared.importTextGridAsCorpus(target, rawTextGrid, 'asr-align', activeParser);
      shared.syncAllSubsystems(target, activeParser, scopeKey);
    }

    const aligned = [];
    for (let i = 0; i < parsedIntervals.length; i++) {
      const iv = parsedIntervals[i] || {};
      let transcript = String(iv.text || iv.transcription || iv.l2 || '').trim();
      let asrMeta = null;

      if (!transcript && window.AiAgentBridge?.transcribeAudio) {
        asrMeta = await window.AiAgentBridge.transcribeAudio({
          audioRef: iv.audioRef || null,
          langKey,
          interval: { start: iv.start ?? iv.xmin ?? 0, end: iv.end ?? iv.xmax ?? 0, tier: iv.tier || 'tx' },
          signal
        });
        if (asrMeta?.text) transcript = String(asrMeta.text).trim();
      }

      const seg = segmentText(transcript, { page, conlang, parser: activeParser });
      aligned.push({
        index: i,
        xmin: Number(iv.xmin ?? iv.start ?? 0),
        xmax: Number(iv.xmax ?? iv.end ?? 0),
        tier: iv.tier || 'tx',
        transcript,
        asrMeta,
        ...seg
      });
    }

    if (feedWord2Vec && target && shared?.addWord2VecTexts) {
      const lines = aligned.map((a) => a.transcript).filter(Boolean);
      if (lines.length) {
        shared.addWord2VecTexts(target, lines, { parser: activeParser, autoTrain: true });
        shared.syncAllSubsystems(target, activeParser, scopeKey);
      }
    }

    return aligned;
  }

  /**
   * Forwards a language page's (or conlang's) isolated parser and compiled HPSG
   * constraints directly into AiAgentBridge.runAgentTurn().
   */
  async function runAgentTurnForPage({
    page = null,
    conlang = null,
    parser = null,
    message = '',
    history = [],
    mode = 'agent',
    ttlBody = '',
    alignments = null,
    guardrailOverrides = null
  } = {}) {
    const activeParser = resolveActiveParser({ page, conlang, parser });
    const scopeKey = resolveScopeKey({ page, conlang, parser: activeParser });
    const langCode = conlang
      ? ensureConlangCode(conlang)
      : page
      ? ensureLanguageCodes(page).code
      : 'und';
    const hpsgConstraints = getCompiledHpsgConstraints(activeParser);

    if (window.SharedLanguageStudioCore?.syncAllSubsystems && (conlang || page)) {
      window.SharedLanguageStudioCore.syncAllSubsystems(conlang || page, activeParser, scopeKey);
    }

    if (!window.AiAgentBridge?.runAgentTurn) {
      return {
        ok: false,
        langKey: langCode,
        scopeKey,
        hpsgConstraints,
        error: 'AiAgentBridge is not loaded.'
      };
    }

    const res = await window.AiAgentBridge.runAgentTurn({
      message,
      history,
      scopeKey,
      conlang: conlang || null,
      parser: activeParser,
      langCode,
      ttlBody,
      alignments,
      guardrailOverrides: {
        enabled: true,
        ...(guardrailOverrides || {})
      },
      mode
    });

    return {
      ...res,
      hpsgConstraints
    };
  }

  async function runPracticeTurn({
    mode = 'ask-question',
    prompt = '',
    history = [],
    page = null,
    conlang = null,
    parser = null,
    guardrailOverrides = null
  } = {}) {
    const activeParser = resolveActiveParser({ page, conlang, parser });
    const hpsgConstraints = getCompiledHpsgConstraints(activeParser);

    if (conlang) {
      const code = ensureConlangCode(conlang);
      const scopeKey = resolveScopeKey({ conlang, parser: activeParser });
      window.SharedLanguageStudioCore?.syncAllSubsystems?.(conlang, activeParser, scopeKey);
      const res = await window.ConlangAiBridge?.generateConlangTurn?.({
        cl: conlang,
        parser: activeParser,
        mode,
        userInput: prompt,
        history
      });
      const seg = segmentText(res?.utterance || prompt, { conlang, parser: activeParser });
      return {
        ok: Boolean(res),
        langCode: code,
        scopeKey,
        turn: res,
        segmentation: seg,
        guardrailReport: res?.guardrailReport || seg.guardrailReport || null,
        hpsgConstraints
      };
    }

    const codes = ensureLanguageCodes(page || {});
    window.SharedLanguageStudioCore?.syncAllSubsystems?.(page, activeParser, codes.scopeKey);

    if (window.ConlangAiBridge?.generateNaturalLanguageTurn) {
      const natRes = await window.ConlangAiBridge.generateNaturalLanguageTurn({
        langCode: codes.profileCode,
        prompt,
        mode: mode === 'gloss-and-respond' ? 'parse-fragment' : 'respond',
        history,
        page,
        parser: activeParser
      });
      const seg = segmentText(natRes?.utterance || prompt, { page, parser: activeParser });
      return {
        ok: Boolean(natRes),
        turn: natRes,
        segmentation: seg,
        guardrailReport: natRes?.guardrailReport || seg.guardrailReport || null,
        hpsgConstraints,
        codes
      };
    }

    // Fallback directly to AiAgentBridge.runAgentTurn with the page's compiled HPSG constraints
    const agentRes = await runAgentTurnForPage({
      page,
      parser: activeParser,
      message: prompt,
      history,
      mode: mode === 'gloss-and-respond' ? 'gloss-syntax' : 'agent',
      guardrailOverrides
    });
    const seg = segmentText(agentRes?.reply || prompt, { page, parser: activeParser });
    return {
      ok: Boolean(agentRes?.ok),
      turn: agentRes,
      segmentation: seg,
      guardrailReport: agentRes?.guardrailReport || seg.guardrailReport || null,
      hpsgConstraints,
      codes
    };
  }

  return {
    slugCode,
    isYucatecMaya,
    resolveScopeKey,
    resolveActiveParser,
    getCompiledHpsgConstraints,
    ensureConlangCode,
    ensureLanguageCodes,
    segmentText,
    alignAsrTextGrid,
    runAgentTurnForPage,
    runPracticeTurn
  };
})();