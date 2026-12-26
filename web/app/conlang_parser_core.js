// web/app/conlang_parser_core.js
// File 1 of 5: Multi-Level Conlang & Language Parser Core
// Provides isolated per-language/conlang state, grammarConfig sync (wordOrder,
// syllableTemplate, phonotacticsRules), underspecified contextual bidirectional
// chart/lattice primitives, phonetic/prosodic boundary marking, regular Word2Vec +
// mOWL ontology vector influence, optional word/phone alignment span propagation,
// FLEx semantic-domain tag attachment, VisualSyntaxSchema projections, and
// HpsgConstraintCompiler guardrail validation.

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

  function createEmptyAvm(typeName = 'sign', rows = [], tag = '') {
    return {
      type: typeName || 'sign',
      tag: String(tag || ''),
      rows: (rows || []).map((r) => ({
        attr: String(r.attr || '').toUpperCase(),
        valType: r.valType || 'atom',
        value: r.value ?? '',
        tag: String(r.tag || ''),
        subAvm: r.subAvm ? createEmptyAvm(r.subAvm.type, r.subAvm.rows, r.subAvm.tag) : null
      }))
    };
  }

  function cloneAvm(avm) {
    if (!avm) return createEmptyAvm('sign', []);
    return createEmptyAvm(avm.type, avm.rows, avm.tag);
  }

  function extractInlineCoIndexTags(valStr) {
    const tags = [];
    const re = /\[([A-Za-z0-9_]+)\]/g;
    let m;
    while ((m = re.exec(String(valStr || ''))) !== null) {
      tags.push(m[1]);
    }
    return tags;
  }

  /**
   * Flattens an HPSG AVM into normalized path -> { value, tag, coIndexTags, valType }.
   * Preserves re-entrancy co-index tags ([1], [2], [A]) and keeps
   * NONLOCAL|SLASH, INFO-STR|*, and PHON|* paths intact.
   */
  function flattenAvmPaths(avm, prefix = '', out = {}) {
    if (!avm) return out;
    if (avm.tag) {
      const cleanAvmTag = String(avm.tag).replace(/^\[|\]$/g, '').trim();
      out[prefix ? `${prefix}.__TAG__` : '__TAG__'] = {
        value: avm.type || '',
        tag: cleanAvmTag,
        coIndexTags: cleanAvmTag ? [cleanAvmTag] : [],
        valType: 'type-tag'
      };
    }

    for (const r of avm.rows || []) {
      const rawAttr = String(r.attr || '').trim().toUpperCase();
      if (!rawAttr) continue;

      // Preserve NONLOCAL|SLASH, INFO-STR|*, and PHON|* namespaces verbatim;
      // only strip redundant SYNSEM|LOC|CAT wrappers on local syntactic features.
      const keepNamespace = /^(NONLOCAL|INFO-STR|PHON)(\||$)/.test(rawAttr);
      const cleanAttr = keepNamespace
        ? rawAttr
        : rawAttr.replace(/^(SYNSEM\||LOC\||LOCAL\||CAT\|)+/, '');

      const path = prefix ? `${prefix}|${cleanAttr}` : cleanAttr;
      const cleanTag = String(r.tag || '').replace(/^\[|\]$/g, '').trim();

      if (r.valType === 'avm' && r.subAvm) {
        flattenAvmPaths(r.subAvm, path, out);
        if (cleanTag) {
          out[`${path}.__TAG__`] = {
            value: r.subAvm.type || '',
            tag: cleanTag,
            coIndexTags: [cleanTag],
            valType: 'avm-tag'
          };
        }
      } else {
        const valStr = String(r.value ?? '').trim();
        const inlineTags = extractInlineCoIndexTags(valStr);
        const coIndexTags = [...new Set([cleanTag, ...inlineTags].filter(Boolean))];
        out[path] = {
          value: valStr,
          tag: cleanTag || inlineTags[0] || '',
          coIndexTags,
          valType: r.valType || 'atom'
        };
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
      phonotacticsConstraints: [],
      infoStructConstraints: [],
      fusionalTemplates: [],
      syntaxDocuments: [],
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
      phonotacticsConstraints: Array.isArray(parserInstance?.phonotacticsConstraints) ? parserInstance.phonotacticsConstraints : [],
      infoStructConstraints: Array.isArray(parserInstance?.infoStructConstraints) ? parserInstance.infoStructConstraints : [],
      fusionalTemplates: Array.isArray(parserInstance?.fusionalTemplates) ? parserInstance.fusionalTemplates : [],
      syntaxDocuments: Array.isArray(parserInstance?.syntaxDocuments) ? parserInstance.syntaxDocuments : [],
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

  function normalizeAlignmentSpans(alignments = []) {
    if (!Array.isArray(alignments)) return [];
    return alignments
      .map((a) => {
        if (!a || typeof a !== 'object') return null;
        const unit = String(a.unit || a.token || a.phone || a.label || '').trim();
        const kind = String(a.kind || (a.phone ? 'phone' : 'word')).toLowerCase();
        const xmin = Number.isFinite(Number(a.xmin)) ? Number(a.xmin) : (Number.isFinite(Number(a.start)) ? Number(a.start) : null);
        const xmax = Number.isFinite(Number(a.xmax)) ? Number(a.xmax) : (Number.isFinite(Number(a.end)) ? Number(a.end) : null);
        const confidence = Number.isFinite(Number(a.confidence)) ? Number(a.confidence) : null;
        return { unit, kind, xmin, xmax, confidence };
      })
      .filter(Boolean);
  }

  function extractSemanticDomainsForEntry(parser, sel = {}) {
    const lemmaLow = String(sel.lemma || sel.surface || '').toLowerCase();
    const match = (parser?.lexicon || []).find(
      (lx) =>
        String(lx.lemma || '').toLowerCase() === lemmaLow ||
        String(lx.form || '').toLowerCase() === lemmaLow
    );
    const fromFlex = match?.flexMeta?.senses?.flatMap((s) => s.semanticDomains || []) || [];
    const fromTags = (sel.tags || [])
      .filter((t) => /^SEMDOM[:/]/i.test(String(t)))
      .map((t) => ({ code: '', name: String(t).replace(/^SEMDOM[:/]/i, ''), owlClass: match?.ontoClass || '' }));
    const merged = [...fromFlex, ...fromTags];
    const seen = new Set();
    return merged.filter((d) => {
      const key = `${d.code || ''}|${d.name || ''}|${d.owlClass || ''}`.toLowerCase();
      if (seen.has(key) || !key.replace(/\|/g, '')) return false;
      seen.add(key);
      return true;
    });
  }

  function matchTokenAlignment(surface, index, wordAlignments, phoneAlignments) {
    const low = String(surface || '').toLowerCase();
    const wordSpan = wordAlignments.find(
      (a) => (a.index !== undefined && Number(a.index) === index) || String(a.unit || '').toLowerCase() === low
    ) || wordAlignments[index] || null;

    let phones = [];
    if (wordSpan && Number.isFinite(wordSpan.xmin) && Number.isFinite(wordSpan.xmax)) {
      phones = phoneAlignments.filter(
        (p) => Number.isFinite(p.xmin) && Number.isFinite(p.xmax) && p.xmin >= wordSpan.xmin - 1e-6 && p.xmax <= wordSpan.xmax + 1e-6
      );
    }
    return { wordAlignment: wordSpan, phoneAlignments: phones };
  }

  function buildSyntaxTreesByFormalism(rawText, tokens = [], spans = {}, parser = null, rrgTree = null) {
    const S = window.VisualSyntaxSchema;
    const pragApi = window.ConlangPragmaticsGrammarFst;
    const wordTokens = (tokens || []).filter((t) => t.pos !== 'PUNCT');

    if (pragApi?.projectParseToSyntaxDocuments) {
      return pragApi.projectParseToSyntaxDocuments(rawText, wordTokens, spans, parser, rrgTree);
    }

    if (!S || !wordTokens.length) {
      return { rrg: rrgTree || null };
    }

    // Lightweight default projections into VisualSyntaxSchema for RRG and HPSG
    const rrgRoot = S.createNode({
      id: 'p-rrg-clause',
      label: `CLAUSE (${spans.speechActs?.[0]?.illocution || 'DECL'})`,
      rrg: { layer: 'CLAUSE', nodeType: 'CLAUSE', macrorole: 'NONE', projection: 'constituent' }
    });
    const rrgCore = S.createNode({
      id: 'p-rrg-core',
      label: 'CORE',
      rrg: { layer: 'CORE', nodeType: 'CORE', macrorole: 'NONE', projection: 'constituent' }
    });
    const rrgNodes = [rrgRoot, rrgCore];
    const rrgEdges = [S.createEdge({ type: 'dominance', from: rrgRoot.id, to: rrgCore.id })];

    const hpsgRoot = S.createNode({
      id: 'p-hpsg-s',
      label: 'S (parsed)',
      hpsgRole: 'Mother',
      avm: S.createAvm('hd-subj-ph', [{ attr: 'HEAD', valType: 'atom', value: 'verb' }])
    });
    const hpsgNodes = [hpsgRoot];
    const hpsgEdges = [];

    wordTokens.forEach((tok, i) => {
      const fm = S.createFusionalMorphology({
        surface: tok.surface,
        morphemes: tok.morphemes || [tok.surface],
        gloss: (tok.glossParts || []).join('.'),
        translation: tok.translation || tok.surface,
        stemName: tok.stemName || ''
      });

      const rn = S.createNode({
        id: `p-rrg-t${i}`,
        label: `${tok.syntacticNode || 'RP'} <${tok.pos}>`,
        word: tok.surface,
        rrg: { layer: tok.rrgLayer || 'CORE', nodeType: tok.syntacticNode || 'RP', macrorole: 'ARG', projection: 'constituent' },
        fusionalMorphology: fm
      });
      rrgNodes.push(rn);
      rrgEdges.push(S.createEdge({ type: 'dominance', from: rrgCore.id, to: rn.id }));

      const hn = S.createNode({
        id: `p-hpsg-t${i}`,
        label: tok.pos || 'LEX',
        word: tok.surface,
        hpsgRole: tok.pos === 'V' ? 'Head-Dtr' : 'Non-Head-Dtr',
        avm: tok.avm ? cloneAvm(tok.avm) : S.createAvm('word', [{ attr: 'POS', valType: 'atom', value: (tok.pos || 'lex').toLowerCase() }]),
        fusionalMorphology: fm
      });
      hpsgNodes.push(hn);
      hpsgEdges.push(S.createEdge({ type: 'dominance', from: hpsgRoot.id, to: hn.id, label: hn.hpsgRole }));
    });

    return {
      rrg: S.createDocument({
        title: `RRG Parse: ${rawText.slice(0, 40)}`,
        formalism: 'rrg',
        scopeKey: parser?.mowlInfluence?.scopeKey || '',
        languageCode: parser?.languageCode || '',
        rootId: rrgRoot.id,
        nodes: rrgNodes,
        edges: rrgEdges
      }),
      hpsg: S.createDocument({
        title: `HPSG Parse: ${rawText.slice(0, 40)}`,
        formalism: 'hpsg',
        scopeKey: parser?.mowlInfluence?.scopeKey || '',
        languageCode: parser?.languageCode || '',
        rootId: hpsgRoot.id,
        nodes: hpsgNodes,
        edges: hpsgEdges
      })
    };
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

    const normalizedAlignments = normalizeAlignmentSpans(opts.alignments || opts.alignmentSpans || []);
    const wordAlignments = normalizedAlignments.filter((a) => a.kind !== 'phone');
    const phoneAlignments = normalizedAlignments.filter((a) => a.kind === 'phone');
    const activeFeatures = Array.isArray(opts.features) ? opts.features : [];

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
        ? morphApi.generateReadings(parser, tok, phonology, { features: activeFeatures })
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

    let nonPunctIdx = 0;
    const tokens = resolved.map((cell) => {
      const sel = cell.selected;
      const ctxWords = lattice.filter((x) => !x.isPunct && x.index !== cell.index).map((x) => x.surface.toLowerCase());
      const embScore = computeEmbeddingContextScore(parser, cell.surface.toLowerCase(), ctxWords);
      const semanticDomains = cell.isPunct ? [] : extractSemanticDomainsForEntry(parser, sel);
      const align = cell.isPunct
        ? { wordAlignment: null, phoneAlignments: [] }
        : matchTokenAlignment(cell.surface, nonPunctIdx++, wordAlignments, phoneAlignments);

      return {
        index: cell.index,
        surface: cell.surface,
        pos: sel.pos,
        elementType: sel.elementType,
        syntacticNode: sel.syntacticNode,
        rrgLayer: sel.rrgLayer,
        stemName: sel.stemName || null,
        morphemes: sel.morphemes,
        glossParts: sel.glossParts,
        translation: sel.translation || sel.lemma,
        tags: sel.tags,
        semanticDomains,
        alignment: align.wordAlignment,
        phoneAlignments: align.phoneAlignments,
        avm: sel.avm,
        phonology: cell.phonology,
        clauseBoundary: cell.clauseBoundary,
        phraseBoundary: cell.phraseBoundary,
        constraintViolations: sel.constraintViolations || sel.featureViolations || [],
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
      ? pragApi.synthesizeTranslation(rawText, tokens, spans, parser)
      : tokens.filter((t) => t.pos !== 'PUNCT').map((t) => t.translation).join(' ');
    const syntaxTree = pragApi?.buildRrgTree ? pragApi.buildRrgTree(rawText, tokens, spans, parser) : { label: 'CLAUSE (RRG)', children: [] };

    const allSemanticDomains = [];
    const seenDom = new Set();
    for (const t of tokens) {
      for (const d of t.semanticDomains || []) {
        const key = `${d.code || ''}|${d.name || ''}`;
        if (!seenDom.has(key)) {
          seenDom.add(key);
          allSemanticDomains.push(d);
        }
      }
    }

    const syntaxTreesByFormalism = buildSyntaxTreesByFormalism(rawText, tokens, spans, parser, syntaxTree);

    const baseResult = {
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
      alignments: normalizedAlignments,
      semanticDomains: allSemanticDomains,
      syntaxTree,
      syntaxTreesByFormalism,
      tokens,
      embeddingsVocabSize: Object.keys(parser.embeddings?.vectors || {}).length
    };

    const guardrailReport = window.HpsgConstraintCompiler?.validateParseAgainstGuardrails
      ? window.HpsgConstraintCompiler.validateParseAgainstGuardrails(parser, baseResult)
      : {
          passed: true,
          activeCounts: {
            grammar: (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false).length,
            phonotactics: (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false).length,
            infoStructure: (parser.infoStructConstraints || []).filter((c) => c.enabled !== false).length,
            total: 0
          },
          violations: []
        };

    return {
      ...baseResult,
      guardrailReport
    };
  }

  return {
    PUNCT_RE, VALID_ELEMENT_TYPES, VALID_RRG_LAYERS, GLOSS_DIMENSIONS,
    escapeRegExp, cleanValue, createEmptyAvm, cloneAvm, flattenAvmPaths, tokenizeText,
    createBlankParser, getParserForConlang, setParserForConlang, deleteParserForConlang, listConlangParsers,
    hashTokenToVector, normalizeVector, cosineSimilarity, trainWordEmbeddings, computeEmbeddingContextScore,
    formatBoundaryStream, normalizeAlignmentSpans, extractSemanticDomainsForEntry, parseMultilevel
  };
})();