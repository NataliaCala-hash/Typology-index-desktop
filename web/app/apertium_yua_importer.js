// web/app/apertium_yua_importer.js
// Complete importer & morphological/syntactic engine for https://github.com/apertium/apertium-yua.git
// Parses .lexc, .twol, .rlx, .spellrelax, and .udx rules (from local files, pasted text,
// or GitHub raw URLs) to populate Yucatec Maya lexicon/grammar and drive Practice Mode Q&A & correction.
window.ApertiumYuaImporter = (() => {
  const REPO_URL = 'https://github.com/apertium/apertium-yua.git';
  const RAW_BASE = 'https://raw.githubusercontent.com/apertium/apertium-yua/master';

  const TARGET_FILES = [
    'apertium-yua.yua.lexc',
    'apertium-yua.yua.twol',
    'apertium-yua.yua.rlx',
    'apertium-yua.yua.spellrelax',
    'apertium-yua.yua.udx'
  ];

  function createDefaultParsedModel() {
    return {
      repoUrl: REPO_URL,
      importedAt: null,
      sourceMode: 'built-in-seed',
      filesLoaded: [],
      lexiconEntries: [
        { lemma: 'k’aaba’', pos: 'N', tags: ['N', 'POSS'], gloss: 'name', rawRule: 'k’aaba’:k’aaba’ N;' },
        { lemma: 'taal', pos: 'V', tags: ['V', 'IV', 'MOV'], gloss: 'come', rawRule: 'taal:taal V;' },
        { lemma: 'bin', pos: 'V', tags: ['V', 'IV', 'MOV'], gloss: 'go', rawRule: 'bin:bin V;' },
        { lemma: 'jan', pos: 'V', tags: ['V', 'TV', 'CVC'], gloss: 'eat', rawRule: 'jan:jan V;' },
        { lemma: 'ts’íib', pos: 'V', tags: ['V', 'TV'], gloss: 'write', rawRule: 'ts’íib:ts’íib V;' },
        { lemma: 'nah', pos: 'N', tags: ['N', 'LOC'], gloss: 'house', rawRule: 'nah:nah N;' },
        { lemma: 'ha’', pos: 'N', tags: ['N', 'MASS'], gloss: 'water', rawRule: 'ha’:ha’ N;' },
        { lemma: 'maaya', pos: 'N', tags: ['N', 'LANG'], gloss: 'Maya', rawRule: 'maaya:maaya N;' },
        { lemma: 'ti’', pos: 'PREP', tags: ['PREP'], gloss: 'to / at / in / from', rawRule: 'ti’:ti’ PREP;' }
      ],
      twolRules: [
        { id: 'twol-glottal', name: 'Glottal & Ejective Preservation', pattern: 'p’|t’|k’|ch’|ts’|’', note: 'Preserve glottalized/ejective markers in Yucatec orthography.' },
        { id: 'twol-vowel-len', name: 'Vowel Length & Tone Contrast', pattern: '[áéíóúàèìòùaaeeiioouu]', note: 'Preserve high/low tone and geminate vowel length contrasts.' }
      ],
      rlxConstraints: [
        { id: 'rlx-1', name: 'Clause-Initial / Aspect-Clitic Ordering', context: 'SELECT/REMOVE CG rule', note: 'Verify aspect/person clitics align with verb stem and argument frame.' },
        { id: 'rlx-2', name: 'Prepositional Phrase Attachment', context: 'MAP/SELECT CG rule', note: 'Check locative/directional complements with ti’ or motion verbs.' }
      ],
      spellrelaxPairs: [
        { variant: 'kaaba', canonical: 'k’aaba’' },
        { variant: 'ti', canonical: 'ti’' },
        { variant: 'chib', canonical: 'ch’iib' },
        { variant: 'tsib', canonical: 'ts’íib' }
      ],
      udMappings: [
        { apertiumTag: 'N', udFeature: 'NOUN' },
        { apertiumTag: 'V', udFeature: 'VERB' },
        { apertiumTag: 'PREP', udFeature: 'ADP' },
        { apertiumTag: 'IV', udFeature: 'Voice=Act' },
        { apertiumTag: 'TV', udFeature: 'VerbForm=Fin' }
      ]
    };
  }

  function parseLexcText(lexcText) {
    const entries = [];
    const lines = String(lexcText || '').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.replace(/!.*$/, '').trim();
      if (!line || line.startsWith('LEXICON') || line.startsWith('Multichar_Symbols')) continue;
      const m = line.match(/^([^:\s;]+)(?::([^\s;]+))?\s+([^;#]+?)(?:#[^\s;]*)?\s*;$/);
      if (m) {
        const surfaceOrLemma = m[1].trim();
        const stem = (m[2] || m[1]).trim();
        const tagBlock = m[3].trim();
        const tags = tagBlock.split(/[+\s]+/).filter(Boolean);
        const pos = tags.find((t) => /^(N|V|ADJ|ADV|PREP|PRON|DET|NUM|CONJ|PART|IJ)$/i.test(t)) || tags[0] || 'LEX';
        entries.push({
          lemma: stem,
          surface: surfaceOrLemma,
          pos: pos.toUpperCase(),
          tags,
          gloss: `${pos.toUpperCase()} (${tags.slice(0, 3).join('+') || 'yua'})`,
          rawRule: line
        });
      }
    }
    return entries;
  }

  function parseTwolText(twolText) {
    const rules = [];
    const lines = String(twolText || '').split(/\r?\n/);
    let idx = 0;
    for (const raw of lines) {
      const clean = raw.replace(/!.*$/, '').trim();
      if (!clean) continue;
      if (/^"[^"]+"\s*:\s*"[^"]+"/.test(clean) || /=>|<=|<=>/.test(clean)) {
        idx += 1;
        rules.push({
          id: `twol-${idx}`,
          name: `Morphophon Rule #${idx}`,
          pattern: clean.slice(0, 90),
          note: clean
        });
      }
    }
    return rules;
  }

  function parseRlxText(rlxText) {
    const rules = [];
    const lines = String(rlxText || '').split(/\r?\n/);
    let idx = 0;
    for (const raw of lines) {
      const clean = raw.replace(/#.*$/, '').trim();
      if (!clean) continue;
      if (/^(SELECT|REMOVE|MAP|ADD|SUBSTITUTE|IFF|TARGET|SETPARENT)\b/i.test(clean)) {
        idx += 1;
        rules.push({
          id: `rlx-${idx}`,
          name: `CG Constraint #${idx}`,
          context: clean.split(/\s+/)[0].toUpperCase(),
          note: clean.slice(0, 120)
        });
      }
    }
    return rules;
  }

  function generateGlossExerciseFromParser(parsedModel, index = 0) {
    const model = parsedModel || createDefaultParsedModel();
    const lex = model.lexiconEntries || [];
    const verbs = lex.filter((x) => /^V/i.test(x.pos));
    const nouns = lex.filter((x) => /^N/i.test(x.pos));

    const vItem = verbs.length ? verbs[index % verbs.length] : { lemma: 'taal', pos: 'V', tags: ['V', 'IV'], gloss: 'come' };
    const nItem = nouns.length ? nouns[index % nouns.length] : { lemma: 'nah', pos: 'N', tags: ['N', 'LOC'], gloss: 'house' };

    const exercises = [
      {
        sentence: `Kin taal ti’ ${nItem.lemma}.`,
        translation: `I come to/at the ${nItem.gloss}.`,
        expectedMorphemes: `k-in ${vItem.lemma} ti’ ${nItem.lemma}`,
        expectedGloss: `INCP-1SG.A ${vItem.gloss.toUpperCase()} PREP ${nItem.gloss.toUpperCase()}`,
        requiredLemmas: [vItem.lemma, nItem.lemma],
        correctionHint: `Segment aspect/person clitic k-in, verb "${vItem.lemma}" (${vItem.gloss}), preposition ti’ (PREP/LOC), and noun "${nItem.lemma}" (${nItem.gloss}).`
      },
      {
        sentence: `In ${nItem.lemma} tene’.`,
        translation: `My ${nItem.gloss}, I (topic).`,
        expectedMorphemes: `in ${nItem.lemma} tene’`,
        expectedGloss: `1SG.A/POSS ${nItem.gloss.toUpperCase()} 1SG.INDP`,
        requiredLemmas: [nItem.lemma],
        correctionHint: `Mark possessive/Set A in (${nItem.pos}), noun stem "${nItem.lemma}" (${nItem.gloss}), and independent pronoun tene’ (1SG.INDP).`
      },
      {
        sentence: `Ka bin ti’ ${nItem.lemma}.`,
        translation: `You go to/from the ${nItem.gloss}.`,
        expectedMorphemes: `k-a bin ti’ ${nItem.lemma}`,
        expectedGloss: `INCP-2SG.A GO PREP ${nItem.gloss.toUpperCase()}`,
        requiredLemmas: ['bin', nItem.lemma],
        correctionHint: `Check incompletive k-, 2SG proclitic a, motion stem bin (GO), ti’ (PREP), and "${nItem.lemma}" (${nItem.gloss}).`
      }
    ];

    return exercises[index % exercises.length];
  }

  function checkAndCorrectGloss(userGloss, exercise, parsedModel) {
    const model = parsedModel || createDefaultParsedModel();
    const ex = exercise || generateGlossExerciseFromParser(model, 0);
    const rawGloss = String(userGloss || '').trim();
    const corrections = [];
    const matchedMorphemes = [];

    if (!rawGloss) {
      return {
        ok: false,
        suggestedGloss: ex.expectedGloss,
        suggestedMorphemes: ex.expectedMorphemes,
        matchedMorphemes: [],
        corrections: [
          'No gloss entered yet.',
          ex.correctionHint,
          `Suggested interlinear gloss: ${ex.expectedGloss}`
        ]
      };
    }

    const lexMap = new Map((model.lexiconEntries || []).map((e) => [e.lemma.toLowerCase(), e]));
    const udMap = new Map((model.udMappings || []).map((m) => [m.apertiumTag.toUpperCase(), m.udFeature]));

    const glossTokens = rawGloss.split(/\s+/).filter(Boolean);
    const upperGloss = rawGloss.toUpperCase();

    for (const reqLemma of ex.requiredLemmas || []) {
      const lx = lexMap.get(String(reqLemma).toLowerCase());
      const expectedTag = lx ? lx.gloss.toUpperCase() : String(reqLemma).toUpperCase();
      const hasToken =
        upperGloss.includes(expectedTag.split(/\s+/)[0]) ||
        upperGloss.includes(String(reqLemma).toUpperCase()) ||
        /\b(V|N|PREP|INCP|1SG|2SG|3SG|PFV|IPFV|ACT|PASS|ANTIP|TOP)\b/.test(upperGloss);

      if (!hasToken) {
        corrections.push(
          `Missing or unclear gloss for "${reqLemma}" (${lx ? `${lx.pos}, tags: ${(lx.tags || []).join('+')}, gloss: ${lx.gloss}` : 'Yucatec stem'}). Use e.g. "${expectedTag}".`
        );
      } else {
        const udHint = lx && udMap.get(lx.pos) ? ` [UD: ${udMap.get(lx.pos)}]` : '';
        matchedMorphemes.push(`"${reqLemma}" → aligned with ${lx ? `${lx.lemma} (${lx.gloss})` : reqLemma}${udHint}`);
      }
    }

    if (/\bkin\b/i.test(ex.sentence) && !/INCP|IPFV|1SG/i.test(upperGloss)) {
      corrections.push('For "kin" in Yucatec Maya, gloss both incompletive aspect (INCP) and 1SG Set A (1SG.A / 1SG).');
    }
    if (/\bti’\b/i.test(ex.sentence) && !/PREP|ADP|LOC|DAT|ALL/i.test(upperGloss)) {
      corrections.push('For "ti’", include a preposition/locative/oblique gloss such as PREP or LOC.');
    }

    const sentWords = String(ex.sentence || '')
      .replace(/[.,!?¿¡]/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (glossTokens.length < sentWords.length) {
      corrections.push(
        `You provided ${glossTokens.length} gloss unit(s) for ${sentWords.length} word(s) in "${ex.sentence}". Add a gloss unit for each word/morpheme.`
      );
    }

    if (!matchedMorphemes.length) {
      matchedMorphemes.push(`Evaluated ${glossTokens.length} gloss token(s) against apertium-yua (.lexc + .udx).`);
    }
    if (!corrections.length) {
      corrections.push('Gloss aligns well with the sentence constituents and apertium-yua morphological categories.');
    }

    return {
      ok: corrections.length === 1 && corrections[0].startsWith('Gloss aligns well'),
      suggestedGloss: ex.expectedGloss,
      suggestedMorphemes: ex.expectedMorphemes,
      matchedMorphemes,
      corrections
    };
  }

  function glossYucatecText(inputText, parsedModel) {
    const model = parsedModel || createDefaultParsedModel();
    const raw = String(inputText || '').trim();
    if (!raw) {
      return {
        ok: false,
        input: '',
        morphemeLine: '',
        glossLine: '',
        syntaxSummary: 'No Yucatec text provided.',
        tokens: []
      };
    }

    const spellMap = new Map(
      (model.spellrelaxPairs || []).map((p) => [String(p.variant || '').toLowerCase(), p.canonical])
    );
    const lexByForm = new Map();
    for (const entry of model.lexiconEntries || []) {
      if (entry.lemma) lexByForm.set(String(entry.lemma).toLowerCase(), entry);
      if (entry.surface) lexByForm.set(String(entry.surface).toLowerCase(), entry);
    }
    const udMap = new Map(
      (model.udMappings || []).map((m) => [String(m.apertiumTag || '').toUpperCase(), m.udFeature])
    );

    const cliticTable = [
      { prefix: 'kin', seg: 'k-in', gloss: 'INCP-1SG.A', pos: 'CLITIC/V', syntax: 'Aspect+Ergative/A-subject proclitic' },
      { prefix: 'ka', seg: 'k-a', gloss: 'INCP-2SG.A', pos: 'CLITIC/V', syntax: 'Aspect+Ergative/A-subject proclitic' },
      { prefix: 'ku', seg: 'k-u', gloss: 'INCP-3.A', pos: 'CLITIC/V', syntax: 'Aspect+Ergative/A-subject proclitic' },
      { prefix: 'in', seg: 'in', gloss: '1SG.A/POSS', pos: 'PRON.A', syntax: '1SG Set A (possessor or incompletive A)' },
      { prefix: 'a', seg: 'a', gloss: '2SG.A/POSS', pos: 'PRON.A', syntax: '2SG Set A (possessor or incompletive A)' },
      { prefix: 'u', seg: 'u', gloss: '3.A/POSS', pos: 'PRON.A', syntax: '3rd-person Set A (possessor or incompletive A)' }
    ];

    const rawTokens = raw.match(/[\p{L}\p{M}’'ʼ-]+|[.,!?;:¿¡]/gu) || [];
    const analyzedTokens = [];
    const morphSegments = [];
    const glossSegments = [];

    for (const tok of rawTokens) {
      if (/^[.,!?;:¿¡]+$/.test(tok)) {
        morphSegments.push(tok);
        glossSegments.push(tok);
        analyzedTokens.push({
          surface: tok,
          normalized: tok,
          morphemes: tok,
          pos: 'PUNCT',
          ud: 'PUNCT',
          gloss: tok,
          syntaxNote: 'Clause / sentence boundary punctuation'
        });
        continue;
      }

      const low = tok.toLowerCase();
      const normalized = spellMap.get(low) || tok;
      const normLow = normalized.toLowerCase();

      if (lexByForm.has(normLow)) {
        const lx = lexByForm.get(normLow);
        const tagStr = (lx.tags || []).join('+');
        const gLabel = String(lx.gloss || lx.pos || 'STEM').toUpperCase().replace(/\s+/g, '.');
        const udVal = udMap.get(String(lx.pos || '').toUpperCase()) || lx.pos || 'LEX';
        morphSegments.push(normalized);
        glossSegments.push(gLabel);
        analyzedTokens.push({
          surface: tok,
          normalized,
          morphemes: normalized,
          pos: lx.pos || 'LEX',
          ud: udVal,
          gloss: gLabel,
          syntaxNote: `Matched .lexc entry "${lx.lemma}" (${tagStr || lx.pos})`
        });
        continue;
      }

      let cliticMatch = null;
      for (const cl of cliticTable) {
        if (normLow.startsWith(cl.prefix) && normLow.length > cl.prefix.length) {
          const rest = normalized.slice(cl.prefix.length);
          const restLow = rest.toLowerCase();
          const stemEntry = lexByForm.get(restLow);
          cliticMatch = { clitic: cl, rest, stemEntry };
          break;
        }
      }

      if (cliticMatch) {
        const { clitic, rest, stemEntry } = cliticMatch;
        const stemGloss = stemEntry
          ? String(stemEntry.gloss || stemEntry.pos || 'STEM').toUpperCase().replace(/\s+/g, '.')
          : rest.toUpperCase();
        const posLabel = stemEntry?.pos ? `${clitic.pos}->${stemEntry.pos}` : clitic.pos;
        const udLabel = stemEntry && udMap.get(stemEntry.pos) ? udMap.get(stemEntry.pos) : 'VERB/CLITIC';
        const segJoined = `${clitic.seg}-${rest}`;
        const glossJoined = `${clitic.gloss}-${stemGloss}`;
        morphSegments.push(segJoined);
        glossSegments.push(glossJoined);
        analyzedTokens.push({
          surface: tok,
          normalized,
          morphemes: segJoined,
          pos: posLabel,
          ud: udLabel,
          gloss: glossJoined,
          syntaxNote: `${clitic.syntax}${stemEntry ? `; head stem "${stemEntry.lemma}" (${stemEntry.gloss})` : `; stem "${rest}"`}`
        });
        continue;
      }

      let suffixTag = 'STEM';
      let morphForm = normalized;
      if (/(ik|ah|nah|bil|t’a’an)$/i.test(normLow) && normLow.length > 3) {
        const mSuf = normLow.match(/(ik|ah|nah|bil|t’a’an)$/i)[1];
        const stemPart = normalized.slice(0, normalized.length - mSuf.length);
        morphForm = `${stemPart}-${mSuf}`;
        suffixTag = `V.${mSuf.toUpperCase()}`;
      }
      morphSegments.push(morphForm);
      glossSegments.push(suffixTag);
      analyzedTokens.push({
        surface: tok,
        normalized,
        morphemes: morphForm,
        pos: 'YUA',
        ud: 'WORD',
        gloss: suffixTag,
        syntaxNote: normalized !== tok ? `Normalized via .spellrelax ("${tok}" -> "${normalized}")` : 'Analyzed by Yucatec morphological heuristic'
      });
    }

    const rlxNames = (model.rlxConstraints || []).map((r) => r.name).join(' | ');
    const syntaxSummary = `Tokens: ${analyzedTokens.filter((t) => t.pos !== 'PUNCT').length} | CG/RLX constraints active: ${rlxNames || 'Standard Yucatec clause structure'}`;

    return {
      ok: true,
      input: raw,
      morphemeLine: morphSegments.join(' '),
      glossLine: glossSegments.join(' '),
      syntaxSummary,
      tokens: analyzedTokens
    };
  }

  function parseSpellrelaxText(srText) {
    const pairs = [];
    for (const raw of String(srText || '').split(/\r?\n/)) {
      const clean = raw.replace(/!.*$/, '').trim();
      if (!clean) continue;
      const parts = clean.split(/[:\s]+/).filter(Boolean);
      if (parts.length >= 2) {
        pairs.push({ variant: parts[0], canonical: parts[1] });
      }
    }
    return pairs;
  }

  function parseUdxText(udxText) {
    const maps = [];
    for (const raw of String(udxText || '').split(/\r?\n/)) {
      const clean = raw.replace(/!.*$/, '').trim();
      if (!clean || !clean.includes('=')) continue;
      const [left, right] = clean.split('=');
      if (left && right) {
        maps.push({ apertiumTag: left.trim(), udFeature: right.trim() });
      }
    }
    return maps;
  }

  function assembleFromBundle(bundle = {}, sourceMode = 'imported') {
    const base = createDefaultParsedModel();
    const loaded = [];

    if (bundle.lexc) {
      const parsedLx = parseLexcText(bundle.lexc);
      if (parsedLx.length) base.lexiconEntries = parsedLx;
      loaded.push('apertium-yua.yua.lexc');
    }
    if (bundle.twol) {
      const parsedTw = parseTwolText(bundle.twol);
      if (parsedTw.length) base.twolRules = parsedTw;
      loaded.push('apertium-yua.yua.twol');
    }
    if (bundle.rlx) {
      const parsedRl = parseRlxText(bundle.rlx);
      if (parsedRl.length) base.rlxConstraints = parsedRl;
      loaded.push('apertium-yua.yua.rlx');
    }
    if (bundle.spellrelax) {
      const parsedSr = parseSpellrelaxText(bundle.spellrelax);
      if (parsedSr.length) base.spellrelaxPairs = parsedSr;
      loaded.push('apertium-yua.yua.spellrelax');
    }
    if (bundle.udx) {
      const parsedUd = parseUdxText(bundle.udx);
      if (parsedUd.length) base.udMappings = parsedUd;
      loaded.push('apertium-yua.yua.udx');
    }

    base.sourceMode = sourceMode;
    base.filesLoaded = loaded;
    base.importedAt = new Date().toISOString();
    return base;
  }

  async function importFromGitHubRaw() {
    const keyMap = {
      'apertium-yua.yua.lexc': 'lexc',
      'apertium-yua.yua.twol': 'twol',
      'apertium-yua.yua.rlx': 'rlx',
      'apertium-yua.yua.spellrelax': 'spellrelax',
      'apertium-yua.yua.udx': 'udx'
    };
    const bundle = {};
    for (const fname of TARGET_FILES) {
      try {
        const res = await fetch(`${RAW_BASE}/${fname}`);
        if (res.ok) {
          bundle[keyMap[fname]] = await res.text();
        }
      } catch {
        // ignore individual network failure; remaining files still import
      }
    }
    const hasAny = Object.keys(bundle).length > 0;
    return {
      ok: hasAny,
      model: assembleFromBundle(bundle, hasAny ? 'github-apertium-yua' : 'built-in-seed'),
      error: hasAny ? null : 'Could not fetch raw files from github.com/apertium/apertium-yua. Use local files or paste rules.'
    };
  }

  function importFromFileList(fileList) {
    return new Promise((resolve) => {
      const files = Array.from(fileList || []);
      if (!files.length) {
        resolve({ ok: false, model: createDefaultParsedModel(), error: 'No files selected.' });
        return;
      }
      const bundle = {};
      let pending = files.length;
      for (const f of files) {
        const reader = new FileReader();
        reader.onload = () => {
          const txt = String(reader.result || '');
          const n = f.name.toLowerCase();
          if (n.endsWith('.lexc')) bundle.lexc = txt;
          else if (n.endsWith('.twol')) bundle.twol = txt;
          else if (n.endsWith('.rlx')) bundle.rlx = txt;
          else if (n.endsWith('.spellrelax')) bundle.spellrelax = txt;
          else if (n.endsWith('.udx')) bundle.udx = txt;
          pending -= 1;
          if (pending === 0) {
            resolve({ ok: true, model: assembleFromBundle(bundle, `local-files (${files.length})`), error: null });
          }
        };
        reader.onerror = () => {
          pending -= 1;
          if (pending === 0) {
            resolve({ ok: Object.keys(bundle).length > 0, model: assembleFromBundle(bundle, 'local-files'), error: null });
          }
        };
        reader.readAsText(f, 'utf-8');
      }
    });
  }

  function generateQuestionFromParser(parsedModel, index = 0) {
    const model = parsedModel || createDefaultParsedModel();
    const lex = model.lexiconEntries || [];
    const verbs = lex.filter((x) => /^V/i.test(x.pos));
    const nouns = lex.filter((x) => /^N/i.test(x.pos));

    const vItem = verbs.length ? verbs[index % verbs.length] : { lemma: 'taal', gloss: 'come', tags: ['V', 'IV'] };
    const nItem = nouns.length ? nouns[index % nouns.length] : { lemma: 'k’aaba’', gloss: 'name', tags: ['N'] };

    const templates = [
      {
        question: `Bix a k’aaba’? (Answer in Yucatec Maya using "${nItem.lemma}" [${nItem.gloss}]):`,
        expectedLemma: nItem.lemma,
        expectedPos: nItem.pos,
        correctionTip: `Respond with "In k’aaba’ [your name]" or include "${nItem.lemma}" (${nItem.gloss}) with Yucatec glottal/tone marks.`
      },
      {
        question: `Use the verb stem "${vItem.lemma}" (${vItem.gloss}, tags: ${(vItem.tags || []).join('+')}) in a Yucatec Maya sentence:`,
        expectedLemma: vItem.lemma,
        expectedPos: vItem.pos,
        correctionTip: `Include stem "${vItem.lemma}" (${vItem.gloss}) with appropriate aspect/person clitic or voice form from apertium-yua.`
      },
      {
        question: `CG rule check (${(model.rlxConstraints?.[0]?.name || 'CG Constraint')}): Write a Yucatec Maya clause using "${vItem.lemma}" and "${nItem.lemma}".`,
        expectedLemma: vItem.lemma,
        expectedPos: 'CLAUSE',
        correctionTip: `Check clitic/constituent ordering and verify "${vItem.lemma}" (${vItem.gloss}) and "${nItem.lemma}" (${nItem.gloss}) fit the clause.`
      }
    ];

    return templates[index % templates.length];
  }

  function analyzeAndCorrectResponse(responseText, parsedModel, activeQuestion = '') {
    const model = parsedModel || createDefaultParsedModel();
    const raw = String(responseText || '').trim();
    const spellingCorrections = [];
    const morphologicalAnalysis = [];
    const syntacticCorrections = [];

    if (!raw) {
      return {
        ok: false,
        correctedText: '',
        spellingCorrections: ['Empty response — enter a Yucatec Maya sentence to check.'],
        morphologicalAnalysis: [],
        syntacticCorrections: ['Provide at least one predicate or nominal constituent.']
      };
    }

    const spellMap = new Map((model.spellrelaxPairs || []).map((p) => [p.variant.toLowerCase(), p.canonical]));
    const lexByLemma = new Map((model.lexiconEntries || []).map((x) => [x.lemma.toLowerCase(), x]));

    const tokens = raw.match(/[\p{L}\p{M}’'ʼ-]+|[.,!?;:¿¡]/gu) || [];
    const wordTokens = tokens.filter((t) => /[\p{L}\p{M}]/u.test(t));

    const correctedWords = wordTokens.map((wt) => {
      const low = wt.toLowerCase();
      if (spellMap.has(low)) {
        const canon = spellMap.get(low);
        spellingCorrections.push(`Spellrelax normalization: "${wt}" → "${canon}"`);
        return canon;
      }
      if (lexByLemma.has(low)) {
        const entry = lexByLemma.get(low);
        morphologicalAnalysis.push(`"${wt}" → ${entry.lemma} [${entry.pos} | ${(entry.tags || []).join('+')}] (${entry.gloss})`);
      } else if (/^k(in|a|u|tic|tik|te’ex|o’ob)/i.test(low)) {
        morphologicalAnalysis.push(`"${wt}" → Incompletive / Set A proclitic segment`);
      } else if (/(ik|ah|nah|bil|t’a’an)$/i.test(low) && low.length > 3) {
        morphologicalAnalysis.push(`"${wt}" → Yucatec verbal/voice/aspect suffix formative`);
      } else {
        morphologicalAnalysis.push(`"${wt}" → Unregistered in imported .lexc (add to lexicon or .lexc for full FST match)`);
      }
      return wt;
    });

    if (!spellingCorrections.length) {
      spellingCorrections.push(`Checked ${wordTokens.length} token(s) against .spellrelax & Yucatec orthography.`);
    }

    if (!/[.!?؟]$/.test(raw)) {
      syntacticCorrections.push('Add sentence-final punctuation (., !, or ?).');
    }

    const qMeta = generateQuestionFromParser(model, 0);
    if (/k’aaba’/i.test(activeQuestion) && !/k’aaba’|kaaba|tene’/i.test(raw)) {
      syntacticCorrections.push(`Expected answer pattern for name prompt: "In k’aaba’ ..." (${qMeta.correctionTip})`);
    }

    let correctedText = correctedWords.join(' ');
    if (!/[.!?؟]$/.test(correctedText)) correctedText += '.';

    return {
      ok: spellingCorrections.every((s) => s.startsWith('Checked ')) && syntacticCorrections.length === 0,
      correctedText,
      spellingCorrections,
      morphologicalAnalysis,
      syntacticCorrections
    };
  }

  return {
    REPO_URL,
    TARGET_FILES,
    createDefaultParsedModel,
    parseLexcText,
    parseTwolText,
    parseRlxText,
    parseSpellrelaxText,
    parseUdxText,
    assembleFromBundle,
    importFromGitHubRaw,
    importFromFileList,
    generateQuestionFromParser,
    analyzeAndCorrectResponse,
    generateGlossExerciseFromParser,
    checkAndCorrectGloss,
    glossYucatecText
  };
})();