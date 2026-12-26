// web/app/conlang_fst_cg_parser.js
// Per-conlang Finite-State Transducer (FST) + Role and Reference Grammar (RRG)
// + HPSG Attribute-Value Matrix (AVM) + Constraint Grammar (CG) Morphosyntactic Analyzer.
//
// Core capabilities & ConlangParserCore compatibility wrapper:
//   1) Isolated parser state per conlangId, synchronized with ConlangParserCore
//   2) Per-entry elementType ('pos' | 'affix' | 'clitic' | 'particle' | 'marker')
//   3) Explicit distinction between Part of Speech (pos, e.g. PRON, N, V, ADJ) and
//      RRG Syntactic Node (syntacticNode, e.g. NP, NUC, PP, PrCS, PoCS, MOD, OP) + Layer
//      (NUCLEUS | CORE | CLAUSE | PERIPHERY | SLOT | OPERATOR)
//   4) Conditional per-entry glossing (partOfSpeech, syntacticNode, grammaticalClass,
//      person, number, numeralClassifier, alignmentOrCase) gated by conlang glossConstraints
//   5) Merged HPSG AVM + RRG constraints, phonotacticsConstraints, infoStructConstraints,
//      syntaxDocuments, fusionalTemplates, RRG structural sequence patterns & guardrailReport
//   6) Conditioned allolex/variant object support (morphEnv, phonEnv, synEnv)

window.ConlangFstCgParser = (() => {
  const PUNCT_RE = /^[.,!?;:¿¡"“”'‘’()[\]{}…—–-]+$/;
  const VALID_ELEMENT_TYPES = new Set(['pos', 'affix', 'clitic', 'particle', 'marker']);
  const VALID_RRG_LAYERS = new Set(['NUCLEUS', 'CORE', 'CLAUSE', 'PERIPHERY', 'SLOT', 'OPERATOR']);
  const GLOSS_DIMENSIONS = [
    'partOfSpeech',
    'syntacticNode',
    'grammaticalClass',
    'person',
    'number',
    'numeralClassifier',
    'alignmentOrCase'
  ];

  const DEFAULT_POS_TO_RRG = {
    N: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'ARG' },
    NOUN: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'ARG' },
    PRON: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'ARG' },
    PRO: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'ARG' },
    PROPN: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'ARG' },
    DET: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'NONE' },
    DEM: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'NONE' },
    NUM: { syntacticNode: 'NP', rrgLayer: 'CORE', macrorole: 'NONE' },
    V: { syntacticNode: 'NUC', rrgLayer: 'NUCLEUS', macrorole: 'PRED' },
    VERB: { syntacticNode: 'NUC', rrgLayer: 'NUCLEUS', macrorole: 'PRED' },
    PRED: { syntacticNode: 'NUC', rrgLayer: 'NUCLEUS', macrorole: 'PRED' },
    AUX: { syntacticNode: 'OP', rrgLayer: 'OPERATOR', macrorole: 'NONE' },
    ADP: { syntacticNode: 'PP', rrgLayer: 'PERIPHERY', macrorole: 'OBL' },
    PREP: { syntacticNode: 'PP', rrgLayer: 'PERIPHERY', macrorole: 'OBL' },
    POST: { syntacticNode: 'PP', rrgLayer: 'PERIPHERY', macrorole: 'OBL' },
    ADJ: { syntacticNode: 'MOD', rrgLayer: 'PERIPHERY', macrorole: 'NONE' },
    ADV: { syntacticNode: 'ADV', rrgLayer: 'PERIPHERY', macrorole: 'NONE' },
    PTCL: { syntacticNode: 'OP', rrgLayer: 'OPERATOR', macrorole: 'NONE' },
    PART: { syntacticNode: 'OP', rrgLayer: 'OPERATOR', macrorole: 'NONE' },
    MRK: { syntacticNode: 'OP', rrgLayer: 'OPERATOR', macrorole: 'NONE' },
    COMP: { syntacticNode: 'CLM', rrgLayer: 'CLAUSE', macrorole: 'NONE' },
    CONJ: { syntacticNode: 'CLM', rrgLayer: 'CLAUSE', macrorole: 'NONE' },
    WH: { syntacticNode: 'PrCS', rrgLayer: 'SLOT', macrorole: 'ARG' }
  };

  const parserRegistry = new Map();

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

  function flattenAvmPaths(avm, prefix = '', out = {}) {
    if (window.ConlangParserCore?.flattenAvmPaths && !prefix) {
      return window.ConlangParserCore.flattenAvmPaths(avm, prefix, out);
    }
    if (!avm) return out;
    if (avm.tag) {
      out[prefix ? `${prefix}.__TAG__` : '__TAG__'] = {
        value: avm.type || '',
        tag: String(avm.tag).replace(/^\[|\]$/g, ''),
        valType: 'type-tag'
      };
    }
    if (avm.type && prefix) {
      out[`${prefix}.__TYPE__`] = {
        value: avm.type,
        tag: avm.tag ? String(avm.tag).replace(/^\[|\]$/g, '') : '',
        valType: 'type'
      };
    }
    for (const r of avm.rows || []) {
      const rawAttr = String(r.attr || '').trim().toUpperCase();
      const keepNs = /^(NONLOCAL|INFO-STR|PHON)(\||$)/.test(rawAttr);
      const cleanAttr = keepNs ? rawAttr : rawAttr.replace(/^(SYNSEM\||LOC\||LOCAL\||CAT\|)+/, '');
      const path = prefix ? `${prefix}|${cleanAttr}` : cleanAttr;
      const cleanTag = r.tag ? String(r.tag).replace(/^\[|\]$/g, '') : '';

      if (r.valType === 'avm' && r.subAvm) {
        flattenAvmPaths(r.subAvm, path, out);
        if (cleanTag) {
          out[`${path}.__TAG__`] = { value: r.subAvm.type || '', tag: cleanTag, valType: 'avm-tag' };
        }
      } else {
        out[path] = {
          value: String(r.value ?? '').trim(),
          tag: cleanTag,
          valType: r.valType || 'atom'
        };
      }
    }
    return out;
  }

  function cleanValue(v) {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s || /^(n\/a|none|null|-)$/i.test(s)) return null;
    return s;
  }

  function inferRrgMapping(entry = {}, pos = 'LEX', elementType = 'pos') {
    const rawRrg = entry.rrg && typeof entry.rrg === 'object' ? entry.rrg : {};
    const posKey = String(pos || '').trim().toUpperCase();
    const def = DEFAULT_POS_TO_RRG[posKey] || (
      elementType === 'particle' || elementType === 'marker' || elementType === 'clitic'
        ? { syntacticNode: 'OP', rrgLayer: 'OPERATOR', macrorole: 'NONE' }
        : elementType === 'affix'
        ? { syntacticNode: 'MORPH', rrgLayer: 'NUCLEUS', macrorole: 'NONE' }
        : { syntacticNode: 'RP', rrgLayer: 'CORE', macrorole: 'ARG' }
    );

    const rawNode = cleanValue(rawRrg.syntacticNode ?? entry.syntacticNode);
    const rawLayer = cleanValue(rawRrg.rrgLayer ?? entry.rrgLayer);
    const normLayer = rawLayer && VALID_RRG_LAYERS.has(rawLayer.toUpperCase())
      ? rawLayer.toUpperCase()
      : def.rrgLayer;

    return {
      syntacticNode: rawNode ? rawNode.toUpperCase() : def.syntacticNode,
      rrgLayer: normLayer,
      macrorole: cleanValue(rawRrg.macrorole ?? entry.macrorole)?.toUpperCase() || def.macrorole,
      peripheryType: cleanValue(rawRrg.peripheryType ?? entry.peripheryType) || null
    };
  }

  function normalizeGlossSpec(raw = {}, fallbackPos = '', fallbackNode = '') {
    const src = raw.glossSpec && typeof raw.glossSpec === 'object' ? raw.glossSpec : raw;
    const posVal = cleanValue(src.partOfSpeech ?? src.pos ?? fallbackPos);
    const nodeVal = cleanValue(src.syntacticNode ?? fallbackNode);
    const gramClassVal = cleanValue(src.grammaticalClass);

    return {
      partOfSpeech: posVal ? posVal.toUpperCase() : null,
      syntacticNode: nodeVal ? nodeVal.toUpperCase() : null,
      grammaticalClass: gramClassVal ? gramClassVal.toUpperCase() : null,
      person: cleanValue(src.person),
      number: cleanValue(src.number),
      numeralClassifier: cleanValue(src.numeralClassifier),
      alignmentOrCase: cleanValue(src.alignmentOrCase),
      extraTags: Array.isArray(src.extraTags)
        ? src.extraTags.map((t) => String(t).trim()).filter(Boolean)
        : String(src.extraTags || '')
            .split(/[+,\s]+/)
            .map((t) => t.trim())
            .filter(Boolean)
    };
  }

  function normalizeForm(str, relaxRules = []) {
    let out = String(str || '').trim();
    for (const r of relaxRules) {
      if (!r || !r.from) continue;
      if (r.regex) {
        try {
          out = out.replace(new RegExp(r.from, r.flags || 'gu'), r.to ?? '');
        } catch {
          // ignore invalid regex
        }
      } else {
        out = out.split(r.from).join(r.to ?? '');
      }
    }
    return out;
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function tokenizeText(text) {
    return String(text || '').match(/[\p{L}\p{M}\p{N}_’'ʼ-]+|[.,!?;:¿¡"“”'‘’()[\]{}…—–-]/gu) || [];
  }

  function ensureExtendedBuckets(parser) {
    if (!parser || typeof parser !== 'object') return parser;
    if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
    if (!Array.isArray(parser.phonotacticsConstraints)) parser.phonotacticsConstraints = [];
    if (!Array.isArray(parser.infoStructConstraints)) parser.infoStructConstraints = [];
    if (!Array.isArray(parser.fusionalTemplates)) parser.fusionalTemplates = [];
    if (!Array.isArray(parser.syntaxDocuments)) parser.syntaxDocuments = [];
    if (!Array.isArray(parser.rrgPatterns)) parser.rrgPatterns = [];
    if (!Array.isArray(parser.glossConstraints)) {
      parser.glossConstraints = GLOSS_DIMENSIONS.map((dimension, idx) => ({
        id: `gconst-${dimension}`,
        dimension,
        enabled: dimension !== 'syntacticNode',
        applicableElementTypes: [],
        applicablePos: [],
        applicableSyntacticNodes: [],
        requiredFeatureCode: null,
        order: idx,
        note: ''
      }));
    }
    return parser;
  }

  function createBlankParser(conlangMeta = {}) {
    if (window.ConlangParserCore?.createBlankParser) {
      return ensureExtendedBuckets(window.ConlangParserCore.createBlankParser(conlangMeta));
    }
    const id = conlangMeta.id || conlangMeta.conlangId || `conlang-${Date.now()}`;
    const langCode = String(conlangMeta.languageCode || conlangMeta.parserCode || id).toLowerCase();
    return {
      conlangId: id,
      languageCode: langCode,
      parserCode: conlangMeta.parserCode || langCode,
      name: conlangMeta.name || 'Untitled Conlang',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lexicon: [],
      affixes: [],
      twolRules: [],
      spellrelaxRules: [],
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
      syntaxConfig: {
        wordOrder: null,
        headMarking: null,
        syllableTemplate: null,
        phonotacticsRules: '',
        clauseSlots: []
      },
      corpusTexts: [],
      corpusStats: {
        totalTexts: 0,
        totalTokens: 0,
        tokenFreq: {},
        bigramFreq: {},
        inferredAffixes: [],
        inferredRrgBigrams: {}
      }
    };
  }

  function getParserForConlang(conlangId, conlangMeta = {}) {
    const id = String(conlangId || conlangMeta.id || 'default-conlang');
    // Share the exact same parser instance with ConlangParserCore when available
    if (window.ConlangParserCore?.getParserForConlang) {
      const coreParser = ensureExtendedBuckets(window.ConlangParserCore.getParserForConlang(id, conlangMeta));
      parserRegistry.set(id, coreParser);
      return coreParser;
    }
    if (!parserRegistry.has(id)) {
      parserRegistry.set(id, createBlankParser({ ...conlangMeta, id }));
    } else if (conlangMeta.name) {
      parserRegistry.get(id).name = conlangMeta.name;
    }
    return ensureExtendedBuckets(parserRegistry.get(id));
  }

  function setParserForConlang(conlangId, parserInstance) {
    const id = String(conlangId || parserInstance?.conlangId || 'default-conlang');
    ensureExtendedBuckets(parserInstance);
    parserInstance.conlangId = id;

    if (window.ConlangParserCore?.setParserForConlang) {
      const merged = ensureExtendedBuckets(window.ConlangParserCore.setParserForConlang(id, parserInstance));
      parserRegistry.set(id, merged);
      return merged;
    }

    parserRegistry.set(id, parserInstance);
    return parserInstance;
  }

  function deleteParserForConlang(conlangId) {
    const id = String(conlangId);
    window.ConlangParserCore?.deleteParserForConlang?.(id);
    return parserRegistry.delete(id);
  }

  function listConlangParsers() {
    return Array.from(parserRegistry.entries()).map(([conlangId, p]) => ({
      conlangId,
      name: p.name,
      lexiconCount: (p.lexicon || []).length,
      hpsgConstraintCount: (p.hpsgAvmConstraints || []).length,
      phonotacticsConstraintCount: (p.phonotacticsConstraints || []).length,
      infoStructConstraintCount: (p.infoStructConstraints || []).length,
      syntaxDocumentCount: (p.syntaxDocuments || []).length,
      rrgPatternCount: (p.rrgPatterns || []).length,
      corpusTextsCount: (p.corpusTexts || []).length,
      updatedAt: p.updatedAt
    }));
  }

  function inferElementType(entry = {}) {
    const raw = String(entry.elementType || entry.kind || '').trim().toLowerCase();
    if (VALID_ELEMENT_TYPES.has(raw)) return raw;
    const form = String(entry.form || '').trim();
    const att = String(entry.attachment || entry.position || '').trim().toLowerCase();
    if (['prefix', 'suffix', 'infix', 'circumfix'].includes(att) || form.startsWith('-') || form.endsWith('-')) {
      return 'affix';
    }
    if (['proclitic', 'enclitic', 'endoclitic', 'clitic'].includes(att) || form.startsWith('=') || form.endsWith('=')) {
      return 'clitic';
    }
    if (/\b(ptcl|particle)\b/i.test(String(entry.pos || ''))) return 'particle';
    if (/\b(mark|marker|case|tma|evid|neg|def|sr)\b/i.test(String(entry.pos || ''))) return 'marker';
    return 'pos';
  }

  function stripAffixMarkers(form) {
    return String(form || '').replace(/^-+|-+$|^=+|=+$/g, '').trim();
  }

  function syncAffixFromLexiconEntry(parser, normEntry) {
    if (normEntry.elementType !== 'affix' && normEntry.elementType !== 'clitic') return;
    const cleanAff = stripAffixMarkers(normEntry.form);
    if (!cleanAff) return;

    let posMode = normEntry.attachment || normEntry.position || '';
    if (!posMode) {
      if (normEntry.form.startsWith('-') || normEntry.form.startsWith('=')) posMode = 'suffix';
      else if (normEntry.form.endsWith('-') || normEntry.form.endsWith('=')) posMode = 'prefix';
      else posMode = 'suffix';
    }

    const mappedPos = posMode === 'proclitic' ? 'prefix' : posMode === 'enclitic' ? 'suffix' : posMode;

    const existingIdx = parser.affixes.findIndex((a) => a.sourceLexiconId === normEntry.id);
    const affixRecord = {
      id: existingIdx >= 0 ? parser.affixes[existingIdx].id : `aff-${parser.affixes.length + 1}`,
      sourceLexiconId: normEntry.id,
      elementType: normEntry.elementType,
      affix: cleanAff,
      rawForm: normEntry.form,
      position: mappedPos,
      posFilter: normEntry.posFilter || null,
      syntacticNodeFilter: normEntry.syntacticNodeFilter || null,
      rrg: { ...normEntry.rrg },
      tags: [...new Set([...normEntry.tags, normEntry.elementType.toUpperCase()])],
      gloss: normEntry.gloss,
      glossSpec: { ...normEntry.glossSpec },
      avm: normEntry.avm ? cloneAvm(normEntry.avm) : null,
      priority: normEntry.priority ?? (normEntry.elementType === 'affix' ? 2 : 1.5)
    };

    if (existingIdx >= 0) parser.affixes[existingIdx] = affixRecord;
    else parser.affixes.push(affixRecord);
  }

  function addLexiconEntry(parser, entry = {}) {
    const rawForm = String(entry.form || entry.lemma || '').trim();
    if (!rawForm) return null;

    const elementType = inferElementType(entry);
    const cleanForm = elementType === 'affix' || elementType === 'clitic' ? stripAffixMarkers(rawForm) : rawForm;
    const pos = String(
      entry.pos ||
        entry.partOfSpeech ||
        (elementType === 'pos'
          ? 'LEX'
          : elementType === 'particle'
          ? 'PTCL'
          : elementType === 'marker'
          ? 'MRK'
          : elementType.toUpperCase())
    )
      .trim()
      .toUpperCase();

    const rrg = inferRrgMapping(entry, pos, elementType);
    const glossSpec = normalizeGlossSpec(entry, pos, rrg.syntacticNode);
    const variants = Array.isArray(entry.variants) ? entry.variants.filter(Boolean) : [];

    const normEntry = {
      id: entry.id || `lex-${elementType}-${cleanForm.toLowerCase()}-${parser.lexicon.length + 1}`,
      form: cleanForm,
      rawForm,
      lemma: String(entry.lemma || cleanForm).trim(),
      elementType,
      subtype: String(entry.subtype || entry.position || '').trim(),
      attachment: String(entry.attachment || entry.position || '').trim(),
      pos,
      rrg,
      syntacticNode: rrg.syntacticNode,
      rrgLayer: rrg.rrgLayer,
      posFilter: entry.posFilter ? String(entry.posFilter).toUpperCase() : null,
      syntacticNodeFilter: entry.syntacticNodeFilter ? String(entry.syntacticNodeFilter).toUpperCase() : null,
      gloss: String(entry.gloss || cleanForm).trim(),
      glossSpec,
      fusionalFeatures: Array.isArray(entry.fusionalFeatures) ? entry.fusionalFeatures : [],
      tags: Array.isArray(entry.tags)
        ? entry.tags.map((t) => String(t).trim()).filter(Boolean)
        : String(entry.tags || '')
            .split(/[+,\s]+/)
            .map((t) => t.trim())
            .filter(Boolean),
      avm: entry.avm ? createEmptyAvm(entry.avm.type || elementType, entry.avm.rows || [], entry.avm.tag || '') : null,
      features: entry.features && typeof entry.features === 'object' ? { ...entry.features } : {},
      variants,
      flexMeta: entry.flexMeta || null,
      priority: Number.isFinite(entry.priority) ? entry.priority : 1
    };

    const idx = parser.lexicon.findIndex(
      (x) =>
        x.id === normEntry.id ||
        (x.lemma.toLowerCase() === normEntry.lemma.toLowerCase() &&
          x.elementType === normEntry.elementType &&
          x.pos === normEntry.pos &&
          x.syntacticNode === normEntry.syntacticNode)
    );
    if (idx >= 0) {
      parser.lexicon[idx] = { ...parser.lexicon[idx], ...normEntry };
    } else {
      parser.lexicon.push(normEntry);
    }

    syncAffixFromLexiconEntry(parser, normEntry);

    for (const v of normEntry.variants) {
      const vForm = typeof v === 'string' ? v : v?.form;
      if (!vForm) continue;
      const envNote = typeof v === 'object'
        ? [v.morphEnv && `morph:${v.morphEnv}`, v.phonEnv && `phon:${v.phonEnv}`, v.synEnv && `syn:${v.synEnv}`].filter(Boolean).join(', ')
        : '';
      addSpellrelaxRule(parser, {
        from: vForm,
        to: normEntry.form,
        note: envNote ? `Variant (${envNote}) of "${normEntry.lemma}"` : `Variant of ${elementType} "${normEntry.lemma}"`
      });
    }

    parser.updatedAt = new Date().toISOString();
    return normEntry;
  }

  function addLexiconEntries(parser, entries = []) {
    return (entries || []).map((e) => addLexiconEntry(parser, e)).filter(Boolean);
  }

  function addAffixRule(parser, rule = {}) {
    const affix = stripAffixMarkers(rule.affix || rule.form || '');
    if (!affix) return null;
    const elementType = rule.elementType === 'clitic' ? 'clitic' : 'affix';
    const pos = rule.pos ? String(rule.pos).toUpperCase() : null;
    const rrg = inferRrgMapping(rule, pos || elementType.toUpperCase(), elementType);
    const norm = {
      id: rule.id || `aff-${parser.affixes.length + 1}`,
      elementType,
      affix,
      position: rule.position || 'suffix',
      posFilter: rule.posFilter ? String(rule.posFilter).toUpperCase() : null,
      syntacticNodeFilter: rule.syntacticNodeFilter ? String(rule.syntacticNodeFilter).toUpperCase() : null,
      rrg,
      tags: Array.isArray(rule.tags)
        ? rule.tags
        : String(rule.tags || '')
            .split(/[+,\s]+/)
            .filter(Boolean),
      gloss: String(rule.gloss || affix).trim(),
      glossSpec: normalizeGlossSpec(rule, pos, rrg.syntacticNode),
      avm: rule.avm ? createEmptyAvm(rule.avm.type || elementType, rule.avm.rows || []) : null,
      priority: Number.isFinite(rule.priority) ? rule.priority : 1
    };
    parser.affixes.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addTwolRule(parser, rule = {}) {
    if (!rule.match && rule.replace === undefined) return null;
    const norm = {
      id: rule.id || `twol-${parser.twolRules.length + 1}`,
      name: rule.name || `TWOL Rule ${parser.twolRules.length + 1}`,
      match: String(rule.match || ''),
      replace: String(rule.replace ?? ''),
      leftContext: rule.leftContext || null,
      rightContext: rule.rightContext || null,
      note: rule.note || ''
    };
    parser.twolRules.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addSpellrelaxRule(parser, rule = {}) {
    if (!rule.from) return null;
    const exists = parser.spellrelaxRules.some(
      (r) => !r.regex && !rule.regex && r.from.toLowerCase() === String(rule.from).toLowerCase()
    );
    if (exists) return null;
    const norm = {
      id: rule.id || `sr-${parser.spellrelaxRules.length + 1}`,
      from: String(rule.from),
      to: String(rule.to ?? ''),
      regex: Boolean(rule.regex),
      flags: rule.flags || 'gu',
      note: rule.note || ''
    };
    parser.spellrelaxRules.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addGlossConstraint(parser, gc = {}) {
    if (!Array.isArray(parser.glossConstraints)) parser.glossConstraints = [];
    const dimension = String(gc.dimension || '').trim();
    if (!GLOSS_DIMENSIONS.includes(dimension)) return null;

    const toUpperArr = (v) =>
      Array.isArray(v)
        ? v.map((x) => String(x).toUpperCase()).filter(Boolean)
        : v
        ? String(v).split(/[,\s]+/).map((x) => x.toUpperCase()).filter(Boolean)
        : [];
    const toLowerArr = (v) =>
      Array.isArray(v)
        ? v.map((x) => String(x).toLowerCase()).filter(Boolean)
        : v
        ? String(v).split(/[,\s]+/).map((x) => x.toLowerCase()).filter(Boolean)
        : [];

    const norm = {
      id: gc.id || `gconst-${dimension}`,
      dimension,
      enabled: gc.enabled !== false,
      applicableElementTypes: toLowerArr(gc.applicableElementTypes),
      applicablePos: toUpperArr(gc.applicablePos),
      applicableSyntacticNodes: toUpperArr(gc.applicableSyntacticNodes),
      requiredFeatureCode: gc.requiredFeatureCode ? String(gc.requiredFeatureCode).trim() : null,
      order: Number.isFinite(gc.order) ? gc.order : GLOSS_DIMENSIONS.indexOf(dimension),
      note: gc.note || ''
    };

    const idx = parser.glossConstraints.findIndex((x) => x.dimension === dimension || x.id === norm.id);
    if (idx >= 0) parser.glossConstraints[idx] = norm;
    else parser.glossConstraints.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function isGlossDimensionAllowed(parser, dimension, candidateMeta) {
    const constraints = Array.isArray(parser.glossConstraints) ? parser.glossConstraints : [];
    const rule = constraints.find((c) => c.dimension === dimension);

    if (rule) {
      if (rule.enabled === false) return false;
      if (rule.applicableElementTypes?.length) {
        const el = String(candidateMeta?.elementType || '').toLowerCase();
        if (!rule.applicableElementTypes.includes(el)) return false;
      }
      if (rule.applicablePos?.length) {
        const pos = String(candidateMeta?.pos || '').toUpperCase();
        if (!rule.applicablePos.includes(pos)) return false;
      }
      if (rule.applicableSyntacticNodes?.length) {
        const node = String(candidateMeta?.syntacticNode || candidateMeta?.rrg?.syntacticNode || '').toUpperCase();
        if (!rule.applicableSyntacticNodes.includes(node)) return false;
      }
      if (rule.requiredFeatureCode) {
        const hasFeat = (parser.features || []).some(
          (f) => f.code.toLowerCase() === rule.requiredFeatureCode.toLowerCase()
        );
        if (!hasFeat) return false;
      }
      return true;
    }

    const features = parser.features || [];
    const hay = features.map((f) => `${f.code} ${f.name} ${f.value} ${f.description}`.toLowerCase()).join(' ');
    if (dimension === 'syntacticNode') return false;
    if (dimension === 'numeralClassifier') return /classifier|numeral/i.test(hay);
    if (dimension === 'alignmentOrCase') return /case|ergative|absolutive|nominative|accusative|alignment/i.test(hay);
    if (dimension === 'person') return /person|1st|2nd|3rd|index|agreement/i.test(hay);
    if (dimension === 'number') return /number|singular|plural|dual/i.test(hay);
    return true;
  }

  function buildConditionalEntryGloss(parser, baseGloss, glossSpec, candidateMeta) {
    const spec = normalizeGlossSpec(
      glossSpec,
      candidateMeta?.pos,
      candidateMeta?.syntacticNode || candidateMeta?.rrg?.syntacticNode
    );
    const parts = [];
    const rootLabel = String(baseGloss || candidateMeta?.lemma || '').trim().toUpperCase().replace(/\s+/g, '.');
    if (rootLabel) parts.push(rootLabel);

    const constraints = Array.isArray(parser.glossConstraints) ? parser.glossConstraints : [];
    const orderedDims = [...GLOSS_DIMENSIONS].sort((a, b) => {
      const oa = constraints.find((c) => c.dimension === a)?.order ?? GLOSS_DIMENSIONS.indexOf(a);
      const ob = constraints.find((c) => c.dimension === b)?.order ?? GLOSS_DIMENSIONS.indexOf(b);
      return oa - ob;
    });

    for (const dim of orderedDims) {
      const val = spec[dim];
      if (!val) continue;
      if (!isGlossDimensionAllowed(parser, dim, candidateMeta)) continue;
      parts.push(String(val).trim().toUpperCase().replace(/\s+/g, '.'));
    }

    for (const ex of spec.extraTags || []) {
      parts.push(String(ex).trim().toUpperCase().replace(/\s+/g, '.'));
    }

    return parts.join('.');
  }

  function addHpsgAvmConstraint(parser, spec = {}) {
    ensureExtendedBuckets(parser);
    const rawEl = String(spec.elementType || 'any').trim().toLowerCase();
    const elementType = rawEl === 'any' || rawEl === '*' ? 'any' : inferElementType({ elementType: rawEl });

    const norm = {
      id: spec.id || `hpsg-rrg-${elementType}-${parser.hpsgAvmConstraints.length + 1}`,
      name: spec.name || `HPSG+RRG ${elementType.toUpperCase()} Constraint`,
      elementType,
      targetForm: spec.targetForm ? String(spec.targetForm).trim() : null,
      targetPos: spec.targetPos ? String(spec.targetPos).trim().toUpperCase() : null,
      targetSyntacticNode: spec.targetSyntacticNode ? String(spec.targetSyntacticNode).trim().toUpperCase() : null,
      targetRrgLayer: spec.targetRrgLayer ? String(spec.targetRrgLayer).trim().toUpperCase() : null,
      attachment: spec.attachment ? String(spec.attachment).trim().toLowerCase() : null,
      scope: spec.scope || 'CORE',
      operator: String(spec.operator || 'REQUIRE').toUpperCase(),
      avm: spec.avm ? createEmptyAvm(spec.avm.type || elementType, spec.avm.rows || [], spec.avm.tag || '') : createEmptyAvm(elementType, []),
      requiresElementType: spec.requiresElementType ? String(spec.requiresElementType).toLowerCase() : null,
      forbidsElementType: spec.forbidsElementType ? String(spec.forbidsElementType).toLowerCase() : null,
      requiresPos: spec.requiresPos ? String(spec.requiresPos).toUpperCase() : null,
      forbidsPos: spec.forbidsPos ? String(spec.forbidsPos).toUpperCase() : null,
      requiresSyntacticNode: spec.requiresSyntacticNode ? String(spec.requiresSyntacticNode).toUpperCase() : null,
      forbidsSyntacticNode: spec.forbidsSyntacticNode ? String(spec.forbidsSyntacticNode).toUpperCase() : null,
      relativePos: spec.relativePos || null,
      mapTag: spec.mapTag || null,
      mapSyntacticNode: spec.mapSyntacticNode ? String(spec.mapSyntacticNode).toUpperCase() : null,
      mapRrgLayer: spec.mapRrgLayer ? String(spec.mapRrgLayer).toUpperCase() : null,
      weight: Number.isFinite(spec.weight) ? spec.weight : 2,
      enabled: spec.enabled !== false,
      note: spec.note || ''
    };

    const idx = parser.hpsgAvmConstraints.findIndex((c) => c.id === norm.id);
    if (idx >= 0) parser.hpsgAvmConstraints[idx] = norm;
    else parser.hpsgAvmConstraints.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addPhonotacticsConstraint(parser, spec = {}) {
    ensureExtendedBuckets(parser);
    const norm = {
      id: spec.id || `phon-c-${parser.phonotacticsConstraints.length + 1}`,
      sourceDocId: spec.sourceDocId || null,
      name: spec.name || `Phonotactic Constraint ${parser.phonotacticsConstraints.length + 1}`,
      operator: String(spec.operator || 'REQUIRE').toUpperCase(),
      syllableTemplate: spec.syllableTemplate || null,
      onsetConstraint: spec.onsetConstraint || null,
      codaConstraint: spec.codaConstraint || null,
      harmonyRule: spec.harmonyRule || null,
      pattern: spec.pattern || null,
      weight: Number.isFinite(spec.weight) ? spec.weight : 2,
      enabled: spec.enabled !== false,
      repairHint: spec.repairHint || ''
    };
    const idx = parser.phonotacticsConstraints.findIndex((c) => c.id === norm.id);
    if (idx >= 0) parser.phonotacticsConstraints[idx] = norm;
    else parser.phonotacticsConstraints.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addInfoStructConstraint(parser, spec = {}) {
    ensureExtendedBuckets(parser);
    const norm = {
      id: spec.id || `info-c-${parser.infoStructConstraints.length + 1}`,
      sourceDocId: spec.sourceDocId || null,
      name: spec.name || `Info-Structure Constraint ${parser.infoStructConstraints.length + 1}`,
      operator: String(spec.operator || 'REQUIRE').toUpperCase(),
      role: String(spec.role || 'FOCUS').toUpperCase(),
      position: spec.position || null,
      requiresSlashBinding: Boolean(spec.requiresSlashBinding),
      requiredProsody: spec.requiredProsody || null,
      targetPos: spec.targetPos || null,
      weight: Number.isFinite(spec.weight) ? spec.weight : 2,
      enabled: spec.enabled !== false,
      repairHint: spec.repairHint || ''
    };
    const idx = parser.infoStructConstraints.findIndex((c) => c.id === norm.id);
    if (idx >= 0) parser.infoStructConstraints[idx] = norm;
    else parser.infoStructConstraints.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function upsertSyntaxDocument(parser, doc) {
    ensureExtendedBuckets(parser);
    if (!doc || typeof doc !== 'object') return null;
    const copy = JSON.parse(JSON.stringify(doc));
    const idx = parser.syntaxDocuments.findIndex((d) => d.id === copy.id);
    if (idx >= 0) parser.syntaxDocuments[idx] = copy;
    else parser.syntaxDocuments.unshift(copy);
    parser.updatedAt = new Date().toISOString();
    return copy;
  }

  function addRrgPattern(parser, pat = {}) {
    if (!Array.isArray(parser.rrgPatterns)) parser.rrgPatterns = [];
    const sequence = Array.isArray(pat.sequence)
      ? pat.sequence.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
      : String(pat.sequence || '')
          .split(/[\s,>→-]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
    if (!sequence.length) return null;

    const layer = pat.layer && VALID_RRG_LAYERS.has(String(pat.layer).toUpperCase())
      ? String(pat.layer).toUpperCase()
      : 'CORE';

    const norm = {
      id: pat.id || `rrg-pat-${parser.rrgPatterns.length + 1}`,
      name: pat.name || `RRG ${layer}: ${sequence.join(' ')}`,
      layer,
      sequence,
      weight: Number.isFinite(pat.weight) ? pat.weight : 2.5,
      enabled: pat.enabled !== false,
      note: pat.note || ''
    };

    const idx = parser.rrgPatterns.findIndex((x) => x.id === norm.id);
    if (idx >= 0) parser.rrgPatterns[idx] = norm;
    else parser.rrgPatterns.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addConlangFeature(parser, feat = {}) {
    const name = String(feat.name || feat.code || '').trim();
    if (!name) return null;

    const normFeat = {
      id: feat.id || `feat-${parser.features.length + 1}`,
      code: String(feat.code || name).trim(),
      name,
      category: String(feat.category || 'morphosyntax').toLowerCase(),
      value: feat.value !== undefined ? String(feat.value) : 'active',
      description: String(feat.description || '').trim()
    };

    const existingIdx = parser.features.findIndex((f) => f.code.toLowerCase() === normFeat.code.toLowerCase());
    if (existingIdx >= 0) parser.features[existingIdx] = normFeat;
    else parser.features.push(normFeat);

    const hay = `${normFeat.code} ${normFeat.name} ${normFeat.value} ${normFeat.description}`.toLowerCase();
    const orderMatch = hay.match(/\b(sov|svo|vso|vos|ovs|osv)\b/i);
    if (orderMatch) {
      const ord = orderMatch[1].toUpperCase();
      parser.syntaxConfig.wordOrder = ord;
      const rrgSeq = ord.split('').map((ch) => (ch === 'V' ? 'NUC' : 'NP'));
      parser.syntaxConfig.clauseSlots = rrgSeq;
      addRrgPattern(parser, {
        id: `rrg-pat-order-${ord.toLowerCase()}`,
        name: `Canonical ${ord} Core Template`,
        layer: 'CORE',
        sequence: rrgSeq,
        weight: 2,
        note: `Derived from feature "${normFeat.name}"`
      });
    }

    if (/\bhead[- ]?marking\b/.test(hay)) parser.syntaxConfig.headMarking = 'head';
    else if (/\bdependent[- ]?marking\b/.test(hay)) parser.syntaxConfig.headMarking = 'dependent';

    if (feat.hpsgConstraint && typeof feat.hpsgConstraint === 'object') {
      addHpsgAvmConstraint(parser, {
        ...feat.hpsgConstraint,
        note: feat.hpsgConstraint.note || `From feature "${normFeat.name}"`
      });
    }
    if (feat.rrgPattern && typeof feat.rrgPattern === 'object') {
      addRrgPattern(parser, feat.rrgPattern);
    }
    if (feat.constraint && typeof feat.constraint === 'object') {
      addCgConstraint(parser, {
        ...feat.constraint,
        note: feat.constraint.note || `From feature "${normFeat.name}"`
      });
    }
    if (feat.affix && typeof feat.affix === 'object') {
      addAffixRule(parser, feat.affix);
    }

    parser.updatedAt = new Date().toISOString();
    return normFeat;
  }

  function addConlangFeatures(parser, features = []) {
    return (features || []).map((f) => addConlangFeature(parser, f)).filter(Boolean);
  }

  function addCgConstraint(parser, c = {}) {
    const norm = {
      id: c.id || `cg-${parser.cgConstraints.length + 1}`,
      name: c.name || `Constraint ${parser.cgConstraints.length + 1}`,
      operator: String(c.operator || 'BOOST').toUpperCase(),
      targetElementType: c.targetElementType ? String(c.targetElementType).toLowerCase() : null,
      targetPos: c.targetPos ? String(c.targetPos).toUpperCase() : null,
      targetSyntacticNode: c.targetSyntacticNode ? String(c.targetSyntacticNode).toUpperCase() : null,
      targetTag: c.targetTag || null,
      requiresTag: c.requiresTag || null,
      forbidsTag: c.forbidsTag || null,
      positionRule: c.positionRule || null,
      mapTag: c.mapTag || null,
      weight: Number.isFinite(c.weight) ? c.weight : 1,
      note: c.note || ''
    };
    const idx = parser.cgConstraints.findIndex((x) => x.id === norm.id);
    if (idx >= 0) parser.cgConstraints[idx] = norm;
    else parser.cgConstraints.push(norm);
    parser.updatedAt = new Date().toISOString();
    return norm;
  }

  function addCorpusText(parser, textItem = {}) {
    const rawText = typeof textItem === 'string' ? textItem : String(textItem.text || '');
    if (!rawText.trim()) return null;

    const record = {
      id: textItem.id || `txt-${parser.corpusTexts.length + 1}`,
      title: textItem.title || `Text #${parser.corpusTexts.length + 1}`,
      text: rawText.trim(),
      glossHint: textItem.glossHint || '',
      translation: textItem.translation || '',
      tags: Array.isArray(textItem.tags) ? textItem.tags : []
    };

    parser.corpusTexts.push(record);
    recomputeCorpusStats(parser);
    parser.updatedAt = new Date().toISOString();
    return record;
  }

  function addCorpusTexts(parser, items = []) {
    return (items || []).map((it) => addCorpusText(parser, it)).filter(Boolean);
  }

  function recomputeCorpusStats(parser) {
    const tokenFreq = {};
    const bigramFreq = {};
    const inferredRrgBigrams = {};
    let totalTokens = 0;

    const lexNodeLookup = new Map();
    for (const lx of parser.lexicon || []) {
      const k = normalizeForm(lx.form, parser.spellrelaxRules).toLowerCase();
      if (k && !lexNodeLookup.has(k)) lexNodeLookup.set(k, lx.syntacticNode || lx.rrg?.syntacticNode || 'RP');
    }

    for (const item of parser.corpusTexts || []) {
      const words = tokenizeText(item.text)
        .filter((t) => !PUNCT_RE.test(t))
        .map((t) => normalizeForm(t, parser.spellrelaxRules).toLowerCase());

      totalTokens += words.length;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        tokenFreq[w] = (tokenFreq[w] || 0) + 1;
        if (i + 1 < words.length) {
          const bg = `${w} ${words[i + 1]}`;
          bigramFreq[bg] = (bigramFreq[bg] || 0) + 1;

          const n1 = lexNodeLookup.get(w);
          const n2 = lexNodeLookup.get(words[i + 1]);
          if (n1 && n2) {
            const rbg = `${n1}->${n2}`;
            inferredRrgBigrams[rbg] = (inferredRrgBigrams[rbg] || 0) + 1;
          }
        }
      }
    }

    const suffixCounts = {};
    const vocab = Object.keys(tokenFreq);
    for (const w of vocab) {
      if (w.length < 4) continue;
      for (const len of [2, 3]) {
        const suf = w.slice(-len);
        const stem = w.slice(0, -len);
        if (stem.length >= 2 && tokenFreq[stem]) {
          suffixCounts[`-${suf}`] = (suffixCounts[`-${suf}`] || 0) + 1;
        }
      }
    }

    const inferredAffixes = Object.entries(suffixCounts)
      .filter(([, cnt]) => cnt >= 2)
      .map(([aff, count]) => ({ affix, count }));

    parser.corpusStats = {
      totalTexts: (parser.corpusTexts || []).length,
      totalTokens,
      tokenFreq,
      bigramFreq,
      inferredAffixes,
      inferredRrgBigrams
    };
  }

  function applyTwolToForm(form, twolRules = []) {
    let cur = String(form || '');
    const applied = [];
    for (const r of twolRules) {
      if (!r.match) continue;
      const re = new RegExp(escapeRegExp(r.match), 'gu');
      if (re.test(cur)) {
        const next = cur.replace(re, r.replace ?? '');
        if (next !== cur) {
          applied.push(r.name || r.id);
          cur = next;
        }
      }
    }
    return { form: cur, applied };
  }

  function buildCandidateAvm(baseAvm, elementType, pos, rrg, glossSpec, morphemes) {
    const avm = baseAvm && (baseAvm.rows?.length || baseAvm.type)
      ? cloneAvm(baseAvm)
      : createEmptyAvm(elementType || 'sign', []);

    const existingAttrs = new Set((avm.rows || []).map((r) => String(r.attr || '').toUpperCase()));
    const ensureRow = (attr, value, valType = 'atom') => {
      if (value && !existingAttrs.has(attr)) {
        avm.rows.push({ attr, valType, value: String(value), tag: '', subAvm: null });
        existingAttrs.add(attr);
      }
    };

    ensureRow('ELEMENT-TYPE', elementType || 'pos');
    ensureRow('POS', String(pos || 'LEX').toLowerCase());
    ensureRow('HEAD', String(pos || 'LEX').toLowerCase());
    ensureRow('RRG-NODE', String(rrg?.syntacticNode || 'RP').toLowerCase());
    ensureRow('RRG-LAYER', String(rrg?.rrgLayer || 'CORE').toLowerCase());
    if (rrg?.macrorole && rrg.macrorole !== 'NONE') ensureRow('MACROROLE', rrg.macrorole.toLowerCase());
    if (glossSpec?.grammaticalClass) ensureRow('GCLASS', glossSpec.grammaticalClass.toLowerCase());
    if (glossSpec?.alignmentOrCase) ensureRow('CASE', glossSpec.alignmentOrCase.toLowerCase());
    ensureRow('MORPHEMES', `< ${(morphemes || []).join(' ')} >`, 'list');

    return avm;
  }

  function generateTokenReadings(token, parser) {
    const normalized = normalizeForm(token, parser.spellrelaxRules);
    const low = normalized.toLowerCase();
    const candidates = [];

    for (const lx of parser.lexicon || []) {
      const variantForms = (Array.isArray(lx.variants) ? lx.variants : [])
        .map((v) => (typeof v === 'string' ? v : v?.form || ''))
        .filter(Boolean);
      const forms = [lx.form, lx.rawForm, lx.lemma, ...variantForms]
        .filter(Boolean)
        .map((f) => normalizeForm(stripAffixMarkers(f), parser.spellrelaxRules).toLowerCase());
      if (forms.includes(low)) {
        const rrg = lx.rrg || inferRrgMapping(lx, lx.pos, lx.elementType);
        const condGloss = buildConditionalEntryGloss(parser, lx.gloss, lx.glossSpec, { ...lx, rrg });
        const tags = [...new Set([...(lx.tags || []), lx.elementType.toUpperCase(), lx.pos, rrg.syntacticNode])];
        candidates.push({
          surface: token,
          normalized,
          lemma: lx.lemma,
          elementType: lx.elementType,
          attachment: lx.attachment || '',
          pos: lx.pos,
          rrg: { ...rrg },
          syntacticNode: rrg.syntacticNode,
          rrgLayer: rrg.rrgLayer,
          grammaticalClass: lx.glossSpec?.grammaticalClass || null,
          glossSpec: lx.glossSpec,
          morphemes: [lx.form],
          glossParts: [condGloss],
          tags,
          avm: buildCandidateAvm(lx.avm, lx.elementType, lx.pos, rrg, lx.glossSpec, [lx.form]),
          score: 10 + (lx.priority || 1) + (parser.corpusStats.tokenFreq[low] || 0) * 0.2,
          source: `lexicon:${lx.elementType}`
        });
      }
    }

    for (const af of parser.affixes || []) {
      const afLow = normalizeForm(af.affix, parser.spellrelaxRules).toLowerCase();
      if (!afLow || low.length <= afLow.length) continue;

      let stemCand = null;
      let isPrefix = false;

      if ((af.position === 'prefix' || af.position === 'proclitic') && low.startsWith(afLow)) {
        stemCand = normalized.slice(af.affix.length);
        isPrefix = true;
      } else if ((af.position === 'suffix' || af.position === 'enclitic') && low.endsWith(afLow)) {
        stemCand = normalized.slice(0, normalized.length - af.affix.length);
        isPrefix = false;
      }

      if (!stemCand) continue;
      const stemLow = stemCand.toLowerCase();

      for (const lx of parser.lexicon || []) {
        if (lx.elementType === 'affix') continue;
        const rrg = lx.rrg || inferRrgMapping(lx, lx.pos, lx.elementType);
        if (af.posFilter && lx.pos !== af.posFilter) continue;
        if (af.syntacticNodeFilter && rrg.syntacticNode !== af.syntacticNodeFilter) continue;

        const lxLow = normalizeForm(lx.lemma, parser.spellrelaxRules).toLowerCase();
        const twolRes = applyTwolToForm(lxLow, parser.twolRules);
        if (stemLow === lxLow || stemLow === twolRes.form) {
          const affGloss = buildConditionalEntryGloss(parser, af.gloss, af.glossSpec, af);
          const stemGloss = buildConditionalEntryGloss(parser, lx.gloss, lx.glossSpec, { ...lx, rrg });
          const morphemes = isPrefix ? [af.affix, lx.lemma] : [lx.lemma, af.affix];
          const glossParts = isPrefix ? [affGloss, stemGloss] : [stemGloss, affGloss];
          const tags = [
            ...new Set([...(lx.tags || []), ...(af.tags || []), af.elementType.toUpperCase(), lx.pos, rrg.syntacticNode])
          ];

          candidates.push({
            surface: token,
            normalized,
            lemma: lx.lemma,
            elementType: lx.elementType || 'pos',
            affixElementType: af.elementType,
            attachment: af.position,
            pos: lx.pos,
            rrg: { ...rrg },
            syntacticNode: rrg.syntacticNode,
            rrgLayer: rrg.rrgLayer,
            grammaticalClass: lx.glossSpec?.grammaticalClass || af.glossSpec?.grammaticalClass || null,
            glossSpec: lx.glossSpec,
            morphemes,
            glossParts,
            tags,
            avm: buildCandidateAvm(lx.avm, lx.elementType, lx.pos, rrg, lx.glossSpec, morphemes),
            score: 8 + (af.priority || 1),
            source: `fst:${af.elementType}-${af.position}`
          });
        }
      }
    }

    if (!candidates.length) {
      const seenFreq = parser.corpusStats.tokenFreq[low] || 0;
      const tags = ['UNK', ...(seenFreq > 0 ? ['CORPUS_ATTESTED'] : ['NOVEL'])];
      const fallbackRrg = { syntacticNode: 'RP', rrgLayer: 'CORE', macrorole: 'ARG', peripheryType: null };
      candidates.push({
        surface: token,
        normalized,
        lemma: normalized,
        elementType: 'pos',
        attachment: '',
        pos: 'UNK',
        rrg: fallbackRrg,
        syntacticNode: fallbackRrg.syntacticNode,
        rrgLayer: fallbackRrg.rrgLayer,
        grammaticalClass: null,
        glossSpec: normalizeGlossSpec({}, 'UNK', fallbackRrg.syntacticNode),
        morphemes: [normalized],
        glossParts: [normalized.toUpperCase()],
        tags,
        avm: buildCandidateAvm(null, 'pos', 'UNK', fallbackRrg, null, [normalized]),
        score: seenFreq > 0 ? 2 : 0.5,
        source: seenFreq > 0 ? 'corpus-attested' : 'fallback'
      });
    }

    return candidates;
  }

  function evaluateHpsgConstraintOnCandidate(cand, idx, totalTokens, allTokenLists, constraint) {
    const flatCand = flattenAvmPaths(cand.avm);
    const flatRule = flattenAvmPaths(constraint.avm);
    const mismatches = [];
    const matchedPaths = [];

    for (const [path, ruleSpec] of Object.entries(flatRule)) {
      if (path.endsWith('.__TAG__') || path.endsWith('.__TYPE__')) continue;
      if (!ruleSpec.value && !ruleSpec.tag) continue;

      const candSpec = flatCand[path];
      if (!candSpec) {
        mismatches.push(`missing:${path}`);
        continue;
      }

      if (ruleSpec.value && candSpec.value.toLowerCase() !== ruleSpec.value.toLowerCase()) {
        const isListMatch =
          candSpec.valType === 'list' &&
          candSpec.value.toLowerCase().includes(ruleSpec.value.toLowerCase());
        if (!isListMatch) {
          mismatches.push(`${path}:expected=${ruleSpec.value},got=${candSpec.value}`);
          continue;
        }
      }

      if (ruleSpec.tag && candSpec.tag && ruleSpec.tag !== candSpec.tag) {
        mismatches.push(`${path}:tag[${ruleSpec.tag}]!=tag[${candSpec.tag}]`);
        continue;
      }

      matchedPaths.push(path);
    }

    if (constraint.relativePos) {
      const rp = constraint.relativePos.toUpperCase();
      let posOk = true;
      const isNuc = (x) => x.syntacticNode === 'NUC' || x.rrgLayer === 'NUCLEUS' || x.pos === 'V';
      if (rp === 'CLAUSE_INITIAL') posOk = idx === 0;
      else if (rp === 'CLAUSE_FINAL') posOk = idx === totalTokens - 1;
      else if (rp === 'BEFORE_NUCLEUS' || rp === 'BEFORE_VERB') {
        posOk = allTokenLists.slice(idx + 1).some((lst) => lst.some(isNuc));
      } else if (rp === 'AFTER_NUCLEUS' || rp === 'AFTER_VERB') {
        posOk = allTokenLists.slice(0, idx).some((lst) => lst.some(isNuc));
      } else if (rp === 'BEFORE_HEAD') {
        posOk = allTokenLists.slice(idx + 1).some((lst) => lst.some((x) => x.elementType === 'pos'));
      } else if (rp === 'AFTER_HEAD') {
        posOk = allTokenLists.slice(0, idx).some((lst) => lst.some((x) => x.elementType === 'pos'));
      }
      if (!posOk) mismatches.push(`pos:${rp}`);
    }

    if (constraint.requiresElementType) {
      const ok = allTokenLists.some(
        (lst, j) => j !== idx && lst.some((x) => x.elementType === constraint.requiresElementType)
      );
      if (!ok) mismatches.push(`requires-el:${constraint.requiresElementType}`);
    }
    if (constraint.forbidsElementType) {
      const bad = allTokenLists.some(
        (lst, j) => j !== idx && lst.some((x) => x.elementType === constraint.forbidsElementType)
      );
      if (bad) mismatches.push(`forbids-el:${constraint.forbidsElementType}`);
    }
    if (constraint.requiresPos) {
      const ok = allTokenLists.some((lst, j) => j !== idx && lst.some((x) => x.pos === constraint.requiresPos));
      if (!ok) mismatches.push(`requires-pos:${constraint.requiresPos}`);
    }
    if (constraint.forbidsPos) {
      const bad = allTokenLists.some((lst, j) => j !== idx && lst.some((x) => x.pos === constraint.forbidsPos));
      if (bad) mismatches.push(`forbids-pos:${constraint.forbidsPos}`);
    }
    if (constraint.requiresSyntacticNode) {
      const ok = allTokenLists.some(
        (lst, j) => j !== idx && lst.some((x) => x.syntacticNode === constraint.requiresSyntacticNode)
      );
      if (!ok) mismatches.push(`requires-rrg:${constraint.requiresSyntacticNode}`);
    }
    if (constraint.forbidsSyntacticNode) {
      const bad = allTokenLists.some(
        (lst, j) => j !== idx && lst.some((x) => x.syntacticNode === constraint.forbidsSyntacticNode)
      );
      if (bad) mismatches.push(`forbids-rrg:${constraint.forbidsSyntacticNode}`);
    }

    return {
      satisfied: mismatches.length === 0,
      mismatches,
      matchedPaths
    };
  }

  function disambiguateSentence(tokenReadingLists, parser) {
    const n = tokenReadingLists.length;
    const scoredLists = tokenReadingLists.map((readings) =>
      readings.map((r) => ({
        ...r,
        cgScore: r.score,
        appliedConstraints: [],
        hpsgViolations: [],
        mappedTags: [...r.tags]
      }))
    );

    for (const hc of parser.hpsgAvmConstraints || []) {
      if (hc.enabled === false) continue;

      for (let i = 0; i < n; i++) {
        for (const cand of scoredLists[i]) {
          if (hc.elementType && hc.elementType !== 'any') {
            const matchesEl =
              cand.elementType === hc.elementType || cand.affixElementType === hc.elementType;
            if (!matchesEl) continue;
          }
          if (hc.targetPos && cand.pos !== hc.targetPos) continue;
          if (hc.targetSyntacticNode && cand.syntacticNode !== hc.targetSyntacticNode) continue;
          if (hc.targetRrgLayer && cand.rrgLayer !== hc.targetRrgLayer) continue;
          if (
            hc.targetForm &&
            cand.lemma.toLowerCase() !== hc.targetForm.toLowerCase() &&
            cand.normalized.toLowerCase() !== hc.targetForm.toLowerCase() &&
            !cand.morphemes.some((m) => m.toLowerCase() === hc.targetForm.toLowerCase())
          ) {
            continue;
          }
          if (hc.attachment && cand.attachment && cand.attachment.toLowerCase() !== hc.attachment.toLowerCase()) {
            continue;
          }

          const evalRes = evaluateHpsgConstraintOnCandidate(cand, i, n, scoredLists, hc);
          const op = hc.operator || 'REQUIRE';

          if (evalRes.satisfied) {
            if (op === 'FORBID' || op === 'REMOVE') {
              cand.cgScore -= 4 * hc.weight;
              cand.hpsgViolations.push(`${hc.name} (forbidden)`);
            } else {
              const boost = op === 'SELECT' ? 2.5 * hc.weight : 1.5 * hc.weight;
              cand.cgScore += boost;
              cand.appliedConstraints.push(`HPSG+RRG:${hc.name}`);
              if (op === 'MAP') {
                if (hc.mapTag && !cand.mappedTags.includes(hc.mapTag)) cand.mappedTags.push(hc.mapTag);
                if (hc.mapSyntacticNode) {
                  cand.syntacticNode = hc.mapSyntacticNode;
                  cand.rrg = { ...cand.rrg, syntacticNode: hc.mapSyntacticNode };
                }
                if (hc.mapRrgLayer && VALID_RRG_LAYERS.has(hc.mapRrgLayer)) {
                  cand.rrgLayer = hc.mapRrgLayer;
                  cand.rrg = { ...cand.rrg, rrgLayer: hc.mapRrgLayer };
                }
              }
            }
          } else if (op === 'REQUIRE' || op === 'SELECT' || op === 'BOOST') {
            const penalty = op === 'REQUIRE' ? 3.5 * hc.weight : 1.5 * hc.weight;
            cand.cgScore -= penalty;
            cand.hpsgViolations.push(`${hc.name}: ${evalRes.mismatches.join('; ')}`);
          }
        }
      }
    }

    const wordIndices = [];
    for (let i = 0; i < n; i++) {
      if (!scoredLists[i].every((c) => c.pos === 'PUNCT')) wordIndices.push(i);
    }

    for (const pat of parser.rrgPatterns || []) {
      if (pat.enabled === false || !pat.sequence?.length) continue;
      const m = pat.sequence.length;
      if (m > wordIndices.length) continue;

      for (let start = 0; start <= wordIndices.length - m; start++) {
        let allPositionsMatch = true;
        const matchedBuckets = [];
        for (let k = 0; k < m; k++) {
          const tokIdx = wordIndices[start + k];
          const targetSym = pat.sequence[k];
          const matching = scoredLists[tokIdx].filter(
            (c) =>
              c.syntacticNode === targetSym ||
              c.rrgLayer === targetSym ||
              c.pos === targetSym ||
              targetSym === '*'
          );
          if (!matching.length) {
            allPositionsMatch = false;
            break;
          }
          matchedBuckets.push(matching);
        }
        if (allPositionsMatch) {
          for (const bucket of matchedBuckets) {
            for (const cand of bucket) {
              cand.cgScore += pat.weight || 2;
              cand.appliedConstraints.push(`RRG-PAT:${pat.name}`);
            }
          }
        }
      }
    }

    const rrgBigrams = parser.corpusStats?.inferredRrgBigrams || {};
    for (let w = 0; w < wordIndices.length - 1; w++) {
      const leftList = scoredLists[wordIndices[w]];
      const rightList = scoredLists[wordIndices[w + 1]];
      for (const lc of leftList) {
        for (const rc of rightList) {
          const freq = rrgBigrams[`${lc.syntacticNode}->${rc.syntacticNode}`] || 0;
          if (freq > 0) {
            const bonus = Math.min(2, freq * 0.35);
            lc.cgScore += bonus;
            rc.cgScore += bonus;
          }
        }
      }
    }

    for (const c of parser.cgConstraints || []) {
      for (let i = 0; i < n; i++) {
        for (const cand of scoredLists[i]) {
          if (c.targetElementType && cand.elementType !== c.targetElementType && cand.affixElementType !== c.targetElementType) {
            continue;
          }
          if (c.targetPos && cand.pos !== c.targetPos) continue;
          if (c.targetSyntacticNode && cand.syntacticNode !== c.targetSyntacticNode) continue;
          if (c.targetTag && !cand.mappedTags.includes(c.targetTag)) continue;

          if (c.positionRule === 'INITIAL' && i !== 0) continue;
          if (c.positionRule === 'FINAL' && i !== n - 1) continue;
          if (c.positionRule === 'BEFORE_VERB' || c.positionRule === 'BEFORE_NUCLEUS') {
            const hasLaterNuc = scoredLists.slice(i + 1).some((lst) => lst.some((x) => x.syntacticNode === 'NUC' || x.pos === 'V'));
            if (!hasLaterNuc) continue;
          }
          if (c.positionRule === 'AFTER_VERB' || c.positionRule === 'AFTER_NUCLEUS') {
            const hasEarlierNuc = scoredLists.slice(0, i).some((lst) => lst.some((x) => x.syntacticNode === 'NUC' || x.pos === 'V'));
            if (!hasEarlierNuc) continue;
          }

          if (c.requiresTag) {
            const presentInSent = scoredLists.some(
              (lst, j) => j !== i && lst.some((x) => x.mappedTags.includes(c.requiresTag))
            );
            if (!presentInSent) {
              if (c.operator === 'REMOVE' || c.operator === 'SELECT') cand.cgScore -= 5 * c.weight;
              continue;
            }
          }

          if (c.forbidsTag) {
            const forbiddenPresent = scoredLists.some(
              (lst, j) => j !== i && lst.some((x) => x.mappedTags.includes(c.forbidsTag))
            );
            if (forbiddenPresent && (c.operator === 'REMOVE' || c.operator === 'SELECT')) {
              cand.cgScore -= 6 * c.weight;
            }
          }

          if (c.operator === 'BOOST') {
            cand.cgScore += c.weight;
            cand.appliedConstraints.push(`BOOST:${c.name}`);
          } else if (c.operator === 'PENALIZE' || c.operator === 'REMOVE') {
            cand.cgScore -= c.weight;
            cand.appliedConstraints.push(`${c.operator}:${c.name}`);
          } else if (c.operator === 'SELECT') {
            cand.cgScore += 2 * c.weight;
            cand.appliedConstraints.push(`SELECT:${c.name}`);
          } else if (c.operator === 'MAP' && c.mapTag) {
            if (!cand.mappedTags.includes(c.mapTag)) cand.mappedTags.push(c.mapTag);
            cand.appliedConstraints.push(`MAP:${c.mapTag}`);
          }
        }
      }
    }

    return scoredLists.map((list) => {
      const sorted = [...list].sort((a, b) => b.cgScore - a.cgScore);
      return {
        selected: sorted[0],
        alternatives: sorted.slice(1)
      };
    });
  }

  function buildRrgSyntacticTree(sentenceText, analyzedTokens, parser) {
    const wordTokens = analyzedTokens.filter((t) => t.pos !== 'PUNCT');
    const prcsNodes = [];
    const pocsNodes = [];
    const nucChildren = [];
    const coreArgs = [];
    const peripheryChildren = [];
    const operatorChildren = [];
    const clauseLinkers = [];

    let argRank = 0;

    for (let idx = 0; idx < wordTokens.length; idx++) {
      const tok = wordTokens[idx];
      const synNode = tok.syntacticNode || tok.rrg?.syntacticNode || 'RP';
      const layer = tok.rrgLayer || tok.rrg?.rrgLayer || 'CORE';

      const leafObj = {
        id: `rrg-tok-${idx + 1}`,
        label: `${synNode} <${tok.pos}>`,
        syntacticNode: synNode,
        rrgLayer: layer,
        pos: tok.pos,
        elementType: tok.elementType,
        grammaticalClass: tok.grammaticalClass || null,
        surface: tok.surface,
        morphemes: tok.morphemes.join('-'),
        gloss: tok.glossParts.join('.'),
        tags: tok.tags,
        avm: tok.avm,
        children: []
      };

      if (synNode === 'PRCS' || (layer === 'SLOT' && idx === 0)) {
        leafObj.label = `PrCS (${synNode} <${tok.pos}>)`;
        prcsNodes.push(leafObj);
      } else if (synNode === 'POCS' || (layer === 'SLOT' && idx === wordTokens.length - 1)) {
        leafObj.label = `PoCS (${synNode} <${tok.pos}>)`;
        pocsNodes.push(leafObj);
      } else if (layer === 'NUCLEUS' || synNode === 'NUC') {
        leafObj.label = `PRED (${synNode} <${tok.pos}>)`;
        nucChildren.push(leafObj);
      } else if (layer === 'OPERATOR' || synNode === 'OP') {
        leafObj.label = `OP [${tok.elementType}/${tok.pos}]`;
        operatorChildren.push(leafObj);
      } else if (layer === 'PERIPHERY' || synNode === 'PP' || synNode === 'ADV' || synNode === 'MOD') {
        peripheryChildren.push(leafObj);
      } else if (synNode === 'CLM' || layer === 'CLAUSE') {
        clauseLinkers.push(leafObj);
      } else {
        argRank += 1;
        const macro = tok.rrg?.macrorole && tok.rrg.macrorole !== 'NONE' && tok.rrg.macrorole !== 'ARG'
          ? tok.rrg.macrorole
          : argRank === 1
          ? 'ACTOR/ARG1'
          : 'UNDERGOER/ARG2';
        leafObj.label = `${macro}: ${synNode} <${tok.pos}>`;
        leafObj.macrorole = macro;
        coreArgs.push(leafObj);
      }
    }

    const clauseChildren = [];

    if (clauseLinkers.length) {
      clauseChildren.push({
        id: 'rrg-clm',
        label: 'CLM (Clause Linkage Marker)',
        syntacticNode: 'CLM',
        rrgLayer: 'CLAUSE',
        children: clauseLinkers
      });
    }

    if (prcsNodes.length) {
      clauseChildren.push({
        id: 'rrg-prcs',
        label: 'PrCS (Pre-Core Slot)',
        syntacticNode: 'PrCS',
        rrgLayer: 'SLOT',
        children: prcsNodes
      });
    }

    const coreChildren = [];
    if (nucChildren.length) {
      coreChildren.push({
        id: 'rrg-nuc',
        label: 'NUCLEUS',
        syntacticNode: 'NUC',
        rrgLayer: 'NUCLEUS',
        children: nucChildren
      });
    }
    coreChildren.push(...coreArgs);

    if (coreChildren.length) {
      clauseChildren.push({
        id: 'rrg-core',
        label: 'CORE',
        syntacticNode: 'CORE',
        rrgLayer: 'CORE',
        children: coreChildren
      });
    }

    if (peripheryChildren.length) {
      clauseChildren.push({
        id: 'rrg-periph',
        label: 'PERIPHERY',
        syntacticNode: 'PERIPHERY',
        rrgLayer: 'PERIPHERY',
        children: peripheryChildren
      });
    }

    if (pocsNodes.length) {
      clauseChildren.push({
        id: 'rrg-pocs',
        label: 'PoCS (Post-Core Slot)',
        syntacticNode: 'PoCS',
        rrgLayer: 'SLOT',
        children: pocsNodes
      });
    }

    if (operatorChildren.length) {
      clauseChildren.push({
        id: 'rrg-op-proj',
        label: 'OPERATOR PROJECTION',
        syntacticNode: 'OP',
        rrgLayer: 'OPERATOR',
        children: operatorChildren
      });
    }

    return {
      label: 'CLAUSE (RRG)',
      framework: 'RRG+HPSG',
      conlangId: parser.conlangId,
      wordOrder: parser.syntaxConfig.wordOrder || 'unspecified',
      headMarking: parser.syntaxConfig.headMarking || 'unspecified',
      sentence: sentenceText,
      children: clauseChildren
    };
  }

  function parseAndGloss(parserOrConlangId, inputText, opts = {}) {
    const parser = ensureExtendedBuckets(
      typeof parserOrConlangId === 'string'
        ? getParserForConlang(parserOrConlangId)
        : parserOrConlangId
    );

    const raw = String(inputText || '').trim();

    // If ConlangParserCore is loaded, delegate to parseMultilevel so legacy callers
    // automatically receive guardrailReport, syntaxTreesByFormalism, phonotactics,
    // and info-structure checks while preserving all legacy fields.
    if (window.ConlangParserCore?.parseMultilevel && !opts.forceLegacy) {
      const coreRes = window.ConlangParserCore.parseMultilevel(parser, raw, opts);
      return {
        ...coreRes,
        activeFeaturesCount: (parser.features || []).length,
        activeHpsgConstraintsCount: (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false).length,
        activePhonotacticsConstraintsCount: (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false).length,
        activeInfoStructConstraintsCount: (parser.infoStructConstraints || []).filter((c) => c.enabled !== false).length,
        syntaxDocumentsCount: (parser.syntaxDocuments || []).length,
        activeRrgPatternsCount: (parser.rrgPatterns || []).filter((p) => p.enabled !== false).length,
        corpusTokensSeen: parser.corpusStats?.totalTokens || 0
      };
    }

    const rawTokens = tokenizeText(raw);

    const tokenReadingLists = rawTokens.map((tok) => {
      if (PUNCT_RE.test(tok)) {
        return [{
          surface: tok,
          normalized: tok,
          lemma: tok,
          elementType: 'punct',
          attachment: '',
          pos: 'PUNCT',
          rrg: { syntacticNode: 'PUNCT', rrgLayer: 'CLAUSE', macrorole: 'NONE', peripheryType: null },
          syntacticNode: 'PUNCT',
          rrgLayer: 'CLAUSE',
          grammaticalClass: null,
          glossSpec: normalizeGlossSpec({}, 'PUNCT', 'PUNCT'),
          morphemes: [tok],
          glossParts: [tok],
          tags: ['PUNCT'],
          avm: createEmptyAvm('punct', []),
          score: 100,
          source: 'punct'
        }];
      }
      return generateTokenReadings(tok, parser);
    });

    const disambiguated = disambiguateSentence(tokenReadingLists, parser);

    const tokens = disambiguated.map(({ selected, alternatives }, idx) => ({
      index: idx,
      surface: selected.surface,
      normalized: selected.normalized,
      lemma: selected.lemma,
      elementType: selected.elementType,
      affixElementType: selected.affixElementType || null,
      attachment: selected.attachment || '',
      pos: selected.pos,
      rrg: selected.rrg,
      syntacticNode: selected.syntacticNode,
      rrgLayer: selected.rrgLayer,
      grammaticalClass: selected.grammaticalClass || null,
      glossSpec: selected.glossSpec,
      morphemes: selected.morphemes,
      glossParts: selected.glossParts,
      tags: selected.mappedTags,
      avm: selected.avm,
      cgScore: Number(selected.cgScore.toFixed(2)),
      source: selected.source,
      appliedConstraints: selected.appliedConstraints,
      hpsgViolations: selected.hpsgViolations,
      alternativesCount: alternatives.length
    }));

    const morphemeLine = tokens
      .map((t, i) => {
        const joined = t.morphemes.join('-');
        return t.pos === 'PUNCT' || i === 0 ? joined : ` ${joined}`;
      })
      .join('')
      .trim();

    const glossLine = tokens
      .map((t, i) => {
        const joined = t.glossParts.join('.');
        return t.pos === 'PUNCT' || i === 0 ? joined : ` ${joined}`;
      })
      .join('')
      .trim();

    const syntaxTree = buildRrgSyntacticTree(raw, tokens, parser);
    const baseResult = {
      conlangId: parser.conlangId,
      conlang: parser.name,
      input: raw,
      morphemeLine,
      glossLine,
      syntaxTree,
      tokens,
      activeFeaturesCount: (parser.features || []).length,
      activeHpsgConstraintsCount: (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false).length,
      activePhonotacticsConstraintsCount: (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false).length,
      activeInfoStructConstraintsCount: (parser.infoStructConstraints || []).filter((c) => c.enabled !== false).length,
      syntaxDocumentsCount: (parser.syntaxDocuments || []).length,
      activeRrgPatternsCount: (parser.rrgPatterns || []).filter((p) => p.enabled !== false).length,
      corpusTokensSeen: parser.corpusStats?.totalTokens || 0
    };

    const guardrailReport = window.HpsgConstraintCompiler?.validateParseAgainstGuardrails
      ? window.HpsgConstraintCompiler.validateParseAgainstGuardrails(parser, baseResult)
      : {
          passed: true,
          activeCounts: {
            grammar: baseResult.activeHpsgConstraintsCount,
            phonotactics: baseResult.activePhonotacticsConstraintsCount,
            infoStructure: baseResult.activeInfoStructConstraintsCount,
            total:
              baseResult.activeHpsgConstraintsCount +
              baseResult.activePhonotacticsConstraintsCount +
              baseResult.activeInfoStructConstraintsCount
          },
          violations: []
        };

    return {
      ...baseResult,
      guardrailReport
    };
  }

  function buildParserFromSpec(spec = {}) {
    const p = getParserForConlang(spec.conlangId || spec.id, spec.meta || spec);
    if (Array.isArray(spec.spellrelaxRules)) {
      for (const r of spec.spellrelaxRules) addSpellrelaxRule(p, r);
    }
    if (Array.isArray(spec.twolRules)) {
      for (const r of spec.twolRules) addTwolRule(p, r);
    }
    if (Array.isArray(spec.affixes)) {
      for (const a of spec.affixes) addAffixRule(p, a);
    }
    if (Array.isArray(spec.lexicon)) {
      addLexiconEntries(p, spec.lexicon);
    }
    if (Array.isArray(spec.glossConstraints)) {
      for (const gc of spec.glossConstraints) addGlossConstraint(p, gc);
    }
    if (Array.isArray(spec.hpsgAvmConstraints)) {
      for (const hc of spec.hpsgAvmConstraints) addHpsgAvmConstraint(p, hc);
    }
    if (Array.isArray(spec.phonotacticsConstraints)) {
      for (const pc of spec.phonotacticsConstraints) addPhonotacticsConstraint(p, pc);
    }
    if (Array.isArray(spec.infoStructConstraints)) {
      for (const ic of spec.infoStructConstraints) addInfoStructConstraint(p, ic);
    }
    if (Array.isArray(spec.fusionalTemplates)) {
      p.fusionalTemplates = [...spec.fusionalTemplates];
    }
    if (Array.isArray(spec.syntaxDocuments)) {
      for (const sd of spec.syntaxDocuments) upsertSyntaxDocument(p, sd);
    }
    if (Array.isArray(spec.rrgPatterns)) {
      for (const rp of spec.rrgPatterns) addRrgPattern(p, rp);
    }
    if (Array.isArray(spec.features)) {
      addConlangFeatures(p, spec.features);
    }
    if (Array.isArray(spec.cgConstraints)) {
      for (const c of spec.cgConstraints) addCgConstraint(p, c);
    }
    if (Array.isArray(spec.corpusTexts)) {
      addCorpusTexts(p, spec.corpusTexts);
    }
    return p;
  }

  return {
    createBlankParser,
    getParserForConlang,
    setParserForConlang,
    deleteParserForConlang,
    listConlangParsers,
    buildParserFromSpec,
    addLexiconEntry,
    addLexiconEntries,
    addAffixRule,
    addTwolRule,
    addSpellrelaxRule,
    addGlossConstraint,
    buildConditionalEntryGloss,
    addHpsgAvmConstraint,
    addPhonotacticsConstraint,
    addInfoStructConstraint,
    upsertSyntaxDocument,
    addRrgPattern,
    addConlangFeature,
    addConlangFeatures,
    addCgConstraint,
    addCorpusText,
    addCorpusTexts,
    parseAndGloss
  };
})();