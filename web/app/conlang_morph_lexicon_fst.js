// web/app/conlang_morph_lexicon_fst.js
// File 3 of 5: Morphology, Allomorph, Allolex & Lexicon FST Layer
// Registers lexemes, allolexes, affixes, allomorphs, clitics, particles & markers,
// resolves FLEx Stem Names (via flat features & HPSG AVM feature paths) and conditioned
// allomorphy, supports fusional/portmanteau morpheme bundles with Leipzig dot-separated
// glosses, performs FST segmentation over normalized/phonological forms, and builds
// conditional glosses with reversal/sense fallback.

window.ConlangMorphLexiconFst = (() => {
  function stripAffixMarkers(form) {
    return String(form || '').replace(/^-+|-+$|^=+|=+$/g, '').trim();
  }

  function normalizeFusionalFeatures(raw) {
    if (!raw) return [];
    const list = Array.isArray(raw)
      ? raw
      : String(raw)
          .split(/[.,;\s+]+/)
          .filter(Boolean);
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const clean = String(item || '').trim().toUpperCase();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
    return out;
  }

  function normalizeVariant(v) {
    if (typeof v === 'string') {
      return {
        form: v.trim(),
        morphEnv: '',
        phonEnv: '',
        synEnv: '',
        gloss: '',
        fusionalFeatures: [],
        weight: 0.9
      };
    }
    return {
      form: String(v?.form || '').trim(),
      morphEnv: String(v?.morphEnv || '').trim(),
      phonEnv: String(v?.phonEnv || '').trim(),
      synEnv: String(v?.synEnv || '').trim(),
      gloss: String(v?.gloss || '').trim(),
      fusionalFeatures: normalizeFusionalFeatures(v?.fusionalFeatures || v?.portmanteauFeatures),
      weight: Number.isFinite(v?.weight) ? v.weight : 0.9
    };
  }

  function resolveSenseAndReversalGloss(entry = {}, parser = null) {
    const directGloss = String(entry.gloss || entry.translation || '').trim();
    if (directGloss) return directGloss;

    const senses = Array.isArray(entry.flexMeta?.senses) ? entry.flexMeta.senses : [];
    for (const s of senses) {
      const sGloss = String(s?.gloss || '').trim();
      if (sGloss) return sGloss;
      const sDef = String(s?.definition || '').trim();
      if (sDef) return sDef;
      const targetLang = String(parser?.dictionaryConfig?.analysisLang || 'en').toLowerCase();
      const revs = Array.isArray(s?.reversals) ? s.reversals : [];
      const matchingRev = revs.find((r) => !r.lang || String(r.lang).toLowerCase() === targetLang) || revs[0];
      if (matchingRev?.form) return String(matchingRev.form).trim();
    }

    return String(entry.lemma || entry.form || '').trim();
  }

  function addLexeme(parser, entry = {}) {
    const core = window.ConlangParserCore;
    if (!parser || !core) return null;
    if (!Array.isArray(parser.lexicon)) parser.lexicon = [];

    const rawForm = String(entry.form || entry.lemma || '').trim();
    if (!rawForm) return null;

    const elementType = String(entry.elementType || 'pos').toLowerCase();
    const cleanForm = elementType === 'affix' || elementType === 'clitic' ? stripAffixMarkers(rawForm) : rawForm;
    const pos = String(entry.pos || 'LEX').trim().toUpperCase();
    const syntacticNode = String(entry.syntacticNode || entry.rrg?.syntacticNode || 'RP').trim().toUpperCase();
    const rrgLayer = String(entry.rrgLayer || entry.rrg?.rrgLayer || 'CORE').trim().toUpperCase();
    const variants = (Array.isArray(entry.variants) ? entry.variants : []).map(normalizeVariant).filter((v) => v.form);
    const resolvedGloss = resolveSenseAndReversalGloss(entry, parser);
    const fusionalFeatures = normalizeFusionalFeatures(entry.fusionalFeatures || entry.portmanteauFeatures);

    const rec = {
      id: entry.id || `lx-${cleanForm.toLowerCase()}-${parser.lexicon.length + 1}`,
      form: cleanForm,
      rawForm,
      lemma: String(entry.lemma || cleanForm).trim(),
      elementType,
      attachment: String(entry.attachment || '').trim(),
      pos,
      syntacticNode,
      rrgLayer,
      rrg: {
        syntacticNode,
        rrgLayer,
        macrorole: String(entry.macrorole || entry.rrg?.macrorole || 'ARG').toUpperCase()
      },
      gloss: resolvedGloss,
      translation: String(entry.translation || resolvedGloss || cleanForm).trim(),
      definition: String(entry.definition || entry.flexMeta?.senses?.[0]?.definition || '').trim(),
      ontoClass: String(entry.ontoClass || '').trim(),
      ontoProperty: String(entry.ontoProperty || '').trim(),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      fusionalFeatures,
      variants,
      flexMeta: entry.flexMeta || null,
      avm: entry.avm || core.createEmptyAvm(elementType, []),
      priority: Number.isFinite(entry.priority) ? entry.priority : 1
    };

    const idx = parser.lexicon.findIndex((x) => x.id === rec.id || x.lemma.toLowerCase() === rec.lemma.toLowerCase());
    if (idx >= 0) parser.lexicon[idx] = { ...parser.lexicon[idx], ...rec };
    else parser.lexicon.push(rec);

    if (elementType === 'affix' || elementType === 'clitic') {
      addAffix(parser, {
        id: `aff-${rec.id}`,
        elementType,
        affix: cleanForm,
        position: entry.attachment || (rawForm.startsWith('-') || rawForm.startsWith('=') ? 'suffix' : 'prefix'),
        posFilter: entry.posFilter || null,
        gloss: rec.gloss,
        fusionalFeatures,
        variants
      });
    }

    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addAffix(parser, rule = {}) {
    if (!parser) return null;
    if (!Array.isArray(parser.affixes)) parser.affixes = [];

    const affix = stripAffixMarkers(rule.affix || rule.form || '');
    if (!affix) return null;

    const allomorphs = (Array.isArray(rule.allomorphs || rule.variants) ? (rule.allomorphs || rule.variants) : [])
      .map(normalizeVariant)
      .filter((v) => v.form);

    const fusionalFeatures = normalizeFusionalFeatures(rule.fusionalFeatures || rule.portmanteauFeatures);

    const rec = {
      id: rule.id || `aff-${affix}-${parser.affixes.length + 1}`,
      elementType: rule.elementType === 'clitic' ? 'clitic' : 'affix',
      affix,
      position: String(rule.position || 'suffix').toLowerCase(), // 'prefix' | 'suffix' | 'infix' | 'proclitic' | 'enclitic'
      posFilter: rule.posFilter ? String(rule.posFilter).toUpperCase() : null,
      gloss: String(rule.gloss || (fusionalFeatures.length ? fusionalFeatures.join('.') : affix)).trim(),
      fusionalFeatures,
      allomorphs,
      priority: Number.isFinite(rule.priority) ? rule.priority : 1.5
    };

    const idx = parser.affixes.findIndex((a) => a.id === rec.id);
    if (idx >= 0) parser.affixes[idx] = rec;
    else parser.affixes.push(rec);

    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function matchesEnv(envExpr, contextStr) {
    if (!envExpr) return true;
    try {
      return new RegExp(envExpr, 'iu').test(contextStr);
    } catch {
      return String(contextStr || '').toLowerCase().includes(String(envExpr).toLowerCase());
    }
  }

  /**
   * Builds a Leipzig-compliant gloss string.
   * Supports fusional/portmanteau feature bundles (e.g. ['1SG', 'ERG', 'PST'])
   * emitted as dot-separated cumulative tags (e.g. SEE.1SG.ERG.PST).
   */
  function buildGloss(parser, baseGloss, meta = {}) {
    const parts = [];
    const seen = new Set();
    const pushPart = (p) => {
      const clean = String(p || '').trim();
      if (!clean) return;
      for (const sub of clean.split('.')) {
        const s = sub.trim();
        if (!s || seen.has(s.toUpperCase())) continue;
        seen.add(s.toUpperCase());
        parts.push(s);
      }
    };

    const fallback = resolveSenseAndReversalGloss(meta, parser);
    const root = String(baseGloss || fallback || meta.lemma || '').trim().toUpperCase().replace(/\s+/g, '.');
    if (root) pushPart(root);

    // Append cumulative fusional / portmanteau features (Leipzig dot-separated)
    const fusional = normalizeFusionalFeatures([
      ...(Array.isArray(meta.fusionalFeatures) ? meta.fusionalFeatures : normalizeFusionalFeatures(meta.fusionalFeatures)),
      ...(Array.isArray(meta.stemFeatures) ? meta.stemFeatures : [])
    ]);
    for (const f of fusional) {
      pushPart(f);
    }

    const constraints = Array.isArray(parser?.glossConstraints) ? parser.glossConstraints : [];
    const isEnabled = (dim) => {
      const rule = constraints.find((c) => c.dimension === dim);
      if (!rule) return dim !== 'syntacticNode';
      if (rule.enabled === false) return false;
      if (rule.applicablePos?.length && !rule.applicablePos.includes(meta.pos)) return false;
      if (rule.applicableSyntacticNodes?.length && !rule.applicableSyntacticNodes.includes(meta.syntacticNode)) return false;
      return true;
    };

    if (isEnabled('partOfSpeech') && meta.pos && meta.pos !== 'LEX') pushPart(meta.pos);
    if (isEnabled('syntacticNode') && meta.syntacticNode) pushPart(meta.syntacticNode);
    return parts.join('.');
  }

  /**
   * Evaluates HPSG AVM path expressions (e.g., "CASE=ERG", "HEAD|TENSE=PST", "INFO-STR|FOCUS=+")
   * against flattened AVM path maps from the lexeme and/or active clause context.
   */
  function matchAvmFeaturePath(expr, flatAvmMap) {
    if (!expr || !flatAvmMap || typeof flatAvmMap !== 'object') return false;
    const m = String(expr).trim().match(/^([A-Za-z0-9_|.-]+)\s*(?:=|:)\s*(.+)$/);
    if (!m) return false;
    const wantPath = m[1].trim().toUpperCase();
    const wantVal = m[2].trim().toLowerCase();

    for (const [path, spec] of Object.entries(flatAvmMap)) {
      const pUp = path.toUpperCase();
      if (pUp === wantPath || pUp.endsWith(`|${wantPath}`)) {
        const gotVal = String(spec?.value ?? '').trim().toLowerCase();
        if (gotVal === wantVal || gotVal.includes(wantVal)) return true;
      }
    }
    return false;
  }

  function resolveStemNameMatch(lx, low, envContext, activeFeatures = [], activeAvmPaths = null) {
    const flexCore = window.FlexDictionaryCore;
    const core = window.ConlangParserCore;
    const stemNames = Array.isArray(lx?.flexMeta?.stemNames) ? lx.flexMeta.stemNames : [];
    if (!stemNames.length) return null;

    // Merge lexeme AVM paths with any active clause/context AVM paths
    const lexFlat = lx?.avm && core?.flattenAvmPaths ? core.flattenAvmPaths(lx.avm) : {};
    const mergedAvm = { ...lexFlat, ...(activeAvmPaths || {}) };

    if (activeFeatures.length && flexCore?.resolveStemForFeatures) {
      const resolved = flexCore.resolveStemForFeatures(lx, activeFeatures);
      if (resolved?.stemName && stripAffixMarkers(resolved.form).toLowerCase() === low) {
        return {
          form: resolved.form,
          stemName: resolved.stemName,
          features: normalizeFusionalFeatures(activeFeatures),
          matchedAvmPaths: []
        };
      }
    }

    for (const sn of stemNames) {
      const snLow = stripAffixMarkers(sn.stemForm || '').toLowerCase();
      if (!snLow || snLow !== low) continue;

      const feats = Array.isArray(sn.features) ? sn.features : [];
      const avmPathsSpec = Array.isArray(sn.avmPaths) ? sn.avmPaths : [];
      const matchedAvmPaths = [];

      // Check explicit HPSG AVM path requirements on the stem name (if any)
      let avmOk = true;
      if (avmPathsSpec.length) {
        avmOk = avmPathsSpec.every((expr) => {
          const hit = matchAvmFeaturePath(expr, mergedAvm);
          if (hit) matchedAvmPaths.push(expr);
          return hit;
        });
      }

      // Check flat features (which may also contain "PATH=VALUE" AVM expressions)
      const envMatch =
        !feats.length ||
        feats.some((f) => {
          if (/[=:]/.test(String(f))) {
            const hit = matchAvmFeaturePath(f, mergedAvm);
            if (hit) matchedAvmPaths.push(String(f));
            return hit;
          }
          return matchesEnv(f, envContext);
        });

      if (avmOk && envMatch) {
        const flatFeats = normalizeFusionalFeatures(feats.filter((f) => !/[=:]/.test(String(f))));
        return {
          form: sn.stemForm,
          stemName: sn.name,
          features: flatFeats,
          matchedAvmPaths
        };
      }
    }
    return null;
  }

  function findFusionalTemplateMatch(parser, low, envContext) {
    const templates = Array.isArray(parser?.fusionalTemplates) ? parser.fusionalTemplates : [];
    for (const tpl of templates) {
      const surfLow = String(tpl.surface || '').trim().toLowerCase();
      if (!surfLow || surfLow !== low) continue;
      if (tpl.allomorphEnv && !matchesEnv(tpl.allomorphEnv, envContext)) continue;
      return tpl;
    }
    return null;
  }

  function generateReadings(parser, surfaceToken, phonology = {}, opts = {}) {
    const core = window.ConlangParserCore;
    const norm = String(phonology.normalized || surfaceToken || '').trim();
    const low = norm.toLowerCase();
    const activeFeatures = Array.isArray(opts.features) ? opts.features : [];
    const activeAvmPaths = opts.avm && core?.flattenAvmPaths ? core.flattenAvmPaths(opts.avm) : (opts.avmPaths || null);
    const envContext = `${phonology.ipa || ''} ${phonology.tone || ''} ${phonology.stress || ''} ${norm} ${activeFeatures.join(' ')}`;
    const readings = [];

    // 0. Check compiled VisualSyntaxStudio fusional templates for direct portmanteau matches
    const matchedTemplate = findFusionalTemplateMatch(parser, low, envContext);

    // 1. Direct lexeme, Stem Name (flat + HPSG AVM paths), fusional bundle & conditioned allolex lookup
    for (const lx of parser.lexicon || []) {
      const baseLow = String(lx.form || lx.lemma || '').toLowerCase();
      const matchedStem = resolveStemNameMatch(lx, low, envContext, activeFeatures, activeAvmPaths);
      let matchedVariant = null;

      if (!matchedStem) {
        for (const v of lx.variants || []) {
          const vLow = stripAffixMarkers(v.form).toLowerCase();
          if (vLow === low && matchesEnv(v.phonEnv || v.morphEnv, envContext)) {
            matchedVariant = v;
            break;
          }
        }
      }

      if (baseLow === low || matchedStem || matchedVariant) {
        const fusionalBundle = normalizeFusionalFeatures([
          ...(lx.fusionalFeatures || []),
          ...(matchedVariant?.fusionalFeatures || []),
          ...(matchedStem?.features || []),
          ...(matchedTemplate?.lexemeId === lx.id ? matchedTemplate.fusionalFeatures || [] : [])
        ]);

        const glossSource = matchedVariant?.gloss || resolveSenseAndReversalGloss(lx, parser);
        const gloss = buildGloss(parser, glossSource, {
          ...lx,
          fusionalFeatures: fusionalBundle
        });
        const chosenForm = matchedStem ? matchedStem.form : matchedVariant ? matchedVariant.form : lx.form;
        const source = matchedStem
          ? 'stem-name'
          : matchedVariant
          ? 'allolex'
          : fusionalBundle.length > 1
          ? 'fusional-lexicon'
          : 'lexicon';
        const bonus = (matchedStem ? 0.85 : matchedVariant ? 0.6 : 0) + (fusionalBundle.length > 1 ? 0.35 : 0);

        readings.push({
          surface: surfaceToken,
          lemma: lx.lemma,
          elementType: lx.elementType,
          pos: lx.pos,
          syntacticNode: lx.syntacticNode,
          rrgLayer: lx.rrgLayer,
          stemName: matchedStem?.stemName || null,
          fusionalFeatures: fusionalBundle,
          morphemes: [chosenForm],
          glossParts: [gloss],
          translation: lx.translation || glossSource || lx.lemma,
          tags: [
            ...new Set([
              ...(lx.tags || []),
              ...fusionalBundle,
              lx.elementType.toUpperCase(),
              lx.pos,
              lx.syntacticNode,
              ...(fusionalBundle.length > 1 ? ['FUSIONAL', 'PORTMANTEAU'] : []),
              ...(matchedStem ? ['STEM_NAME', `STEM:${matchedStem.stemName}`] : []),
              ...(matchedVariant ? ['ALLOLEX'] : [])
            ])
          ],
          avm: lx.avm ? core.cloneAvm(lx.avm) : core.createEmptyAvm(lx.elementType, []),
          score: 10 + (lx.priority || 1) + bonus,
          source
        });
      }
    }

    // 1b. Standalone fusional template reading (if not already covered by a lexeme)
    if (matchedTemplate && !readings.length) {
      const bundle = normalizeFusionalFeatures(matchedTemplate.fusionalFeatures);
      const tplGloss = matchedTemplate.gloss || bundle.join('.') || norm.toUpperCase();
      readings.push({
        surface: surfaceToken,
        lemma: matchedTemplate.surface || norm,
        elementType: 'pos',
        pos: 'LEX',
        syntacticNode: 'RP',
        rrgLayer: 'CORE',
        stemName: matchedTemplate.stemName || null,
        fusionalFeatures: bundle,
        morphemes: matchedTemplate.morphemes?.length ? matchedTemplate.morphemes : [norm],
        glossParts: [tplGloss],
        translation: matchedTemplate.surface || norm,
        tags: [...new Set([...bundle, 'FUSIONAL', 'PORTMANTEAU', ...(matchedTemplate.stemName ? ['STEM_NAME', `STEM:${matchedTemplate.stemName}`] : [])])],
        avm: core.createEmptyAvm('word', []),
        score: 9.5,
        source: 'fusional-template'
      });
    }

    // 2. Affix & allomorph FST segmentation (with fusional/portmanteau affixes, Stem Names & sense/reversal fallback)
    for (const af of parser.affixes || []) {
      const forms = [
        {
          form: af.affix,
          gloss: af.gloss,
          fusionalFeatures: af.fusionalFeatures || [],
          bonus: 0,
          isAllomorph: false
        },
        ...(af.allomorphs || [])
          .filter((a) => matchesEnv(a.phonEnv || a.morphEnv, envContext))
          .map((a) => ({
            form: stripAffixMarkers(a.form),
            gloss: a.gloss || af.gloss,
            fusionalFeatures: a.fusionalFeatures?.length ? a.fusionalFeatures : af.fusionalFeatures || [],
            bonus: 0.4,
            isAllomorph: true
          }))
      ];

      for (const afForm of forms) {
        const afLow = afForm.form.toLowerCase();
        if (!afLow || low.length <= afLow.length) continue;

        let stemCand = '';
        let isPrefix = false;
        if ((af.position === 'prefix' || af.position === 'proclitic') && low.startsWith(afLow)) {
          stemCand = norm.slice(afForm.form.length);
          isPrefix = true;
        } else if ((af.position === 'suffix' || af.position === 'enclitic') && low.endsWith(afLow)) {
          stemCand = norm.slice(0, norm.length - afForm.form.length);
          isPrefix = false;
        }
        if (!stemCand) continue;

        const stemLow = stemCand.toLowerCase();
        for (const lx of parser.lexicon || []) {
          if (lx.elementType === 'affix') continue;
          if (af.posFilter && lx.pos !== af.posFilter) continue;

          const stemMatch = resolveStemNameMatch(lx, stemLow, envContext, activeFeatures, activeAvmPaths);
          const baseMatch = String(lx.lemma || '').toLowerCase() === stemLow;
          if (!stemMatch && !baseMatch) continue;

          const stemForm = stemMatch ? stemMatch.form : lx.lemma;
          const stemGlossSource = resolveSenseAndReversalGloss(lx, parser);
          const stemFusional = normalizeFusionalFeatures([
            ...(lx.fusionalFeatures || []),
            ...(stemMatch?.features || [])
          ]);
          const affFusional = normalizeFusionalFeatures(afForm.fusionalFeatures);

          const stemGloss = buildGloss(parser, stemGlossSource, {
            ...lx,
            fusionalFeatures: stemFusional
          });
          const affGloss = affFusional.length
            ? affFusional.join('.')
            : String(afForm.gloss || af.gloss).toUpperCase().replace(/\s+/g, '.');

          const morphemes = isPrefix ? [afForm.form, stemForm] : [stemForm, afForm.form];
          const glossParts = isPrefix ? [affGloss, stemGloss] : [stemGloss, affGloss];
          const combinedFusional = normalizeFusionalFeatures([...stemFusional, ...affFusional]);

          readings.push({
            surface: surfaceToken,
            lemma: lx.lemma,
            elementType: lx.elementType,
            pos: lx.pos,
            syntacticNode: lx.syntacticNode,
            rrgLayer: lx.rrgLayer,
            stemName: stemMatch?.stemName || null,
            fusionalFeatures: combinedFusional,
            morphemes,
            glossParts,
            translation: lx.translation || stemGlossSource || lx.lemma,
            tags: [
              ...new Set([
                ...(lx.tags || []),
                ...combinedFusional,
                lx.elementType.toUpperCase(),
                af.elementType.toUpperCase(),
                lx.pos,
                ...(affFusional.length > 1 || stemFusional.length > 1 ? ['FUSIONAL', 'PORTMANTEAU'] : []),
                ...(stemMatch ? ['STEM_NAME', `STEM:${stemMatch.stemName}`] : []),
                ...(afForm.isAllomorph ? ['ALLOMORPH'] : [])
              ])
            ],
            avm: lx.avm ? core.cloneAvm(lx.avm) : core.createEmptyAvm(lx.elementType, []),
            score: 8 + (af.priority || 1) + afForm.bonus + (stemMatch ? 0.5 : 0) + (affFusional.length > 1 ? 0.3 : 0),
            source: stemMatch
              ? 'fst-stem-name'
              : affFusional.length > 1
              ? 'fst-fusional-affix'
              : afForm.isAllomorph
              ? 'fst-allomorph'
              : 'fst-affix'
          });
        }
      }
    }

    // 3. Underspecified fallback reading
    if (!readings.length) {
      readings.push({
        surface: surfaceToken,
        lemma: norm,
        elementType: 'pos',
        pos: 'UNK',
        syntacticNode: 'RP',
        rrgLayer: 'CORE',
        fusionalFeatures: [],
        morphemes: phonology.syllables?.length ? phonology.syllables : [norm],
        glossParts: [norm.toUpperCase()],
        translation: norm,
        tags: ['UNK', 'UNDERSPECIFIED'],
        avm: core.createEmptyAvm('word', []),
        score: 0.5,
        source: 'fallback'
      });
    }

    return readings;
  }

  return {
    normalizeFusionalFeatures,
    resolveSenseAndReversalGloss,
    addLexeme,
    addAffix,
    buildGloss,
    resolveStemNameMatch,
    generateReadings
  };
})();