// web/app/conlang_parser_core.js
// File 1 of 5: Multi-Level Conlang & Language Parser Core
// Provides isolated per-language/conlang state, grammarConfig sync (wordOrder,
// syllableTemplate, phonotacticsRules), underspecified contextual bidirectional
// chart/lattice primitives, phonetic/prosodic boundary marking, regular Word2Vec +
// mOWL ontology vector influence, and public parser API.

window.ConlangParserCore = (() => {
  const PUNCT_RE = /^[.,!?;:¿¡"“”'‘’()[\]{}…—–-]+$/;
  const VALID_ELEMENT_TYPES = new Set(['pos', 'affix', 'clitic', 'particle', 'marker', 'idiom', 'construction', 'speech-act']);
  const VALID_RRG_LAYERS = new Set(['NUCLEUS', 'CORE', 'CLAUSE', 'PERIPHERY', 'SLOT', 'OPERATOR']);
  const GLOSS_DIMENSIONS = [
    'partOfSpeech',
    'syntacticNode',
    'grammaticalClass',
    'person',
    'number',
    'numeralClassifier',
    'alignmentOrCase',
    'illocution'
  ];

  const parserRegistry = new Map();

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function cleanValue(v) {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s || /^(n\/a|none|null|-)$/i.test(s)) return null;
    return s;
  }

  function createEmptyAvm(typeName = 'sign', rows = []) {
    return {
      type: typeName || 'sign',
      tag: '',
      rows: (rows || []).map((r) => ({
        attr: String(r.attr || '').toUpperCase(),
        valType: r.valType || 'atom',
        value: r.value ?? '',
        tag: r.tag || '',
        subAvm: r.subAvm ? createEmptyAvm(r.subAvm.type, r.subAvm.rows) : null
      }))
    };
  }

  function cloneAvm(avm) {
    if (!avm) return createEmptyAvm('sign', []);
    return createEmptyAvm(avm.type, avm.rows);
  }

  function flattenAvmPaths(avm, prefix = '', out = {}) {
    if (!avm) return out;
    if (avm.tag) {
      out[prefix ? `${prefix}.__TAG__` : '__TAG__'] = {
        value: avm.type || '',
        tag: String(avm.tag).replace(/^\[|\]$/g, ''),
        valType: 'type-tag'
      };
    }
    for (const r of avm.rows || []) {
      const cleanAttr = String(r.attr || '')
        .trim()
        .toUpperCase()
        .replace(/^(SYNSEM\||LOC\||LOCAL\||CAT\|)/, '');
      const path = prefix ? `${prefix}|${cleanAttr}` : cleanAttr;
      const cleanTag = r.tag ? String(r.tag).replace(/^\[|\]$/g, '') : '';
      if (r.valType === 'avm' && r.subAvm) {
        flattenAvmPaths(r.subAvm, path, out);
        if (cleanTag) out[`${path}.__TAG__`] = { value: r.subAvm.type || '', tag: cleanTag, valType: 'avm-tag' };
      } else {
        out[path] = { value: String(r.value ?? '').trim(), tag: cleanTag, valType: r.valType || 'atom' };
      }
    }
    return out;
  }

  function tokenizeText(text) {
    return String(text || '').match(/[\p{L}\p{M}\p{N}_’'ʼ-]+|[.,!?;:¿¡"“”'‘’()[\]{}…—–-]/gu) || [];
  }

  function createBlankParser(conlangMeta = {}) {
    const id = conlangMeta.id || conlangMeta.conlangId || `conlang-${Date.now()}`;
    const langCode = String(conlangMeta.languageCode || conlangMeta.parserCode || id).toLowerCase();
    return {
      conlangId: id,
      languageCode: langCode,
      parserCode: conlangMeta.parserCode || langCode,
      name: conlangMeta.name || 'Untitled Conlang',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      phonemes: [],
      prosodyRules: [],
      twolRules: [],
      spellrelaxRules: [],
      lexicon: [],
      affixes: [],
      idioms: [],
      constructions: [],
      speechActs: [],
      features: [],
      cgConstraints: [],
      hpsgAvmConstraints: [],
      rrgPatterns: [],
      glossConstraints: GLOSS_DIMENSIONS.map((dimension, idx) => ({
        id: `gconst-${dimension}`,
        dimension,
        enabled: dimension !== 'syntacticNode',
        applicableElementTypes: [],
        applicablePos: [],
        applicableSyntacticNodes: [],
        requiredFeatureCode: null,
        order: idx,
        note: ''
      })),
      syntaxConfig: { wordOrder: null, headMarking: null, syllableTemplate: null, phonotacticsRules: '', clauseSlots: [] },
      corpusTexts: [],
      corpusStats: { totalTexts: 0, totalTokens: 0, tokenFreq: {}, bigramFreq: {}, inferredAffixes: [], inferredRrgBigrams: {} },
      embeddings: {
        dim: 32,
        window: 2,
        vectors: {},
        trainedTexts: 0,
        lastTrainedAt: null
      },
      mowlInfluence: {
        scopeKey: conlangMeta.scopeKey || `conlang:${id}`,
        weight: 1.35,
        classVectors: {}
      }
    };
  }

  function getParserForConlang(conlangId, conlangMeta = {}) {
    const id = String(conlangId || conlangMeta.id || 'default-conlang');
    if (!parserRegistry.has(id)) {
      parserRegistry.set(id, createBlankParser({ ...conlangMeta, id }));
    } else {
      const p = parserRegistry.get(id);
      if (conlangMeta.name) p.name = conlangMeta.name;
      if (conlangMeta.languageCode) p.languageCode = String(conlangMeta.languageCode).toLowerCase();
      if (conlangMeta.parserCode) p.parserCode = conlangMeta.parserCode;
      if (conlangMeta.scopeKey) {
        p.mowlInfluence = { ...(p.mowlInfluence || {}), scopeKey: conlangMeta.scopeKey };
      }
    }
    return parserRegistry.get(id);
  }

  function setParserForConlang(conlangId, parserInstance) {
    const id = String(conlangId || parserInstance?.conlangId || 'default-conlang');
    const blank = createBlankParser({ id, name: parserInstance?.name, languageCode: parserInstance?.languageCode });
    const merged = {
      ...blank,
      ...parserInstance,
      conlangId: id,
      syntaxConfig: { ...blank.syntaxConfig, ...(parserInstance?.syntaxConfig || {}) },
      embeddings: { ...blank.embeddings, ...(parserInstance?.embeddings || {}) },
      mowlInfluence: { ...blank.mowlInfluence, ...(parserInstance?.mowlInfluence || {}) }
    };
    parserRegistry.set(id, merged);
    return merged;
  }

  function deleteParserForConlang(conlangId) {
    return parserRegistry.delete(String(conlangId));
  }

  function listConlangParsers() {
    return Array.from(parserRegistry.entries()).map(([conlangId, p]) => ({
      conlangId,
      languageCode: p.languageCode || conlangId,
      name: p.name,
      lexiconCount: p.lexicon.length,
      embeddingVocab: Object.keys(p.embeddings?.vectors || {}).length,
      updatedAt: p.updatedAt
    }));
  }

  function hashTokenToVector(token, dim = 32) {
    const vec = new Array(dim).fill(0);
    const s = String(token || '').toLowerCase();
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      const idx = (code * 31 + i * 17) % dim;
      vec[idx] += (code % 2 === 0 ? 1 : -1) * 0.35;
    }
    return normalizeVector(vec);
  }

  function normalizeVector(vec) {
    let norm = 0;
    for (const v of vec) norm += v * v;
    norm = Math.sqrt(norm) || 1;
    return vec.map((v) => Number((v / norm).toFixed(5)));
  }

  function cosineSimilarity(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }

  function trainWordEmbeddings(parser, texts = [], opts = {}) {
    const dim = Number(opts.dim || parser.embeddings?.dim || 32);
    const win = Number(opts.window || parser.embeddings?.window || 2);
    const vectors = { ...(parser.embeddings?.vectors || {}) };
    const accum = new Map();

    const ensureAcc = (tok) => {
      if (!accum.has(tok)) accum.set(tok, vectors[tok] ? vectors[tok].slice() : hashTokenToVector(tok, dim));
      return accum.get(tok);
    };

    const corpusList = texts.length ? texts : (parser.corpusTexts || []).map((t) => t.text);
    let totalTokens = 0;

    for (const rawText of corpusList) {
      const toks = tokenizeText(rawText)
        .filter((t) => !PUNCT_RE.test(t))
        .map((t) => t.toLowerCase());
      totalTokens += toks.length;
      for (let i = 0; i < toks.length; i++) {
        const center = toks[i];
        const cVec = ensureAcc(center);
        for (let offset = -win; offset <= win; offset++) {
          if (offset === 0) continue;
          const ctxTok = toks[i + offset];
          if (!ctxTok) continue;
          const ctxVec = ensureAcc(ctxTok);
          const weight = 1 / Math.abs(offset);
          for (let d = 0; d < dim; d++) {
            cVec[d] += ctxVec[d] * weight * 0.25;
            ctxVec[d] += cVec[d] * weight * 0.1;
          }
        }
      }
    }

    for (const [tok, vec] of accum.entries()) {
      vectors[tok] = normalizeVector(vec);
    }

    const classVectors = { ...(parser.mowlInfluence?.classVectors || {}) };
    for (const lx of parser.lexicon || []) {
      if (!lx.ontoClass) continue;
      const clsKey = String(lx.ontoClass).toLowerCase();
      if (!classVectors[clsKey]) classVectors[clsKey] = hashTokenToVector(clsKey, dim);
      const tokKey = String(lx.lemma || lx.form || '').toLowerCase();
      const base = vectors[tokKey] || hashTokenToVector(tokKey, dim);
      vectors[tokKey] = normalizeVector(base.map((v, d) => v * 0.7 + classVectors[clsKey][d] * 0.3));
    }

    parser.embeddings = {
      dim,
      window: win,
      vectors,
      trainedTexts: corpusList.length,
      lastTrainedAt: new Date().toISOString()
    };
    parser.mowlInfluence.classVectors = classVectors;
    parser.updatedAt = new Date().toISOString();
    return { vocabSize: Object.keys(vectors).length, totalTokens };
  }

  function computeEmbeddingContextScore(parser, tokenLower, contextTokens = []) {
    const vectors = parser.embeddings?.vectors || {};
    const tVec = vectors[tokenLower];
    if (!tVec || !contextTokens.length) return 0;
    let sum = 0, count = 0;
    for (const ctx of contextTokens) {
      const cVec = vectors[String(ctx || '').toLowerCase()];
      if (!cVec) continue;
      sum += cosineSimilarity(tVec, cVec);
      count += 1;
    }
    const mowlWeight = Number(parser.mowlInfluence?.weight ?? 1.35);
    return count ? (sum / count) * mowlWeight : 0;
  }

  function formatBoundaryStream(segments = [], opts = {}) {
    const includeProsody = opts.includeProsody !== false;
    return segments
      .map((seg) => {
        const pros = includeProsody
          ? [
              seg.tone ? `tone:${seg.tone}` : '',
              seg.stress ? `stress:${seg.stress}` : '',
              seg.prosody ? `pros:${seg.prosody}` : ''
            ].filter(Boolean)
          : [];
        const morph = Array.isArray(seg.morphemes) && seg.morphemes.length ? seg.morphemes.join('-') : seg.surface;
        const head = `‖${seg.clauseBoundary ? '〚' : ''}${seg.phraseBoundary ? '〔' : ''}${morph}${seg.phraseBoundary ? '〕' : ''}${seg.clauseBoundary ? '〛' : ''}‖`;
        return pros.length ? `${head}[${pros.join(',')}]` : head;
      })
      .join(' ');
  }

  function parseMultilevel(parserOrConlangId, inputText, opts = {}) {
    const parser =
      typeof parserOrConlangId === 'string'
        ? getParserForConlang(parserOrConlangId)
        : parserOrConlangId;

    const rawText = String(inputText || '').trim();
    const rawTokens = tokenizeText(rawText);
    const phonApi = window.ConlangPhonologyFst;
    const morphApi = window.ConlangMorphLexiconFst;
    const pragApi = window.ConlangPragmaticsGrammarFst;

    const lattice = rawTokens.map((tok, idx) => {
      if (PUNCT_RE.test(tok)) {
        return {
          index: idx,
          surface: tok,
          isPunct: true,
          clauseBoundary: /[.!?…]/.test(tok),
          phraseBoundary: /[,;:]/.test(tok),
          phonology: { ipa: tok, syllables: [], tone: '', stress: '', prosody: 'PUNCT', allophones: [] },
          readings: [{
            surface: tok, lemma: tok, elementType: 'punct', pos: 'PUNCT', syntacticNode: 'PUNCT',
            rrgLayer: 'CLAUSE', morphemes: [tok], glossParts: [tok], translation: tok, tags: ['PUNCT'],
            avm: createEmptyAvm('punct', []), score: 100
          }]
        };
      }

      const phonology = phonApi?.analyzeTokenPhonology
        ? phonApi.analyzeTokenPhonology(parser, tok, rawTokens, idx)
        : { ipa: tok, syllables: [tok], tone: '', stress: 'primary', prosody: 'declarative', allophones: [] };

      const readings = morphApi?.generateReadings
        ? morphApi.generateReadings(parser, tok, phonology)
        : [{
            surface: tok, lemma: tok, elementType: 'pos', pos: 'LEX', syntacticNode: 'RP', rrgLayer: 'CORE',
            morphemes: [tok], glossParts: [tok.toUpperCase()], translation: tok, tags: ['LEX'],
            avm: createEmptyAvm('word', []), score: 1
          }];

      return { index: idx, surface: tok, isPunct: false, clauseBoundary: false, phraseBoundary: false, phonology, readings };
    });

    const spans = pragApi?.detectSpans ? pragApi.detectSpans(parser, lattice, rawText) : { idioms: [], constructions: [], speechActs: [] };
    const resolved = pragApi?.applyBidirectionalConstraints
      ? pragApi.applyBidirectionalConstraints(parser, lattice, spans, opts)
      : lattice.map((cell) => ({ ...cell, selected: cell.readings[0], alternatives: cell.readings.slice(1) }));

    const tokens = resolved.map((cell) => {
      const sel = cell.selected;
      const ctxWords = lattice.filter((x) => !x.isPunct && x.index !== cell.index).map((x) => x.surface.toLowerCase());
      const embScore = computeEmbeddingContextScore(parser, cell.surface.toLowerCase(), ctxWords);
      return {
        index: cell.index,
        surface: cell.surface,
        pos: sel.pos,
        elementType: sel.elementType,
        syntacticNode: sel.syntacticNode,
        rrgLayer: sel.rrgLayer,
        morphemes: sel.morphemes,
        glossParts: sel.glossParts,
        translation: sel.translation || sel.lemma,
        tags: sel.tags,
        avm: sel.avm,
        phonology: cell.phonology,
        clauseBoundary: cell.clauseBoundary,
        phraseBoundary: cell.phraseBoundary,
        score: Number((sel.score + embScore).toFixed(3)),
        embeddingInfluence: Number(embScore.toFixed(3)),
        alternativesCount: (cell.alternatives || []).length
      };
    });

    const morphemeSegmentation = tokens
      .map((t, i) => `${t.clauseBoundary && i > 0 ? ' ‖//‖ ' : t.phraseBoundary && i > 0 ? ' ‖/‖ ' : i > 0 ? ' ' : ''}${t.morphemes.join('-')}`)
      .join('')
      .trim();

    const phoneticSegmentation = formatBoundaryStream(
      tokens.filter((t) => !t.isPunct).map((t) => ({
        surface: t.surface,
        morphemes: t.phonology?.syllables || t.morphemes,
        tone: t.phonology?.tone,
        stress: t.phonology?.stress,
        prosody: t.phonology?.prosody,
        phraseBoundary: t.phraseBoundary,
        clauseBoundary: t.clauseBoundary
      }))
    );

    const glossLine = tokens.map((t, i) => `${t.pos === 'PUNCT' || i === 0 ? '' : ' '}${(t.glossParts || []).join('.')}`).join('').trim();
    const translationLine = pragApi?.synthesizeTranslation
      ? pragApi.synthesizeTranslation(rawText, tokens, spans)
      : tokens.filter((t) => t.pos !== 'PUNCT').map((t) => t.translation).join(' ');
    const syntaxTree = pragApi?.buildRrgTree ? pragApi.buildRrgTree(rawText, tokens, spans, parser) : { label: 'CLAUSE (RRG)', children: [] };

    return {
      conlangId: parser.conlangId,
      languageCode: parser.languageCode || parser.conlangId,
      conlang: parser.name,
      wordOrder: parser.syntaxConfig?.wordOrder || null,
      input: rawText,
      morphemeLine: morphemeSegmentation,
      phoneticSegmentation,
      glossLine,
      translationLine,
      spans,
      syntaxTree,
      tokens,
      embeddingsVocabSize: Object.keys(parser.embeddings?.vectors || {}).length
    };
  }

  return {
    PUNCT_RE, VALID_ELEMENT_TYPES, VALID_RRG_LAYERS, GLOSS_DIMENSIONS,
    escapeRegExp, cleanValue, createEmptyAvm, cloneAvm, flattenAvmPaths, tokenizeText,
    createBlankParser, getParserForConlang, setParserForConlang, deleteParserForConlang, listConlangParsers,
    hashTokenToVector, normalizeVector, cosineSimilarity, trainWordEmbeddings, computeEmbeddingContextScore,
    formatBoundaryStream, parseMultilevel
  };
})();