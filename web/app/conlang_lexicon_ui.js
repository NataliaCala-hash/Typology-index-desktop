// web/app/conlang_lexicon_ui.js
// Dedicated Conlang Lexicon UI with Definitions, Inline Variant Editor (Electron-safe),
// Conditioned Allolex / Variant Environments (morphological, phonological, syntactic),
// Fusional Feature Bundle (portmanteau) tag input, Quick "Open HPSG AVM in Visual Syntax Creator"
// synchronization per lexeme, Collapsible FLEx Metadata Fields (senses, reversals, stem names,
// etymology, CV, media, custom fields), Bulk Edit trigger, Dropdown Parser Descriptors
// (Element Type, Attachment, POS vs. RRG Node/Layer/Macrorole, Grammatical Class, Gloss Specs,
// HPSG AVM) AND direct mOWL Ontological Class/Property bindings.

window.ConlangLexiconUI = (() => {
  const PARSER_OPTIONS = {
    elementTypes: [
      ['pos', 'POS (Lexeme)'],
      ['affix', 'Affix (Bound Morpheme)'],
      ['clitic', 'Clitic'],
      ['particle', 'Particle'],
      ['marker', 'Marker']
    ],
    attachments: [
      ['', 'Attachment: Free / Standalone'],
      ['prefix', 'prefix'],
      ['suffix', 'suffix'],
      ['infix', 'infix'],
      ['circumfix', 'circumfix'],
      ['proclitic', 'proclitic'],
      ['enclitic', 'enclitic'],
      ['endoclitic', 'endoclitic'],
      ['pre-head', 'pre-head'],
      ['post-head', 'post-head'],
      ['clause-initial', 'clause-initial'],
      ['clause-final', 'clause-final']
    ],
    posTags: [
      ['N', 'N (Noun)'],
      ['PRON', 'PRON (Pronoun)'],
      ['PROPN', 'PROPN (Proper Noun)'],
      ['V', 'V (Verb)'],
      ['AUX', 'AUX (Auxiliary)'],
      ['ADJ', 'ADJ (Adjective)'],
      ['ADV', 'ADV (Adverb)'],
      ['ADP', 'ADP (Adposition)'],
      ['PREP', 'PREP (Preposition)'],
      ['POST', 'POST (Postposition)'],
      ['DET', 'DET (Determiner)'],
      ['DEM', 'DEM (Demonstrative)'],
      ['NUM', 'NUM (Numeral)'],
      ['CONJ', 'CONJ (Conjunction)'],
      ['COMP', 'COMP (Complementizer)'],
      ['PTCL', 'PTCL (Particle)'],
      ['MRK', 'MRK (Marker)'],
      ['WH', 'WH (Interrogative)'],
      ['INTJ', 'INTJ (Interjection)'],
      ['LEX', 'LEX (General Lexeme)']
    ],
    rrgNodes: [
      ['', 'RRG Node: Auto from POS'],
      ['NP', 'NP (Noun / Reference Phrase)'],
      ['RP', 'RP (Reference Phrase)'],
      ['NUC', 'NUC (Nucleus / Predicate)'],
      ['PP', 'PP (Adpositional Phrase)'],
      ['MOD', 'MOD (Modifier)'],
      ['ADV', 'ADV (Adverbial)'],
      ['OP', 'OP (Operator)'],
      ['CLM', 'CLM (Clause Linkage Marker)'],
      ['PrCS', 'PrCS (Pre-Core Slot)'],
      ['PoCS', 'PoCS (Post-Core Slot)'],
      ['MORPH', 'MORPH (Bound Morpheme)']
    ],
    rrgLayers: [
      ['CORE', 'Layer: CORE'],
      ['NUCLEUS', 'Layer: NUCLEUS'],
      ['CLAUSE', 'Layer: CLAUSE'],
      ['PERIPHERY', 'Layer: PERIPHERY'],
      ['SLOT', 'Layer: SLOT'],
      ['OPERATOR', 'Layer: OPERATOR']
    ],
    macroroles: [
      ['NONE', 'Macrorole: Auto'],
      ['ACTOR', 'ACTOR'],
      ['UNDERGOER', 'UNDERGOER'],
      ['PRED', 'PRED'],
      ['ARG', 'ARG'],
      ['OBL', 'OBL']
    ],
    grammaticalClasses: [
      ['', 'Gram. Class: N/A'],
      ['M', 'M (Masculine)'],
      ['F', 'F (Feminine)'],
      ['N', 'N (Neuter)'],
      ['C', 'C (Common)'],
      ['ANIM', 'ANIM (Animate)'],
      ['INAN', 'INAN (Inanimate)'],
      ['HUM', 'HUM (Human)'],
      ['NHUM', 'NHUM (Non-Human)'],
      ['CL.I', 'CL.I (Class I)'],
      ['CL.II', 'CL.II (Class II)'],
      ['CL.III', 'CL.III (Class III)'],
      ['CL.IV', 'CL.IV (Class IV)'],
      ['PROX', 'PROX (Proximate)'],
      ['OBV', 'OBV (Obviative)']
    ],
    persons: [
      ['', 'Person: N/A'],
      ['1', '1 (1st Person)'],
      ['2', '2 (2nd Person)'],
      ['3', '3 (3rd Person)'],
      ['1INCL', '1INCL (1st Inclusive)'],
      ['1EXCL', '1EXCL (1st Exclusive)'],
      ['4/OBV', '4/OBV (Obviative / 4th)'],
      ['IMPERS', 'IMPERS (Impersonal)']
    ],
    numbers: [
      ['', 'Number: N/A'],
      ['SG', 'SG (Singular)'],
      ['DU', 'DU (Dual)'],
      ['TR', 'TR (Trial)'],
      ['PAUC', 'PAUC (Paucal)'],
      ['PL', 'PL (Plural)'],
      ['COLL', 'COLL (Collective)']
    ],
    classifiers: [
      ['', 'Num. Classifier: N/A'],
      ['CL.AN', 'CL.AN (Animate)'],
      ['CL.HUM', 'CL.HUM (Human)'],
      ['CL.INAN', 'CL.INAN (Inanimate)'],
      ['CL.FLAT', 'CL.FLAT (Flat)'],
      ['CL.LONG', 'CL.LONG (Long / Rigid)'],
      ['CL.ROUND', 'CL.ROUND (Round)'],
      ['CL.LIQ', 'CL.LIQ (Liquid)'],
      ['CL.GROUP', 'CL.GROUP (Group / Set)'],
      ['CL.GEN', 'CL.GEN (General)']
    ],
    cases: [
      ['', 'Case / Align: N/A'],
      ['NOM', 'NOM (Nominative)'],
      ['ACC', 'ACC (Accusative)'],
      ['ERG', 'ERG (Ergative)'],
      ['ABS', 'ABS (Absolutive)'],
      ['DAT', 'DAT (Dative)'],
      ['GEN', 'GEN (Genitive)'],
      ['INS', 'INS (Instrumental)'],
      ['LOC', 'LOC (Locative)'],
      ['ABL', 'ABL (Ablative)'],
      ['ALL', 'ALL (Allative)'],
      ['VOC', 'VOC (Vocative)'],
      ['BEN', 'BEN (Benefactive)'],
      ['COM', 'COM (Comitative)'],
      ['OBL', 'OBL (Oblique)'],
      ['TOP', 'TOP (Topic)'],
      ['FOC', 'FOC (Focus)']
    ],
    avmSorts: [
      ['', 'AVM Sort: Auto'],
      ['word', 'word'],
      ['sign', 'sign'],
      ['synsem', 'synsem'],
      ['lexeme', 'lexeme'],
      ['affix-sign', 'affix-sign'],
      ['clitic-sign', 'clitic-sign'],
      ['particle-sign', 'particle-sign'],
      ['marker-sign', 'marker-sign'],
      ['rrg-sign', 'rrg-sign'],
      ['hd-comp-ph', 'hd-comp-ph'],
      ['hd-subj-ph', 'hd-subj-ph']
    ],
    avmHeads: [
      ['', 'HEAD: Auto from POS'],
      ['noun', 'noun'],
      ['noun[nom]', 'noun[nom]'],
      ['noun[acc]', 'noun[acc]'],
      ['noun[erg]', 'noun[erg]'],
      ['noun[abs]', 'noun[abs]'],
      ['pron', 'pron'],
      ['verb', 'verb'],
      ['verb[fin]', 'verb[fin]'],
      ['verb[inf]', 'verb[inf]'],
      ['verb[part]', 'verb[part]'],
      ['adj', 'adj'],
      ['adv', 'adv'],
      ['adp', 'adp'],
      ['det', 'det'],
      ['ptcl', 'ptcl'],
      ['mrk', 'mrk'],
      ['def', 'def'],
      ['neg', 'neg'],
      ['q', 'q']
    ],
    avmPaths: [
      ['', 'AVM Attr: None'],
      ['HEAD', 'HEAD'],
      ['POS', 'POS'],
      ['RRG-NODE', 'RRG-NODE'],
      ['RRG-LAYER', 'RRG-LAYER'],
      ['MACROROLE', 'MACROROLE'],
      ['GCLASS', 'GCLASS'],
      ['CASE', 'CASE'],
      ['VAL|SUBJ', 'VAL|SUBJ'],
      ['VAL|COMPS', 'VAL|COMPS'],
      ['VAL|SPR', 'VAL|SPR'],
      ['ARG-ST', 'ARG-ST'],
      ['MOD', 'MOD'],
      ['CONT|INDEX', 'CONT|INDEX'],
      ['HEAD|DIR', 'HEAD|DIR'],
      ['ELEMENT-TYPE', 'ELEMENT-TYPE']
    ],
    avmValues: [
      ['', 'AVM Val: None'],
      ['< >', '< > (Empty List)'],
      ['< NP >', '< NP >'],
      ['< NP, NP >', '< NP, NP >'],
      ['< PP >', '< PP >'],
      ['< VP >', '< VP >'],
      ['noun', 'noun'],
      ['verb', 'verb'],
      ['verb[fin]', 'verb[fin]'],
      ['pron', 'pron'],
      ['ptcl', 'ptcl'],
      ['mrk', 'mrk'],
      ['def', 'def'],
      ['neg', 'neg'],
      ['q', 'q'],
      ['np', 'np'],
      ['nuc', 'nuc'],
      ['core', 'core'],
      ['periphery', 'periphery'],
      ['actor', 'actor'],
      ['undergoer', 'undergoer'],
      ['erg', 'erg'],
      ['abs', 'abs'],
      ['nom', 'nom'],
      ['acc', 'acc'],
      ['direct', 'direct'],
      ['inverse', 'inverse'],
      ['+', '+'],
      ['-', '-']
    ],
    relativePositions: [
      ['', 'Clause Pos: Any'],
      ['CLAUSE_INITIAL', 'CLAUSE_INITIAL'],
      ['CLAUSE_FINAL', 'CLAUSE_FINAL'],
      ['BEFORE_NUCLEUS', 'BEFORE_NUCLEUS'],
      ['AFTER_NUCLEUS', 'AFTER_NUCLEUS'],
      ['BEFORE_HEAD', 'BEFORE_HEAD'],
      ['AFTER_HEAD', 'AFTER_HEAD']
    ],
    rrgPatternPresets: [
      ['', 'Select RRG Pattern Template...'],
      ['NP NUC', 'Intransitive Core (NP NUC)'],
      ['NUC NP', 'Verb-Initial Intransitive (NUC NP)'],
      ['NP NUC NP', 'SVO Transitive Core (NP NUC NP)'],
      ['NP NP NUC', 'SOV Transitive Core (NP NP NUC)'],
      ['NUC NP NP', 'VSO/VOS Transitive Core (NUC NP NP)'],
      ['PrCS NP NUC NP', 'Pre-Core Slot + Core (PrCS NP NUC NP)'],
      ['NP NUC NP PP', 'Core + Periphery PP (NP NUC NP PP)'],
      ['OP NP NUC NP', 'Operator + Core (OP NP NUC NP)'],
      ['NP NUC NP PoCS', 'Core + Post-Core Slot (NP NUC NP PoCS)']
    ]
  };

  let searchQuery = '';
  let addingVarIdx = null; // Inline conditioned variant editor state (Electron-safe)
  let flexDrawerOpen = false; // Collapsible FLEx metadata drawer state
  let expandedRowIdx = null; // Per-entry collapsible FLEx details row

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function renderOptions(pairs, selectedVal = '') {
    return (pairs || [])
      .map(
        ([val, lbl]) =>
          `<option value="${escapeHtml(val)}" ${String(val) === String(selectedVal) ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
      )
      .join('');
  }

  function parseFusionalBundle(raw) {
    if (window.ConlangMorphLexiconFst?.normalizeFusionalFeatures) {
      return window.ConlangMorphLexiconFst.normalizeFusionalFeatures(raw);
    }
    const list = Array.isArray(raw) ? raw : String(raw || '').split(/[.,;\s+]+/);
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

  function getOwlDropdownHtml(type, selectedVal = '') {
    const ann = window.MowlAnnotatorUI;
    const list =
      type === 'property'
        ? ann?.getOntologyPropertyOptions?.('ALL') || []
        : ann?.getOntologyClassOptions?.('ALL') || [];
    const placeholder = type === 'property' ? 'OWL Property (mOWL): Optional' : 'OWL Class (mOWL): Optional';
    return (
      `<option value="">${placeholder}</option>` +
      list
        .map(
          (it) =>
            `<option value="${escapeHtml(it.id)}" ${it.id === selectedVal ? 'selected' : ''}>${escapeHtml(it.label)}</option>`
        )
        .join('')
    );
  }

  function syncLexemeToMowl(cl, entry) {
    const storeApi = window.MowlCorpusStore;
    if (!storeApi || !cl?.id || !entry) return;
    if (!entry.ontoClass && !entry.ontoProperty) return;
    const scopeKey = storeApi.makeScopeKey('conlang', cl.id);
    storeApi.getCorpus(scopeKey, { label: cl.name || cl.id });
    storeApi.addLexicalOntologyBinding(
      scopeKey,
      {
        lexemeId: entry.id,
        form: entry.form,
        lemma: entry.lemma || entry.form,
        gloss: entry.gloss || '',
        pos: entry.pos || '',
        ontoClass: entry.ontoClass || '',
        ontoProperty: entry.ontoProperty || '',
        notes: entry.definition || ''
      },
      false
    );
  }

  function normalizeVariantForDisplay(v) {
    if (window.ConlangEvolutionStudio?.normalizeVariantEntry) {
      return window.ConlangEvolutionStudio.normalizeVariantEntry(v);
    }
    if (typeof v === 'string') {
      return { form: v.trim(), morphEnv: '', phonEnv: '', synEnv: '', attachment: '', posOverride: '', notes: '' };
    }
    return {
      form: String(v?.form || '').trim(),
      morphEnv: String(v?.morphEnv || '').trim(),
      phonEnv: String(v?.phonEnv || '').trim(),
      synEnv: String(v?.synEnv || '').trim(),
      attachment: String(v?.attachment || '').trim(),
      posOverride: String(v?.posOverride || '').trim(),
      notes: String(v?.notes || '').trim()
    };
  }

  function formatVariantEnv(nv) {
    if (window.ConlangEvolutionStudio?.formatVariantEnvSummary) {
      return window.ConlangEvolutionStudio.formatVariantEnvSummary(nv);
    }
    return [
      nv.morphEnv ? `morph:${nv.morphEnv}` : '',
      nv.phonEnv ? `phon:${nv.phonEnv}` : '',
      nv.synEnv ? `syn:${nv.synEnv}` : '',
      nv.attachment ? `att:${nv.attachment}` : '',
      nv.posOverride ? `POS:${nv.posOverride}` : ''
    ]
      .filter(Boolean)
      .join(' • ');
  }

  function ensureFlexMetaSafe(cl, entry) {
    if (window.FlexDictionaryCore?.ensureEntryFlexMeta) {
      return window.FlexDictionaryCore.ensureEntryFlexMeta(entry);
    }
    if (!entry.flexMeta || typeof entry.flexMeta !== 'object') {
      entry.flexMeta = {
        senses: [{
          id: `sns-${entry.id || Date.now()}`,
          senseNumber: 1,
          gloss: entry.gloss || '',
          definition: entry.definition || '',
          pos: entry.pos || 'LEX',
          semanticDomains: [],
          reversals: entry.gloss ? [{ lang: 'en', form: entry.gloss }] : [],
          examples: []
        }],
        stemNames: [],
        etymology: { protoForm: '', sourceLang: '', cognateSet: '', notes: '' },
        cvPattern: '',
        mediaRefs: [],
        customFields: []
      };
    }
    return entry.flexMeta;
  }

  function buildLexemeHpsgDoc(cl, entry, scopeKey) {
    const S = window.VisualSyntaxSchema;
    if (!S || !entry) return null;
    const avm = entry.avm
      ? S.createAvm(entry.avm.type || 'word', entry.avm.rows || [], entry.avm.tag || '')
      : S.createAvm('word', [
          { attr: 'POS', valType: 'atom', value: String(entry.pos || 'lex').toLowerCase() },
          { attr: 'HEAD', valType: 'atom', value: String(entry.pos || 'lex').toLowerCase() }
        ]);
    const fusional = S.createFusionalMorphology({
      surface: entry.form,
      ipa: entry.ipa || '',
      morphemes: [entry.form],
      fusionalFeatures: parseFusionalBundle(entry.fusionalFeatures),
      gloss: entry.gloss || entry.form,
      translation: entry.definition || entry.gloss || '',
      stemName: entry.flexMeta?.stemNames?.[0]?.name || '',
      lexemeId: entry.id
    });
    const node = S.createNode({
      id: `lx-avm-${entry.id}`,
      label: `${entry.pos || 'LEX'}: ${entry.form}`,
      word: entry.form,
      hpsgRole: 'Head-Dtr',
      avm,
      fusionalMorphology: fusional
    });
    return S.createDocument({
      id: `sdoc-lx-${entry.id}`,
      title: `Lexical AVM: ${entry.form} (${entry.pos || 'LEX'})`,
      formalism: 'hpsg',
      scopeKey,
      languageCode: cl?.parserCode || cl?.id || '',
      rootId: node.id,
      nodes: [node],
      edges: [],
      fusionalMorphology: [fusional],
      constraintMeta: S.createConstraintMeta({
        isConstraint: false,
        domain: 'grammar',
        name: `Lexical Entry: ${entry.form}`,
        targetPos: entry.pos || null,
        requiredFeatures: parseFusionalBundle(entry.fusionalFeatures)
      })
    });
  }

  function openLexemeInVisualSyntax(cl, entry, scopeKey, callbacks, rerender) {
    const doc = buildLexemeHpsgDoc(cl, entry, scopeKey);
    if (!doc) return;

    const parser = callbacks.ensureParser
      ? callbacks.ensureParser(cl)
      : window.ConlangFstCgParser?.getParserForConlang?.(cl.id, { name: cl.name });

    const syncBackFromDoc = (savedDoc) => {
      const rootNode = (savedDoc?.nodes || []).find((n) => n.id === savedDoc.rootId) || savedDoc?.nodes?.[0];
      if (!rootNode) return;
      if (rootNode.avm) entry.avm = JSON.parse(JSON.stringify(rootNode.avm));
      if (rootNode.fusionalMorphology) {
        entry.fusionalFeatures = parseFusionalBundle(rootNode.fusionalMorphology.fusionalFeatures);
        if (rootNode.fusionalMorphology.gloss) entry.gloss = rootNode.fusionalMorphology.gloss;
      }
      if (parser && window.ConlangFstCgParser) {
        window.ConlangFstCgParser.addLexiconEntry(parser, entry);
        callbacks.persistParser?.(cl, parser);
      } else if (parser && window.ConlangMorphLexiconFst?.addLexeme) {
        window.ConlangMorphLexiconFst.addLexeme(parser, entry);
        callbacks.persistParser?.(cl, parser);
      }
      window.StudioStore?.saveNow?.();
      callbacks.onLexiconChanged?.();
      rerender();
    };

    if (callbacks.onOpenVisualSyntax) {
      callbacks.onOpenVisualSyntax(doc, { lexeme: entry, onSave: syncBackFromDoc });
    } else if (window.VisualSyntaxStudio?.openModal) {
      window.VisualSyntaxStudio.openModal({
        workspaceType: 'conlang',
        scopeKey,
        targetObject: cl,
        parser,
        initialDoc: doc,
        onSave: syncBackFromDoc,
        onConstraintCompiled: () => {
          callbacks.persistParser?.(cl, parser);
          window.StudioStore?.saveNow?.();
        }
      });
    }
  }

  function render(body, cl, callbacks = {}) {
    if (!body || !cl) return;
    if (!Array.isArray(cl.lexicon)) cl.lexicon = [];

    const flexCore = window.FlexDictionaryCore;
    flexCore?.ensureTargetState?.(cl);

    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;
    const q = searchQuery.trim().toLowerCase();
    const filteredEntries = cl.lexicon
      .map((w, origIdx) => ({ w, origIdx }))
      .filter(({ w }) => {
        if (!q) return true;
        const varText = (w.variants || [])
          .map((v) => {
            const nv = normalizeVariantForDisplay(v);
            return `${nv.form} ${nv.morphEnv} ${nv.phonEnv} ${nv.synEnv} ${nv.notes}`;
          })
          .join(' ');
        const fm = w.flexMeta || {};
        const revText = (fm.senses || []).flatMap((s) => (s.reversals || []).map((r) => r.form)).join(' ');
        const stemText = (fm.stemNames || []).map((s) => `${s.name} ${s.stemForm}`).join(' ');
        const fusText = parseFusionalBundle(w.fusionalFeatures).join('.');
        const hay = `${w.form || ''} ${w.ipa || ''} ${varText} ${revText} ${stemText} ${fusText} ${w.pos || ''} ${w.gloss || ''} ${w.definition || ''} ${w.ontoClass || ''}`.toLowerCase();
        return hay.includes(q);
      });

    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <h3 style="margin:0;">${escapeHtml(cl.name)} Lexicon — Lexeme, Variants, Fusional Features, Parser Descriptors & mOWL Binding</h3>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <span class="pill">${cl.lexicon.length} Entries</span>
            <button type="button" class="btn secondary" id="lx-flex-toggle" style="padding:3px 9px;font-size:11px;">${flexDrawerOpen ? '▾ Hide FLEx Fields' : '▸ FLEx Fields (Sense/Rev/Stem/Etym/CV/Media)'}</button>
            <button type="button" class="btn ghost" id="lx-bulk-edit-btn" style="padding:3px 9px;font-size:11px;">🗂️ Bulk Edit</button>
          </div>
        </div>

        <!-- Row 1: Core Lexeme Form, IPA, Variants, Short Gloss -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <input id="lx-form" placeholder="Form / Affix / Clitic *" style="min-width:130px;font-weight:700;" />
          <input id="lx-ipa" placeholder="/IPA/" style="width:95px;" />
          <input id="lx-variants" placeholder="Variants / Allomorphs (comma-separated, e.g. tor-, toor)" style="flex:1.2;min-width:185px;" />
          <input id="lx-gloss" placeholder="Short Gloss for Parser (e.g. see, ERG) *" style="flex:1;min-width:155px;" />
        </div>

        <!-- Row 2: Full Definition + Fusional Feature Bundle -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <input id="lx-definition" placeholder="Full Dictionary Definition / Usage Notes (optional)" style="flex:1.3;" />
          <input id="lx-fusional" class="mono" placeholder="Fusional Feature Bundle (e.g. 1SG.ERG.PST)" style="flex:0.85;min-width:210px;" />
        </div>

        <!-- Row 3: Element Type, Attachment, POS, RRG Node, RRG Layer, Macrorole -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <select id="lx-eltype" style="font-weight:700;">${renderOptions(PARSER_OPTIONS.elementTypes, 'pos')}</select>
          <select id="lx-attach">${renderOptions(PARSER_OPTIONS.attachments, '')}</select>
          <select id="lx-pos">${renderOptions(PARSER_OPTIONS.posTags, 'N')}</select>
          <select id="lx-rrg-node">${renderOptions(PARSER_OPTIONS.rrgNodes, '')}</select>
          <select id="lx-rrg-layer">${renderOptions(PARSER_OPTIONS.rrgLayers, 'CORE')}</select>
          <select id="lx-macrorole">${renderOptions(PARSER_OPTIONS.macroroles, 'NONE')}</select>
        </div>

        <!-- Row 4: Grammatical Class, Person, Number, Classifier, Case/Alignment -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <select id="lx-gclass">${renderOptions(PARSER_OPTIONS.grammaticalClasses, '')}</select>
          <select id="lx-person">${renderOptions(PARSER_OPTIONS.persons, '')}</select>
          <select id="lx-number">${renderOptions(PARSER_OPTIONS.numbers, '')}</select>
          <select id="lx-class">${renderOptions(PARSER_OPTIONS.classifiers, '')}</select>
          <select id="lx-case">${renderOptions(PARSER_OPTIONS.cases, '')}</select>
        </div>

        <!-- Row 5: HPSG AVM Descriptors -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <select id="lx-avm-type" class="mono">${renderOptions(PARSER_OPTIONS.avmSorts, '')}</select>
          <select id="lx-avm-head" class="mono">${renderOptions(PARSER_OPTIONS.avmHeads, '')}</select>
          <select id="lx-avm-path" class="mono">${renderOptions(PARSER_OPTIONS.avmPaths, '')}</select>
          <select id="lx-avm-val" class="mono">${renderOptions(PARSER_OPTIONS.avmValues, '')}</select>
        </div>

        <!-- Collapsible FLEx Metadata Drawer (Senses, Reversals, Stem Names, Etymology, CV, Media, Custom Field) -->
        ${
          flexDrawerOpen
            ? `<div class="card" style="padding:9px 11px;margin-bottom:8px;background:var(--table-bg);border-left:3px solid #0284c7;">
                <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">📖 FLEx Entry Metadata (Applied on + Add)</div>
                <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
                  <input id="lx-flex-rev" placeholder="Reversal headword(s) (e.g. walk, stroll)" style="flex:1;min-width:160px;" />
                  <input id="lx-flex-semdom" placeholder="Semantic Domain (e.g. 7. Physical Actions)" style="flex:1;min-width:160px;" />
                  <input id="lx-flex-cv" class="mono" placeholder="CV Pattern (auto if blank)" style="width:140px;" />
                </div>
                <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
                  <input id="lx-flex-stem-name" placeholder="Stem Name (e.g. Irrealis)" style="width:145px;" />
                  <input id="lx-flex-stem-form" placeholder="Stem Allomorph Form" style="width:145px;" />
                  <input id="lx-flex-stem-feats" class="mono" placeholder="Stem Feats (IRR,SG)" style="width:130px;" />
                  <input id="lx-flex-ety-src" placeholder="Etym Source/Proto" style="flex:1;min-width:130px;" />
                </div>
                <div class="row" style="gap:6px;flex-wrap:wrap;">
                  <input id="lx-flex-media" placeholder="Media Ref (audio/image path or label)" style="flex:1.2;min-width:160px;" />
                  <input id="lx-flex-cf-key" placeholder="Custom Field Key" style="width:135px;" />
                  <input id="lx-flex-cf-val" placeholder="Custom Field Value" style="width:155px;" />
                </div>
              </div>`
            : ''
        }

        <!-- Row 6: mOWL Ontological Binding + Add Button -->
        <div class="row" style="margin-bottom:12px;gap:6px;padding-top:6px;border-top:1px solid var(--td-border);">
          <select id="lx-onto-cls" style="flex:1.2;max-width:300px;">${getOwlDropdownHtml('class', '')}</select>
          <select id="lx-onto-prop" style="flex:1;max-width:260px;">${getOwlDropdownHtml('property', '')}</select>
          <button type="button" class="btn" id="lx-add" style="margin-left:auto;">+ Add & Sync Parser + mOWL</button>
        </div>

        <!-- Filter Bar -->
        <div class="row" style="margin-bottom:8px;">
          <input id="lx-search" value="${escapeHtml(searchQuery)}" placeholder="Filter lexicon by form, variant, fusional features, reversal, stem, POS, gloss, definition, or OWL class..." style="flex:1;" />
        </div>

        <table>
          <thead>
            <tr>
              <th>Form & Conditioned Variants</th>
              <th>ElType / Attach</th>
              <th>POS & RRG Node</th>
              <th>Gloss Specs, Fusional & mOWL</th>
              <th>Gloss & Definition</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${filteredEntries
              .map(({ w, origIdx }) => {
                const gs = w.glossSpec || {};
                const rrgNode = w.rrg?.syntacticNode || w.syntacticNode || 'Auto';
                const rrgLayer = w.rrg?.rrgLayer || w.rrgLayer || '';
                const variantsList = Array.isArray(w.variants) ? w.variants : [];
                const fusFeats = parseFusionalBundle(w.fusionalFeatures);
                const fm = ensureFlexMetaSafe(cl, w);
                const extraParts = [
                  gs.grammaticalClass ? `CLS:${gs.grammaticalClass}` : '',
                  gs.person ? `PER:${gs.person}` : '',
                  gs.number ? `NUM:${gs.number}` : '',
                  gs.numeralClassifier ? `CLF:${gs.numeralClassifier}` : '',
                  gs.alignmentOrCase ? `CASE:${gs.alignmentOrCase}` : ''
                ].filter(Boolean);
                const isAddingVarHere = addingVarIdx === origIdx;
                const isExpandedHere = expandedRowIdx === origIdx;
                const revList = (fm.senses || []).flatMap((s) => (s.reversals || []).map((r) => r.form)).filter(Boolean);
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(w.form)}</strong>
                      ${w.ipa ? `<span class="mono" style="font-size:11px;color:var(--muted);"> ${escapeHtml(w.ipa)}</span>` : ''}
                      ${fm.cvPattern ? `<span class="mono" style="font-size:10.5px;color:var(--muted);"> (${escapeHtml(fm.cvPattern)})</span>` : ''}
                      ${
                        variantsList.length
                          ? `<div style="margin-top:3px;font-size:11px;color:var(--muted);">Vars: ${variantsList
                              .map((v, vIdx) => {
                                const nv = normalizeVariantForDisplay(v);
                                const envSummary = formatVariantEnv(nv);
                                return `<span class="pill" title="${escapeHtml(envSummary || nv.notes || nv.form)}" style="font-size:10px;padding:1px 6px;display:inline-flex;align-items:center;gap:3px;">${escapeHtml(nv.form)}${envSummary ? ` <em style="font-weight:400;">(${escapeHtml(envSummary)})</em>` : ''} <button type="button" class="lx-del-var" data-i="${origIdx}" data-vi="${vIdx}" title="Remove variant" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;padding:0;line-height:1;">×</button></span>`;
                              })
                              .join('')}</div>`
                          : ''
                      }
                      ${
                        isAddingVarHere
                          ? `<div class="row" style="margin-top:5px;gap:4px;flex-wrap:wrap;">
                              <input id="lx-var-form" placeholder="Variant form *" style="width:105px;padding:2px 6px;font-size:11px;" />
                              <input id="lx-var-morph" class="mono" placeholder="Morph env (PL, ERG)" style="width:110px;padding:2px 6px;font-size:11px;" />
                              <input id="lx-var-phon" class="mono" placeholder="Phon env (V_V, /#)" style="width:110px;padding:2px 6px;font-size:11px;" />
                              <input id="lx-var-syn" class="mono" placeholder="Syn env (NUC, PrCS)" style="width:105px;padding:2px 6px;font-size:11px;" />
                              <select id="lx-var-att" style="padding:2px 5px;font-size:10.5px;">${renderOptions(PARSER_OPTIONS.attachments, '')}</select>
                              <select id="lx-var-pos" style="padding:2px 5px;font-size:10.5px;"><option value="">POS: Same</option>${renderOptions(PARSER_OPTIONS.posTags, '')}</select>
                              <button type="button" class="btn" id="lx-inline-var-save" style="padding:2px 7px;font-size:10.5px;">Save</button>
                              <button type="button" class="btn ghost" id="lx-inline-var-cancel" style="padding:2px 6px;font-size:10.5px;">Cancel</button>
                            </div>`
                          : ''
                      }
                      ${
                        isExpandedHere
                          ? `<div style="margin-top:6px;padding:6px 8px;background:var(--table-bg);border-left:2px solid #0284c7;font-size:11px;line-height:1.45;">
                              <div><strong>Senses:</strong> ${(fm.senses || []).length} • <strong>Reversals:</strong> ${escapeHtml(revList.join(', ') || '—')}</div>
                              <div><strong>Stem Names:</strong> ${escapeHtml((fm.stemNames || []).map((s) => `${s.name}=${s.stemForm}`).join(', ') || '—')}</div>
                              <div><strong>Etymology:</strong> ${escapeHtml(fm.etymology?.protoForm || fm.etymology?.sourceLang || '—')}</div>
                              <div><strong>Media:</strong> ${escapeHtml((fm.mediaRefs || []).map((m) => m.label || m.path).join(', ') || '—')} • <strong>Custom:</strong> ${escapeHtml((fm.customFields || []).map((c) => `${c.key}:${c.value}`).join(', ') || '—')}</div>
                            </div>`
                          : ''
                      }
                    </td>
                    <td>
                      <span class="pill">${escapeHtml((w.elementType || 'pos').toUpperCase())}</span>
                      ${w.attachment ? `<div class="mono" style="font-size:11px;margin-top:2px;">${escapeHtml(w.attachment)}</div>` : ''}
                    </td>
                    <td class="mono" style="font-size:11.5px;">
                      <div><strong>${escapeHtml(w.pos || '')}</strong></div>
                      <div style="color:var(--muted);">${escapeHtml(rrgNode)}${rrgLayer ? ` (${escapeHtml(rrgLayer)})` : ''}</div>
                    </td>
                    <td class="mono" style="font-size:11px;">
                      <div>${escapeHtml(extraParts.join(' • ') || '—')}</div>
                      ${fusFeats.length ? `<div style="margin-top:2px;"><span class="pill" style="font-size:10px;background:#ccfbf1;color:#115e59;">🧬 ${escapeHtml(fusFeats.join('.'))}</span></div>` : ''}
                      ${w.ontoClass ? `<div style="margin-top:2px;"><span class="pill" style="font-size:10px;">🧠 ${escapeHtml(w.ontoClass)}</span></div>` : ''}
                      ${w.ontoProperty ? `<div style="margin-top:2px;"><span class="pill" style="font-size:10px;">🔗 ${escapeHtml(w.ontoProperty)}</span></div>` : ''}
                    </td>
                    <td>
                      <div class="mono" style="font-weight:700;">${escapeHtml(w.gloss)}</div>
                      ${w.definition ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHtml(w.definition)}</div>` : ''}
                    </td>
                    <td>
                      <div class="row" style="gap:4px;flex-wrap:wrap;">
                        <button type="button" class="btn ghost lx-open-avm" data-i="${origIdx}" title="Open HPSG AVM in Visual Syntax Creator" style="padding:2px 6px;font-size:10.5px;">🌳 AVM</button>
                        <button type="button" class="btn ghost lx-flex-row" data-i="${origIdx}" style="padding:2px 6px;font-size:10.5px;">FLEx</button>
                        <button type="button" class="btn ghost lx-add-var" data-i="${origIdx}" style="padding:2px 6px;font-size:10.5px;">+ Var</button>
                        <button type="button" class="btn danger lx-del" data-i="${origIdx}" style="padding:2px 7px;font-size:10.5px;">Del</button>
                      </div>
                    </td>
                  </tr>`;
              })
              .join('') || '<tr><td colspan="6" style="color:var(--muted);text-align:center;">No lexemes match or none added yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    const elTypeSel = body.querySelector('#lx-eltype');
    const attachSel = body.querySelector('#lx-attach');
    const posSel = body.querySelector('#lx-pos');
    elTypeSel.onchange = () => {
      if (elTypeSel.value === 'affix' && !attachSel.value) attachSel.value = 'suffix';
      else if (elTypeSel.value === 'clitic' && !attachSel.value) attachSel.value = 'enclitic';
      else if (elTypeSel.value === 'particle') posSel.value = 'PTCL';
      else if (elTypeSel.value === 'marker') posSel.value = 'MRK';
    };

    body.querySelector('#lx-flex-toggle').onclick = () => {
      flexDrawerOpen = !flexDrawerOpen;
      render(body, cl, callbacks);
    };

    body.querySelector('#lx-bulk-edit-btn').onclick = () => {
      if (callbacks.onOpenBulkEdit) callbacks.onOpenBulkEdit();
      else if (window.FlexDictionaryUI?.render) {
        const host = document.createElement('div');
        body.appendChild(host);
        window.FlexDictionaryUI.render(host, cl, callbacks);
      }
    };

    body.querySelector('#lx-search').oninput = (e) => {
      searchQuery = e.target.value;
      render(body, cl, callbacks);
    };

    body.querySelector('#lx-add').onclick = () => {
      const form = body.querySelector('#lx-form').value.trim();
      const gloss = body.querySelector('#lx-gloss').value.trim();
      if (!form || !gloss) return;

      const definition = body.querySelector('#lx-definition').value.trim();
      const fusionalFeatures = parseFusionalBundle(body.querySelector('#lx-fusional')?.value || '');
      const variants = body.querySelector('#lx-variants').value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
        .map((v) => normalizeVariantForDisplay(v));

      const elementType = body.querySelector('#lx-eltype').value || 'pos';
      const attachment = body.querySelector('#lx-attach').value || '';
      const pos = body.querySelector('#lx-pos').value || 'LEX';
      const syntacticNode = body.querySelector('#lx-rrg-node').value || null;
      const rrgLayer = body.querySelector('#lx-rrg-layer').value || 'CORE';
      const macrorole = body.querySelector('#lx-macrorole').value || 'NONE';
      const grammaticalClass = body.querySelector('#lx-gclass').value || null;
      const person = body.querySelector('#lx-person').value || null;
      const number = body.querySelector('#lx-number').value || null;
      const numeralClassifier = body.querySelector('#lx-class').value || null;
      const alignmentOrCase = body.querySelector('#lx-case').value || null;

      const avmType = body.querySelector('#lx-avm-type').value || elementType;
      const avmHead = body.querySelector('#lx-avm-head').value || '';
      const avmExtraPath = body.querySelector('#lx-avm-path').value || '';
      const avmExtraVal = body.querySelector('#lx-avm-val').value || '';

      const ontoClass = body.querySelector('#lx-onto-cls').value || '';
      const ontoProperty = body.querySelector('#lx-onto-prop').value || '';

      const rows = [
        { attr: 'ELEMENT-TYPE', valType: 'atom', value: elementType },
        { attr: 'POS', valType: 'atom', value: pos.toLowerCase() },
        ...(syntacticNode ? [{ attr: 'RRG-NODE', valType: 'atom', value: syntacticNode.toLowerCase() }] : []),
        { attr: 'RRG-LAYER', valType: 'atom', value: rrgLayer.toLowerCase() }
      ];
      if (avmHead) rows.push({ attr: 'HEAD', valType: 'atom', value: avmHead });
      if (grammaticalClass) rows.push({ attr: 'GCLASS', valType: 'atom', value: grammaticalClass.toLowerCase() });
      if (alignmentOrCase) rows.push({ attr: 'CASE', valType: 'atom', value: alignmentOrCase.toLowerCase() });
      if (fusionalFeatures.length) rows.push({ attr: 'FEATURES', valType: 'list', value: `< ${fusionalFeatures.join(', ')} >` });
      if (ontoClass) rows.push({ attr: 'OWL-CLASS', valType: 'atom', value: ontoClass });
      if (avmExtraPath && avmExtraVal) {
        rows.push({
          attr: avmExtraPath.toUpperCase(),
          valType: avmExtraVal.startsWith('<') ? 'list' : 'atom',
          value: avmExtraVal
        });
      }

      const ipaVal = body.querySelector('#lx-ipa').value.trim();
      const entry = {
        id: `lx-${Date.now()}`,
        form,
        lemma: form.replace(/^-+|-+$|^=+|=+$/g, ''),
        ipa: ipaVal,
        variants,
        fusionalFeatures,
        elementType,
        attachment,
        pos,
        rrg: { syntacticNode, rrgLayer, macrorole, peripheryType: null },
        syntacticNode,
        rrgLayer,
        macrorole,
        gloss,
        definition,
        ontoClass,
        ontoProperty,
        glossSpec: {
          partOfSpeech: pos || null,
          syntacticNode,
          grammaticalClass,
          person,
          number,
          numeralClassifier,
          alignmentOrCase
        },
        avm: { type: avmType, tag: '', rows }
      };

      const fm = ensureFlexMetaSafe(cl, entry);
      const revRaw = body.querySelector('#lx-flex-rev')?.value?.trim() || '';
      if (revRaw) {
        fm.senses[0].reversals = revRaw.split(',').map((r) => ({ lang: 'en', form: r.trim() })).filter((r) => r.form);
      }
      const semDomRaw = body.querySelector('#lx-flex-semdom')?.value?.trim() || '';
      if (semDomRaw) {
        fm.senses[0].semanticDomains = [{ code: semDomRaw.split(/\s+/)[0] || '0', name: semDomRaw, owlClass: ontoClass || '' }];
      }
      const cvRaw = body.querySelector('#lx-flex-cv')?.value?.trim() || '';
      fm.cvPattern = cvRaw || (flexCore?.deriveCvPattern ? flexCore.deriveCvPattern(ipaVal || form) : '');

      const stemName = body.querySelector('#lx-flex-stem-name')?.value?.trim() || '';
      const stemForm = body.querySelector('#lx-flex-stem-form')?.value?.trim() || '';
      const stemFeats = body.querySelector('#lx-flex-stem-feats')?.value?.trim() || '';
      if (stemName && stemForm) {
        if (flexCore?.addStemName) flexCore.addStemName(cl, entry, { name: stemName, stemForm, features: stemFeats });
        else fm.stemNames.push({ id: `stem-${Date.now()}`, name: stemName, stemForm, features: stemFeats.split(/[,\s]+/).filter(Boolean) });
      }
      const etyRaw = body.querySelector('#lx-flex-ety-src')?.value?.trim() || '';
      if (etyRaw) fm.etymology.protoForm = etyRaw;
      const mediaRaw = body.querySelector('#lx-flex-media')?.value?.trim() || '';
      if (mediaRaw) fm.mediaRefs.push({ id: `med-${Date.now()}`, kind: 'audio', path: mediaRaw, label: mediaRaw });
      const cfKey = body.querySelector('#lx-flex-cf-key')?.value?.trim() || '';
      const cfVal = body.querySelector('#lx-flex-cf-val')?.value?.trim() || '';
      if (cfKey) fm.customFields.push({ key: cfKey, value: cfVal, scope: 'entry' });

      cl.lexicon.unshift(entry);
      const parser = callbacks.ensureParser
        ? callbacks.ensureParser(cl)
        : window.ConlangFstCgParser?.getParserForConlang?.(cl.id, { name: cl.name });
      if (parser && window.ConlangFstCgParser) {
        window.ConlangFstCgParser.addLexiconEntry(parser, entry);
        callbacks.persistParser?.(cl, parser);
      }
      syncLexemeToMowl(cl, entry);
      window.StudioStore?.saveNow?.();
      callbacks.onLexiconChanged?.();
      render(body, cl, callbacks);
    };

    // Quick "Open HPSG AVM in Visual Syntax Creator" per lexeme
    body.querySelectorAll('.lx-open-avm').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const w = cl.lexicon[idx];
        if (!w) return;
        openLexemeInVisualSyntax(cl, w, scopeKey, callbacks, () => render(body, cl, callbacks));
      };
    });

    // Per-row collapsible FLEx metadata inspector
    body.querySelectorAll('.lx-flex-row').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        expandedRowIdx = expandedRowIdx === idx ? null : idx;
        render(body, cl, callbacks);
      };
    });

    // Inline + Var button (Electron-safe, supports morph/phon/syn environments)
    body.querySelectorAll('.lx-add-var').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        addingVarIdx = addingVarIdx === idx ? null : idx;
        render(body, cl, callbacks);
        const inp = body.querySelector('#lx-var-form');
        if (inp) inp.focus();
      };
    });

    const inlineVarForm = body.querySelector('#lx-var-form');
    const inlineVarSave = body.querySelector('#lx-inline-var-save');
    const inlineVarCancel = body.querySelector('#lx-inline-var-cancel');

    const commitInlineVariant = () => {
      if (addingVarIdx === null) return;
      const w = cl.lexicon[addingVarIdx];
      const formVal = inlineVarForm?.value?.trim() || '';
      if (w && formVal) {
        const ruleObj = {
          form: formVal,
          morphEnv: body.querySelector('#lx-var-morph')?.value?.trim() || '',
          phonEnv: body.querySelector('#lx-var-phon')?.value?.trim() || '',
          synEnv: body.querySelector('#lx-var-syn')?.value?.trim() || '',
          attachment: body.querySelector('#lx-var-att')?.value || '',
          posOverride: body.querySelector('#lx-var-pos')?.value || ''
        };
        if (window.ConlangEvolutionStudio?.addVariantRule) {
          window.ConlangEvolutionStudio.addVariantRule(w, ruleObj);
        } else {
          w.variants = [...new Set([...(Array.isArray(w.variants) ? w.variants : []), ruleObj])];
        }
        const parser = callbacks.ensureParser
          ? callbacks.ensureParser(cl)
          : window.ConlangFstCgParser?.getParserForConlang?.(cl.id, { name: cl.name });
        if (parser && window.ConlangFstCgParser) {
          window.ConlangFstCgParser.addLexiconEntry(parser, w);
          callbacks.persistParser?.(cl, parser);
        }
        window.StudioStore?.saveNow?.();
      }
      addingVarIdx = null;
      render(body, cl, callbacks);
    };

    if (inlineVarSave) inlineVarSave.onclick = commitInlineVariant;
    if (inlineVarCancel) {
      inlineVarCancel.onclick = () => {
        addingVarIdx = null;
        render(body, cl, callbacks);
      };
    }
    if (inlineVarForm) {
      inlineVarForm.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitInlineVariant();
        } else if (e.key === 'Escape') {
          addingVarIdx = null;
          render(body, cl, callbacks);
        }
      };
    }

    // Delete individual variant pill
    body.querySelectorAll('.lx-del-var').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const vIdx = Number(btn.dataset.vi);
        const w = cl.lexicon[idx];
        if (!w || !Array.isArray(w.variants)) return;
        w.variants.splice(vIdx, 1);
        const parser = callbacks.ensureParser
          ? callbacks.ensureParser(cl)
          : window.ConlangFstCgParser?.getParserForConlang?.(cl.id, { name: cl.name });
        if (parser && window.ConlangFstCgParser) {
          window.ConlangFstCgParser.addLexiconEntry(parser, w);
          callbacks.persistParser?.(cl, parser);
        }
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
    });

    body.querySelectorAll('.lx-del').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.i);
        if (addingVarIdx === idx) addingVarIdx = null;
        if (expandedRowIdx === idx) expandedRowIdx = null;
        const removed = cl.lexicon.splice(idx, 1)[0];
        if (removed && window.MowlCorpusStore) {
          const corpus = window.MowlCorpusStore.getCorpus(scopeKey);
          const match = (corpus.lexicalBindings || []).find((x) => x.lexemeId === removed.id);
          if (match) window.MowlCorpusStore.removeLexicalOntologyBinding(scopeKey, match.id, false);
        }
        window.StudioStore?.saveNow?.();
        callbacks.onLexiconChanged?.();
        render(body, cl, callbacks);
      };
    });
  }

  return {
    PARSER_OPTIONS,
    renderOptions,
    syncLexemeToMowl,
    render
  };
})();