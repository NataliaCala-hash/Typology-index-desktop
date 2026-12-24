// web/app/language_workspace_ai_bridge.js
// Seamless AI integration helper for Conlang Studio & Language Learning Workspace.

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
    const langCode = isConlang
      ? ensureConlangCode(conlang)
      : page
      ? ensureLanguageCodes(page).code
      : 'und';
    const scopeKey = resolveScopeKey({ page, conlang, parser });

    const bridgeParse = window.AiAgentBridge?.parseAndGloss?.(raw, {
      conlang,
      parser,
      langCode: isYua ? 'yua' : langCode,
      scopeKey
    });

    const core = window.ConlangParserCore;
    const mult = core?.parseMultilevel && parser ? core.parseMultilevel(parser, raw) : null;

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
        ? window.SharedLanguageStudioCore.translateBidirectional(target, parser, raw, 'l2-to-en').output
        : '');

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
    const scopeKey = resolveScopeKey({ page, conlang, parser });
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
      shared.importTextGridAsCorpus(target, rawTextGrid, 'asr-align', parser);
      shared.syncAllSubsystems(target, parser, scopeKey);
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

      const seg = segmentText(transcript, { page, conlang, parser });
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
        shared.addWord2VecTexts(target, lines, { parser, autoTrain: true });
        shared.syncAllSubsystems(target, parser, scopeKey);
      }
    }

    return aligned;
  }

  async function runPracticeTurn({
    mode = 'ask-question',
    prompt = '',
    history = [],
    page = null,
    conlang = null,
    parser = null
  } = {}) {
    if (conlang) {
      const code = ensureConlangCode(conlang);
      const scopeKey = resolveScopeKey({ conlang, parser });
      window.SharedLanguageStudioCore?.syncAllSubsystems?.(conlang, parser, scopeKey);
      const res = await window.ConlangAiBridge?.generateConlangTurn?.({
        cl: conlang,
        parser,
        mode,
        userInput: prompt,
        history
      });
      const seg = segmentText(res?.utterance || prompt, { conlang, parser });
      return { ok: Boolean(res), langCode: code, scopeKey, turn: res, segmentation: seg };
    }

    const codes = ensureLanguageCodes(page || {});
    window.SharedLanguageStudioCore?.syncAllSubsystems?.(page, parser, codes.scopeKey);
    const natRes = await window.ConlangAiBridge?.generateNaturalLanguageTurn?.({
      langCode: codes.profileCode,
      prompt,
      mode: mode === 'gloss-and-respond' ? 'parse-fragment' : 'respond',
      history,
      page,
      parser
    });
    const seg = segmentText(natRes?.utterance || prompt, { page, parser });
    return { ok: Boolean(natRes), turn: natRes, segmentation: seg, codes };
  }

  return {
    slugCode,
    isYucatecMaya,
    resolveScopeKey,
    ensureConlangCode,
    ensureLanguageCodes,
    segmentText,
    alignAsrTextGrid,
    runPracticeTurn
  };
})();