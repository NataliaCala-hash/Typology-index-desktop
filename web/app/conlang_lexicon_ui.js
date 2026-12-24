// web/app/conlang_lexicon_ui.js
// Dedicated Conlang Lexicon UI with Definitions, Inline Variant Editor (Electron-safe),
// Conditioned Allolex / Variant Environments (morphological, phonological, syntactic),
// Dropdown Parser Descriptors (Element Type, Attachment, POS vs. RRG Node/Layer/Macrorole,
// Grammatical Class, Gloss Specs, HPSG AVM) AND direct mOWL Ontological Class/Property bindings.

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

  function render(body, cl, callbacks = {}) {
    if (!body || !cl) return;
    if (!Array.isArray(cl.lexicon)) cl.lexicon = [];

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
        const hay = `${w.form || ''} ${w.ipa || ''} ${varText} ${w.pos || ''} ${w.gloss || ''} ${w.definition || ''} ${w.ontoClass || ''}`.toLowerCase();
        return hay.includes(q);
      });

    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">${escapeHtml(cl.name)} Lexicon — Lexeme, Variants, Definition, Parser Descriptors & mOWL Binding</h3>
          <span class="pill">${cl.lexicon.length} Entries</span>
        </div>

        <!-- Row 1: Core Lexeme Form, IPA, Variants, Short Gloss -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <input id="lx-form" placeholder="Form / Affix / Clitic *" style="min-width:130px;font-weight:700;" />
          <input id="lx-ipa" placeholder="/IPA/" style="width:95px;" />
          <input id="lx-variants" placeholder="Variants / Allomorphs (comma-separated, e.g. tor-, toor)" style="flex:1.2;min-width:185px;" />
          <input id="lx-gloss" placeholder="Short Gloss for Parser (e.g. see, ERG) *" style="flex:1;min-width:155px;" />
        </div>

        <!-- Row 2: Full Definition -->
        <div class="row" style="margin-bottom:7px;gap:6px;">
          <input id="lx-definition" placeholder="Full Dictionary Definition / Usage Notes (optional)" style="flex:1;" />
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

        <!-- Row 6: mOWL Ontological Binding + Add Button -->
        <div class="row" style="margin-bottom:12px;gap:6px;padding-top:6px;border-top:1px solid var(--td-border);">
          <select id="lx-onto-cls" style="flex:1.2;max-width:300px;">${getOwlDropdownHtml('class', '')}</select>
          <select id="lx-onto-prop" style="flex:1;max-width:260px;">${getOwlDropdownHtml('property', '')}</select>
          <button type="button" class="btn" id="lx-add" style="margin-left:auto;">+ Add & Sync Parser + mOWL</button>
        </div>

        <!-- Filter Bar -->
        <div class="row" style="margin-bottom:8px;">
          <input id="lx-search" value="${escapeHtml(searchQuery)}" placeholder="Filter lexicon by form, variant, environment, POS, gloss, definition, or OWL class..." style="flex:1;" />
        </div>

        <table>
          <thead>
            <tr>
              <th>Form & Conditioned Variants</th>
              <th>ElType / Attach</th>
              <th>POS & RRG Node</th>
              <th>Gloss Specs & mOWL</th>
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
                const extraParts = [
                  gs.grammaticalClass ? `CLS:${gs.grammaticalClass}` : '',
                  gs.person ? `PER:${gs.person}` : '',
                  gs.number ? `NUM:${gs.number}` : '',
                  gs.numeralClassifier ? `CLF:${gs.numeralClassifier}` : '',
                  gs.alignmentOrCase ? `CASE:${gs.alignmentOrCase}` : ''
                ].filter(Boolean);
                const isAddingVarHere = addingVarIdx === origIdx;
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(w.form)}</strong>
                      ${w.ipa ? `<span class="mono" style="font-size:11px;color:var(--muted);"> ${escapeHtml(w.ipa)}</span>` : ''}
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
                      ${w.ontoClass ? `<div style="margin-top:2px;"><span class="pill" style="font-size:10px;">🧠 ${escapeHtml(w.ontoClass)}</span></div>` : ''}
                      ${w.ontoProperty ? `<div style="margin-top:2px;"><span class="pill" style="font-size:10px;">🔗 ${escapeHtml(w.ontoProperty)}</span></div>` : ''}
                    </td>
                    <td>
                      <div class="mono" style="font-weight:700;">${escapeHtml(w.gloss)}</div>
                      ${w.definition ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHtml(w.definition)}</div>` : ''}
                    </td>
                    <td>
                      <div class="row" style="gap:4px;">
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

    body.querySelector('#lx-search').oninput = (e) => {
      searchQuery = e.target.value;
      render(body, cl, callbacks);
    };

    body.querySelector('#lx-add').onclick = () => {
      const form = body.querySelector('#lx-form').value.trim();
      const gloss = body.querySelector('#lx-gloss').value.trim();
      if (!form || !gloss) return;

      const definition = body.querySelector('#lx-definition').value.trim();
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
      if (ontoClass) rows.push({ attr: 'OWL-CLASS', valType: 'atom', value: ontoClass });
      if (avmExtraPath && avmExtraVal) {
        rows.push({
          attr: avmExtraPath.toUpperCase(),
          valType: avmExtraVal.startsWith('<') ? 'list' : 'atom',
          value: avmExtraVal
        });
      }

      const entry = {
        id: `lx-${Date.now()}`,
        form,
        lemma: form.replace(/^-+|-+$|^=+|=+$/g, ''),
        ipa: body.querySelector('#lx-ipa').value.trim(),
        variants,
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