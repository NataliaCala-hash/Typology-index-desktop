// web/app/conlang_morph_lexicon_fst.js
// File 3 of 5: Morphology, Allomorph, Allolex & Lexicon FST Layer
// Registers lexemes, allolexes, affixes, allomorphs, clitics, particles & markers,
// performs FST segmentation over normalized/phonological forms, and builds glosses.

window.ConlangMorphLexiconFst = (() => {
  function stripAffixMarkers(form) {
    return String(form || '').replace(/^-+|-+$|^=+|=+$/g, '').trim();
  }

  function normalizeVariant(v) {
    if (typeof v === 'string') return { form: v.trim(), morphEnv: '', phonEnv: '', synEnv: '', gloss: '', weight: 0.9 };
    return {
      form: String(v?.form || '').trim(),
      morphEnv: String(v?.morphEnv || '').trim(),
      phonEnv: String(v?.phonEnv || '').trim(),
      synEnv: String(v?.synEnv || '').trim(),
      gloss: String(v?.gloss || '').trim(),
      weight: Number.isFinite(v?.weight) ? v.weight : 0.9
    };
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
      rrg: { syntacticNode, rrgLayer, macrorole: String(entry.macrorole || entry.rrg?.macrorole || 'ARG').toUpperCase() },
      gloss: String(entry.gloss || cleanForm).trim(),
      translation: String(entry.translation || entry.gloss || cleanForm).trim(),
      definition: String(entry.definition || '').trim(),
      ontoClass: String(entry.ontoClass || '').trim(),
      ontoProperty: String(entry.ontoProperty || '').trim(),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      variants,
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
    const rec = {
      id: rule.id || `aff-${affix}-${parser.affixes.length + 1}`,
      elementType: rule.elementType === 'clitic' ? 'clitic' : 'affix',
      affix,
      position: String(rule.position || 'suffix').toLowerCase(),
      posFilter: rule.posFilter ? String(rule.posFilter).toUpperCase() : null,
      gloss: String(rule.gloss || affix).trim(),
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
    try { return new RegExp(envExpr, 'iu').test(contextStr); }
    catch { return String(contextStr || '').toLowerCase().includes(String(envExpr).toLowerCase()); }
  }

  function buildGloss(parser, baseGloss, meta = {}) {
    const parts = [];
    const root = String(baseGloss || meta.lemma || '').trim().toUpperCase().replace(/\s+/g, '.');
    if (root) parts.push(root);
    const constraints = Array.isArray(parser.glossConstraints) ? parser.glossConstraints : [];
    const isEnabled = (dim) => {
      const rule = constraints.find((c) => c.dimension === dim);
      if (!rule) return dim !== 'syntacticNode';
      if (rule.enabled === false) return false;
      if (rule.applicablePos?.length && !rule.applicablePos.includes(meta.pos)) return false;
      if (rule.applicableSyntacticNodes?.length && !rule.applicableSyntacticNodes.includes(meta.syntacticNode)) return false;
      return true;
    };
    if (isEnabled('partOfSpeech') && meta.pos && meta.pos !== 'LEX') parts.push(meta.pos);
    if (isEnabled('syntacticNode') && meta.syntacticNode) parts.push(meta.syntacticNode);
    return parts.join('.');
  }

  function generateReadings(parser, surfaceToken, phonology = {}) {
    const core = window.ConlangParserCore;
    const norm = String(phonology.normalized || surfaceToken || '').trim();
    const low = norm.toLowerCase();
    const envContext = `${phonology.ipa || ''} ${phonology.tone || ''} ${phonology.stress || ''} ${norm}`;
    const readings = [];

    for (const lx of parser.lexicon || []) {
      const baseLow = String(lx.form || lx.lemma || '').toLowerCase();
      let matchedVariant = null;
      for (const v of lx.variants || []) {
        if (stripAffixMarkers(v.form).toLowerCase() === low && matchesEnv(v.phonEnv || v.morphEnv, envContext)) {
          matchedVariant = v;
          break;
        }
      }
      if (baseLow === low || matchedVariant) {
        const gloss = matchedVariant?.gloss || buildGloss(parser, lx.gloss, lx);
        readings.push({
          surface: surfaceToken, lemma: lx.lemma, elementType: lx.elementType, pos: lx.pos,
          syntacticNode: lx.syntacticNode, rrgLayer: lx.rrgLayer,
          morphemes: [matchedVariant ? matchedVariant.form : lx.form],
          glossParts: [gloss], translation: lx.translation || lx.gloss || lx.lemma,
          tags: [...new Set([...(lx.tags || []), lx.elementType.toUpperCase(), lx.pos, lx.syntacticNode, ...(matchedVariant ? ['ALLOLEX'] : [])])],
          avm: lx.avm ? core.cloneAvm(lx.avm) : core.createEmptyAvm(lx.elementType, []),
          score: 10 + (lx.priority || 1) + (matchedVariant ? 0.6 : 0),
          source: matchedVariant ? 'allolex' : 'lexicon'
        });
      }
    }

    for (const af of parser.affixes || []) {
      const forms = [
        { form: af.affix, gloss: af.gloss, bonus: 0, isAllomorph: false },
        ...(af.allomorphs || [])
          .filter((a) => matchesEnv(a.phonEnv || a.morphEnv, envContext))
          .map((a) => ({ form: stripAffixMarkers(a.form), gloss: a.gloss || af.gloss, bonus: 0.4, isAllomorph: true }))
      ];
      for (const afForm of forms) {
        const afLow = afForm.form.toLowerCase();
        if (!afLow || low.length <= afLow.length) continue;
        let stemCand = '', isPrefix = false;
        if ((af.position === 'prefix' || af.position === 'proclitic') && low.startsWith(afLow)) {
          stemCand = norm.slice(afForm.form.length); isPrefix = true;
        } else if ((af.position === 'suffix' || af.position === 'enclitic') && low.endsWith(afLow)) {
          stemCand = norm.slice(0, norm.length - afForm.form.length); isPrefix = false;
        }
        if (!stemCand) continue;
        const stemLow = stemCand.toLowerCase();
        for (const lx of parser.lexicon || []) {
          if (lx.elementType === 'affix' || (af.posFilter && lx.pos !== af.posFilter)) continue;
          if (String(lx.lemma || '').toLowerCase() !== stemLow) continue;
          const stemGloss = buildGloss(parser, lx.gloss, lx);
          const affGloss = String(afForm.gloss || af.gloss).toUpperCase();
          readings.push({
            surface: surfaceToken, lemma: lx.lemma, elementType: lx.elementType, pos: lx.pos,
            syntacticNode: lx.syntacticNode, rrgLayer: lx.rrgLayer,
            morphemes: isPrefix ? [afForm.form, lx.lemma] : [lx.lemma, afForm.form],
            glossParts: isPrefix ? [affGloss, stemGloss] : [stemGloss, affGloss],
            translation: lx.translation || lx.gloss || lx.lemma,
            tags: [...new Set([...(lx.tags || []), lx.elementType.toUpperCase(), af.elementType.toUpperCase(), lx.pos, ...(afForm.isAllomorph ? ['ALLOMORPH'] : [])])],
            avm: lx.avm ? core.cloneAvm(lx.avm) : core.createEmptyAvm(lx.elementType, []),
            score: 8 + (af.priority || 1) + afForm.bonus,
            source: afForm.isAllomorph ? 'fst-allomorph' : 'fst-affix'
          });
        }
      }
    }

    if (!readings.length) {
      readings.push({
        surface: surfaceToken, lemma: norm, elementType: 'pos', pos: 'UNK', syntacticNode: 'RP', rrgLayer: 'CORE',
        morphemes: phonology.syllables?.length ? phonology.syllables : [norm],
        glossParts: [norm.toUpperCase()], translation: norm, tags: ['UNK', 'UNDERSPECIFIED'],
        avm: core.createEmptyAvm('word', []), score: 0.5, source: 'fallback'
      });
    }

    return readings;
  }

  return { addLexeme, addAffix, buildGloss, generateReadings };
})();