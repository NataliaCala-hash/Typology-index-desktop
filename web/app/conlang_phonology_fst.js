// web/app/conlang_phonology_fst.js
// File 2 of 5: Phonology, Allophone, Prosody & Boundary FST Layer
// Applies parser.syntaxConfig.phonotacticsRules + TWOL/SpellRelax rules, matches
// phonemes/allophones, assigns tone/stress/prosody markers, and detects boundaries.

window.ConlangPhonologyFst = (() => {
  const VOWEL_RE = /[aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]/iu;
  const CLAUSE_BOUNDARY_RE = /[.!?…;]+$/;
  const PHRASE_BOUNDARY_RE = /[,:]+$/;

  function ensurePhonologyState(parser) {
    if (!parser) return;
    if (!Array.isArray(parser.phonemes)) parser.phonemes = [];
    if (!Array.isArray(parser.prosodyRules)) parser.prosodyRules = [];
    if (!Array.isArray(parser.twolRules)) parser.twolRules = [];
    if (!Array.isArray(parser.spellrelaxRules)) parser.spellrelaxRules = [];
  }

  function addPhoneme(parser, spec = {}) {
    ensurePhonologyState(parser);
    const ipa = String(spec.ipa || spec.form || '').trim();
    if (!ipa) return null;
    const allophones = Array.isArray(spec.allophones)
      ? spec.allophones.map((a) =>
          typeof a === 'string'
            ? { form: a.trim(), env: '', weight: 0.85 }
            : { form: String(a.form || '').trim(), env: String(a.env || '').trim(), weight: Number.isFinite(a.weight) ? a.weight : 0.85 }
        ).filter((a) => a.form)
      : [];
    const rec = {
      id: spec.id || `ph-${ipa}-${parser.phonemes.length + 1}`,
      ipa,
      kind: spec.kind || (VOWEL_RE.test(ipa) ? 'vowel' : 'consonant'),
      features: Array.isArray(spec.features) ? spec.features : String(spec.features || '').split(/[\s,]+/).filter(Boolean),
      allophones
    };
    const idx = parser.phonemes.findIndex((p) => p.id === rec.id || p.ipa === rec.ipa);
    if (idx >= 0) parser.phonemes[idx] = { ...parser.phonemes[idx], ...rec };
    else parser.phonemes.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addProsodyRule(parser, rule = {}) {
    ensurePhonologyState(parser);
    const rec = {
      id: rule.id || `pros-${parser.prosodyRules.length + 1}`,
      scope: rule.scope || 'word',
      pattern: String(rule.pattern || ''),
      tone: String(rule.tone || ''),
      stress: String(rule.stress || ''),
      prosody: String(rule.prosody || ''),
      weight: Number.isFinite(rule.weight) ? rule.weight : 1
    };
    parser.prosodyRules.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addTwolRule(parser, rule = {}) {
    ensurePhonologyState(parser);
    if (!rule.match && rule.replace === undefined) return null;
    const rec = {
      id: rule.id || `twol-${parser.twolRules.length + 1}`,
      name: rule.name || `TWOL ${parser.twolRules.length + 1}`,
      match: String(rule.match || ''),
      replace: String(rule.replace ?? ''),
      leftContext: rule.leftContext || null,
      rightContext: rule.rightContext || null
    };
    parser.twolRules.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function addSpellrelaxRule(parser, rule = {}) {
    ensurePhonologyState(parser);
    if (!rule.from) return null;
    const exists = parser.spellrelaxRules.some((r) => !r.regex && !rule.regex && r.from.toLowerCase() === String(rule.from).toLowerCase());
    if (exists) return null;
    const rec = {
      id: rule.id || `sr-${parser.spellrelaxRules.length + 1}`,
      from: String(rule.from),
      to: String(rule.to ?? ''),
      regex: Boolean(rule.regex),
      flags: rule.flags || 'gu',
      note: rule.note || ''
    };
    parser.spellrelaxRules.push(rec);
    parser.updatedAt = new Date().toISOString();
    return rec;
  }

  function normalizeSurface(parser, token) {
    ensurePhonologyState(parser);
    const core = window.ConlangParserCore;
    let out = String(token || '').trim();
    const appliedRules = [];

    for (const r of parser.spellrelaxRules) {
      if (!r.from) continue;
      const next = r.regex
        ? (() => { try { return out.replace(new RegExp(r.from, r.flags || 'gu'), r.to ?? ''); } catch { return out; } })()
        : out.split(r.from).join(r.to ?? '');
      if (next !== out) { appliedRules.push(`sr:${r.id}`); out = next; }
    }

    for (const r of parser.twolRules) {
      if (!r.match) continue;
      const re = new RegExp(core?.escapeRegExp ? core.escapeRegExp(r.match) : r.match, 'gu');
      const next = out.replace(re, r.replace ?? '');
      if (next !== out) { appliedRules.push(`twol:${r.name || r.id}`); out = next; }
    }

    // Inline phonotactics rewrite hints from grammarConfig (e.g. "p>b@V_V")
    const pRules = String(parser.syntaxConfig?.phonotacticsRules || '')
      .split(/[;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const pr of pRules) {
      const m = pr.match(/^([^\s>→]+)\s*(?:→|->|>)\s*([^\s@]+)(?:@(.+))?$/);
      if (!m) continue;
      const [, from, to] = m;
      if (out.includes(from)) {
        out = out.split(from).join(to);
        appliedRules.push(`cfg:${from}->${to}`);
      }
    }

    return { normalized: out, appliedRules };
  }

  function segmentSyllables(word) {
    const clean = String(word || '').trim();
    if (!clean) return [];
    const parts = clean.match(/[^aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]*[aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]+(?:[^aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]+(?![aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]))?/giu);
    return parts && parts.length ? parts : [clean];
  }

  function extractToneMarker(token) {
    const m = String(token || '').match(/[˥˦˧˨˩̋́̄̀̏̌̂̄]+|[1-5]/u);
    return m ? m[0] : '';
  }

  function matchAllophones(parser, normalizedToken, prevToken = '', nextToken = '') {
    const env = `${prevToken}_${nextToken}`;
    const matched = [];
    for (const ph of parser.phonemes || []) {
      const hitBase = normalizedToken.includes(ph.ipa);
      const alloHits = (ph.allophones || []).filter((a) => {
        if (!normalizedToken.includes(a.form)) return false;
        if (!a.env) return true;
        try { return new RegExp(a.env, 'u').test(env) || new RegExp(a.env, 'u').test(normalizedToken); }
        catch { return env.includes(a.env); }
      });
      if (hitBase || alloHits.length) {
        matched.push({ phoneme: ph.ipa, kind: ph.kind, allophones: alloHits.map((a) => a.form) });
      }
    }
    return matched;
  }

  function analyzeTokenPhonology(parser, token, allTokens = [], idx = 0) {
    ensurePhonologyState(parser);
    const { normalized, appliedRules } = normalizeSurface(parser, token);
    const prevTok = idx > 0 ? allTokens[idx - 1] || '' : '';
    const nextTok = idx + 1 < allTokens.length ? allTokens[idx + 1] || '' : '';
    const syllables = segmentSyllables(normalized);
    const allophones = matchAllophones(parser, normalized, prevTok, nextTok);

    let tone = extractToneMarker(token) || (syllables.length > 1 ? 'contour' : 'level');
    let stress = idx === 0 ? 'initial' : syllables.length >= 2 ? 'penultimate' : 'primary';
    let prosody = CLAUSE_BOUNDARY_RE.test(nextTok) ? 'cadence-fall' : PHRASE_BOUNDARY_RE.test(nextTok) ? 'continuation-rise' : 'neutral';

    for (const rule of parser.prosodyRules) {
      if (!rule.pattern) continue;
      let hit = false;
      try { hit = new RegExp(rule.pattern, 'iu').test(normalized) || new RegExp(rule.pattern, 'iu').test(token); }
      catch { hit = normalized.includes(rule.pattern); }
      if (hit) {
        if (rule.tone) tone = rule.tone;
        if (rule.stress) stress = rule.stress;
        if (rule.prosody) prosody = rule.prosody;
      }
    }

    return {
      raw: token,
      normalized,
      ipa: allophones.length ? allophones.map((a) => a.allophones[0] || a.phoneme).join(' ') : normalized,
      syllables,
      allophones,
      tone,
      stress,
      prosody,
      appliedRules,
      clauseBoundary: CLAUSE_BOUNDARY_RE.test(nextTok),
      phraseBoundary: PHRASE_BOUNDARY_RE.test(nextTok)
    };
  }

  return { ensurePhonologyState, addPhoneme, addProsodyRule, addTwolRule, addSpellrelaxRule, normalizeSurface, segmentSyllables, matchAllophones, analyzeTokenPhonology };
})();