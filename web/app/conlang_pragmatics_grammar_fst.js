// web/app/conlang_pragmatics_grammar_fst.js
// File 4 of 5: Idioms, Constructions, Speech Acts & Bidirectional HPSG/RRG/CG Layer
// Detects multi-word idioms/phrases, constructional templates, and speech acts,
// runs underspecified bidirectional constraint passes enforcing compiled HPSG
// grammatical (unification + SLASH filler-gap licensing) and information-structural
// (TOPIC/FOCUS placement, PrCS/PoCS alignment, prosodic focus) constraints with
// per-token constraintViolations, respects syntaxConfig.wordOrder in translation
// & RRG trees, and projects parsed sentences into VisualSyntaxSchema documents
// for all 7 formalisms.

window.ConlangPragmaticsGrammarFst = (() => {
  function ensurePragmaticsState(parser) {
    if (!parser) return;
    if (!Array.isArray(parser.idioms)) parser.idioms = [];
    if (!Array.isArray(parser.constructions)) parser.constructions = [];
    if (!Array.isArray(parser.speechActs)) parser.speechActs = [];
    if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
    if (!Array.isArray(parser.infoStructConstraints)) parser.infoStructConstraints = [];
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

  function collectCandidateFeatures(cand) {
    const out = new Set();
    for (const tag of cand?.tags || []) {
      const s = String(tag || '').trim().toUpperCase();
      if (!s) continue;
      out.add(s);
      if (s.startsWith('STEM:')) out.add(s.slice(5));
    }
    for (const f of cand?.fusionalFeatures || []) {
      const s = String(f || '').trim().toUpperCase();
      if (s) out.add(s);
    }
    for (const gp of cand?.glossParts || []) {
      String(gp || '')
        .split('.')
        .map((p) => p.trim().toUpperCase())
        .filter(Boolean)
        .forEach((p) => out.add(p));
    }
    if (cand?.stemName) out.add(String(cand.stemName).trim().toUpperCase());
    if (cand?.grammaticalClass) out.add(String(cand.grammaticalClass).trim().toUpperCase());
    const gs = cand?.glossSpec || {};
    for (const key of ['person', 'number', 'numeralClassifier', 'alignmentOrCase']) {
      if (gs[key]) out.add(String(gs[key]).trim().toUpperCase());
    }
    const flatAvm = cand?.avm && window.ConlangParserCore?.flattenAvmPaths
      ? window.ConlangParserCore.flattenAvmPaths(cand.avm)
      : {};
    for (const [path, spec] of Object.entries(flatAvm)) {
      const pUp = path.toUpperCase();
      if (/(GCLASS|CASE|STEM|INFLECT|FEATURES|INFO-STR|HEAD)$/.test(pUp) && spec?.value) {
        String(spec.value)
          .replace(/^<|>$|^\{|\}$/g, '')
          .split(/[\s,]+/)
          .filter(Boolean)
          .forEach((v) => out.add(v.toUpperCase()));
      }
      if (pUp.startsWith('INFO-STR|') && spec?.value !== '-') {
        out.add(pUp.replace(/^INFO-STR\|/, ''));
      }
    }
    return out;
  }

  function evaluateConstraintFeatures(hc, cand, activeFeaturesSet) {
    const candFeats = collectCandidateFeatures(cand);
    const reqFeats = (hc.requiredFeatures || hc.requiresFeatures || [])
      .map((f) => String(f).trim().toUpperCase())
      .filter(Boolean);
    const forbFeats = (hc.forbiddenFeatures || hc.forbidsFeatures || [])
      .map((f) => String(f).trim().toUpperCase())
      .filter(Boolean);

    const mismatches = [];
    for (const rf of reqFeats) {
      if (!candFeats.has(rf) && !activeFeaturesSet.has(rf)) {
        mismatches.push(`missing-feat:${rf}`);
      }
    }
    for (const ff of forbFeats) {
      if (candFeats.has(ff)) {
        mismatches.push(`forbidden-feat:${ff}`);
      }
    }
    if (hc.requiredStemName) {
      const want = String(hc.requiredStemName).trim().toUpperCase();
      const got = String(cand?.stemName || '').trim().toUpperCase();
      if (got !== want && !candFeats.has(want)) {
        mismatches.push(`stem-name:${want}`);
      }
    }
    return { ok: mismatches.length === 0, mismatches };
  }

  /**
   * Checks HPSG AVM unification (HEAD/CASE/VAL paths), relative clause position,
   * and SLASH filler-gap licensing against the clause context.
   */
  function evaluateHpsgUnificationAndSlash(hc, cand, clauseCtx) {
    const core = window.ConlangParserCore;
    const issues = [];

    // 1. Relative clause position check
    if (hc.relativePos) {
      const pos = String(hc.relativePos).toUpperCase();
      if (pos === 'CLAUSE_INITIAL' && clauseCtx.wordPos !== 0) {
        issues.push(`pos:expected CLAUSE_INITIAL (got index ${clauseCtx.wordPos})`);
      } else if (pos === 'CLAUSE_FINAL' && clauseCtx.wordPos !== clauseCtx.wordCount - 1) {
        issues.push(`pos:expected CLAUSE_FINAL (got index ${clauseCtx.wordPos})`);
      } else if (pos === 'BEFORE_NUCLEUS' && clauseCtx.nucleusPos >= 0 && clauseCtx.wordPos >= clauseCtx.nucleusPos) {
        issues.push('pos:expected BEFORE_NUCLEUS');
      } else if (pos === 'AFTER_NUCLEUS' && clauseCtx.nucleusPos >= 0 && clauseCtx.wordPos <= clauseCtx.nucleusPos) {
        issues.push('pos:expected AFTER_NUCLEUS');
      }
    }

    // 2. HPSG AVM path unification (HEAD / CASE / custom AVM rows)
    if (hc.avm && core?.flattenAvmPaths && cand?.avm) {
      const wantFlat = core.flattenAvmPaths(hc.avm);
      const gotFlat = core.flattenAvmPaths(cand.avm);
      for (const [path, wSpec] of Object.entries(wantFlat)) {
        if (path.endsWith('.__TAG__') || path === '__TAG__') continue;
        if (/^(PHON|INFO-STR|NONLOCAL)\|/.test(path)) continue;
        const wVal = String(wSpec?.value || '').trim().toLowerCase();
        if (!wVal || wVal === '< >' || wVal === '{ }') continue;

        const gSpec = gotFlat[path];
        if (gSpec && gSpec.value) {
          const gVal = String(gSpec.value).trim().toLowerCase();
          if (gVal && gVal !== wVal && !gVal.includes(wVal) && !wVal.includes(gVal)) {
            issues.push(`avm-mismatch:${path}(want=${wVal},got=${gVal})`);
          }
        }
      }
    }

    // 3. Valence COMPS count licensing
    if (Array.isArray(hc.valComps) && hc.valComps.length) {
      const availableArgs = Math.max(0, clauseCtx.wordCount - 1);
      if (availableArgs < hc.valComps.length) {
        issues.push(`val-comps:needs ${hc.valComps.length} (${hc.valComps.join(',')})`);
      }
    }

    // 4. SLASH filler-gap licensing
    if (hc.requiresSlash) {
      if (!clauseCtx.hasFiller) {
        issues.push('slash-unlicensed:no filler/PrCS/WH/FOC constituent in clause');
      }
    }

    return { ok: issues.length === 0, issues };
  }

  /**
   * Evaluates compiled HPSG Information-Structural constraints (TOPIC/FOCUS placement,
   * PrCS/PoCS alignment, SLASH binding, and prosodic focus prominence).
   */
  function evaluateInfoStructConstraint(ir, cand, cell, clauseCtx) {
    const role = String(ir.role || 'FOCUS').toUpperCase();
    const roleShort = role.slice(0, 3);
    const candFeats = collectCandidateFeatures(cand);
    const hasRole =
      candFeats.has(role) ||
      candFeats.has(roleShort) ||
      (role === 'FOCUS' && (cand.syntacticNode === 'PrCS' || cand.pos === 'WH')) ||
      (role === 'TOPIC' && cand.syntacticNode === 'PrCS');

    if (!hasRole && !(ir.targetPos && cand.pos === ir.targetPos)) {
      return { applicable: false, ok: true, issues: [] };
    }

    const issues = [];
    if (ir.position === 'CLAUSE_INITIAL' && clauseCtx.wordPos !== 0) {
      issues.push(`info-pos:${role} must be CLAUSE_INITIAL / PrCS`);
    } else if (ir.position === 'CLAUSE_FINAL' && clauseCtx.wordPos !== clauseCtx.wordCount - 1) {
      issues.push(`info-pos:${role} must be CLAUSE_FINAL / PoCS`);
    }

    if (ir.requiredProsody) {
      const req = String(ir.requiredProsody).toLowerCase();
      const got = `${cell.phonology?.prosody || ''} ${cell.phonology?.stress || ''} ${cell.phonology?.tone || ''}`.toLowerCase();
      if (!got.includes(req)) {
        issues.push(`info-prosody:${role} expects prosody "${ir.requiredProsody}"`);
      }
    }

    if (ir.requiresSlashBinding && !clauseCtx.hasHeadVerb && !clauseCtx.hasSlashNode) {
      issues.push(`info-slash:${role} filler requires a clause head/gap to bind SLASH`);
    }

    return { applicable: true, ok: issues.length === 0, issues };
  }

  function pushUniqueViolation(list, viol) {
    const key = `${viol.domain}|${viol.constraintId}|${viol.message}`;
    if (!list.some((v) => `${v.domain}|${v.constraintId}|${v.message}` === key)) {
      list.push(viol);
    }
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
    const activeFeaturesSet = new Set(
      (Array.isArray(opts.features) ? opts.features : [])
        .map((f) => String(f || '').trim().toUpperCase())
        .filter(Boolean)
    );

    const scoredCells = lattice.map((cell) => {
      const phonViolations = (cell.phonology?.phonotacticViolations || []).map((pv) => ({
        domain: 'phonotactics',
        constraintId: pv.constraintId || 'phon',
        name: pv.name || 'Phonotactics',
        message: pv.message,
        repairHint: pv.repairHint || ''
      }));
      const phonScore = Number(cell.phonology?.phonotacticScore || 0);

      return {
        ...cell,
        candidates: (cell.readings || []).map((r) => ({
          ...r,
          score: Number(r.score || 1) + phonScore,
          appliedRules: [],
          featureViolations: [],
          constraintViolations: [...phonViolations]
        }))
      };
    });

    const idiomCellMap = new Map();
    for (const idm of spans.idioms || []) {
      for (const idx of idm.cellIndices || []) idiomCellMap.set(idx, idm);
    }

    // Build word-position index & clause-level context for SLASH / PrCS / PoCS checks
    const wordCellIndices = scoredCells.filter((c) => !c.isPunct).map((c) => c.index);
    const wordPosByCellIdx = new Map(wordCellIndices.map((cellIdx, wPos) => [cellIdx, wPos]));

    const buildClauseContext = (cellIdx) => {
      let nucleusPos = -1;
      let hasFiller = false;
      let hasHeadVerb = false;
      let hasSlashNode = false;

      wordCellIndices.forEach((ci, wPos) => {
        const cands = scoredCells[ci]?.candidates || [];
        if (nucleusPos < 0 && cands.some((c) => c.rrgLayer === 'NUCLEUS' || c.syntacticNode === 'NUC' || c.pos === 'V')) {
          nucleusPos = wPos;
          hasHeadVerb = true;
        }
        if (
          cands.some((c) => {
            const f = collectCandidateFeatures(c);
            return c.syntacticNode === 'PrCS' || c.pos === 'WH' || f.has('FOC') || f.has('FOCUS') || f.has('TOP') || f.has('TOPIC');
          })
        ) {
          hasFiller = true;
        }
        if (cands.some((c) => c.avm && JSON.stringify(c.avm).includes('SLASH'))) {
          hasSlashNode = true;
        }
      });

      return {
        wordPos: wordPosByCellIdx.get(cellIdx) ?? 0,
        wordCount: wordCellIndices.length,
        nucleusPos,
        hasFiller,
        hasHeadVerb,
        hasSlashNode
      };
    };

    const passes = Math.max(1, Number(opts.passes) || 2);
    for (let pass = 0; pass < passes; pass++) {
      const order = pass % 2 === 0
        ? Array.from({ length: n }, (_, i) => i)
        : Array.from({ length: n }, (_, i) => n - 1 - i);

      for (const i of order) {
        const cell = scoredCells[i];
        if (cell.isPunct) continue;

        const clauseCtx = buildClauseContext(i);
        const idmHit = idiomCellMap.get(i);

        for (const cand of cell.candidates) {
          if (idmHit) {
            cand.score += idmHit.weight || 4.5;
            cand.translation = idmHit.translation || idmHit.meaning || cand.translation;
            if (!cand.tags.includes('IDIOM')) cand.tags.push('IDIOM');
            cand.appliedRules.push(`idiom:${idmHit.id}`);
          }

          // 1. Compiled HPSG Grammatical Constraints (features + unification + SLASH)
          for (const hc of parser.hpsgAvmConstraints || []) {
            if (hc.enabled === false) continue;
            if (hc.targetPos && cand.pos !== hc.targetPos) continue;
            if (hc.targetSyntacticNode && cand.syntacticNode !== hc.targetSyntacticNode) continue;
            if (hc.targetRrgLayer && cand.rrgLayer !== hc.targetRrgLayer) continue;

            const featCheck = evaluateConstraintFeatures(hc, cand, activeFeaturesSet);
            const uniCheck = evaluateHpsgUnificationAndSlash(hc, cand, clauseCtx);
            const op = String(hc.operator || 'REQUIRE').toUpperCase();
            const w = Number(hc.weight) || 1.5;

            if (!featCheck.ok || !uniCheck.ok) {
              const allIssues = [...featCheck.mismatches, ...uniCheck.issues];
              for (const msg of allIssues) {
                if (!cand.featureViolations.includes(msg)) cand.featureViolations.push(msg);
                pushUniqueViolation(cand.constraintViolations, {
                  domain: 'grammar',
                  constraintId: hc.id,
                  name: hc.name,
                  message: `${hc.name}: ${msg}`,
                  repairHint: hc.repairHint || ''
                });
              }
              if (op === 'REQUIRE' || op === 'SELECT') cand.score -= w * 2.2;
              continue;
            }

            if (op === 'FORBID' || op === 'REMOVE') {
              cand.score -= w * 2;
              pushUniqueViolation(cand.constraintViolations, {
                domain: 'grammar',
                constraintId: hc.id,
                name: hc.name,
                message: `Forbidden grammatical pattern "${hc.name}" matched.`,
                repairHint: hc.repairHint || ''
              });
            } else {
              const stemBonus = cand.stemName ? 0.45 : 0;
              cand.score += w + stemBonus;
              cand.appliedRules.push(`hpsg:${hc.id}`);
            }
          }

          // 2. Compiled HPSG Information-Structural Constraints (TOPIC/FOCUS, PrCS/PoCS, prosody)
          for (const ir of parser.infoStructConstraints || []) {
            if (ir.enabled === false) continue;
            const infoCheck = evaluateInfoStructConstraint(ir, cand, cell, clauseCtx);
            if (!infoCheck.applicable) continue;

            const op = String(ir.operator || 'REQUIRE').toUpperCase();
            const w = Number(ir.weight) || 1.8;

            if (!infoCheck.ok) {
              for (const msg of infoCheck.issues) {
                pushUniqueViolation(cand.constraintViolations, {
                  domain: 'info-structure',
                  constraintId: ir.id,
                  name: ir.name,
                  message: `${ir.name}: ${msg}`,
                  repairHint: ir.repairHint || ''
                });
              }
              if (op === 'REQUIRE' || op === 'SELECT') cand.score -= w * 2.0;
            } else if (op === 'FORBID') {
              cand.score -= w * 2.0;
              pushUniqueViolation(cand.constraintViolations, {
                domain: 'info-structure',
                constraintId: ir.id,
                name: ir.name,
                message: `Forbidden info-structure configuration "${ir.name}".`,
                repairHint: ir.repairHint || ''
              });
            } else {
              cand.score += w;
              cand.appliedRules.push(`info:${ir.id}`);
            }
          }

          // 3. Neighbor RRG Bigram Harmony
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

          // 4. Dual Embedding Context Similarity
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
      const v = copy.pop();
      copy.splice(1, 0, v);
      return copy;
    }
    if (ord === 'VSO') {
      const v = copy.shift();
      copy.splice(1, 0, v);
      return copy;
    }
    if (ord === 'VOS') {
      const v = copy.shift();
      const s = copy.pop();
      return [s, v, ...copy];
    }
    if (ord === 'OVS') {
      const s = copy.pop();
      return [s, ...copy];
    }
    if (ord === 'OSV') {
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
        stemName: tok.stemName || null,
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

  // ==================== VISUAL SYNTAX SCHEMA PROJECTION HELPERS ====================

  function makeFusionalForToken(S, tok) {
    const glossStr = (tok.glossParts || []).join('.');
    const fusFeats = Array.isArray(tok.fusionalFeatures) && tok.fusionalFeatures.length
      ? tok.fusionalFeatures
      : glossStr.split('.').filter((p) => /^[0-9]*[A-Z]{2,}[0-9A-Z]*$/.test(p));
    return S.createFusionalMorphology({
      surface: tok.surface,
      ipa: tok.phonology?.ipa || '',
      morphemes: tok.morphemes || [tok.surface],
      fusionalFeatures: fusFeats,
      gloss: glossStr || tok.surface,
      translation: tok.translation || tok.surface,
      stemName: tok.stemName || ''
    });
  }

  function projectParseToRrgDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const illoc = spans.speechActs?.[0]?.illocution || 'DECL';

    const clause = S.createNode({
      id: 'proj-rrg-clause',
      label: `CLAUSE (${illoc})`,
      rrg: { layer: 'CLAUSE', nodeType: 'CLAUSE', macrorole: 'NONE', projection: 'constituent' }
    });
    const core = S.createNode({
      id: 'proj-rrg-core',
      label: 'CORE',
      rrg: { layer: 'CORE', nodeType: 'CORE', macrorole: 'NONE', projection: 'constituent' }
    });
    const opIf = S.createNode({
      id: 'proj-rrg-op-if',
      label: `IF: ${illoc}`,
      rrg: { layer: 'CLAUSE', nodeType: 'OP', macrorole: 'NONE', projection: 'operator', operatorScope: 'CLAUSE' }
    });

    const nodes = [clause, core, opIf];
    const edges = [
      S.createEdge({ type: 'dominance', from: clause.id, to: core.id }),
      S.createEdge({ type: 'operator-link', from: opIf.id, to: clause.id, label: 'IF' })
    ];
    const fusionalList = [];

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const isOp = tok.rrgLayer === 'OPERATOR' || tok.syntacticNode === 'OP';
      const isSlot = tok.syntacticNode === 'PrCS' || tok.syntacticNode === 'PoCS' || tok.rrgLayer === 'SLOT';
      const isPeriph = tok.rrgLayer === 'PERIPHERY';
      const isNuc = tok.rrgLayer === 'NUCLEUS' || tok.syntacticNode === 'NUC' || tok.pos === 'V';

      const tNode = S.createNode({
        id: `proj-rrg-t${idx}`,
        label: isNuc ? `NUCLEUS <${tok.pos}>` : `${tok.syntacticNode || 'RP'} <${tok.pos}>`,
        word: tok.surface,
        rrg: {
          layer: isNuc ? 'NUCLEUS' : tok.rrgLayer || 'CORE',
          nodeType: isNuc ? 'NUC' : tok.syntacticNode || 'RP',
          macrorole: isNuc ? 'PRED' : idx === 0 ? 'ACTOR' : 'UNDERGOER',
          projection: isOp ? 'operator' : 'constituent'
        },
        fusionalMorphology: fm
      });
      nodes.push(tNode);

      if (isOp) {
        edges.push(S.createEdge({ type: 'operator-link', from: tNode.id, to: core.id, label: tok.pos }));
      } else if (isSlot || isPeriph) {
        edges.push(S.createEdge({ type: 'dominance', from: clause.id, to: tNode.id }));
      } else {
        edges.push(S.createEdge({ type: 'dominance', from: core.id, to: tNode.id }));
      }
    });

    return S.createDocument({
      title: `RRG Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'rrg',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: clause.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToHpsgDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const hasFronted = words.length > 1 && (words[0].syntacticNode === 'PrCS' || words[0].pos === 'WH' || (words[0].tags || []).includes('FOC'));

    const root = S.createNode({
      id: 'proj-hpsg-root',
      label: hasFronted ? 'S (hd-filler-ph)' : 'S (hd-subj-ph)',
      rule: hasFronted ? 'Head-Filler Schema' : 'Head-Subject Schema',
      hpsgRole: 'Mother',
      avm: S.createAvm(hasFronted ? 'hd-filler-ph' : 'hd-subj-ph', [
        { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
        { attr: 'VAL|SUBJ', valType: 'list', value: '< >' },
        { attr: 'VAL|COMPS', valType: 'list', value: '< >' },
        ...(hasFronted ? [{ attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ }' }] : [])
      ])
    });

    const nodes = [root];
    const edges = [];
    const fusionalList = [];
    let verbNodeId = null;

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const isHead = tok.pos === 'V' || tok.syntacticNode === 'NUC';
      const isFiller = hasFronted && idx === 0;
      const role = isFiller ? 'Filler-Dtr' : isHead ? 'Head-Dtr' : 'Non-Head-Dtr';

      const avm = tok.avm
        ? S.createAvm(tok.avm.type || 'word', tok.avm.rows || [], tok.avm.tag || '')
        : S.createAvm('word', [
            { attr: 'HEAD', valType: 'atom', value: (tok.pos || 'lex').toLowerCase(), tag: isHead ? '1' : isFiller ? '2' : '' },
            ...(isFiller ? [{ attr: 'INFO-STR|FOCUS', valType: 'atom', value: '+' }] : [])
          ]);

      const tNode = S.createNode({
        id: `proj-hpsg-t${idx}`,
        label: `${tok.pos || 'LEX'}${isFiller ? ' [Filler]' : ''}`,
        word: tok.surface,
        hpsgRole: role,
        avm,
        fusionalMorphology: fm
      });
      if (isHead && !verbNodeId) verbNodeId = tNode.id;
      nodes.push(tNode);
      edges.push(S.createEdge({ type: 'dominance', from: root.id, to: tNode.id, label: role }));
    });

    if (hasFronted && verbNodeId) {
      edges.push(S.createEdge({ type: 'slash-percolation', from: verbNodeId, to: 'proj-hpsg-t0', label: 'SLASH [2]', coIndex: '2' }));
    }

    return S.createDocument({
      title: `HPSG Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'hpsg',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: root.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToMpDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const tp = S.createNode({ id: 'proj-mp-tp', label: 'TP', features: ['[EPP]'] });
    const vp = S.createNode({ id: 'proj-mp-vp', label: 'VP' });
    const nodes = [tp, vp];
    const edges = [S.createEdge({ type: 'dominance', from: tp.id, to: vp.id })];
    const fusionalList = [];

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const isSubj = idx === 0 && tok.pos !== 'V';
      const n = S.createNode({
        id: `proj-mp-t${idx}`,
        label: tok.pos === 'N' || tok.pos === 'PRON' ? 'DP' : tok.pos || 'XP',
        word: tok.surface,
        features: (fm.fusionalFeatures || []).map((f) => `[${f}]`),
        fusionalMorphology: fm
      });
      nodes.push(n);
      edges.push(S.createEdge({ type: 'dominance', from: isSubj ? tp.id : vp.id, to: n.id }));
    });

    return S.createDocument({
      title: `MP/PSG Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'mp',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: tp.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToCcgDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const root = S.createNode({ id: 'proj-ccg-s', label: 'S', ccgCat: 'S', rule: '<' });
    const nodes = [root];
    const edges = [];
    const fusionalList = [];

    const verbCount = words.filter((w) => w.pos === 'V').length;
    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const cat =
        tok.pos === 'V'
          ? words.length >= 3 ? '(S\\NP)/NP' : 'S\\NP'
          : tok.pos === 'DET' || tok.pos === 'ADJ'
          ? 'NP/N'
          : tok.pos === 'ADV'
          ? '(S\\NP)\\(S\\NP)'
          : 'NP';
      const n = S.createNode({
        id: `proj-ccg-t${idx}`,
        label: cat,
        ccgCat: cat,
        word: tok.surface,
        fusionalMorphology: fm
      });
      nodes.push(n);
      edges.push(S.createEdge({ type: 'dominance', from: root.id, to: n.id }));
    });
    void verbCount;

    return S.createDocument({
      title: `CCG Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'ccg',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: root.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToPregroupDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const nodes = [];
    const edges = [];
    const fusionalList = [];

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      let atoms = [S.createPregroupAtom('n', [])];
      if (tok.pos === 'V') {
        atoms = idx === 0
          ? [S.createPregroupAtom('s', []), S.createPregroupAtom('n', ['l'])]
          : idx === words.length - 1
          ? [S.createPregroupAtom('n', ['r']), S.createPregroupAtom('s', [])]
          : [S.createPregroupAtom('n', ['r']), S.createPregroupAtom('s', []), S.createPregroupAtom('n', ['l'])];
      } else if (tok.pos === 'DET' || tok.pos === 'ADJ') {
        atoms = [S.createPregroupAtom('n', []), S.createPregroupAtom('n', ['l'])];
      }

      nodes.push(
        S.createNode({
          id: `proj-pg-t${idx}`,
          label: atoms.map((a) => `${a.base}${a.adjoints.length ? `^${a.adjoints.join('')}` : ''}`).join(' · '),
          word: tok.surface,
          pregroupTypes: atoms,
          fusionalMorphology: fm
        })
      );
    });

    // Auto-add adjacent compatible contraction cups
    for (let i = 0; i < nodes.length - 1; i++) {
      const left = nodes[i];
      const right = nodes[i + 1];
      const lIdx = left.pregroupTypes.length - 1;
      const la = left.pregroupTypes[lIdx];
      const ra = right.pregroupTypes[0];
      if (!la || !ra || la.base !== ra.base) continue;
      const lw = la.adjoints.reduce((a, x) => a + (x === 'r' ? 1 : -1), 0);
      const rw = ra.adjoints.reduce((a, x) => a + (x === 'r' ? 1 : -1), 0);
      if (lw + 1 === rw) {
        edges.push(
          S.createEdge({
            type: 'pregroup-cup',
            from: left.id,
            to: right.id,
            fromAtomIdx: lIdx,
            toAtomIdx: 0,
            label: `${la.base}→1`
          })
        );
      }
    }

    return S.createDocument({
      title: `Pregroup Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'pregroup',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: null,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToMontagueDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const root = S.createNode({
      id: 'proj-mg-root',
      label: 'TP',
      rule: 'FA',
      montagueSpec: S.createMontagueSpec({
        semType: 't',
        lambdaExpr: words.map((w) => w.translation || w.surface).join(' '),
        compRule: 'FA'
      })
    });
    const nodes = [root];
    const edges = [];
    const fusionalList = [];

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const isV = tok.pos === 'V';
      const semType = isV ? (words.length >= 3 ? '<e,<e,t>>' : '<e,t>') : tok.pos === 'ADJ' ? '<e,t>' : 'e';
      const basePred = (tok.translation || tok.surface).toLowerCase().replace(/\s+/g, '_');
      const lambdaExpr = isV
        ? words.length >= 3 ? `λx. λy. ${basePred}'(x)(y)` : `λx. ${basePred}'(x)`
        : basePred;

      const n = S.createNode({
        id: `proj-mg-t${idx}`,
        label: tok.pos || 'XP',
        word: tok.surface,
        montagueSpec: S.createMontagueSpec({ semType, lambdaExpr, compRule: 'Lex' }),
        fusionalMorphology: fm
      });
      nodes.push(n);
      edges.push(S.createEdge({ type: 'dominance', from: root.id, to: n.id }));
    });

    return S.createDocument({
      title: `Montague Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'montague',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: root.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToCxgDocument(rawText, tokens = [], spans = {}, parser = null) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;
    const words = (tokens || []).filter((t) => t.pos !== 'PUNCT');
    const matchedCxn = spans.constructions?.[0] || null;
    const root = S.createNode({
      id: 'proj-cxg-root',
      label: matchedCxn ? matchedCxn.name : 'Clause Construction',
      cxgSpec: {
        formPole: `[${words.map((w) => w.syntacticNode || w.pos).join('  ')}]`,
        meaningPole: spans.idioms?.[0]?.meaning || synthesizeTranslation(rawText, words, spans, parser),
        pragmaticsPole: spans.speechActs?.[0]?.illocution || 'DECLARATIVE',
        inheritanceParent: 'Clause-Cxn',
        coIndex: 'cxn'
      }
    });
    const nodes = [root];
    const edges = [];
    const fusionalList = [];

    words.forEach((tok, idx) => {
      const fm = makeFusionalForToken(S, tok);
      fusionalList.push(fm);
      const n = S.createNode({
        id: `proj-cxg-t${idx}`,
        label: `${tok.syntacticNode || tok.pos}_${idx + 1}`,
        word: tok.surface,
        cxgSpec: {
          formPole: tok.pos || 'LEX',
          meaningPole: tok.translation || tok.surface,
          pragmaticsPole: '',
          inheritanceParent: '',
          coIndex: String(idx + 1)
        },
        fusionalMorphology: fm
      });
      nodes.push(n);
      edges.push(S.createEdge({ type: 'dominance', from: root.id, to: n.id }));
    });

    return S.createDocument({
      title: `CxG Parse: ${String(rawText || '').slice(0, 42)}`,
      formalism: 'cxg',
      scopeKey: parser?.mowlInfluence?.scopeKey || '',
      languageCode: parser?.languageCode || '',
      rootId: root.id,
      nodes,
      edges,
      fusionalMorphology: fusionalList
    });
  }

  function projectParseToSyntaxDocuments(rawText, tokens = [], spans = {}, parser = null) {
    return {
      rrg: projectParseToRrgDocument(rawText, tokens, spans, parser),
      hpsg: projectParseToHpsgDocument(rawText, tokens, spans, parser),
      mp: projectParseToMpDocument(rawText, tokens, spans, parser),
      ccg: projectParseToCcgDocument(rawText, tokens, spans, parser),
      pregroup: projectParseToPregroupDocument(rawText, tokens, spans, parser),
      montague: projectParseToMontagueDocument(rawText, tokens, spans, parser),
      cxg: projectParseToCxgDocument(rawText, tokens, spans, parser)
    };
  }

  return {
    ensurePragmaticsState,
    addIdiom,
    addConstruction,
    addSpeechAct,
    collectCandidateFeatures,
    evaluateConstraintFeatures,
    evaluateHpsgUnificationAndSlash,
    evaluateInfoStructConstraint,
    detectSpans,
    applyBidirectionalConstraints,
    reorderForEnglish,
    synthesizeTranslation,
    buildRrgTree,
    projectParseToRrgDocument,
    projectParseToHpsgDocument,
    projectParseToMpDocument,
    projectParseToCcgDocument,
    projectParseToPregroupDocument,
    projectParseToMontagueDocument,
    projectParseToCxgDocument,
    projectParseToSyntaxDocuments
  };
})();