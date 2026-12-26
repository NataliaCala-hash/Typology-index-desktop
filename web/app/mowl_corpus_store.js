// web/app/mowl_corpus_store.js
// Step 4 of the mOWL-style Ontological Corpus Parser pipeline.
// Manages isolated, persistent mOWL corpora (manual ontological sentence parses,
// lexical-to-ontology class/property bindings, and walk/embedding configs)
// keyed per workspace (conlang, language page, research project, or ontology)
// and persisted inside StudioStore.

window.MowlCorpusStore = (() => {
  const memoryFallback = {};

  const DEFAULT_CORPUS_CONFIG = {
    ontFilter: 'ALL',
    includeCatalog: true,
    onlyOntologyId: null,
    numWalks: 15,
    walkLength: 10,
    p: 1.0,
    q: 1.0,
    alphaRestart: 0.0,
    includeAnnotations: true,
    dim: 32,
    windowSize: 3,
    epochs: 6,
    manualWeight: 3,
    seed: 1337
  };

  function getStoreBucket() {
    const store = window.StudioStore?.get?.();
    if (store && typeof store === 'object') {
      if (!store.mowlCorpora || typeof store.mowlCorpora !== 'object') {
        store.mowlCorpora = {};
      }
      return store.mowlCorpora;
    }
    return memoryFallback;
  }

  function inferWorkspaceType(scopeKey) {
    const k = String(scopeKey || '').toLowerCase();
    if (k.startsWith('conlang:')) return 'conlang';
    if (k.startsWith('lang:')) return 'language';
    if (k.startsWith('project:')) return 'project';
    if (k.startsWith('ont:')) return 'ontology';
    return 'custom';
  }

  function makeScopeKey(workspaceType, entityId) {
    const type = String(workspaceType || 'custom').trim().toLowerCase();
    const id = String(entityId || 'default').trim();
    return `${type}:${id}`;
  }

  function ensureCorpusShape(record, scopeKey, meta = {}) {
    const now = new Date().toISOString();
    if (!record || typeof record !== 'object') {
    
  function syncFlexDomainsAndReversalsToScope(scopeKey, target, { analysisLang = 'en', immediateSave = true } = {}) {
    if (!target || !Array.isArray(target.lexicon)) return { bindingsAdded: 0, sentencesAdded: 0 };
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key, { label: target.name || target.languageName || key });
    const lang = String(analysisLang || target.dictionaryConfig?.analysisLang || 'en').toLowerCase();
    let bindingsAdded = 0;
    let sentencesAdded = 0;

    const flexCore = window.FlexDictionaryCore;
    if (flexCore?.ensureTargetState) flexCore.ensureTargetState(target);

    for (const entry of target.lexicon) {
      if (!entry) continue;
      const fm = entry.flexMeta || {};
      const senses = Array.isArray(fm.senses) && fm.senses.length
        ? fm.senses
        : [{
            id: `sns-${entry.id || entry.form}`,
            gloss: entry.gloss || '',
            definition: entry.definition || '',
            pos: entry.pos || 'LEX',
            semanticDomains: entry.ontoClass ? [{ code: '0', name: entry.ontoClass, owlClass: entry.ontoClass }] : [],
            reversals: entry.gloss ? [{ lang, form: entry.gloss }] : [],
            examples: []
          }];

      for (const sense of senses) {
        const doms = Array.isArray(sense.semanticDomains) ? sense.semanticDomains : [];
        const revs = Array.isArray(sense.reversals) ? sense.reversals : [];
        const primaryOwl = entry.ontoClass || doms.find((d) => d.owlClass)?.owlClass || '';

        // 1. Bind semantic domains to lexical ontology bindings
        for (const dom of doms) {
          const domLabel = [dom.code, dom.name].filter(Boolean).join(' ').trim();
          const owlCls = dom.owlClass || primaryOwl || (domLabel ? `flex:SemDom_${domLabel.replace(/\W+/g, '_')}` : '');
          if (!owlCls) continue;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: entry.form,
              lemma: entry.lemma || entry.form,
              gloss: sense.gloss || entry.gloss || '',
              pos: sense.pos || entry.pos || '',
              ontoClass: owlCls,
              relation: 'flex:mapsToSemanticDomain',
              ontoProperty: entry.ontoProperty || '',
              notes: domLabel ? `Semantic Domain: ${domLabel}` : ''
            },
            false
          );
          if (b) bindingsAdded++;
        }

        // 2. Bind reversal concepts to scoped mOWL graph/bindings & sentence triples
        for (const rev of revs) {
          const revForm = String(rev.form || '').trim();
          if (!revForm) continue;
          const revLang = String(rev.lang || lang).toLowerCase();
          const revConcept = `flex:Reversal_${revLang}_${revForm.replace(/\W+/g, '_')}`;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: revForm,
              lemma: revForm.toLowerCase(),
              gloss: entry.form,
              pos: sense.pos || entry.pos || '',
              ontoClass: primaryOwl || revConcept,
              relation: 'flex:reversalOf',
              ontoProperty: 'flex:reversalOf',
              notes: `Reversal (${revLang}) of ${entry.form} (${sense.gloss || entry.gloss || ''})`
            },
            false
          );
          if (b) bindingsAdded++;

          if (entry.form) {
            const relId = `mrel-rev-${entry.id}-${revLang}-${revForm.toLowerCase().replace(/\W+/g, '_')}`;
            const exists = corpus.sentences.some((s) => s.id === `msent-rev-${entry.id}`);
            if (!exists) {
              addManualSentenceParse(
                key,
                {
                  id: `msent-rev-${entry.id}`,
                  text: `${entry.form} — ${revForm}`,
                  translation: revForm,
                  source: 'flex-reversal',
                  tokens: [
                    { surface: entry.form, lemma: entry.lemma || entry.form, gloss: sense.gloss || entry.gloss || '', pos: entry.pos || 'LEX', ontoClass: primaryOwl || '' },
                    { surface: revForm, lemma: revForm.toLowerCase(), gloss: 'REV', pos: 'REV', ontoClass: revConcept }
                  ],
                  relations: [
                    {
                      id: relId,
                      source: entry.form,
                      sourceClass: primaryOwl || '',
                      relation: 'flex:hasReversalConcept',
                      target: revForm,
                      targetClass: revConcept
                    }
                  ],
                  notes: `Auto-synced from FLEx reversal index (${revLang})`
                },
                false
              );
              sentencesAdded++;
            }
          }
        }
      }
    }

    if (immediateSave && (bindingsAdded || sentencesAdded)) {
      saveToStore(true);
    }
    return { bindingsAdded, sentencesAdded };
  }

  function exportScopedMowlTurtle(scopeKey, target = null) {
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key);
    const lines = [
      `@prefix : <http://typologyindex.org/ont#> .`,
      `@prefix flex: <http://typologyindex.org/flex#> .`,
      `@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .`,
      `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`,
      `@prefix owl: <http://www.w3.org/2002/07/owl#> .`,
      ''
    ];

    const safeId = (s) => String(s || '').replace(/[^a-zA-Z0-9_]/g, '_') || 'item';

    for (const b of corpus.lexicalBindings || []) {
      const subj = `:lex_${safeId(b.form)}`;
      lines.push(`${subj} rdfs:label "${String(b.form).replace(/"/g, '\\"')}" .`);
      if (b.ontoClass) lines.push(`${subj} rdf:type ${b.ontoClass} .`);
      if (b.ontoProperty) lines.push(`${subj} ${b.ontoProperty} :${safeId(b.gloss || b.lemma)} .`);
      if (b.relation === 'flex:reversalOf' && b.gloss) {
        lines.push(`${subj} flex:reversalOf :lex_${safeId(b.gloss)} .`);
      }
    }

    if (target && Array.isArray(target.lexicon)) {
      for (const entry of target.lexicon) {
        const lxId = `:lex_${safeId(entry.form)}`;
        for (const s of entry.flexMeta?.senses || []) {
          for (const d of s.semanticDomains || []) {
            const domId = `flex:SemDom_${safeId([d.code, d.name].filter(Boolean).join('_'))}`;
            lines.push(`${domId} a owl:Class ; rdfs:label "${String([d.code, d.name].filter(Boolean).join(' ')).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:mapsToSemanticDomain ${domId} .`);
            if (d.owlClass) lines.push(`${domId} rdfs:subClassOf ${d.owlClass} .`);
          }
          for (const r of s.reversals || []) {
            const revId = `flex:Reversal_${safeId(r.lang || 'en')}_${safeId(r.form)}`;
            lines.push(`${revId} a owl:Class ; rdfs:label "${String(r.form).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:hasReversalConcept ${revId} .`);
          }
        }
      }
    }

    return lines.join('\n').trim();
  }

  return {
    syncFlexDomainsAndReversalsToScope,
    exportScopedMowlTurtle,
        scopeKey,
        label: meta.label || scopeKey,
        workspaceType: meta.workspaceType || inferWorkspaceType(scopeKey),
        createdAt: now,
        updatedAt: now,
        config: { ...DEFAULT_CORPUS_CONFIG, ...(meta.config || {}) },
        sentences: [],
        lexicalBindings: [],
        lastTrainStats: null
      };
    }

    record.scopeKey = scopeKey;
    if (meta.label) record.label = meta.label;
    if (!record.label) record.label = scopeKey;
    if (!record.workspaceType) record.workspaceType = meta.workspaceType || inferWorkspaceType(scopeKey);
    if (!record.createdAt) record.createdAt = now;
    if (!record.updatedAt) record.updatedAt = now;
    record.config = { ...DEFAULT_CORPUS_CONFIG, ...(record.config || {}), ...(meta.config || {}) };
    if (!Array.isArray(record.sentences)) record.sentences = [];
    if (!Array.isArray(record.lexicalBindings)) record.lexicalBindings = [];
    if (record.lastTrainStats === undefined) record.lastTrainStats = null;
    return record;
  }

  function saveToStore(immediate = false) {
    if (immediate && window.StudioStore?.saveNow) {
      window.StudioStore.saveNow();
    } else if (window.StudioStore?.commit) {
      window.StudioStore.commit();
    }
  }

  function getCorpus(scopeKey, meta = {}) {
    const key = String(scopeKey || 'custom:default').trim();
    const bucket = getStoreBucket();
    if (!bucket[key]) {
      bucket[key] = ensureCorpusShape(null, key, meta);
      saveToStore(false);
    } else {
      bucket[key] = ensureCorpusShape(bucket[key], key, meta);
    }
    return bucket[key];
  }

  function updateConfig(scopeKey, patch = {}, immediateSave = false) {
    const corpus = getCorpus(scopeKey);
    corpus.config = { ...corpus.config, ...(patch || {}) };
    corpus.updatedAt = new Date().toISOString();
    saveToStore(immediateSave);
    return corpus.config;
  }

  function setLastTrainStats(scopeKey, stats) {
    const corpus = getCorpus(scopeKey);
    corpus.lastTrainStats = stats ? { ...stats, recordedAt: new Date().toISOString() } : null;
    corpus.updatedAt = new Date().toISOString();
    saveToStore(false);
    return corpus.lastTrainStats;
  }

  function addManualSentenceParse(scopeKey, sentenceRecord = {}, immediateSave = true) {
    const text = String(sentenceRecord.text || '').trim();
    if (!text) return null;

    const corpus = getCorpus(scopeKey);
    const now = new Date().toISOString();
    const normTokens = (sentenceRecord.tokens || []).map((t) => ({
      surface: String(t.surface || t.form || '').trim(),
      lemma: String(t.lemma || t.surface || t.form || '').trim(),
      gloss: String(t.gloss || '').trim(),
      pos: String(t.pos || '').trim().toUpperCase(),
      rrgNode: String(t.rrgNode || t.syntacticNode || '').trim().toUpperCase(),
      ontoClass: String(t.ontoClass || '').trim(),
      ontoRole: String(t.ontoRole || '').trim()
    })).filter((t) => t.surface || t.lemma);

    const normRelations = (sentenceRecord.relations || []).map((r, idx) => ({
      id: r.id || `mrel-${Date.now()}-${idx}`,
      source: String(r.source || '').trim(),
      sourceClass: String(r.sourceClass || '').trim(),
      relation: String(r.relation || '').trim(),
      target: String(r.target || '').trim(),
      targetClass: String(r.targetClass || '').trim()
    })).filter((r) => r.source && r.relation && r.target);

    const record = {
      id: sentenceRecord.id || `msent-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      scopeKey: corpus.scopeKey,
      text,
      translation: String(sentenceRecord.translation || '').trim(),
      source: sentenceRecord.source || 'manual',
      tokens: normTokens,
      relations: normRelations,
      notes: String(sentenceRecord.notes || '').trim(),
      createdAt: sentenceRecord.createdAt || now,
      updatedAt: now
    };

    const idx = corpus.sentences.findIndex((s) => s.id === record.id);
    if (idx >= 0) corpus.sentences[idx] = record;
    else corpus.sentences.unshift(record);

    corpus.updatedAt = now;
    saveToStore(immediateSave);
    return record;
  }

  function removeManualSentenceParse(scopeKey, sentenceId, immediateSave = true) {
    const corpus = getCorpus(scopeKey);
    const before = corpus.sentences.length;
    corpus.sentences = corpus.sentences.filter((s) => s.id !== sentenceId);
    if (corpus.sentences.length !== before) {
      corpus.updatedAt = new Date().toISOString();
      saveToStore(immediateSave);
      return true;
    }
    return false;
  }

  function addLexicalOntologyBinding(scopeKey, binding = {}, immediateSave = true) {
    const form = String(binding.form || binding.lemma || '').trim();
    const ontoClass = String(binding.ontoClass || '').trim();
    const ontoProperty = String(binding.ontoProperty || '').trim();
    if (!form || (!ontoClass && !ontoProperty)) return null;

    const corpus = getCorpus(scopeKey);
    const now = new Date().toISOString();
    const norm = {
      id: binding.id || `mbind-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      scopeKey: corpus.scopeKey,
      lexemeId: binding.lexemeId || null,
      form,
      lemma: String(binding.lemma || form).trim(),
      gloss: String(binding.gloss || '').trim(),
      pos: String(binding.pos || '').trim().toUpperCase(),
      ontoClass,
      relation: String(binding.relation || 'rdf:type').trim(),
      ontoProperty,
      notes: String(binding.notes || '').trim(),
      updatedAt: now
    };

    const idx = corpus.lexicalBindings.findIndex(
      (b) =>
        b.id === norm.id ||
        (norm.lexemeId && b.lexemeId === norm.lexemeId) ||
        (b.form.toLowerCase() === norm.form.toLowerCase() &&
          b.ontoClass === norm.ontoClass &&
          b.ontoProperty === norm.ontoProperty)
    );
    if (idx >= 0) corpus.lexicalBindings[idx] = { ...corpus.lexicalBindings[idx], ...norm };
    else corpus.lexicalBindings.unshift(norm);

    corpus.updatedAt = now;
    saveToStore(immediateSave);
    return norm;
  }

  function removeLexicalOntologyBinding(scopeKey, bindingId, immediateSave = true) {
    const corpus = getCorpus(scopeKey);
    const before = corpus.lexicalBindings.length;
    corpus.lexicalBindings = corpus.lexicalBindings.filter((b) => b.id !== bindingId);
    if (corpus.lexicalBindings.length !== before) {
      corpus.updatedAt = new Date().toISOString();
      saveToStore(immediateSave);
      return true;
    }
    return false;
  }

  function findBindingsForToken(scopeKey, surfaceOrLemma, gloss = '') {
    const corpus = getCorpus(scopeKey);
    const q = String(surfaceOrLemma || '').trim().toLowerCase();
    const gq = String(gloss || '').trim().toLowerCase();
    if (!q && !gq) return [];

    return corpus.lexicalBindings.filter((b) => {
      const bf = b.form.toLowerCase();
      const bl = b.lemma.toLowerCase();
      const bg = b.gloss.toLowerCase();
      return (q && (bf === q || bl === q)) || (gq && bg && bg === gq);
    });
  }

  function getAllTrainingAnnotations(scopeKey) {
    const corpus = getCorpus(scopeKey);
    return [...(corpus.lexicalBindings || []), ...(corpus.sentences || [])];
  }

  function listCorpora(workspaceTypeFilter = null) {
    const bucket = getStoreBucket();
    return Object.entries(bucket)
      .map(([key, rec]) => {
        const c = ensureCorpusShape(rec, key);
      
  function syncFlexDomainsAndReversalsToScope(scopeKey, target, { analysisLang = 'en', immediateSave = true } = {}) {
    if (!target || !Array.isArray(target.lexicon)) return { bindingsAdded: 0, sentencesAdded: 0 };
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key, { label: target.name || target.languageName || key });
    const lang = String(analysisLang || target.dictionaryConfig?.analysisLang || 'en').toLowerCase();
    let bindingsAdded = 0;
    let sentencesAdded = 0;

    const flexCore = window.FlexDictionaryCore;
    if (flexCore?.ensureTargetState) flexCore.ensureTargetState(target);

    for (const entry of target.lexicon) {
      if (!entry) continue;
      const fm = entry.flexMeta || {};
      const senses = Array.isArray(fm.senses) && fm.senses.length
        ? fm.senses
        : [{
            id: `sns-${entry.id || entry.form}`,
            gloss: entry.gloss || '',
            definition: entry.definition || '',
            pos: entry.pos || 'LEX',
            semanticDomains: entry.ontoClass ? [{ code: '0', name: entry.ontoClass, owlClass: entry.ontoClass }] : [],
            reversals: entry.gloss ? [{ lang, form: entry.gloss }] : [],
            examples: []
          }];

      for (const sense of senses) {
        const doms = Array.isArray(sense.semanticDomains) ? sense.semanticDomains : [];
        const revs = Array.isArray(sense.reversals) ? sense.reversals : [];
        const primaryOwl = entry.ontoClass || doms.find((d) => d.owlClass)?.owlClass || '';

        // 1. Bind semantic domains to lexical ontology bindings
        for (const dom of doms) {
          const domLabel = [dom.code, dom.name].filter(Boolean).join(' ').trim();
          const owlCls = dom.owlClass || primaryOwl || (domLabel ? `flex:SemDom_${domLabel.replace(/\W+/g, '_')}` : '');
          if (!owlCls) continue;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: entry.form,
              lemma: entry.lemma || entry.form,
              gloss: sense.gloss || entry.gloss || '',
              pos: sense.pos || entry.pos || '',
              ontoClass: owlCls,
              relation: 'flex:mapsToSemanticDomain',
              ontoProperty: entry.ontoProperty || '',
              notes: domLabel ? `Semantic Domain: ${domLabel}` : ''
            },
            false
          );
          if (b) bindingsAdded++;
        }

        // 2. Bind reversal concepts to scoped mOWL graph/bindings & sentence triples
        for (const rev of revs) {
          const revForm = String(rev.form || '').trim();
          if (!revForm) continue;
          const revLang = String(rev.lang || lang).toLowerCase();
          const revConcept = `flex:Reversal_${revLang}_${revForm.replace(/\W+/g, '_')}`;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: revForm,
              lemma: revForm.toLowerCase(),
              gloss: entry.form,
              pos: sense.pos || entry.pos || '',
              ontoClass: primaryOwl || revConcept,
              relation: 'flex:reversalOf',
              ontoProperty: 'flex:reversalOf',
              notes: `Reversal (${revLang}) of ${entry.form} (${sense.gloss || entry.gloss || ''})`
            },
            false
          );
          if (b) bindingsAdded++;

          if (entry.form) {
            const relId = `mrel-rev-${entry.id}-${revLang}-${revForm.toLowerCase().replace(/\W+/g, '_')}`;
            const exists = corpus.sentences.some((s) => s.id === `msent-rev-${entry.id}`);
            if (!exists) {
              addManualSentenceParse(
                key,
                {
                  id: `msent-rev-${entry.id}`,
                  text: `${entry.form} — ${revForm}`,
                  translation: revForm,
                  source: 'flex-reversal',
                  tokens: [
                    { surface: entry.form, lemma: entry.lemma || entry.form, gloss: sense.gloss || entry.gloss || '', pos: entry.pos || 'LEX', ontoClass: primaryOwl || '' },
                    { surface: revForm, lemma: revForm.toLowerCase(), gloss: 'REV', pos: 'REV', ontoClass: revConcept }
                  ],
                  relations: [
                    {
                      id: relId,
                      source: entry.form,
                      sourceClass: primaryOwl || '',
                      relation: 'flex:hasReversalConcept',
                      target: revForm,
                      targetClass: revConcept
                    }
                  ],
                  notes: `Auto-synced from FLEx reversal index (${revLang})`
                },
                false
              );
              sentencesAdded++;
            }
          }
        }
      }
    }

    if (immediateSave && (bindingsAdded || sentencesAdded)) {
      saveToStore(true);
    }
    return { bindingsAdded, sentencesAdded };
  }

  function exportScopedMowlTurtle(scopeKey, target = null) {
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key);
    const lines = [
      `@prefix : <http://typologyindex.org/ont#> .`,
      `@prefix flex: <http://typologyindex.org/flex#> .`,
      `@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .`,
      `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`,
      `@prefix owl: <http://www.w3.org/2002/07/owl#> .`,
      ''
    ];

    const safeId = (s) => String(s || '').replace(/[^a-zA-Z0-9_]/g, '_') || 'item';

    for (const b of corpus.lexicalBindings || []) {
      const subj = `:lex_${safeId(b.form)}`;
      lines.push(`${subj} rdfs:label "${String(b.form).replace(/"/g, '\\"')}" .`);
      if (b.ontoClass) lines.push(`${subj} rdf:type ${b.ontoClass} .`);
      if (b.ontoProperty) lines.push(`${subj} ${b.ontoProperty} :${safeId(b.gloss || b.lemma)} .`);
      if (b.relation === 'flex:reversalOf' && b.gloss) {
        lines.push(`${subj} flex:reversalOf :lex_${safeId(b.gloss)} .`);
      }
    }

    if (target && Array.isArray(target.lexicon)) {
      for (const entry of target.lexicon) {
        const lxId = `:lex_${safeId(entry.form)}`;
        for (const s of entry.flexMeta?.senses || []) {
          for (const d of s.semanticDomains || []) {
            const domId = `flex:SemDom_${safeId([d.code, d.name].filter(Boolean).join('_'))}`;
            lines.push(`${domId} a owl:Class ; rdfs:label "${String([d.code, d.name].filter(Boolean).join(' ')).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:mapsToSemanticDomain ${domId} .`);
            if (d.owlClass) lines.push(`${domId} rdfs:subClassOf ${d.owlClass} .`);
          }
          for (const r of s.reversals || []) {
            const revId = `flex:Reversal_${safeId(r.lang || 'en')}_${safeId(r.form)}`;
            lines.push(`${revId} a owl:Class ; rdfs:label "${String(r.form).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:hasReversalConcept ${revId} .`);
          }
        }
      }
    }

    return lines.join('\n').trim();
  }

  return {
    syncFlexDomainsAndReversalsToScope,
    exportScopedMowlTurtle,
          scopeKey: c.scopeKey,
          label: c.label,
          workspaceType: c.workspaceType,
          sentenceCount: c.sentences.length,
          bindingCount: c.lexicalBindings.length,
          lastTrainStats: c.lastTrainStats,
          updatedAt: c.updatedAt
        };
      })
      .filter((item) => !workspaceTypeFilter || item.workspaceType === workspaceTypeFilter);
  }

  function exportCorpusJson(scopeKey) {
    return JSON.stringify(getCorpus(scopeKey), null, 2);
  }

  function importCorpusJson(scopeKey, rawJson, merge = true) {
    const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!parsed || typeof parsed !== 'object') return null;

    const corpus = getCorpus(scopeKey);
    if (!merge) {
      corpus.sentences = [];
      corpus.lexicalBindings = [];
    }
    for (const b of parsed.lexicalBindings || []) {
      addLexicalOntologyBinding(scopeKey, b, false);
    }
    for (const s of parsed.sentences || []) {
      addManualSentenceParse(scopeKey, s, false);
    }
    if (parsed.config && typeof parsed.config === 'object') {
      corpus.config = { ...corpus.config, ...parsed.config };
    }
    saveToStore(true);
    return corpus;
  }

  function clearCorpus(scopeKey, immediateSave = true) {
    const corpus = getCorpus(scopeKey);
    corpus.sentences = [];
    corpus.lexicalBindings = [];
    corpus.lastTrainStats = null;
    corpus.updatedAt = new Date().toISOString();
    saveToStore(immediateSave);
    return corpus;
  }


  function syncFlexDomainsAndReversalsToScope(scopeKey, target, { analysisLang = 'en', immediateSave = true } = {}) {
    if (!target || !Array.isArray(target.lexicon)) return { bindingsAdded: 0, sentencesAdded: 0 };
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key, { label: target.name || target.languageName || key });
    const lang = String(analysisLang || target.dictionaryConfig?.analysisLang || 'en').toLowerCase();
    let bindingsAdded = 0;
    let sentencesAdded = 0;

    const flexCore = window.FlexDictionaryCore;
    if (flexCore?.ensureTargetState) flexCore.ensureTargetState(target);

    for (const entry of target.lexicon) {
      if (!entry) continue;
      const fm = entry.flexMeta || {};
      const senses = Array.isArray(fm.senses) && fm.senses.length
        ? fm.senses
        : [{
            id: `sns-${entry.id || entry.form}`,
            gloss: entry.gloss || '',
            definition: entry.definition || '',
            pos: entry.pos || 'LEX',
            semanticDomains: entry.ontoClass ? [{ code: '0', name: entry.ontoClass, owlClass: entry.ontoClass }] : [],
            reversals: entry.gloss ? [{ lang, form: entry.gloss }] : [],
            examples: []
          }];

      for (const sense of senses) {
        const doms = Array.isArray(sense.semanticDomains) ? sense.semanticDomains : [];
        const revs = Array.isArray(sense.reversals) ? sense.reversals : [];
        const primaryOwl = entry.ontoClass || doms.find((d) => d.owlClass)?.owlClass || '';

        // 1. Bind semantic domains to lexical ontology bindings
        for (const dom of doms) {
          const domLabel = [dom.code, dom.name].filter(Boolean).join(' ').trim();
          const owlCls = dom.owlClass || primaryOwl || (domLabel ? `flex:SemDom_${domLabel.replace(/\W+/g, '_')}` : '');
          if (!owlCls) continue;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: entry.form,
              lemma: entry.lemma || entry.form,
              gloss: sense.gloss || entry.gloss || '',
              pos: sense.pos || entry.pos || '',
              ontoClass: owlCls,
              relation: 'flex:mapsToSemanticDomain',
              ontoProperty: entry.ontoProperty || '',
              notes: domLabel ? `Semantic Domain: ${domLabel}` : ''
            },
            false
          );
          if (b) bindingsAdded++;
        }

        // 2. Bind reversal concepts to scoped mOWL graph/bindings & sentence triples
        for (const rev of revs) {
          const revForm = String(rev.form || '').trim();
          if (!revForm) continue;
          const revLang = String(rev.lang || lang).toLowerCase();
          const revConcept = `flex:Reversal_${revLang}_${revForm.replace(/\W+/g, '_')}`;
          const b = addLexicalOntologyBinding(
            key,
            {
              lexemeId: entry.id,
              form: revForm,
              lemma: revForm.toLowerCase(),
              gloss: entry.form,
              pos: sense.pos || entry.pos || '',
              ontoClass: primaryOwl || revConcept,
              relation: 'flex:reversalOf',
              ontoProperty: 'flex:reversalOf',
              notes: `Reversal (${revLang}) of ${entry.form} (${sense.gloss || entry.gloss || ''})`
            },
            false
          );
          if (b) bindingsAdded++;

          if (entry.form) {
            const relId = `mrel-rev-${entry.id}-${revLang}-${revForm.toLowerCase().replace(/\W+/g, '_')}`;
            const exists = corpus.sentences.some((s) => s.id === `msent-rev-${entry.id}`);
            if (!exists) {
              addManualSentenceParse(
                key,
                {
                  id: `msent-rev-${entry.id}`,
                  text: `${entry.form} — ${revForm}`,
                  translation: revForm,
                  source: 'flex-reversal',
                  tokens: [
                    { surface: entry.form, lemma: entry.lemma || entry.form, gloss: sense.gloss || entry.gloss || '', pos: entry.pos || 'LEX', ontoClass: primaryOwl || '' },
                    { surface: revForm, lemma: revForm.toLowerCase(), gloss: 'REV', pos: 'REV', ontoClass: revConcept }
                  ],
                  relations: [
                    {
                      id: relId,
                      source: entry.form,
                      sourceClass: primaryOwl || '',
                      relation: 'flex:hasReversalConcept',
                      target: revForm,
                      targetClass: revConcept
                    }
                  ],
                  notes: `Auto-synced from FLEx reversal index (${revLang})`
                },
                false
              );
              sentencesAdded++;
            }
          }
        }
      }
    }

    if (immediateSave && (bindingsAdded || sentencesAdded)) {
      saveToStore(true);
    }
    return { bindingsAdded, sentencesAdded };
  }

  function exportScopedMowlTurtle(scopeKey, target = null) {
    const key = String(scopeKey || 'custom:default').trim();
    const corpus = getCorpus(key);
    const lines = [
      `@prefix : <http://typologyindex.org/ont#> .`,
      `@prefix flex: <http://typologyindex.org/flex#> .`,
      `@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .`,
      `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`,
      `@prefix owl: <http://www.w3.org/2002/07/owl#> .`,
      ''
    ];

    const safeId = (s) => String(s || '').replace(/[^a-zA-Z0-9_]/g, '_') || 'item';

    for (const b of corpus.lexicalBindings || []) {
      const subj = `:lex_${safeId(b.form)}`;
      lines.push(`${subj} rdfs:label "${String(b.form).replace(/"/g, '\\"')}" .`);
      if (b.ontoClass) lines.push(`${subj} rdf:type ${b.ontoClass} .`);
      if (b.ontoProperty) lines.push(`${subj} ${b.ontoProperty} :${safeId(b.gloss || b.lemma)} .`);
      if (b.relation === 'flex:reversalOf' && b.gloss) {
        lines.push(`${subj} flex:reversalOf :lex_${safeId(b.gloss)} .`);
      }
    }

    if (target && Array.isArray(target.lexicon)) {
      for (const entry of target.lexicon) {
        const lxId = `:lex_${safeId(entry.form)}`;
        for (const s of entry.flexMeta?.senses || []) {
          for (const d of s.semanticDomains || []) {
            const domId = `flex:SemDom_${safeId([d.code, d.name].filter(Boolean).join('_'))}`;
            lines.push(`${domId} a owl:Class ; rdfs:label "${String([d.code, d.name].filter(Boolean).join(' ')).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:mapsToSemanticDomain ${domId} .`);
            if (d.owlClass) lines.push(`${domId} rdfs:subClassOf ${d.owlClass} .`);
          }
          for (const r of s.reversals || []) {
            const revId = `flex:Reversal_${safeId(r.lang || 'en')}_${safeId(r.form)}`;
            lines.push(`${revId} a owl:Class ; rdfs:label "${String(r.form).replace(/"/g, '\\"')}" .`);
            lines.push(`${lxId} flex:hasReversalConcept ${revId} .`);
          }
        }
      }
    }

    return lines.join('\n').trim();
  }

  return {
    syncFlexDomainsAndReversalsToScope,
    exportScopedMowlTurtle,
    DEFAULT_CORPUS_CONFIG,
    makeScopeKey,
    getCorpus,
    updateConfig,
    setLastTrainStats,
    addManualSentenceParse,
    removeManualSentenceParse,
    addLexicalOntologyBinding,
    removeLexicalOntologyBinding,
    findBindingsForToken,
    getAllTrainingAnnotations,
    listCorpora,
    exportCorpusJson,
    importCorpusJson,
    clearCorpus,
    saveToStore
  };
})();