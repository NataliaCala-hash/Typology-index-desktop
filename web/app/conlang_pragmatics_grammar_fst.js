// web/app/conlang_pragmatics_grammar_fst.js
// File 4 of 5: Idioms, Constructions, Speech Acts & Bidirectional HPSG/RRG/CG Layer
// Detects multi-word idioms/phrases, constructional templates, and speech acts,
// runs underspecified bidirectional constraint passes, respects syntaxConfig.wordOrder
// in translation & RRG trees, and builds RRG layered clause trees.

window.ConlangPragmaticsGrammarFst = (() => {
  function ensurePragmaticsState(parser) {
    if (!parser) return;
    if (!Array.isArray(parser.idioms)) parser.idioms = [];
    if (!Array.isArray(parser.constructions)) parser.constructions = [];
    if (!Array.isArray(parser.speechActs)) parser.speechActs = [];
    if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
    if (!Array.isArray(parser.rrgPatterns)) parser.rrgPatterns = [];
    if (!Array.isArray(parser.cgConstraints)) parser.cgConstraints = [];
  }

  function addIdiom(parser, spec = {}) {
    ensurePragmaticsState(parser);
    const phrase = String(spec.phrase || '').trim();
    const tokens = Array.isArray(spec.tokens)
      ? spec.tokens.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : phrase.toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return null;

    const rec = {
      id: spec.id || `idm-${parser.idioms.length + 1}`,
      phrase: phrase || tokens.join(' '),
      tokens,
      literal: String(spec.literal || '').trim(),
      meaning: String(spec.meaning || spec.translation || '').trim(),
      translation: String(spec.translation || spec.meaning || '').trim(),
      gloss: String(spec.gloss || 'IDM').trim(),
      tags: Array.isArray(spec.tags) ? spec.tags : ['IDIOM'],
      weight: Number.isFinite(spec.weight) ? spec.weight : 4.5
    };
    const idx = parser.idioms.findIndex((x) => x.id === rec.id);
    if (idx >= 0) parser.idioms[idx] = rec;
    else parser.idioms.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addConstruction(parser, spec = {}) {
    ensurePragmaticsState(parser);
    const slots = Array.isArray(spec.slots)
      ? spec.slots.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
      : String(spec.slots || spec.template || '').split(/[\s,>→-]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (!slots.length) return null;

    const rec = {
      id: spec.id || `cxn-${parser.constructions.length + 1}`,
      name: String(spec.name || slots.join(' ')).trim(),
      slots,
      rrgLayer: String(spec.rrgLayer || 'CORE').toUpperCase(),
      glossTemplate: String(spec.glossTemplate || slots.join('.')).trim(),
      translationTemplate: String(spec.translationTemplate || '').trim(),
      weight: Number.isFinite(spec.weight) ? spec.weight : 2.5
    };
    const idx = parser.constructions.findIndex((x) => x.id === rec.id);
    if (idx >= 0) parser.constructions[idx] = rec;
    else parser.constructions.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addSpeechAct(parser, spec = {}) {
    ensurePragmaticsState(parser);
    const rec = {
      id: spec.id || `sa-${parser.speechActs.length + 1}`,
      name: String(spec.name || 'Speech Act').trim(),
      illocution: String(spec.illocution || spec.force || 'ASSERT').toUpperCase(),
      triggers: Array.isArray(spec.triggers)
        ? spec.triggers.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
        : String(spec.triggers || '').split(/[,\s]+/).map((t) => t.trim().toLowerCase()).filter(Boolean),
      prosody: String(spec.prosody || '').trim(),
      glossTag: String(spec.glossTag || spec.illocution || 'ILLOC').toUpperCase(),
      weight: Number.isFinite(spec.weight) ? spec.weight : 2.0
    };
    const idx = parser.speechActs.findIndex((x) => x.id === rec.id);
    if (idx >= 0) parser.speechActs[idx] = rec;
    else parser.speechActs.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function detectSpans(parser, lattice = [], rawText = '') {
    ensurePragmaticsState(parser);
    const wordCells = lattice.filter((c) => !c.isPunct);
    const idioms = [];
    const constructions = [];
    const speechActs = [];

    for (const idm of parser.idioms) {
      const m = idm.tokens.length;
      if (!m || m > wordCells.length) continue;
      for (let i = 0; i <= wordCells.length - m; i++) {
        const slice = wordCells.slice(i, i + m);
        const matches = slice.every((cell, k) => {
          const surf = String(cell.surface || '').toLowerCase();
          const lem = String(cell.readings?.[0]?.lemma || '').toLowerCase();
          return surf === idm.tokens[k] || lem === idm.tokens[k];
        });
        if (matches) {
          idioms.push({
            ...idm,
            startIndex: slice[0].index,
            endIndex: slice[slice.length - 1].index,
            cellIndices: slice.map((c) => c.index)
          });
        }
      }
    }

    for (const cxn of parser.constructions) {
      const m = cxn.slots.length;
      if (!m || m > wordCells.length) continue;
      for (let i = 0; i <= wordCells.length - m; i++) {
        const slice = wordCells.slice(i, i + m);
        const ok = slice.every((cell, k) => {
          const slot = cxn.slots[k];
          if (slot === '*') return true;
          return (cell.readings || []).some(
            (r) => r.syntacticNode === slot || r.pos === slot || r.rrgLayer === slot
          );
        });
        if (ok) {
          constructions.push({
            ...cxn,
            startIndex: slice[0].index,
            endIndex: slice[slice.length - 1].index
          });
        }
      }
    }

    const lowText = String(rawText || '').toLowerCase();
    const hasQuestionPunct = /\?/.test(rawText);
    const hasExclamPunct = /!/.test(rawText);

    for (const sa of parser.speechActs) {
      const trigHit = (sa.triggers || []).some(
        (tr) => lowText.includes(tr) || lattice.some((c) => c.phonology?.prosody === tr || c.phonology?.tone === tr)
      );
      const punctHit =
        (sa.illocution === 'QUESTION' && hasQuestionPunct) ||
        (sa.illocution === 'EXCLAMATIVE' && hasExclamPunct);
      if (trigHit || punctHit) {
        speechActs.push({ ...sa, matchedBy: trigHit ? 'trigger/prosody' : 'punctuation' });
      }
    }

    if (!speechActs.length) {
      speechActs.push({
        id: 'sa-default',
        name: hasQuestionPunct ? 'Interrogative' : hasExclamPunct ? 'Exclamative' : 'Declarative',
        illocution: hasQuestionPunct ? 'INTERROGATIVE' : hasExclamPunct ? 'EXCLAMATIVE' : 'DECLARATIVE',
        glossTag: hasQuestionPunct ? 'Q' : hasExclamPunct ? 'EXCL' : 'DECL',
        matchedBy: 'default'
      });
    }

    return { idioms, constructions, speechActs };
  }

  function applyBidirectionalConstraints(parser, lattice = [], spans = {}, opts = {}) {
    ensurePragmaticsState(parser);
    const core = window.ConlangParserCore;
    const n = lattice.length;

    const scoredCells = lattice.map((cell) => ({
      ...cell,
      candidates: (cell.readings || []).map((r) => ({
        ...r,
        score: Number(r.score || 1),
        appliedRules: []
      }))
    }));

    const idiomCellMap = new Map();
    for (const idm of spans.idioms || []) {
      for (const idx of idm.cellIndices || []) idiomCellMap.set(idx, idm);
    }

    const passes = Math.max(1, Number(opts.passes) || 2);
    for (let pass = 0; pass < passes; pass++) {
      const order = pass % 2 === 0
        ? Array.from({ length: n }, (_, i) => i)
        : Array.from({ length: n }, (_, i) => n - 1 - i);

      for (const i of order) {
        const cell = scoredCells[i];
        if (cell.isPunct) continue;

        const idmHit = idiomCellMap.get(i);
        for (const cand of cell.candidates) {
          if (idmHit) {
            cand.score += idmHit.weight || 4.5;
            cand.translation = idmHit.translation || idmHit.meaning || cand.translation;
            if (!cand.tags.includes('IDIOM')) cand.tags.push('IDIOM');
            cand.appliedRules.push(`idiom:${idmHit.id}`);
          }

          for (const hc of parser.hpsgAvmConstraints || []) {
            if (hc.enabled === false) continue;
            if (hc.targetPos && cand.pos !== hc.targetPos) continue;
            if (hc.targetSyntacticNode && cand.syntacticNode !== hc.targetSyntacticNode) continue;
            if (hc.targetRrgLayer && cand.rrgLayer !== hc.targetRrgLayer) continue;

            const op = String(hc.operator || 'REQUIRE').toUpperCase();
            const w = Number(hc.weight) || 1.5;
            if (op === 'FORBID' || op === 'REMOVE') cand.score -= w * 2;
            else {
              cand.score += w;
              cand.appliedRules.push(`hpsg:${hc.id}`);
            }
          }

          const prevCell = i > 0 ? scoredCells[i - 1] : null;
          const nextCell = i + 1 < n ? scoredCells[i + 1] : null;
          const neighborNodes = [
            ...(prevCell?.candidates?.map((x) => x.syntacticNode) || []),
            ...(nextCell?.candidates?.map((x) => x.syntacticNode) || [])
          ];
          const bigramFreq = parser.corpusStats?.inferredRrgBigrams || {};
          for (const nb of neighborNodes) {
            const f = bigramFreq[`${cand.syntacticNode}->${nb}`] || bigramFreq[`${nb}->${cand.syntacticNode}`] || 0;
            if (f > 0) cand.score += Math.min(1.5, f * 0.25);
          }

          if (core?.computeEmbeddingContextScore) {
            const ctx = scoredCells
              .filter((x) => !x.isPunct && x.index !== i)
              .map((x) => x.surface.toLowerCase());
            cand.score += core.computeEmbeddingContextScore(parser, cell.surface.toLowerCase(), ctx) * 0.4;
          }
        }
      }
    }

    return scoredCells.map((cell) => {
      const sorted = [...cell.candidates].sort((a, b) => b.score - a.score);
      const selected = sorted[0] || cell.readings[0];
      const idmHit = idiomCellMap.get(cell.index);
      if (idmHit && cell.index === idmHit.startIndex) {
        selected.glossParts = [...selected.glossParts, `IDM:${idmHit.meaning || idmHit.phrase}`];
      }
      return {
        ...cell,
        selected,
        alternatives: sorted.slice(1)
      };
    });
  }

  function reorderForEnglish(words, wordOrder = '') {
    const ord = String(wordOrder || '').trim().toUpperCase();
    if (!/^(SOV|VSO|VOS|OVS|OSV)$/.test(ord) || words.length < 3) return words;
    const copy = [...words];
    if (ord === 'SOV') {
      // [S, O, V] -> [S, V, O]
      const v = copy.pop();
      copy.splice(1, 0, v);
      return copy;
    }
    if (ord === 'VSO') {
      // [V, S, O] -> [S, V, O]
      const v = copy.shift();
      copy.splice(1, 0, v);
      return copy;
    }
    if (ord === 'VOS') {
      // [V, O, S] -> [S, V, O]
      const v = copy.shift();
      const s = copy.pop();
      return [s, v, ...copy];
    }
    if (ord === 'OVS') {
      // [O, V, S] -> [S, V, O]
      const s = copy.pop();
      return [s, ...copy];
    }
    if (ord === 'OSV') {
      // [O, S, V] -> [S, V, O]
      const o = copy.shift();
      const v = copy.pop();
      return [...copy, v, o];
    }
    return words;
  }

  function synthesizeTranslation(rawText, tokens = [], spans = {}, parser = null) {
    const idioms = spans.idioms || [];
    if (idioms.length && idioms[0].translation) {
      return idioms[0].translation;
    }
    const rawWords = (tokens || []).filter((t) => t.pos !== 'PUNCT').map((t) => t.translation || t.surface);
    const words = reorderForEnglish(rawWords, parser?.syntaxConfig?.wordOrder);
    const illoc = spans.speechActs?.[0]?.illocution || 'DECLARATIVE';
    const joined = words.join(' ');
    if (illoc === 'INTERROGATIVE') return `Is it the case that ${joined}?`;
    if (illoc === 'EXCLAMATIVE') return `${joined}!`;
    return joined || rawText;
  }

  function buildRrgTree(rawText, tokens = [], spans = {}, parser = null) {
    const core = Array.isArray(tokens) ? tokens.filter((t) => t.pos !== 'PUNCT') : [];
    const nuc = [];
    const args = [];
    const periph = [];
    const ops = [];

    for (const tok of core) {
      const node = {
        id: `rrg-${tok.index}`,
        label: `${tok.syntacticNode} <${tok.pos}>`,
        surface: tok.surface,
        morphemes: (tok.morphemes || []).join('-'),
        gloss: (tok.glossParts || []).join('.'),
        phonology: tok.phonology,
        children: []
      };
      if (tok.rrgLayer === 'NUCLEUS' || tok.syntacticNode === 'NUC') nuc.push(node);
      else if (tok.rrgLayer === 'PERIPHERY') periph.push(node);
      else if (tok.rrgLayer === 'OPERATOR') ops.push(node);
      else args.push(node);
    }

    const orderLabel = parser?.syntaxConfig?.wordOrder ? ` • ${parser.syntaxConfig.wordOrder}` : '';
    return {
      label: `CLAUSE (${spans.speechActs?.[0]?.illocution || 'DECL'}${orderLabel})`,
      conlangId: parser?.conlangId || '',
      sentence: rawText,
      children: [
        ...(nuc.length ? [{ id: 'rrg-nuc', label: 'NUCLEUS', children: nuc }] : []),
        ...(args.length ? [{ id: 'rrg-core', label: 'CORE', children: args }] : []),
        ...(periph.length ? [{ id: 'rrg-periph', label: 'PERIPHERY', children: periph }] : []),
        ...(ops.length ? [{ id: 'rrg-op', label: 'OPERATOR PROJECTION', children: ops }] : [])
      ]
    };
  }

  return {
    ensurePragmaticsState,
    addIdiom,
    addConstruction,
    addSpeechAct,
    detectSpans,
    applyBidirectionalConstraints,
    reorderForEnglish,
    synthesizeTranslation,
    buildRrgTree
  };
})();