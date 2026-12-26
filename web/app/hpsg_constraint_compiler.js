// web/app/hpsg_constraint_compiler.js
// Compiles visual HPSG AVMs (and optional cross-formalism SyntaxDocuments) into
// executable per-language parser constraints across three domains:
//   1. Grammatical constraints (VAL|SUBJ, VAL|COMPS, HEAD percolation, agreement/case
//      unification, SLASH filler-gap licensing, fusional feature bundling)
//      -> parser.hpsgAvmConstraints, parser.fusionalTemplates, parser.rrgPatterns
//   2. Phonotactic constraints (PHON|SYLL, PHON|ONSET/CODA, harmony/assimilation,
//      conditioned allomorphy)
//      -> parser.phonotacticsConstraints, parser.twolRules, parser.prosodyRules
//   3. Information-structural constraints (INFO-STR|TOPIC, INFO-STR|FOCUS,
//      INFO-STR|BACKGROUND, PrCS/PoCS fronting, prosodic prominence)
//      -> parser.infoStructConstraints, parser.speechActs
//
// Exposes validateParseAgainstGuardrails(parser, parseResult) returning:
//   { passed, activeCounts, violations: [{ domain, constraintId, constraintName, message, tokenIndices, repairHint }] }

window.HpsgConstraintCompiler = (() => {
  const VOWEL_RE = /[aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]/iu;
  const SONORANT_RE = /[mnŋɲɳlrɾɽjwʎʋ]/iu;

  function ensureCompilerBuckets(parser) {
    if (!parser) return;
    if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
    if (!Array.isArray(parser.phonotacticsConstraints)) parser.phonotacticsConstraints = [];
    if (!Array.isArray(parser.infoStructConstraints)) parser.infoStructConstraints = [];
    if (!Array.isArray(parser.fusionalTemplates)) parser.fusionalTemplates = [];
    if (!Array.isArray(parser.twolRules)) parser.twolRules = [];
    if (!Array.isArray(parser.prosodyRules)) parser.prosodyRules = [];
    if (!Array.isArray(parser.speechActs)) parser.speechActs = [];
    if (!Array.isArray(parser.rrgPatterns)) parser.rrgPatterns = [];
    if (!Array.isArray(parser.constructions)) parser.constructions = [];
    if (!Array.isArray(parser.syntaxDocuments)) parser.syntaxDocuments = [];
  }

  function flattenAvm(avm, prefix = '', out = {}) {
    if (!avm || typeof avm !== 'object') return out;
    if (avm.tag) {
      out[prefix ? `${prefix}.__TAG__` : '__TAG__'] = {
        value: String(avm.type || '').trim(),
        tag: String(avm.tag).replace(/^\[|\]$/g, ''),
        valType: 'type-tag'
      };
    }
    for (const r of avm.rows || []) {
      const rawAttr = String(r.attr || '').trim().toUpperCase();
      if (!rawAttr) continue;
      const path = prefix ? `${prefix}|${rawAttr}` : rawAttr;
      const cleanTag = String(r.tag || '').replace(/^\[|\]$/g, '');
      if (r.valType === 'avm' && r.subAvm) {
        flattenAvm(r.subAvm, path, out);
        if (cleanTag) {
          out[`${path}.__TAG__`] = {
            value: String(r.subAvm.type || '').trim(),
            tag: cleanTag,
            valType: 'avm-tag'
          };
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

  function findPathValue(flat, suffixRegex) {
    for (const [k, v] of Object.entries(flat || {})) {
      if (suffixRegex.test(k)) return { path: k, ...v };
    }
    return null;
  }

  function collectAllFlatPaths(doc) {
    const merged = {};
    for (const n of doc?.nodes || []) {
      if (n.avm) flattenAvm(n.avm, '', merged);
    }
    return merged;
  }

  function extractValenceList(valStr) {
    const inner = String(valStr || '')
      .replace(/^<|>$/g, '')
      .replace(/\[[^\]]+\]/g, '')
      .trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }

  function syllableTemplateToRegex(templateStr) {
    // Converts e.g. "(C)V(C)" or "CV(C)" into a syllable-matching regex
    const clean = String(templateStr || '').trim().toUpperCase();
    if (!clean) return null;
    const C = '[^aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]';
    const V = '[aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]';
    let expr = '';
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === 'C') expr += C;
      else if (ch === 'V') expr += V;
      else if (ch === '(') expr += '(?:';
      else if (ch === ')') expr += ')?';
      else if (ch === '+' || ch === '?' || ch === '*') expr += ch;
    }
    try {
      return new RegExp(`^${expr}$`, 'iu');
    } catch {
      return null;
    }
  }

  function parseRewriteRule(ruleStr) {
    // Parses "p > b @ V_V" or "n -> m / _p"
    const m = String(ruleStr || '')
      .trim()
      .match(/^([^\s>→-]+)\s*(?:→|->|>)\s*([^\s@/]+)(?:\s*(?:@|\/)\s*(.+))?$/);
    if (!m) return null;
    const [, match, replace, env = ''] = m;
    const [leftContext = null, rightContext = null] = env.includes('_')
      ? env.split('_').map((s) => s.trim() || null)
      : [null, null];
    return { match: match.trim(), replace: replace.trim(), leftContext, rightContext, env: env.trim() };
  }

  // ==================== COMPILATION: VISUAL DOC -> PARSER CONSTRAINTS ====================

  function compileDocumentToConstraints(doc) {
    const cm = doc?.constraintMeta || {};
    const domain = cm.domain || inferDomainFromDoc(doc);
    const baseId = `vsc-${doc?.id || Date.now()}`;
    const name = cm.name || doc?.title || 'Compiled Syntax Constraint';
    const operator = String(cm.operator || 'REQUIRE').toUpperCase();
    const weight = Number.isFinite(Number(cm.weight)) ? Number(cm.weight) : 2.0;
    const flat = collectAllFlatPaths(doc);

    const compiled = {
      sourceDocId: doc?.id || null,
      formalism: doc?.formalism || 'hpsg',
      domain,
      grammatical: [],
      phonotactics: [],
      twolRules: [],
      prosodyRules: [],
      infoStructure: [],
      speechActs: [],
      fusionalTemplates: [],
      rrgPatterns: [],
      constructions: []
    };

    // 1. Collect fusional morphology templates from any terminal nodes
    for (const n of doc?.nodes || []) {
      const fm = n.fusionalMorphology;
      if (fm && (fm.fusionalFeatures?.length || fm.stemName || fm.template)) {
        compiled.fusionalTemplates.push({
          id: `${baseId}-fus-${n.id}`,
          sourceDocId: doc.id,
          surface: fm.surface || n.word || '',
          morphemes: fm.morphemes || [],
          template: fm.template || '',
          fusionalFeatures: fm.fusionalFeatures || [],
          gloss: fm.gloss || '',
          stemName: fm.stemName || null,
          allomorphEnv: fm.allomorphEnv || '',
          lexemeId: fm.lexemeId || null
        });
      }
    }

    // 2. Domain-specific compilation
    if (domain === 'phonotactics') {
      const syll = findPathValue(flat, /(^|\|)PHON\|SYLL$/);
      const onset = findPathValue(flat, /(^|\|)PHON\|ONSET$/);
      const coda = findPathValue(flat, /(^|\|)PHON\|CODA$/);
      const harmony = findPathValue(flat, /(^|\|)PHON\|HARMONY$/);
      const allomorph = findPathValue(flat, /(^|\|)PHON\|(ALLOMORPH|REWRITE|TWOL)$/);
      const prosody = findPathValue(flat, /(^|\|)PHON\|PROSODY$/);

      compiled.phonotactics.push({
        id: `${baseId}-phon`,
        sourceDocId: doc?.id || null,
        name,
        operator,
        syllableTemplate: syll?.value || null,
        onsetConstraint: onset?.value || null,
        codaConstraint: coda?.value || null,
        harmonyRule: harmony?.value || null,
        pattern: cm.phonotacticPattern || null,
        weight,
        enabled: cm.enabled !== false,
        repairHint:
          cm.repairHint ||
          `Ensure all words satisfy phonotactic constraint "${name}" (${[syll?.value, onset?.value ? `onset:${onset.value}` : '', coda?.value ? `coda:${coda.value}` : '', cm.phonotacticPattern].filter(Boolean).join(', ')}).`
      });

      if (allomorph?.value) {
        const rw = parseRewriteRule(allomorph.value);
        if (rw) {
          compiled.twolRules.push({
            id: `${baseId}-twol`,
            sourceDocId: doc?.id || null,
            name: `${name} (TWOL)`,
            ...rw
          });
        }
      }

      if (prosody?.value) {
        compiled.prosodyRules.push({
          id: `${baseId}-pros`,
          sourceDocId: doc?.id || null,
          scope: 'word',
          pattern: cm.phonotacticPattern || '.+',
          prosody: prosody.value,
          tone: '',
          stress: /stress|accent/i.test(prosody.value) ? prosody.value : '',
          weight
        });
      }
    } else if (domain === 'info-structure') {
      const focusHit = findPathValue(flat, /(^|\|)INFO-STR\|FOCUS$/);
      const topicHit = findPathValue(flat, /(^|\|)INFO-STR\|TOPIC$/);
      const bgHit = findPathValue(flat, /(^|\|)INFO-STR\|BACKGROUND$/);
      const slashHit = findPathValue(flat, /(^|\|)NONLOCAL\|(INHER\|)?SLASH$/);
      const prosodyHit = findPathValue(flat, /(^|\|)PHON\|PROSODY$/);

      const role =
        cm.infoStructRole ||
        (focusHit ? 'FOCUS' : topicHit ? 'TOPIC' : bgHit ? 'BACKGROUND' : 'FOCUS');

      const hasPrCS = (doc?.nodes || []).some((n) => n.rrg?.nodeType === 'PrCS' || /PrCS/i.test(n.label));
      const hasPoCS = (doc?.nodes || []).some((n) => n.rrg?.nodeType === 'PoCS' || /PoCS/i.test(n.label));
      const hasSlashEdge = (doc?.edges || []).some((e) => e.type === 'slash-percolation');

      compiled.infoStructure.push({
        id: `${baseId}-info`,
        sourceDocId: doc?.id || null,
        name,
        operator,
        role, // 'FOCUS' | 'TOPIC' | 'BACKGROUND' | 'CONTRAST'
        position: hasPrCS ? 'CLAUSE_INITIAL' : hasPoCS ? 'CLAUSE_FINAL' : cm.relativePos || (role === 'FOCUS' ? 'CLAUSE_INITIAL' : null),
        requiresSlashBinding: Boolean(slashHit || hasSlashEdge),
        requiredProsody: prosodyHit?.value || null,
        targetPos: cm.targetPos || null,
        weight,
        enabled: cm.enabled !== false,
        repairHint:
          cm.repairHint ||
          `Align ${role} constituent according to "${name}"${hasPrCS ? ' in Pre-Core Slot (clause-initial)' : hasPoCS ? ' in Post-Core Slot (clause-final)' : ''}.`
      });

      if (prosodyHit?.value || role === 'FOCUS') {
        compiled.speechActs.push({
          id: `${baseId}-sa`,
          sourceDocId: doc?.id || null,
          name: `${name} (${role})`,
          illocution: role === 'FOCUS' ? 'FOCALIZED' : 'TOPICALIZED',
          triggers: prosodyHit?.value ? [prosodyHit.value.toLowerCase()] : [],
          prosody: prosodyHit?.value || '',
          glossTag: role.slice(0, 3),
          weight
        });
      }
    } else {
      // Grammatical domain (HPSG valence, HEAD percolation, case/agreement, SLASH, fusional features)
      const headHit = findPathValue(flat, /(^|\|)HEAD$/);
      const subjHit = findPathValue(flat, /(^|\|)VAL\|SUBJ$/);
      const compsHit = findPathValue(flat, /(^|\|)VAL\|COMPS$/);
      const caseHit = findPathValue(flat, /(^|\|)CASE$/);
      const slashHit = findPathValue(flat, /(^|\|)NONLOCAL\|(INHER\|)?SLASH$/);
      const hasSlashEdge = (doc?.edges || []).some((e) => e.type === 'slash-percolation');

      const requiredFeatures = new Set(cm.requiredFeatures || []);
      if (caseHit?.value) requiredFeatures.add(caseHit.value.toUpperCase());
      for (const ft of compiled.fusionalTemplates) {
        for (const f of ft.fusionalFeatures || []) requiredFeatures.add(f);
      }

      const rootNode = (doc?.nodes || []).find((n) => n.id === doc.rootId) || doc?.nodes?.[0] || null;
      const avmConstraint = {
        id: `${baseId}-gram`,
        sourceDocId: doc?.id || null,
        name,
        operator,
        targetPos: cm.targetPos || (headHit?.value?.startsWith('verb') ? 'V' : headHit?.value?.startsWith('noun') ? 'N' : null),
        targetSyntacticNode: cm.targetSyntacticNode || rootNode?.rrg?.nodeType || null,
        targetRrgLayer: cm.targetRrgLayer || rootNode?.rrg?.layer || null,
        relativePos: cm.relativePos || null,
        headValue: headHit?.value || null,
        valSubj: subjHit ? extractValenceList(subjHit.value) : [],
        valComps: compsHit ? extractValenceList(compsHit.value) : [],
        requiresSlash: Boolean(slashHit || hasSlashEdge),
        requiredFeatures: [...requiredFeatures],
        forbiddenFeatures: cm.forbiddenFeatures || [],
        requiredStemName: cm.requiredStemName || compiled.fusionalTemplates[0]?.stemName || null,
        avm: rootNode?.avm || null,
        weight,
        enabled: cm.enabled !== false,
        repairHint:
          cm.repairHint ||
          `Satisfy grammatical constraint "${name}" (${[
            headHit?.value ? `HEAD:${headHit.value}` : '',
            subjHit ? `SUBJ:${subjHit.value}` : '',
            compsHit ? `COMPS:${compsHit.value}` : '',
            requiredFeatures.size ? `FEATS:${[...requiredFeatures].join(',')}` : ''
          ]
            .filter(Boolean)
            .join('; ')}).`
      };
      compiled.grammatical.push(avmConstraint);

      // Cross-formalism RRG pattern extraction
      if (doc?.formalism === 'rrg') {
        const slots = (doc.nodes || [])
          .filter((n) => n.rrg?.projection !== 'operator' && n.word)
          .map((n) => n.rrg?.nodeType || 'RP');
        if (slots.length) {
          compiled.rrgPatterns.push({
            id: `${baseId}-rrg`,
            sourceDocId: doc.id,
            name,
            slots,
            enabled: cm.enabled !== false,
            weight
          });
        }
      }

      // Cross-formalism CxG construction extraction
      if (doc?.formalism === 'cxg') {
        const slots = (doc.nodes || [])
          .filter((n) => n.id !== doc.rootId)
          .map((n) => (n.cxgSpec?.formPole || n.label || '*').split('[')[0].trim().toUpperCase());
        if (slots.length) {
          compiled.constructions.push({
            id: `${baseId}-cxn`,
            sourceDocId: doc.id,
            name,
            slots,
            rrgLayer: 'CORE',
            weight
          });
        }
      }
    }

    return compiled;
  }

  function inferDomainFromDoc(doc) {
    const flat = collectAllFlatPaths(doc);
    const keys = Object.keys(flat);
    if (keys.some((k) => /(^|\|)PHON\|(SYLL|ONSET|CODA|HARMONY|ALLOMORPH)/.test(k))) return 'phonotactics';
    if (keys.some((k) => /(^|\|)INFO-STR\|/.test(k))) return 'info-structure';
    return 'grammar';
  }

  function upsertById(arr, item) {
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) arr[idx] = item;
    else arr.push(item);
  }

  function applyCompiledToParser(parser, doc) {
    if (!parser || !doc) return null;
    ensureCompilerBuckets(parser);
    const compiled = compileDocumentToConstraints(doc);

    // Save/update the source SyntaxDocument on the parser
    upsertById(parser.syntaxDocuments, JSON.parse(JSON.stringify(doc)));

    for (const c of compiled.grammatical) upsertById(parser.hpsgAvmConstraints, c);
    for (const p of compiled.phonotactics) upsertById(parser.phonotacticsConstraints, p);
    for (const t of compiled.twolRules) upsertById(parser.twolRules, t);
    for (const pr of compiled.prosodyRules) upsertById(parser.prosodyRules, pr);
    for (const ic of compiled.infoStructure) upsertById(parser.infoStructConstraints, ic);
    for (const sa of compiled.speechActs) upsertById(parser.speechActs, sa);
    for (const ft of compiled.fusionalTemplates) upsertById(parser.fusionalTemplates, ft);
    for (const rp of compiled.rrgPatterns) upsertById(parser.rrgPatterns, rp);
    for (const cx of compiled.constructions) upsertById(parser.constructions, cx);

    parser.updatedAt = new Date().toISOString();
    return compiled;
  }

  // ==================== GUARDRAIL VALIDATION ENGINE ====================

  function validateParseAgainstGuardrails(parser, parseResult) {
    const violations = [];
    if (!parser || !parseResult) {
      return { passed: true, activeCounts: { grammar: 0, phonotactics: 0, infoStructure: 0 }, violations };
    }

    const tokens = (parseResult.tokens || []).filter((t) => t.pos !== 'PUNCT');
    const gramRules = (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false);
    const phonRules = (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false);
    const infoRules = (parser.infoStructConstraints || []).filter((c) => c.enabled !== false);

    // 1. Grammatical guardrails
    for (const rule of gramRules) {
      const op = String(rule.operator || 'REQUIRE').toUpperCase();
      const matchingTokens = tokens.filter((t) => {
        if (rule.targetPos && t.pos !== rule.targetPos) return false;
        if (rule.targetSyntacticNode && t.syntacticNode !== rule.targetSyntacticNode) return false;
        if (rule.targetRrgLayer && t.rrgLayer !== rule.targetRrgLayer) return false;
        return true;
      });

      if (op === 'FORBID' && matchingTokens.length) {
        violations.push({
          domain: 'grammar',
          constraintId: rule.id,
          constraintName: rule.name,
          message: `Forbidden grammatical category/pattern "${rule.name}" matched token(s): ${matchingTokens.map((t) => t.surface).join(', ')}.`,
          tokenIndices: matchingTokens.map((t) => t.index),
          repairHint: rule.repairHint || `Remove or rephrase tokens violating "${rule.name}".`
        });
        continue;
      }

      // Check valence COMPS satisfaction when head verb is present
      if (op === 'REQUIRE' && Array.isArray(rule.valComps) && rule.valComps.length && matchingTokens.length) {
        const nonHeadCount = tokens.length - matchingTokens.length;
        if (nonHeadCount < rule.valComps.length) {
          violations.push({
            domain: 'grammar',
            constraintId: rule.id,
            constraintName: rule.name,
            message: `Valence constraint "${rule.name}" requires ${rule.valComps.length} complement(s) (${rule.valComps.join(', ')}), but only ${nonHeadCount} non-head token(s) found.`,
            tokenIndices: matchingTokens.map((t) => t.index),
            repairHint: rule.repairHint || `Supply required complement(s): ${rule.valComps.join(', ')}.`
          });
        }
      }

      // Check required fusional/inflectional features & stem names
      if (op === 'REQUIRE' && matchingTokens.length && (rule.requiredFeatures?.length || rule.requiredStemName)) {
        for (const tok of matchingTokens) {
          const tokFeats = new Set([
            ...(tok.tags || []).map((x) => String(x).toUpperCase()),
            ...(tok.glossParts || []).flatMap((g) => String(g).split('.').map((p) => p.toUpperCase())),
            ...(tok.stemName ? [String(tok.stemName).toUpperCase()] : [])
          ]);
          const missing = (rule.requiredFeatures || []).filter((f) => !tokFeats.has(String(f).toUpperCase()));
          if (missing.length) {
            violations.push({
              domain: 'grammar',
              constraintId: rule.id,
              constraintName: rule.name,
              message: `Token "${tok.surface}" is missing required feature(s) [${missing.join(', ')}] for "${rule.name}".`,
              tokenIndices: [tok.index],
              repairHint: rule.repairHint || `Inflect "${tok.surface}" with ${missing.join('.')}.`
            });
          }
          if (rule.requiredStemName && String(tok.stemName || '').toUpperCase() !== String(rule.requiredStemName).toUpperCase()) {
            violations.push({
              domain: 'grammar',
              constraintId: rule.id,
              constraintName: rule.name,
              message: `Token "${tok.surface}" requires FLEx stem name "${rule.requiredStemName}".`,
              tokenIndices: [tok.index],
              repairHint: rule.repairHint || `Use the "${rule.requiredStemName}" stem allomorph for "${tok.surface}".`
            });
          }
        }
      }
    }

    // 2. Phonotactic guardrails
    for (const pr of phonRules) {
      const op = String(pr.operator || 'REQUIRE').toUpperCase();
      const syllRe = pr.syllableTemplate ? syllableTemplateToRegex(pr.syllableTemplate) : null;
      let patRe = null;
      if (pr.pattern) {
        try { patRe = new RegExp(pr.pattern, 'iu'); } catch { patRe = null; }
      }

      for (const tok of tokens) {
        const surf = String(tok.phonology?.normalized || tok.surface || '');
        const sylls = tok.phonology?.syllables || [surf];

        if (syllRe && op === 'REQUIRE') {
          const badSylls = sylls.filter((sy) => !syllRe.test(sy));
          if (badSylls.length) {
            violations.push({
              domain: 'phonotactics',
              constraintId: pr.id,
              constraintName: pr.name,
              message: `Word "${tok.surface}" has syllable(s) [${badSylls.join(', ')}] violating template ${pr.syllableTemplate}.`,
              tokenIndices: [tok.index],
              repairHint: pr.repairHint || `Adjust "${tok.surface}" to conform to syllable template ${pr.syllableTemplate}.`
            });
          }
        }

        if (pr.codaConstraint && /sonorant/i.test(pr.codaConstraint)) {
          for (const sy of sylls) {
            const lastCh = sy.slice(-1);
            if (lastCh && !VOWEL_RE.test(lastCh) && !SONORANT_RE.test(lastCh)) {
              violations.push({
                domain: 'phonotactics',
                constraintId: pr.id,
                constraintName: pr.name,
                message: `Syllable "${sy}" in "${tok.surface}" has non-sonorant coda "${lastCh}".`,
                tokenIndices: [tok.index],
                repairHint: pr.repairHint || `Replace coda "${lastCh}" with a sonorant or open vowel.`
              });
            }
          }
        }

        if (patRe) {
          const matched = patRe.test(surf);
          if (op === 'FORBID' && matched) {
            violations.push({
              domain: 'phonotactics',
              constraintId: pr.id,
              constraintName: pr.name,
              message: `Word "${tok.surface}" matches forbidden phonotactic pattern /${pr.pattern}/.`,
              tokenIndices: [tok.index],
              repairHint: pr.repairHint || `Avoid phonotactic sequence matching /${pr.pattern}/ in "${tok.surface}".`
            });
          } else if (op === 'REQUIRE' && !matched) {
            violations.push({
              domain: 'phonotactics',
              constraintId: pr.id,
              constraintName: pr.name,
              message: `Word "${tok.surface}" does not satisfy required phonotactic pattern /${pr.pattern}/.`,
              tokenIndices: [tok.index],
              repairHint: pr.repairHint || `Ensure "${tok.surface}" satisfies /${pr.pattern}/. `
            });
          }
        }
      }
    }

    // 3. Information-structural guardrails
    for (const ir of infoRules) {
      const op = String(ir.operator || 'REQUIRE').toUpperCase();
      const roleTag = String(ir.role || 'FOCUS').toUpperCase();
      const roleTokens = tokens.filter((t) => {
        const tagSet = new Set((t.tags || []).map((x) => String(x).toUpperCase()));
        const glossUpper = (t.glossParts || []).join('.').toUpperCase();
        return tagSet.has(roleTag) || tagSet.has(roleTag.slice(0, 3)) || glossUpper.includes(roleTag.slice(0, 3));
      });

      if (op === 'REQUIRE' && roleTokens.length && ir.position === 'CLAUSE_INITIAL') {
        const firstTok = tokens[0];
        if (firstTok && !roleTokens.some((rt) => rt.index === firstTok.index)) {
          violations.push({
            domain: 'info-structure',
            constraintId: ir.id,
            constraintName: ir.name,
            message: `${roleTag} constituent "${roleTokens[0].surface}" must appear in clause-initial / PrCS position.`,
            tokenIndices: roleTokens.map((t) => t.index),
            repairHint: ir.repairHint || `Front the ${roleTag} constituent "${roleTokens[0].surface}" to clause-initial position.`
          });
        }
      }

      if (op === 'REQUIRE' && roleTokens.length && ir.position === 'CLAUSE_FINAL') {
        const lastTok = tokens[tokens.length - 1];
        if (lastTok && !roleTokens.some((rt) => rt.index === lastTok.index)) {
          violations.push({
            domain: 'info-structure',
            constraintId: ir.id,
            constraintName: ir.name,
            message: `${roleTag} constituent "${roleTokens[0].surface}" must appear in clause-final / PoCS position.`,
            tokenIndices: roleTokens.map((t) => t.index),
            repairHint: ir.repairHint || `Move the ${roleTag} constituent "${roleTokens[0].surface}" to clause-final position.`
          });
        }
      }
    }

    return {
      passed: violations.length === 0,
      activeCounts: {
        grammar: gramRules.length,
        phonotactics: phonRules.length,
        infoStructure: infoRules.length,
        total: gramRules.length + phonRules.length + infoRules.length
      },
      violations
    };
  }

  // ==================== AI SYSTEM PROMPT GUARDRAIL SERIALIZER ====================

  function summarizeGuardrailsForPrompt(parser, opts = {}) {
    if (!parser) return '';
    const lines = [];
    if (opts.enforceGrammar !== false) {
      const gram = (parser.hpsgAvmConstraints || []).filter((c) => c.enabled !== false);
      if (gram.length) {
        lines.push(
          `Grammatical HPSG Guardrails (${gram.length}): ` +
            gram
              .slice(0, 12)
              .map((c) => `[${c.operator}] ${c.name}${c.requiredFeatures?.length ? ` (req:${c.requiredFeatures.join('.')})` : ''}`)
              .join('; ')
        );
      }
    }
    if (opts.enforcePhonotactics !== false) {
      const phon = (parser.phonotacticsConstraints || []).filter((c) => c.enabled !== false);
      if (phon.length) {
        lines.push(
          `Phonotactic HPSG Guardrails (${phon.length}): ` +
            phon
              .slice(0, 10)
              .map((c) => `[${c.operator}] ${c.name}${c.syllableTemplate ? ` (syll:${c.syllableTemplate})` : ''}${c.pattern ? ` (/${c.pattern}/)` : ''}`)
              .join('; ')
        );
      }
    }
    if (opts.enforceInfoStructure !== false) {
      const info = (parser.infoStructConstraints || []).filter((c) => c.enabled !== false);
      if (info.length) {
        lines.push(
          `Information-Structure HPSG Guardrails (${info.length}): ` +
            info
              .slice(0, 10)
              .map((c) => `[${c.operator}] ${c.name} (${c.role}${c.position ? `@${c.position}` : ''})`)
              .join('; ')
        );
      }
    }
    return lines.join('\n');
  }

  return {
    ensureCompilerBuckets,
    flattenAvm,
    syllableTemplateToRegex,
    compileDocumentToConstraints,
    applyCompiledToParser,
    validateParseAgainstGuardrails,
    summarizeGuardrailsForPrompt
  };
})();