// web/app/mowl_semantic_parser.js
// Step 5 of the mOWL-style Ontological Corpus Parser pipeline.
// Merges grammatical parses (ConlangParserCore / ConlangFstCgParser / gated ApertiumYuaImporter / raw text)
// with scope-isolated manual ontological bindings, trained mOWL random-walk embeddings, and
// RRG/HPSG roles to attach ontological classes & relations to sentences.

window.MowlSemanticParser = (() => {
  const PUNCT_RE = /^[.,!?;:¿¡"“”'‘’()[\]{}…—–-]+$/;

  const RRG_UPPER_FALLBACKS = {
    NUC: { ontoClass: 'bfo:BFO_0000015', label: 'process (BFO)' },
    V: { ontoClass: 'bfo:BFO_0000015', label: 'process (BFO)' },
    NP: { ontoClass: 'bfo:BFO_0000040', label: 'material entity (BFO)' },
    RP: { ontoClass: 'bfo:BFO_0000040', label: 'material entity (BFO)' },
    N: { ontoClass: 'bfo:BFO_0000040', label: 'material entity (BFO)' },
    PRON: { ontoClass: 'bfo:BFO_0000040', label: 'material entity (BFO)' },
    MOD: { ontoClass: 'bfo:BFO_0000019', label: 'quality (BFO)' },
    ADJ: { ontoClass: 'bfo:BFO_0000019', label: 'quality (BFO)' },
    ADV: { ontoClass: 'dul:Quality', label: 'Quality (DUL)' },
    PP: { ontoClass: 'bfo:BFO_0000029', label: 'site (BFO)' },
    OP: { ontoClass: 'dul:InformationObject', label: 'InformationObject (DUL)' },
    CLM: { ontoClass: 'dul:Description', label: 'Description (DUL)' }
  };

  function slugId(raw, fallback = 'ent') {
    const cleaned = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);
    return cleaned || fallback;
  }

  function escapeLatex(str) {
    return String(str || '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1');
  }

  function tokenizeRawText(text) {
    return String(text || '').match(/[\p{L}\p{M}\p{N}_’'ʼ-]+|[.,!?;:¿¡"“”'‘’()[\]{}…—–-]/gu) || [];
  }

  function normalizeGrammaticalTokens(text, grammaticalParse = null) {
    if (grammaticalParse && Array.isArray(grammaticalParse.tokens) && grammaticalParse.tokens.length) {
      return grammaticalParse.tokens.map((t, idx) => {
        const surface = String(t.surface || t.form || t.normalized || '').trim();
        const pos = String(t.pos || 'UNK').toUpperCase();
        const isPunct = pos === 'PUNCT' || PUNCT_RE.test(surface);
        const synNode = String(t.syntacticNode || t.rrg?.syntacticNode || (pos === 'V' ? 'NUC' : isPunct ? 'PUNCT' : 'RP')).toUpperCase();
        const rrgLayer = String(t.rrgLayer || t.rrg?.rrgLayer || (synNode === 'NUC' ? 'NUCLEUS' : 'CORE')).toUpperCase();
        const macrorole = String(t.rrg?.macrorole || t.macrorole || (synNode === 'NUC' ? 'PRED' : 'ARG')).toUpperCase();
        const gloss = Array.isArray(t.glossParts)
          ? t.glossParts.join('.')
          : String(t.gloss || surface).trim();
        const morphemes = Array.isArray(t.morphemes)
          ? t.morphemes.join('-')
          : String(t.morphemes || surface).trim();

        return {
          index: idx,
          surface,
          lemma: String(t.lemma || t.normalized || surface).trim(),
          morphemes,
          gloss,
          pos,
          elementType: t.elementType || (isPunct ? 'punct' : 'pos'),
          syntacticNode: synNode,
          rrgLayer,
          macrorole,
          isPunct
        };
      });
    }

    return tokenizeRawText(text).map((tok, idx) => {
      const isPunct = PUNCT_RE.test(tok);
      return {
        index: idx,
        surface: tok,
        lemma: tok.toLowerCase(),
        morphemes: tok,
        gloss: isPunct ? tok : tok.toUpperCase(),
        pos: isPunct ? 'PUNCT' : 'UNK',
        elementType: isPunct ? 'punct' : 'pos',
        syntacticNode: isPunct ? 'PUNCT' : 'RP',
        rrgLayer: isPunct ? 'CLAUSE' : 'CORE',
        macrorole: isPunct ? 'NONE' : 'ARG',
        isPunct
      };
    });
  }

  function runFullTrainingPipeline(scopeKey, activeGraph = null, overrides = {}) {
    const key = String(scopeKey || 'custom:default').trim();
    const store = window.MowlCorpusStore;
    const projector = window.MowlGraphProjector;
    const walker = window.MowlRandomWalker;
    const trainer = window.MowlEmbeddingTrainer;

    if (!projector || !walker || !trainer) {
      return { ok: false, scopeKey: key, error: 'mOWL modules (Projector, Walker, or Trainer) are not loaded on window.' };
    }

    const corpus = store?.getCorpus?.(key);
    const cfg = { ...(corpus?.config || {}), ...overrides };
    const scopedOntId = key.startsWith('ont:') ? key.slice(4) : (cfg.onlyOntologyId || null);

    const graph = activeGraph || projector.projectFromActiveWorkspace({
      ontFilter: cfg.ontFilter || 'ALL',
      includeCatalog: cfg.includeCatalog !== false,
      onlyOntologyId: scopedOntId,
      bidirectional: true
    });

    const walkResult = walker.generateWalks(graph, {
      numWalks: cfg.numWalks ?? 15,
      walkLength: cfg.walkLength ?? 10,
      p: cfg.p ?? 1.0,
      q: cfg.q ?? 1.0,
      alphaRestart: cfg.alphaRestart ?? 0.0,
      includeAnnotations: cfg.includeAnnotations !== false,
      seed: cfg.seed ?? 42
    });

    const manualAnnotations = store?.getAllTrainingAnnotations?.(key) || [];
    const model = trainer.trainModel(key, walkResult, manualAnnotations, {
      dim: cfg.dim ?? 32,
      windowSize: cfg.windowSize ?? 3,
      epochs: cfg.epochs ?? 6,
      manualWeight: cfg.manualWeight ?? 3,
      seed: cfg.seed ?? 1337
    });

    const summaryStats = {
      ...model.stats,
      scopeKey: key,
      graphNodes: graph.nodes.size,
      graphEdges: graph.edges.length,
      walkCount: walkResult.stats.walkCount,
      manualCount: manualAnnotations.length
    };
    store?.setLastTrainStats?.(key, summaryStats);

    return { ok: true, scopeKey: key, graph, walkResult, model, stats: summaryStats };
  }

  function matchGraphLabelsForToken(tok, graph) {
    if (!graph || !graph.nodes) return [];
    const needles = [tok.lemma, tok.surface, ...String(tok.gloss || '').split(/[\s./-]+/)]
      .map((s) => String(s || '').trim().toLowerCase())
      .filter((s) => s.length >= 3);
    if (!needles.length) return [];

    const hits = [];
    for (const node of graph.nodes.values()) {
      if (node.kind === 'property') continue;
      const lbl = String(node.label || '').toLowerCase();
      const local = String(node.id.split(':').pop() || '').toLowerCase();
      let score = 0;

      for (const n of needles) {
        if (lbl === n || local === n) score = Math.max(score, 0.72);
        else if (lbl.includes(n) || local.includes(n)) score = Math.max(score, 0.48);
        else if ((node.annotations || []).some((a) => a.toLowerCase().includes(n))) score = Math.max(score, 0.35);
      }

      if (score > 0) {
        hits.push({ ontoClass: node.id, label: node.label, score: Number(score.toFixed(4)), source: 'graph-label-match' });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, 4);
  }

  function assignOntologicalClassToToken(scopeKey, tok, activeGraph = null, opts = {}) {
    if (tok.isPunct) {
      return { ...tok, ontoClass: null, ontoLabel: '', ontoConfidence: 0, ontoSource: 'punct', ontoCandidates: [] };
    }

    const candidates = new Map();
    const upsert = (cls, score, source, label = '') => {
      if (!cls) return;
      const nodeLabel = label || activeGraph?.nodes?.get(cls)?.label || cls.split(':').pop() || cls;
      const existing = candidates.get(cls);
      if (!existing || score > existing.score) {
        candidates.set(cls, { ontoClass: cls, label: nodeLabel, score: Number(score.toFixed(4)), source });
      }
    };

    const bindings = window.MowlCorpusStore?.findBindingsForToken?.(scopeKey, tok.lemma, tok.gloss) || [];
    for (const b of bindings) {
      if (b.ontoClass) upsert(b.ontoClass, 0.98, 'manual-binding');
    }

    const preds = window.MowlEmbeddingTrainer?.predictClassesForTokens?.(
      scopeKey,
      [{ surface: tok.surface, lemma: tok.lemma, gloss: tok.gloss }],
      opts.topK || 5
    ) || [];
    for (const p of preds) {
      upsert(p.ontoClass, Math.min(0.95, p.score), p.source);
    }

    for (const hit of matchGraphLabelsForToken(tok, activeGraph)) {
      upsert(hit.ontoClass, hit.score, hit.source, hit.label);
    }

    if (!candidates.size && opts.allowUpperFallback !== false) {
      const fb = RRG_UPPER_FALLBACKS[tok.syntacticNode] || RRG_UPPER_FALLBACKS[tok.pos];
      if (fb) upsert(fb.ontoClass, 0.25, 'rrg-upper-heuristic', fb.label);
    }

    const ranked = [...candidates.values()].sort((a, b) => b.score - a.score);
    const best = ranked[0] || null;

    return {
      ...tok,
      ontoClass: best?.ontoClass || null,
      ontoLabel: best?.label || '',
      ontoConfidence: best?.score || 0,
      ontoSource: best?.source || 'unassigned',
      ontoCandidates: ranked.slice(0, opts.topK || 5)
    };
  }

  function getClassWithParents(cls, graph) {
    const out = new Set([cls]);
    if (!cls || !graph?.adj) return out;
    for (const e of graph.adj.get(cls) || []) {
      if (e.relation === 'rdfs:subClassOf' || e.relation === 'rdf:type') out.add(e.target);
    }
    return out;
  }

  function attachRelationsBetweenNodes(parsedTokens = [], activeGraph = null, scopeKey = null) {
    const wordTokens = (parsedTokens || []).filter((t) => !t.isPunct && t.ontoClass);
    if (wordTokens.length < 2) return [];

    const relations = [];
    const seen = new Set();
    const pushRel = (srcTok, rel, tgtTok, source, confidence = 0.7) => {
      const key = `${srcTok.index}|${rel}|${tgtTok.index}`;
      if (seen.has(key) || srcTok.index === tgtTok.index) return;
      seen.add(key);
      relations.push({
        sourceIndex: srcTok.index,
        sourceSurface: srcTok.surface,
        sourceClass: srcTok.ontoClass,
        relation: rel,
        targetIndex: tgtTok.index,
        targetSurface: tgtTok.surface,
        targetClass: tgtTok.ontoClass,
        source,
        confidence: Number(confidence.toFixed(3))
      });
    };

    const corpus = scopeKey ? window.MowlCorpusStore?.getCorpus?.(scopeKey) : null;
    const manualPairToRel = new Map();
    for (const s of corpus?.sentences || []) {
      for (const r of s.relations || []) {
        if (r.sourceClass && r.targetClass && r.relation) {
          manualPairToRel.set(`${r.sourceClass}|${r.targetClass}`, r.relation);
        }
      }
    }

    for (let i = 0; i < wordTokens.length; i++) {
      for (let j = 0; j < wordTokens.length; j++) {
        if (i === j) continue;
        const a = wordTokens[i];
        const b = wordTokens[j];

        const manualRel = manualPairToRel.get(`${a.ontoClass}|${b.ontoClass}`);
        if (manualRel) {
          pushRel(a, manualRel, b, 'manual-corpus-pattern', 0.92);
          continue;
        }

        if (activeGraph?.adj) {
          const aSet = getClassWithParents(a.ontoClass, activeGraph);
          const bSet = getClassWithParents(b.ontoClass, activeGraph);
          for (const ac of aSet) {
            for (const edge of activeGraph.adj.get(ac) || []) {
              if (
                bSet.has(edge.target) &&
                !edge.relation.startsWith('inv:') &&
                edge.relation !== 'rdfs:subClassOf' &&
                edge.relation !== 'rdf:type'
              ) {
                pushRel(a, edge.relation, b, 'ontology-graph-edge', 0.85);
                break;
              }
            }
          }
        }
      }
    }

    const nuclei = wordTokens.filter((t) => t.syntacticNode === 'NUC' || t.rrgLayer === 'NUCLEUS' || t.pos === 'V');
    const primaryNuc = nuclei[0] || null;

    if (primaryNuc) {
      let argCounter = 0;
      for (const tok of wordTokens) {
        if (tok.index === primaryNuc.index) continue;
        const alreadyLinked = relations.some(
          (r) =>
            (r.sourceIndex === primaryNuc.index && r.targetIndex === tok.index) ||
            (r.sourceIndex === tok.index && r.targetIndex === primaryNuc.index)
        );
        if (alreadyLinked) continue;

        if (tok.rrgLayer === 'PERIPHERY' || tok.syntacticNode === 'PP' || tok.syntacticNode === 'ADV') {
          pushRel(primaryNuc, 'dul:hasLocation', tok, 'rrg-periphery-role', 0.55);
        } else if (tok.syntacticNode === 'MOD' || tok.pos === 'ADJ') {
          const nearestNp = wordTokens.find(
            (x) => (x.syntacticNode === 'NP' || x.syntacticNode === 'RP') && Math.abs(x.index - tok.index) === 1
          );
          if (nearestNp) pushRel(tok, 'bfo:BFO_0000197', nearestNp, 'rrg-modifier-inherence', 0.6);
        } else if (tok.rrgLayer === 'OPERATOR' || tok.syntacticNode === 'OP') {
          pushRel(tok, 'dul:expresses', primaryNuc, 'rrg-operator-scope', 0.58);
        } else {
          argCounter += 1;
          const isActor = tok.macrorole === 'ACTOR' || (tok.macrorole !== 'UNDERGOER' && argCounter === 1);
          const rel = isActor ? 'cco:has_agent' : 'dul:hasParticipant';
          pushRel(primaryNuc, rel, tok, isActor ? 'rrg-actor-role' : 'rrg-undergoer-role', 0.65);
        }
      }
    }

    return relations;
  }

  function parseSentenceOntologically(scopeKey, text, grammaticalParse = null, activeGraph = null, opts = {}) {
    const key = String(scopeKey || 'custom:default').trim();
    const corpusCfg = window.MowlCorpusStore?.getCorpus?.(key)?.config || {};
    const scopedOntId = key.startsWith('ont:') ? key.slice(4) : (corpusCfg.onlyOntologyId || null);
    const graph =
      activeGraph ||
      window.MowlGraphProjector?.projectFromActiveWorkspace?.({
        includeCatalog: true,
        onlyOntologyId: scopedOntId
      }) ||
      null;

    if (opts.autoTrain !== false && !window.MowlEmbeddingTrainer?.getModel?.(key) && graph) {
      runFullTrainingPipeline(key, graph);
    }

    const baseTokens = normalizeGrammaticalTokens(text, grammaticalParse);
    const enrichedTokens = baseTokens.map((tok) => assignOntologicalClassToToken(key, tok, graph, opts));
    const relations = attachRelationsBetweenNodes(enrichedTokens, graph, key);

    const result = {
      scopeKey: key,
      text: String(text || '').trim(),
      parsedAt: new Date().toISOString(),
      grammaticalParse: grammaticalParse || null,
      tokens: enrichedTokens,
      relations,
      summary: {
        tokenCount: enrichedTokens.filter((t) => !t.isPunct).length,
        annotatedCount: enrichedTokens.filter((t) => !t.isPunct && t.ontoClass).length,
        relationCount: relations.length,
        modelTrained: Boolean(window.MowlEmbeddingTrainer?.getModel?.(key))
      }
    };

    result.turtlePreview = toTurtleTriples(result);
    result.latexPreview = toLatexOntoGloss(result);
    return result;
  }

  function toTurtleTriples(ontologicalParse, opts = {}) {
    if (!ontologicalParse) return '';
    const uttId = opts.utteranceId || `:Utterance_${Date.now().toString().slice(-5)}`;
    const lines = [
      `@prefix : <http://typologyindex.org/ont#> .`,
      `@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .`,
      `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`,
      `@prefix bfo: <http://purl.obolibrary.org/obo/> .`,
      `@prefix cco: <http://www.ontologyrepository.com/CommonCoreOntologies/> .`,
      `@prefix dul: <http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#> .`,
      '',
      `${uttId} a cco:ActOfCommunication , dul:Situation ;`,
      `    rdfs:label "${String(ontologicalParse.text || '').replace(/"/g, '\\"')}" .`,
      ''
    ];

    const idxToIri = new Map();
    for (const tok of ontologicalParse.tokens || []) {
      if (tok.isPunct || !tok.ontoClass) continue;
      const tokIri = `:${slugId(tok.lemma || tok.surface, 'tok')}_${tok.index + 1}`;
      idxToIri.set(tok.index, tokIri);
      lines.push(
        `${tokIri} a ${tok.ontoClass} ;`,
        `    rdfs:label "${String(tok.surface).replace(/"/g, '\\"')}" ;`,
        `    dul:isSettingFor ${uttId} .`
      );
    }

    if ((ontologicalParse.relations || []).length) lines.push('');
    for (const r of ontologicalParse.relations || []) {
      const sIri = idxToIri.get(r.sourceIndex);
      const tIri = idxToIri.get(r.targetIndex);
      if (sIri && tIri && r.relation) {
        lines.push(`${sIri} ${r.relation} ${tIri} .`);
      }
    }

    return lines.join('\n').trim();
  }

  function toLatexOntoGloss(ontologicalParse) {
    if (!ontologicalParse) return '';
    const toks = (ontologicalParse.tokens || []).filter((t) => !t.isPunct);
    if (!toks.length) return '';

    const colSpec = `l ${toks.map(() => 'l').join(' ')}`;
    const rowSurf = toks.map((t) => `\\textit{${escapeLatex(t.morphemes || t.surface)}}`).join(' & ');
    const rowGloss = toks.map((t) => `\\textsc{${escapeLatex(t.gloss)}}`).join(' & ');
    const rowRrg = toks.map((t) => `\\texttt{${escapeLatex(`${t.syntacticNode}/${t.pos}`)}}`).join(' & ');
    const rowOnto = toks.map((t) => `\\texttt{${escapeLatex(t.ontoClass || '—')}}`).join(' & ');

    const relLines = (ontologicalParse.relations || [])
      .map((r) => `${escapeLatex(r.sourceSurface)} $\\xrightarrow{\\text{${escapeLatex(r.relation)}}}$ ${escapeLatex(r.targetSurface)}`)
      .join('; \\; ');

    return `% Merged Morphosyntactic (RRG) + Ontological (mOWL) Gloss
\\begin{tabular}{${colSpec}}
\\textbf{Form} & ${rowSurf} \\\\
\\textbf{Gloss} & ${rowGloss} \\\\
\\textbf{RRG/POS} & ${rowRrg} \\\\
\\textbf{OWL Class} & ${rowOnto} \\\\
\\end{tabular}
${relLines ? `\\\\[4pt]\n\\noindent\\textbf{Ontological Relations:} ${relLines}` : ''}`;
  }

  return {
    normalizeGrammaticalTokens,
    runFullTrainingPipeline,
    assignOntologicalClassToToken,
    attachRelationsBetweenNodes,
    parseSentenceOntologically,
    toTurtleTriples,
    toLatexOntoGloss
  };
})();