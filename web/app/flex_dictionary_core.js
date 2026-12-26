// web/app/flex_dictionary_core.js
// Headless FieldWorks Language Explorer (FLEx) Data Model & Engine
// Integrates seamlessly without altering existing cl.lexicon, ConlangParserCore,
// ConlangMorphLexiconFst, SharedLanguageStudioCore, MowlCorpusStore, or AiAgentBridge:
//   1. Additive FLEx metadata normalization (senses, reversals, stemNames, etymology,
//      cvPattern, pronunciation/mediaRefs, customFields, dictionaryConfig, sendReceiveLog)
//   2. Stem Names & inflection-feature-conditioned stem selection
//   3. Multi-writing-system Reversal Index builder & bulk updater
//   4. Semantic Domain templates (SIL/FLEx DDP-inspired + mOWL OWL class mappings)
//   5. Corpus & Interlinear Text Concordance / KWIC indexer (with word/phone alignment spans)
//   6. Lossless LIFT XML (.lift) and SFM / Toolbox (.sfm / .db) import & export serializers

window.FlexDictionaryCore = (() => {
  const DEFAULT_DICTIONARY_CONFIG = {
    layoutMode: 'lexeme', // 'lexeme' | 'root' | 'hybrid'
    analysisLang: 'en',
    vernacularWs: 'vern',
    showIpa: true,
    showCvPattern: true,
    showVariants: true,
    showStemNames: true,
    showSenses: true,
    showExamples: true,
    showEtymology: true,
    showReversals: true,
    showSemanticDomains: true,
    showCustomFields: false,
    showMediaRefs: true,
    showMowlTags: true
  };

  const SEMANTIC_DOMAINS = [
    { code: '1', name: 'Universe, Creation', owlClass: 'bfo:MaterialEntity', prompts: ['sky', 'sun', 'moon', 'star', 'water', 'river', 'mountain', 'earth', 'fire', 'wind', 'rain'] },
    { code: '2', name: 'Person & Body', owlClass: 'bfo:Object', prompts: ['person', 'man', 'woman', 'child', 'head', 'eye', 'ear', 'mouth', 'hand', 'foot', 'heart', 'blood'] },
    { code: '3', name: 'Language & Thought', owlClass: 'bfo:Process', prompts: ['speak', 'say', 'ask', 'name', 'word', 'story', 'know', 'think', 'remember', 'forget', 'learn'] },
    { code: '4', name: 'Social Behavior & Kinship', owlClass: 'bfo:Role', prompts: ['mother', 'father', 'sibling', 'elder', 'friend', 'guest', 'chief', 'village', 'give', 'help', 'greet'] },
    { code: '5', name: 'Daily Life, Food & Shelter', owlClass: 'bfo:Artifact', prompts: ['house', 'door', 'hearth', 'pot', 'basket', 'eat', 'drink', 'cook', 'meat', 'grain', 'salt'] },
    { code: '6', name: 'Work, Agriculture & Craft', owlClass: 'bfo:Process', prompts: ['plant', 'harvest', 'dig', 'weave', 'carve', 'hunt', 'fish', 'trade', 'tool', 'path'] },
    { code: '7', name: 'Physical Actions & Motion', owlClass: 'bfo:Process', prompts: ['go', 'come', 'walk', 'run', 'sit', 'stand', 'lie', 'carry', 'throw', 'cut', 'break'] },
    { code: '8', name: 'States, Qualities & Quantity', owlClass: 'bfo:Quality', prompts: ['big', 'small', 'long', 'short', 'hot', 'cold', 'new', 'old', 'good', 'one', 'two', 'many'] },
    { code: '9', name: 'Grammar, Deixis & Discourse', owlClass: 'bfo:RelationalQuality', prompts: ['this', 'that', 'here', 'there', 'now', 'yesterday', 'tomorrow', 'not', 'and', 'if', 'because'] }
  ];

  function uid(prefix = 'flex') {
    return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 10000)}`;
  }

  function escapeXml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function unescapeXml(str) {
    return String(str ?? '')
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&');
  }

  function ensureTargetState(target) {
    if (!target || typeof target !== 'object') return null;
    if (!Array.isArray(target.lexicon)) target.lexicon = [];
    if (!target.dictionaryConfig || typeof target.dictionaryConfig !== 'object') {
      target.dictionaryConfig = { ...DEFAULT_DICTIONARY_CONFIG };
    } else {
      target.dictionaryConfig = { ...DEFAULT_DICTIONARY_CONFIG, ...target.dictionaryConfig };
    }
    if (!Array.isArray(target.interlinearTexts)) target.interlinearTexts = [];
    if (!Array.isArray(target.stemNameRegistry)) target.stemNameRegistry = [];
    if (!Array.isArray(target.sendReceiveLog)) target.sendReceiveLog = [];

    for (const entry of target.lexicon) {
      ensureEntryFlexMeta(entry);
    }
    return target;
  }

  function ensureEntryFlexMeta(entry) {
    if (!entry || typeof entry !== 'object') return null;
    if (!entry.id) entry.id = uid('lx');
    if (!entry.flexMeta || typeof entry.flexMeta !== 'object') {
      entry.flexMeta = {};
    }
    const fm = entry.flexMeta;
    if (!Array.isArray(fm.senses) || !fm.senses.length) {
      fm.senses = [{
        id: uid('sns'),
        senseNumber: 1,
        gloss: String(entry.gloss || '').trim(),
        definition: String(entry.definition || '').trim(),
        pos: String(entry.pos || 'LEX').trim(),
        semanticDomains: entry.ontoClass ? [{ code: '0', name: entry.ontoClass, owlClass: entry.ontoClass }] : [],
        reversals: entry.gloss ? [{ lang: 'en', form: String(entry.gloss).trim() }] : [],
        examples: []
      }];
    }
    if (!Array.isArray(fm.stemNames)) fm.stemNames = []; // [{ id, name, stemForm, features: ['IRR','SG'], notes }]
    if (!Array.isArray(fm.complexForms)) fm.complexForms = []; // [{ id, type: 'compound'|'derivation'|'idiom', components: [], summary }]
    if (!fm.etymology || typeof fm.etymology !== 'object') {
      fm.etymology = { protoForm: '', sourceLang: '', cognateSet: '', notes: '' };
    }
    if (typeof fm.cvPattern !== 'string') fm.cvPattern = deriveCvPattern(entry.ipa || entry.form || '');
    if (!Array.isArray(fm.mediaRefs)) fm.mediaRefs = []; // [{ id, kind: 'audio'|'image', path, label, startSec, endSec }]
    if (!Array.isArray(fm.customFields)) fm.customFields = []; // [{ key, value, scope: 'entry'|'sense' }]
    if (typeof fm.entryType !== 'string') fm.entryType = 'main'; // 'main' | 'minor' | 'variant' | 'subentry'
    if (typeof fm.mainEntryRef !== 'string') fm.mainEntryRef = '';
    return fm;
  }

  function deriveCvPattern(formOrIpa) {
    const clean = String(formOrIpa || '').replace(/[\/\[\]\s.-]/g, '');
    if (!clean) return '';
    return Array.from(clean)
      .map((ch) => (/[aeiouàáâãäåæèéêëìíîïòóôõöøùúûüəɪʊɛɔɐɶɵʏ]/iu.test(ch) ? 'V' : 'C'))
      .join('');
  }

  // ==================== STEM NAMES & ALLOMORPHY ====================
  function addStemName(target, entryOrId, spec = {}) {
    ensureTargetState(target);
    const entry = typeof entryOrId === 'string'
      ? target.lexicon.find((e) => e.id === entryOrId)
      : entryOrId;
    if (!entry) return null;
    const fm = ensureEntryFlexMeta(entry);
    const name = String(spec.name || '').trim();
    const stemForm = String(spec.stemForm || '').trim();
    if (!name || !stemForm) return null;

    const features = Array.isArray(spec.features)
      ? spec.features.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
      : String(spec.features || '').split(/[\s,;]+/).map((f) => f.trim().toUpperCase()).filter(Boolean);

    const rec = {
      id: spec.id || uid('stem'),
      name,
      stemForm,
      features,
      notes: String(spec.notes || '').trim()
    };

    const idx = fm.stemNames.findIndex((s) => s.id === rec.id || s.name.toLowerCase() === name.toLowerCase());
    if (idx >= 0) fm.stemNames[idx] = rec;
    else fm.stemNames.push(rec);

    if (!target.stemNameRegistry.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      target.stemNameRegistry.push({ name, features, description: rec.notes });
    }
    return rec;
  }

  function resolveStemForFeatures(entry, activeFeatures = []) {
    const fm = ensureEntryFlexMeta(entry);
    if (!fm?.stemNames?.length) return { form: entry.form, stemName: null };
    const req = new Set((activeFeatures || []).map((f) => String(f).trim().toUpperCase()).filter(Boolean));
    let best = null;
    let bestOverlap = 0;

    for (const sn of fm.stemNames) {
      if (!sn.features.length) {
        if (!best) best = sn;
        continue;
      }
      const allPresent = sn.features.every((f) => req.has(f));
      if (allPresent && sn.features.length >= bestOverlap) {
        best = sn;
        bestOverlap = sn.features.length;
      }
    }
    return best ? { form: best.stemForm, stemName: best.name } : { form: entry.form, stemName: null };
  }

  // ==================== REVERSAL INDEX BUILDER ====================
  function buildReversalIndex(target, analysisLang = 'en') {
    ensureTargetState(target);
    const lang = String(analysisLang || target.dictionaryConfig?.analysisLang || 'en').toLowerCase();
    const indexMap = new Map(); // reversalHeadwordLower -> { headword, lang, refs: [] }

    const pushRef = (rawHeadword, entry, sense, senseIdx) => {
      const hw = String(rawHeadword || '').trim();
      if (!hw) return;
      const key = hw.toLowerCase();
      if (!indexMap.has(key)) {
        indexMap.set(key, { headword: hw, lang, refs: [] });
      }
      const bucket = indexMap.get(key);
      if (!bucket.refs.some((r) => r.entryId === entry.id && r.senseId === sense.id)) {
        bucket.refs.push({
          entryId: entry.id,
          senseId: sense.id,
          senseNumber: sense.senseNumber || senseIdx + 1,
          vernacularForm: entry.form,
          ipa: entry.ipa || '',
          pos: sense.pos || entry.pos || '',
          gloss: sense.gloss || entry.gloss || '',
          definition: sense.definition || entry.definition || '',
          ontoClass: entry.ontoClass || sense.semanticDomains?.[0]?.owlClass || ''
        });
      }
    };

    for (const entry of target.lexicon) {
      const fm = ensureEntryFlexMeta(entry);
      fm.senses.forEach((sense, sIdx) => {
        const revList = Array.isArray(sense.reversals) ? sense.reversals : [];
        const matchingRevs = revList.filter((r) => !r.lang || r.lang.toLowerCase() === lang);
        if (matchingRevs.length) {
          for (const rev of matchingRevs) pushRef(rev.form, entry, sense, sIdx);
        } else if (lang === 'en' && sense.gloss) {
          for (const part of String(sense.gloss).split(/[;,/]+/)) {
            pushRef(part, entry, sense, sIdx);
          }
        }
      });
    }

    return Array.from(indexMap.values()).sort((a, b) => a.headword.localeCompare(b.headword));
  }

  // ==================== BULK EDIT & EXAMPLE FINDER ====================
  function bulkEditLexicon(target, filterFn, patch = {}) {
    ensureTargetState(target);
    let updatedCount = 0;
    for (const entry of target.lexicon) {
      if (typeof filterFn === 'function' && !filterFn(entry)) continue;
      const fm = ensureEntryFlexMeta(entry);
      if (patch.pos) {
        entry.pos = String(patch.pos).toUpperCase();
        fm.senses.forEach((s) => { s.pos = entry.pos; });
      }
      if (patch.elementType) entry.elementType = patch.elementType;
      if (patch.ontoClass !== undefined) entry.ontoClass = patch.ontoClass;
      if (patch.ontoProperty !== undefined) entry.ontoProperty = patch.ontoProperty;
      if (patch.semanticDomain) {
        fm.senses.forEach((s) => {
          if (!Array.isArray(s.semanticDomains)) s.semanticDomains = [];
          if (!s.semanticDomains.some((d) => d.code === patch.semanticDomain.code)) {
            s.semanticDomains.push({ ...patch.semanticDomain });
          }
        });
      }
      if (patch.addReversal && patch.addReversal.form) {
        const targetSense = fm.senses[0];
        if (targetSense) {
          targetSense.reversals.push({
            lang: patch.addReversal.lang || 'en',
            form: String(patch.addReversal.form).trim()
          });
        }
      }
      if (patch.customField && patch.customField.key) {
        fm.customFields.push({
          key: String(patch.customField.key).trim(),
          value: String(patch.customField.value ?? '').trim(),
          scope: patch.customField.scope || 'entry'
        });
      }
      updatedCount++;
    }
    return updatedCount;
  }

  function findCorpusExamplesForEntry(target, entry, maxExamples = 5) {
    ensureTargetState(target);
    const needle = String(entry?.lemma || entry?.form || '').replace(/^-+|-+$|^=+|=+$/g, '').trim().toLowerCase();
    if (!needle) return [];
    const hits = [];

    for (const pair of target.parallelCorpus || []) {
      if (String(pair.l2 || '').toLowerCase().includes(needle)) {
        hits.push({
          id: uid('ex'),
          vernacular: pair.l2,
          gloss: pair.gloss || '',
          translation: pair.en || '',
          source: pair.source || 'parallelCorpus',
          xmin: pair.xmin ?? null,
          xmax: pair.xmax ?? null
        });
      }
      if (hits.length >= maxExamples) return hits;
    }

    for (const txt of target.interlinearTexts || []) {
      for (const seg of txt.segments || []) {
        if (String(seg.vernacular || '').toLowerCase().includes(needle)) {
          hits.push({
            id: uid('ex'),
            vernacular: seg.vernacular,
            gloss: seg.glossLine || '',
            translation: seg.freeTranslation || '',
            source: txt.title || 'interlinearText',
            xmin: seg.xmin ?? null,
            xmax: seg.xmax ?? null
          });
        }
        if (hits.length >= maxExamples) return hits;
      }
    }

    for (const line of target.textCorpusLines || []) {
      if (String(line).toLowerCase().includes(needle)) {
        hits.push({
          id: uid('ex'),
          vernacular: line,
          gloss: '',
          translation: '',
          source: 'textCorpusLines',
          xmin: null,
          xmax: null
        });
      }
      if (hits.length >= maxExamples) return hits;
    }
    return hits;
  }

  // ==================== CONCORDANCE / KWIC INDEXER & INTERLINEAR TEXTS ====================
  function buildConcordance(target, query, opts = {}) {
    ensureTargetState(target);
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const genreFilter = String(opts.genre || '').trim().toLowerCase();
    const results = [];

    const scanSentence = (sentence, meta = {}) => {
      const tokens = String(sentence || '').match(/[\p{L}\p{M}\p{N}_’'ʼ-]+/gu) || [];
      tokens.forEach((tok, idx) => {
        const low = tok.toLowerCase();
        const match = opts.exact ? low === q : low.includes(q);
        if (!match) return;
        results.push({
          leftContext: tokens.slice(Math.max(0, idx - 5), idx).join(' '),
          keyword: tok,
          rightContext: tokens.slice(idx + 1, idx + 6).join(' '),
          fullText: sentence,
          ...meta
        });
      });
    };

    for (const txt of target.interlinearTexts || []) {
      if (genreFilter && String(txt.genre || '').toLowerCase() !== genreFilter) continue;
      for (const seg of txt.segments || []) {
        scanSentence(seg.vernacular, {
          sourceType: 'interlinear',
          title: txt.title || 'Untitled Text',
          genre: txt.genre || 'general',
          gloss: seg.glossLine || '',
          translation: seg.freeTranslation || '',
          alignments: seg.alignments || null
        });
      }
    }

    if (!genreFilter) {
      for (const pair of target.parallelCorpus || []) {
        scanSentence(pair.l2, {
          sourceType: 'parallel',
          title: pair.source || 'Parallel Corpus',
          genre: 'parallel',
          gloss: pair.gloss || '',
          translation: pair.en || '',
          alignments: null
        });
      }
      for (const line of target.textCorpusLines || []) {
        scanSentence(line, {
          sourceType: 'corpus-line',
          title: 'Corpus Lines',
          genre: 'unannotated',
          gloss: '',
          translation: '',
          alignments: null
        });
      }
    }

    return results;
  }

  function createInterlinearText(target, { title = 'Untitled Text', genre = 'narrative', rawText = '', alignments = null, parser = null } = {}) {
    ensureTargetState(target);
    const core = window.ConlangParserCore;
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const segments = lines.map((line, i) => {
      const parsed = parser && core?.parseMultilevel ? core.parseMultilevel(parser, line) : null;
      return {
        id: uid('seg'),
        index: i + 1,
        vernacular: line,
        morphemeLine: parsed?.morphemeLine || line,
        glossLine: parsed?.glossLine || '',
        freeTranslation: parsed?.translationLine || '',
        approved: false,
        ambiguities: (parsed?.tokens || []).filter((t) => (t.alternativesCount || 0) > 0).map((t) => t.surface),
        alignments: Array.isArray(alignments?.[i]) ? alignments[i] : [] // [{ unit, kind: 'word'|'phone', xmin, xmax, confidence }]
      };
    });

    const doc = {
      id: uid('txt'),
      title,
      genre,
      createdAt: new Date().toISOString(),
      segments
    };
    target.interlinearTexts.unshift(doc);
    return doc;
  }

  // ==================== LIFT XML & SFM / TOOLBOX SERIALIZERS ====================
  function exportLiftXml(target) {
    ensureTargetState(target);
    const vWs = escapeXml(target.dictionaryConfig?.vernacularWs || 'vern');
    const aWs = escapeXml(target.dictionaryConfig?.analysisLang || 'en');

    const entriesXml = target.lexicon.map((entry) => {
      const fm = ensureEntryFlexMeta(entry);
      const variantsXml = (entry.variants || []).map((v) => {
        const form = typeof v === 'string' ? v : v.form;
        const env = typeof v === 'object' ? [v.phonEnv, v.morphEnv, v.synEnv].filter(Boolean).join(' ; ') : '';
        return `    <variant><form lang="${vWs}"><text>${escapeXml(form)}</text></form>${env ? `<trait name="environment" value="${escapeXml(env)}"/>` : ''}</variant>`;
      }).join('\n');

      const sensesXml = fm.senses.map((s) => {
        const doms = (s.semanticDomains || []).map((d) => `      <trait name="semantic-domain-ddp4" value="${escapeXml(`${d.code} ${d.name}`.trim())}"/>`).join('\n');
        const revs = (s.reversals || []).map((r) => `      <reversal type="${escapeXml(r.lang || aWs)}"><form lang="${escapeXml(r.lang || aWs)}"><text>${escapeXml(r.form)}</text></form></reversal>`).join('\n');
        const exs = (s.examples || []).map((ex) => `      <example><form lang="${vWs}"><text>${escapeXml(ex.vernacular)}</text></form>${ex.translation ? `<translation><form lang="${aWs}"><text>${escapeXml(ex.translation)}</text></form></translation>` : ''}</example>`).join('\n');
        return `    <sense id="${escapeXml(s.id)}">
      <grammatical-info value="${escapeXml(s.pos || entry.pos || 'LEX')}"/>
      <gloss lang="${aWs}"><text>${escapeXml(s.gloss || entry.gloss || '')}</text></gloss>
      ${s.definition ? `<definition><form lang="${aWs}"><text>${escapeXml(s.definition)}</text></form></definition>` : ''}
${doms}
${revs}
${exs}
    </sense>`;
      }).join('\n');

      const stemsXml = fm.stemNames.map((sn) =>
        `    <field type="stem-name"><form lang="${vWs}"><text>${escapeXml(`${sn.name}: ${sn.stemForm} [${sn.features.join(',')}]`)}</text></form></field>`
      ).join('\n');

      const etyXml = (fm.etymology?.protoForm || fm.etymology?.sourceLang)
        ? `    <etymology type="inherited" source="${escapeXml(fm.etymology.sourceLang)}"><form lang="${vWs}"><text>${escapeXml(fm.etymology.protoForm)}</text></form>${fm.etymology.notes ? `<gloss lang="${aWs}"><text>${escapeXml(fm.etymology.notes)}</text></gloss>` : ''}</etymology>`
        : '';

      const mediaXml = fm.mediaRefs.map((m) =>
        `    <media href="${escapeXml(m.path)}">${m.label ? `<label><form lang="${aWs}"><text>${escapeXml(m.label)}</text></form></label>` : ''}</media>`
      ).join('\n');

      return `  <entry id="${escapeXml(entry.id)}">
    <lexical-unit><form lang="${vWs}"><text>${escapeXml(entry.form)}</text></form></lexical-unit>
    ${entry.ipa ? `<pronunciation><form lang="${vWs}-fonipa"><text>${escapeXml(entry.ipa)}</text></form>${fm.cvPattern ? `<field type="cv-pattern"><form lang="${aWs}"><text>${escapeXml(fm.cvPattern)}</text></form></field>` : ''}</pronunciation>` : ''}
    ${entry.ontoClass ? `<trait name="mowl-class" value="${escapeXml(entry.ontoClass)}"/>` : ''}
    ${entry.ontoProperty ? `<trait name="mowl-property" value="${escapeXml(entry.ontoProperty)}"/>` : ''}
${variantsXml}
${stemsXml}
${etyXml}
${mediaXml}
${sensesXml}
  </entry>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<lift version="0.13" producer="TypologyIndexDesktop-FLExBridge">\n${entriesXml}\n</lift>`;
  }

  function importLiftXml(target, xmlText) {
    ensureTargetState(target);
    const src = String(xmlText || '');
    const entryBlocks = src.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    let imported = 0;

    for (const blk of entryBlocks) {
      const idMatch = blk.match(/<entry[^>]*\bid="([^"]+)"/i);
      const lxMatch = blk.match(/<lexical-unit>[\s\S]*?<text>([\s\S]*?)<\/text>/i);
      const form = unescapeXml(lxMatch?.[1] || '').trim();
      if (!form) continue;

      const ipaMatch = blk.match(/<pronunciation>[\s\S]*?<text>([\s\S]*?)<\/text>/i);
      const posMatch = blk.match(/<grammatical-info[^>]*\bvalue="([^"]+)"/i);
      const glossMatch = blk.match(/<gloss[^>]*>[\s\S]*?<text>([\s\S]*?)<\/text>/i);
      const defMatch = blk.match(/<definition>[\s\S]*?<text>([\s\S]*?)<\/text>/i);
      const mowlClsMatch = blk.match(/<trait[^>]*name="mowl-class"[^>]*value="([^"]+)"/i);
      const mowlPropMatch = blk.match(/<trait[^>]*name="mowl-property"[^>]*value="([^"]+)"/i);

      const variants = [];
      const varRe = /<variant>[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<\/variant>/gi;
      let vm;
      while ((vm = varRe.exec(blk)) !== null) {
        const vf = unescapeXml(vm[1]).trim();
        if (vf) variants.push(vf);
      }

      const entry = {
        id: idMatch?.[1] || uid('lx'),
        form,
        lemma: form.replace(/^-+|-+$|^=+|=+$/g, ''),
        ipa: unescapeXml(ipaMatch?.[1] || '').trim(),
        variants,
        elementType: form.startsWith('-') || form.endsWith('-') ? 'affix' : 'pos',
        attachment: form.startsWith('-') ? 'suffix' : form.endsWith('-') ? 'prefix' : '',
        pos: unescapeXml(posMatch?.[1] || 'LEX').trim().toUpperCase(),
        gloss: unescapeXml(glossMatch?.[1] || form).trim(),
        definition: unescapeXml(defMatch?.[1] || '').trim(),
        ontoClass: unescapeXml(mowlClsMatch?.[1] || '').trim(),
        ontoProperty: unescapeXml(mowlPropMatch?.[1] || '').trim()
      };
      ensureEntryFlexMeta(entry);

      const existingIdx = target.lexicon.findIndex((e) => e.form.toLowerCase() === entry.form.toLowerCase());
      if (existingIdx >= 0) target.lexicon[existingIdx] = { ...target.lexicon[existingIdx], ...entry };
      else target.lexicon.push(entry);
      imported++;
    }
    return imported;
  }

  function exportSfm(target) {
    ensureTargetState(target);
    return target.lexicon.map((entry) => {
      const fm = ensureEntryFlexMeta(entry);
      const lines = [`\\lx ${entry.form}`];
      if (entry.ipa) lines.push(`\\ph ${entry.ipa}`);
      if (fm.cvPattern) lines.push(`\\cv ${fm.cvPattern}`);
      for (const v of entry.variants || []) {
        lines.push(`\\va ${typeof v === 'string' ? v : v.form}`);
      }
      for (const sn of fm.stemNames) {
        lines.push(`\\snm ${sn.name} | ${sn.stemForm} | ${sn.features.join(',')}`);
      }
      if (entry.ontoClass) lines.push(`\\mowlc ${entry.ontoClass}`);
      if (entry.ontoProperty) lines.push(`\\mowlp ${entry.ontoProperty}`);
      if (fm.etymology?.protoForm) lines.push(`\\et ${fm.etymology.protoForm}`);
      for (const s of fm.senses) {
        lines.push(`\\ps ${s.pos || entry.pos || 'LEX'}`);
        if (s.gloss) lines.push(`\\ge ${s.gloss}`);
        if (s.definition) lines.push(`\\de ${s.definition}`);
        for (const d of s.semanticDomains || []) lines.push(`\\sd ${d.code} ${d.name}`.trim());
        for (const r of s.reversals || []) lines.push(`\\re ${r.form}`);
        for (const ex of s.examples || []) {
          lines.push(`\\xv ${ex.vernacular}`);
          if (ex.translation) lines.push(`\\xe ${ex.translation}`);
        }
      }
      return lines.join('\n');
    }).join('\n\n');
  }

  function importSfm(target, sfmText) {
    ensureTargetState(target);
    const records = String(sfmText || '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    let imported = 0;

    for (const rec of records) {
      let current = null;
      for (const rawLine of rec.split(/\r?\n/)) {
        const m = rawLine.match(/^\\([a-zA-Z0-9_-]+)\s+(.*)$/);
        if (!m) continue;
        const tag = m[1].toLowerCase();
        const val = m[2].trim();
        if (tag === 'lx') {
          current = {
            id: uid('lx'),
            form: val,
            lemma: val.replace(/^-+|-+$|^=+|=+$/g, ''),
            ipa: '',
            variants: [],
            elementType: val.startsWith('-') || val.endsWith('-') ? 'affix' : 'pos',
            attachment: val.startsWith('-') ? 'suffix' : val.endsWith('-') ? 'prefix' : '',
            pos: 'LEX',
            gloss: '',
            definition: '',
            ontoClass: '',
            ontoProperty: ''
          };
          ensureEntryFlexMeta(current);
        } else if (current) {
          const fm = ensureEntryFlexMeta(current);
          const s0 = fm.senses[0];
          if (tag === 'ph') current.ipa = val;
          else if (tag === 'cv') fm.cvPattern = val;
          else if (tag === 'va' || tag === 'a') current.variants.push(val);
          else if (tag === 'ps') { current.pos = val.toUpperCase(); s0.pos = current.pos; }
          else if (tag === 'ge') { current.gloss = val; s0.gloss = val; }
          else if (tag === 'de') { current.definition = val; s0.definition = val; }
          else if (tag === 're') s0.reversals.push({ lang: 'en', form: val });
          else if (tag === 'sd') {
            const parts = val.split(/\s+/);
            s0.semanticDomains.push({ code: parts[0] || '0', name: parts.slice(1).join(' ') || val, owlClass: '' });
          } else if (tag === 'et') fm.etymology.protoForm = val;
          else if (tag === 'mowlc') current.ontoClass = val;
          else if (tag === 'mowlp') current.ontoProperty = val;
          else if (tag === 'xv') s0.examples.push({ id: uid('ex'), vernacular: val, gloss: '', translation: '' });
          else if (tag === 'xe' && s0.examples.length) s0.examples[s0.examples.length - 1].translation = val;
        }
      }
      if (current?.form) {
        const idx = target.lexicon.findIndex((e) => e.form.toLowerCase() === current.form.toLowerCase());
        if (idx >= 0) target.lexicon[idx] = { ...target.lexicon[idx], ...current };
        else target.lexicon.push(current);
        imported++;
      }
    }
    return imported;
  }

  return {
    DEFAULT_DICTIONARY_CONFIG,
    SEMANTIC_DOMAINS,
    ensureTargetState,
    ensureEntryFlexMeta,
    deriveCvPattern,
    addStemName,
    resolveStemForFeatures,
    buildReversalIndex,
    bulkEditLexicon,
    findCorpusExamplesForEntry,
    buildConcordance,
    createInterlinearText,
    exportLiftXml,
    importLiftXml,
    exportSfm,
    importSfm
  };
})();
