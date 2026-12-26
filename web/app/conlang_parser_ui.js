// web/app/conlang_parser_ui.js
// File 5 of 5: Multi-Level Conlang & Language Parser UI
// Unites:
//   - Multilevel Parse & Translation (phonetic/prosodic/boundary stream, morphemes,
//     alignment-tier badges, semantic-domain/reversal links, guardrailReport badge,
//     "Send Parse Tree to Visual Syntax Creator", gloss, translation, RRG tree)
//   - Embedded Visual Syntax Creator (VisualSyntaxStudio: HPSG, RRG, MP/PSG, CCG,
//     Pregroup, Montague <e,t>, CxG + LaTeX + Compile & Push to Parser)
//   - Phonology, Allophones & Prosody Rules (ConlangPhonologyFst)
//   - Idioms, Constructions, Speech Acts & Bidirectional HPSG Grammatical,
//     Phonotactic & Information-Structural Constraints (with "Edit in Visual Syntax Creator")
//   - Dual Vector Trainer: Regular Word Embeddings (ConlangParserCore) + mOWL Ontology Trainer (MowlTrainerUI)
//   - mOWL Manual Ontological Annotator (MowlAnnotatorUI)

window.ConlangParserUI = (() => {
  let activeSubView = 'parse'; // 'parse' | 'visual-syntax' | 'phon-prag' | 'constraints' | 'embeddings' | 'mowl-annotate'
  let pendingVisualDoc = null;
  let activeStudioCtrl = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getOpts() {
    if (window.ConlangLexiconUI?.PARSER_OPTIONS) return window.ConlangLexiconUI.PARSER_OPTIONS;
    return {
      elementTypes: [['pos', 'POS'], ['affix', 'Affix'], ['clitic', 'Clitic'], ['particle', 'Particle'], ['marker', 'Marker']],
      attachments: [['', 'Attachment: Any'], ['prefix', 'prefix'], ['suffix', 'suffix'], ['enclitic', 'enclitic'], ['proclitic', 'proclitic']],
      posTags: [['N', 'N'], ['PRON', 'PRON'], ['V', 'V'], ['ADJ', 'ADJ'], ['ADV', 'ADV'], ['ADP', 'ADP'], ['PTCL', 'PTCL'], ['MRK', 'MRK']],
      rrgNodes: [['', 'RRG Node: Any'], ['NP', 'NP'], ['RP', 'RP'], ['NUC', 'NUC'], ['PP', 'PP'], ['MOD', 'MOD'], ['ADV', 'ADV'], ['OP', 'OP'], ['CLM', 'CLM'], ['PrCS', 'PrCS'], ['PoCS', 'PoCS']],
      rrgLayers: [['CORE', 'CORE'], ['NUCLEUS', 'NUCLEUS'], ['CLAUSE', 'CLAUSE'], ['PERIPHERY', 'PERIPHERY'], ['SLOT', 'SLOT'], ['OPERATOR', 'OPERATOR']],
      avmSorts: [['', 'AVM Sort: Auto'], ['word', 'word'], ['sign', 'sign'], ['rrg-sign', 'rrg-sign']],
      avmPaths: [['', 'AVM Attr: None'], ['HEAD', 'HEAD'], ['POS', 'POS'], ['RRG-NODE', 'RRG-NODE'], ['CASE', 'CASE'], ['VAL|COMPS', 'VAL|COMPS']],
      avmValues: [['', 'AVM Val: None'], ['noun', 'noun'], ['verb', 'verb'], ['< NP >', '< NP >'], ['erg', 'erg'], ['abs', 'abs']],
      relativePositions: [['', 'Clause Pos: Any'], ['CLAUSE_INITIAL', 'CLAUSE_INITIAL'], ['CLAUSE_FINAL', 'CLAUSE_FINAL'], ['BEFORE_NUCLEUS', 'BEFORE_NUCLEUS'], ['AFTER_NUCLEUS', 'AFTER_NUCLEUS']]
    };
  }

  function renderOptions(pairs, selectedVal = '') {
    if (window.ConlangLexiconUI?.renderOptions) {
      return window.ConlangLexiconUI.renderOptions(pairs, selectedVal);
    }
    return (pairs || [])
      .map(([v, l]) => `<option value="${escapeHtml(v)}" ${String(v) === String(selectedVal) ? 'selected' : ''}>${escapeHtml(l)}</option>`)
      .join('');
  }

  function renderRrgTreeHtml(treeNode) {
    if (!treeNode) return '';
    const kids = treeNode.children || [];
    return `
      <div class="mono" style="margin-top:4px;padding-left:10px;border-left:2px solid #0ea5e9;font-size:11px;">
        <div><strong>${escapeHtml(treeNode.label)}</strong>${treeNode.gloss ? ` [${escapeHtml(treeNode.gloss)}]` : ''}${treeNode.surface ? ` ← "${escapeHtml(treeNode.surface)}"` : ''}${treeNode.stemName ? ` <span class="pill" style="font-size:9.5px;">STEM:${escapeHtml(treeNode.stemName)}</span>` : ''}</div>
        ${kids.map(renderRrgTreeHtml).join('')}
      </div>
    `;
  }

  function findReversalsForToken(parser, tok) {
    const targetLemma = String(tok?.lemma || tok?.surface || '').toLowerCase();
    const entry = (parser?.lexicon || []).find(
      (lx) => String(lx.lemma || '').toLowerCase() === targetLemma || String(lx.form || '').toLowerCase() === targetLemma
    );
    const revs = (entry?.flexMeta?.senses || [])
      .flatMap((s) => (s.reversals || []).map((r) => ({ lang: r.lang || 'en', form: r.form })))
      .filter((r) => r.form);
    const seen = new Set();
    return revs.filter((r) => {
      const k = `${r.lang}:${r.form}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function formatAlignmentBadgeHtml(tok) {
    const al = tok?.alignment;
    const phones = Array.isArray(tok?.phoneAlignments) ? tok.phoneAlignments : [];
    const parts = [];
    if (al && (al.xmin !== null || al.xmax !== null)) {
      const conf = al.confidence !== null && al.confidence !== undefined ? ` (${Math.round(al.confidence * 100)}%)` : '';
      parts.push(`<span class="pill" style="font-size:10px;">⏱ ${escapeHtml(`${al.xmin ?? '?'}–${al.xmax ?? '?'}s${conf}`)}</span>`);
    }
    if (phones.length) {
      const pSummary = phones.map((p) => `${p.unit}[${p.xmin}–${p.xmax}]`).join(' ');
      parts.push(`<div class="mono" style="font-size:10px;color:var(--muted);margin-top:2px;">phones: ${escapeHtml(pSummary)}</div>`);
    }
    return parts.join('') || '<span style="color:var(--muted);font-size:11px;">—</span>';
  }

  function buildDocFromConstraint(constraint, domain, cl, parser, scopeKey) {
    const S = window.VisualSyntaxSchema;
    if (!S) return null;

    // 1. Check if the source SyntaxDocument already exists on cl or parser
    const allSaved = [...(cl?.syntaxDocuments || []), ...(parser?.syntaxDocuments || [])];
    if (constraint?.sourceDocId) {
      const found = allSaved.find((d) => d.id === constraint.sourceDocId);
      if (found) return S.deepClone(found);
    }

    // 2. Otherwise synthesize an editable HPSG SyntaxDocument representing this constraint
    const rows = [];
    if (domain === 'phonotactics') {
      if (constraint.syllableTemplate) rows.push({ attr: 'PHON|SYLL', valType: 'atom', value: constraint.syllableTemplate });
      if (constraint.onsetConstraint) rows.push({ attr: 'PHON|ONSET', valType: 'atom', value: constraint.onsetConstraint });
      if (constraint.codaConstraint) rows.push({ attr: 'PHON|CODA', valType: 'atom', value: constraint.codaConstraint });
      if (constraint.harmonyRule) rows.push({ attr: 'PHON|HARMONY', valType: 'atom', value: constraint.harmonyRule });
      if (!rows.length) rows.push({ attr: 'PHON|SYLL', valType: 'atom', value: '(C)V(C)' });
    } else if (domain === 'info-structure') {
      const role = constraint.role || 'FOCUS';
      rows.push({ attr: `INFO-STR|${role}`, valType: 'atom', value: '+', tag: '2' });
      if (constraint.requiresSlashBinding) rows.push({ attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ [2] }' });
      if (constraint.requiredProsody) rows.push({ attr: 'PHON|PROSODY', valType: 'atom', value: constraint.requiredProsody });
    } else {
      if (constraint.avm?.rows?.length) {
        rows.push(...constraint.avm.rows);
      } else {
        if (constraint.headValue || constraint.targetPos) {
          rows.push({ attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: constraint.headValue || String(constraint.targetPos).toLowerCase() });
        }
        if (constraint.valSubj?.length) {
          rows.push({ attr: 'SYNSEM|LOC|CAT|VAL|SUBJ', valType: 'list', value: `< ${constraint.valSubj.join(', ')} >` });
        }
        if (constraint.valComps?.length) {
          rows.push({ attr: 'SYNSEM|LOC|CAT|VAL|COMPS', valType: 'list', value: `< ${constraint.valComps.join(', ')} >` });
        }
        if (constraint.requiredFeatures?.length) {
          rows.push({ attr: 'FEATURES', valType: 'list', value: `< ${constraint.requiredFeatures.join(', ')} >` });
        }
        if (constraint.requiredStemName) {
          rows.push({ attr: 'STEM', valType: 'atom', value: constraint.requiredStemName });
        }
      }
    }

    const rootNode = S.createNode({
      id: `cnode-${Date.now()}`,
      label: constraint.name || 'HPSG Constraint',
      hpsgRole: 'Constraint',
      avm: S.createAvm(
        domain === 'phonotactics' ? 'phon-constraint' : domain === 'info-structure' ? 'info-str-constraint' : (constraint.avm?.type || 'sign'),
        rows
      )
    });

    return S.createDocument({
      id: constraint.sourceDocId || S.nextId('sdoc'),
      title: constraint.name || 'Edited Constraint',
      formalism: 'hpsg',
      scopeKey,
      languageCode: parser?.languageCode || cl?.parserCode || '',
      rootId: rootNode.id,
      nodes: [rootNode],
      edges: [],
      constraintMeta: S.createConstraintMeta({
        isConstraint: true,
        domain,
        operator: constraint.operator || 'REQUIRE',
        name: constraint.name || '',
        targetPos: constraint.targetPos || null,
        targetSyntacticNode: constraint.targetSyntacticNode || null,
        targetRrgLayer: constraint.targetRrgLayer || null,
        relativePos: constraint.relativePos || constraint.position || null,
        requiredFeatures: constraint.requiredFeatures || [],
        forbiddenFeatures: constraint.forbiddenFeatures || [],
        requiredStemName: constraint.requiredStemName || null,
        phonotacticPattern: constraint.pattern || '',
        infoStructRole: constraint.role || '',
        weight: constraint.weight ?? 2.0,
        enabled: constraint.enabled !== false,
        repairHint: constraint.repairHint || ''
      })
    });
  }

  function renderGuardrailBadgeHtml(guardrailReport) {
    if (!guardrailReport) return '';
    const activeTotal = guardrailReport.activeCounts?.total ??
      ((guardrailReport.activeCounts?.grammar || 0) +
       (guardrailReport.activeCounts?.phonotactics || 0) +
       (guardrailReport.activeCounts?.infoStructure || 0));
    const viols = Array.isArray(guardrailReport.violations) ? guardrailReport.violations : [];
    const passed = guardrailReport.passed !== false && viols.length === 0;

    const pillStyle = passed
      ? 'background:#dcfce7;color:#166534;border:1px solid #86efac;'
      : 'background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;';
    const pillLabel = passed
      ? `✅ Guardrails Passed (${activeTotal} active)`
      : `⚠️ ${viols.length} Guardrail Violation${viols.length === 1 ? '' : 's'} (${activeTotal} active)`;

    return `
      <div style="margin-bottom:8px;">
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="pill" style="${pillStyle}font-weight:700;font-size:11px;">${pillLabel}</span>
          <div class="row" style="gap:5px;align-items:center;">
            <select id="ps-send-formalism" style="font-size:11px;">
              <option value="rrg">RRG</option>
              <option value="hpsg">HPSG</option>
              <option value="mp">MP / PSG</option>
              <option value="ccg">CCG</option>
              <option value="pregroup">Pregroup</option>
              <option value="montague">Montague <e,t></option>
              <option value="cxg">CxG</option>
            </select>
            <button type="button" class="btn secondary" id="ps-send-vss" style="padding:3px 9px;font-size:11px;">🌳 Send Parse Tree to Visual Syntax Creator</button>
          </div>
        </div>
        ${
          viols.length
            ? `<div style="margin-top:6px;padding:7px 10px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;font-size:11.5px;color:#991b1b;">
                 ${viols
                   .map(
                     (v) => `
                   <div style="margin-bottom:3px;">
                     <span class="pill" style="font-size:9.5px;background:#fee2e2;color:#991b1b;">${escapeHtml((v.domain || 'grammar').toUpperCase())}</span>
                     <strong>${escapeHtml(v.constraintName || v.constraintId || 'Constraint')}:</strong>
                     ${escapeHtml(v.message)}
                     ${v.repairHint ? `<em style="color:#7f1d1d;"> (Hint: ${escapeHtml(v.repairHint)})</em>` : ''}
                   </div>`
                   )
                   .join('')}
               </div>`
            : ''
        }
      </div>
    `;
  }

  function renderParseResultHtml(res, ontoRes, clName, parser = null) {
    if (!res) {
      return `<p style="color:var(--muted);font-size:12px;">Enter a sentence in <strong>${escapeHtml(clName)}</strong> to segment phonetically & morphologically, mark tone/stress/prosody/boundaries, decode idioms & speech acts, verify HPSG guardrails, gloss, and translate.</p>`;
    }

    const ontoByIdx = new Map((ontoRes?.tokens || []).map((t) => [t.index, t]));
    const spans = res.spans || { idioms: [], constructions: [], speechActs: [] };
    const topDomains = Array.isArray(res.semanticDomains) ? res.semanticDomains : [];
    const alignCount = (res.alignments || []).length;

    return `
      ${renderGuardrailBadgeHtml(res.guardrailReport)}
      <div class="mono" style="padding:10px 12px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;font-size:12px;margin-bottom:10px;line-height:1.55;">
        <div><strong>Input:</strong> ${escapeHtml(res.input)}</div>
        <div><strong>Phonetic / Prosody / Boundaries:</strong> ${escapeHtml(res.phoneticSegmentation || '')}</div>
        <div><strong>Morpheme Segmentation:</strong> ${escapeHtml(res.morphemeLine || '')}</div>
        <div><strong>Interlinear Gloss:</strong> ${escapeHtml(res.glossLine || '')}</div>
        <div style="color:#10b981;"><strong>Translation:</strong> ${escapeHtml(res.translationLine || '')}</div>
        <div style="margin-top:6px;">
          <strong>Speech Act:</strong> ${(spans.speechActs || []).map((s) => `${escapeHtml(s.name)} (${escapeHtml(s.illocution)})`).join(', ') || 'Declarative'}
          ${(spans.idioms || []).length ? ` • <strong>Idioms:</strong> ${spans.idioms.map((m) => `"${escapeHtml(m.phrase)}" → ${escapeHtml(m.meaning)}`).join('; ')}` : ''}
          ${(spans.constructions || []).length ? ` • <strong>Constructions:</strong> ${spans.constructions.map((c) => escapeHtml(c.name)).join(', ')}` : ''}
          ${alignCount ? ` • <span class="pill" style="font-size:10px;">🎧 ${alignCount} Alignment Span(s)</span>` : ''}
        </div>
        ${
          topDomains.length
            ? `<div style="margin-top:4px;"><strong>FLEx Semantic Domains:</strong> ${topDomains.map((d) => `<span class="pill" style="font-size:10px;">${escapeHtml([d.code, d.name].filter(Boolean).join(' '))}${d.owlClass ? ` → ${escapeHtml(d.owlClass)}` : ''}</span>`).join(' ')}</div>`
            : ''
        }
        <div style="margin-top:6px;"><strong>RRG Layered Derivation Tree:</strong></div>
        ${renderRrgTreeHtml(res.syntaxTree)}
      </div>

      <div style="overflow:auto;">
        <table>
          <thead>
            <tr>
              <th>Token</th>
              <th>IPA / Syllables</th>
              <th>Tone / Stress / Prosody</th>
              <th>Morphemes & Stem</th>
              <th>POS / RRG</th>
              <th>Gloss & Reversals</th>
              <th>Alignment Tier</th>
              <th>SemDom & mOWL</th>
              <th>Emb / Score</th>
            </tr>
          </thead>
          <tbody>
            ${(res.tokens || [])
              .filter((t) => t.pos !== 'PUNCT')
              .map((t) => {
                const ot = ontoByIdx.get(t.index);
                const ph = t.phonology || {};
                const semDoms = Array.isArray(t.semanticDomains) && t.semanticDomains.length
                  ? t.semanticDomains
                  : (res.semanticDomains || []).filter((d) => d.owlClass && d.owlClass === ot?.ontoClass);
                const revs = findReversalsForToken(parser, t);
                const tokViols = Array.isArray(t.constraintViolations) ? t.constraintViolations : [];
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(t.surface)}</strong>
                      ${tokViols.length ? `<div style="margin-top:2px;"><span class="pill" style="font-size:9.5px;background:#fee2e2;color:#991b1b;" title="${escapeHtml(tokViols.map((v) => v.message || v).join('; '))}">⚠ ${tokViols.length}</span></div>` : ''}
                    </td>
                    <td class="mono" style="font-size:11px;">${escapeHtml(ph.ipa || t.surface)}<br/><span style="color:var(--muted);">${escapeHtml((ph.syllables || []).join('·'))}</span></td>
                    <td class="mono" style="font-size:11px;">${escapeHtml([ph.tone, ph.stress, ph.prosody].filter(Boolean).join(' / ') || '—')}</td>
                    <td class="mono">
                      ${escapeHtml((t.morphemes || []).join('-'))}
                      ${t.stemName ? `<div style="margin-top:2px;"><span class="pill" style="font-size:9.5px;">STEM:${escapeHtml(t.stemName)}</span></div>` : ''}
                    </td>
                    <td class="mono" style="font-size:11px;">${escapeHtml(t.pos)} / ${escapeHtml(t.syntacticNode)}</td>
                    <td class="mono">
                      <div>${escapeHtml((t.glossParts || []).join('.'))}</div>
                      ${
                        revs.length
                          ? `<div style="margin-top:2px;font-size:10.5px;">${revs.map((r) => `<a href="#flex-rev-${escapeHtml(r.form.toLowerCase())}" class="cp-rev-link" data-rev="${escapeHtml(r.form)}" style="color:#0284c7;text-decoration:underline;">↩ ${escapeHtml(r.form)} (${escapeHtml(r.lang)})</a>`).join(', ')}</div>`
                          : ''
                      }
                    </td>
                    <td>${formatAlignmentBadgeHtml(t)}</td>
                    <td class="mono" style="font-size:10.5px;">
                      ${semDoms.map((d) => `<div style="margin-bottom:2px;"><span class="pill" style="font-size:9.5px;">🌐 ${escapeHtml([d.code, d.name].filter(Boolean).join(' '))}</span></div>`).join('')}
                      ${ot?.ontoClass ? `<span class="pill" style="font-size:9.5px;">🧠 ${escapeHtml(ot.ontoClass)}</span>` : (!semDoms.length ? '—' : '')}
                    </td>
                    <td class="mono" style="font-size:11px;">+${t.embeddingInfluence || 0} / <strong>${t.score}</strong></td>
                  </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function render(body, cl, callbacks = {}) {
    if (!body || !cl) return;
    if (activeStudioCtrl) {
      activeStudioCtrl.destroy?.();
      activeStudioCtrl = null;
    }

    const core = window.ConlangParserCore;
    const phonApi = window.ConlangPhonologyFst;
    const morphApi = window.ConlangMorphLexiconFst;
    const pragApi = window.ConlangPragmaticsGrammarFst;

    const parser = callbacks.ensureParser
      ? callbacks.ensureParser(cl)
      : core?.getParserForConlang?.(cl.id, { name: cl.name });

    if (!core || !parser) {
      body.innerHTML = `<div class="card"><p style="color:var(--muted);">ConlangParserCore is not loaded on <code>window</code>.</p></div>`;
      return;
    }

    if (callbacks.initialSubView) {
      activeSubView = callbacks.initialSubView;
      callbacks.initialSubView = null;
    }
    if (callbacks.initialVisualDoc) {
      pendingVisualDoc = callbacks.initialVisualDoc;
      callbacks.initialVisualDoc = null;
    }

    // Sync lexicon items into ConlangMorphLexiconFst if needed
    if (morphApi?.addLexeme) {
      for (const lx of cl.lexicon || []) {
        morphApi.addLexeme(parser, lx);
      }
    }

    const persist = () => {
      if (callbacks.persistParser) callbacks.persistParser(cl, parser);
      else {
        cl.parserState = parser;
        window.StudioStore?.commit?.();
      }
      callbacks.onParserChanged?.();
    };

    const workspaceType = callbacks.workspaceType || 'conlang';
    const scopeKey =
      callbacks.scopeKey ||
      window.MowlCorpusStore?.makeScopeKey?.(workspaceType === 'language' ? 'lang' : 'conlang', cl.id) ||
      `${workspaceType === 'language' ? 'lang' : 'conlang'}:${cl.id}`;
    const embVocab = Object.keys(parser.embeddings?.vectors || {}).length;
    const totalConstraints =
      (parser.hpsgAvmConstraints?.length || 0) +
      (parser.phonotacticsConstraints?.length || 0) +
      (parser.infoStructConstraints?.length || 0) +
      (parser.rrgPatterns?.length || 0);
    const savedSyntaxCount = (cl.syntaxDocuments?.length || parser.syntaxDocuments?.length || 0);

    body.innerHTML = `
      <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid #7c3aed;">
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <div class="row" style="gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn ${activeSubView === 'parse' ? '' : 'ghost'}" data-psub="parse">🔎 Multilevel Parse & Translate</button>
            <button type="button" class="btn ${activeSubView === 'visual-syntax' ? '' : 'ghost'}" data-psub="visual-syntax">🌳 Visual Syntax Creator (${savedSyntaxCount})</button>
            <button type="button" class="btn ${activeSubView === 'phon-prag' ? '' : 'ghost'}" data-psub="phon-prag">🔊 Phonemes, Idioms & Speech Acts (${(parser.phonemes?.length || 0) + (parser.idioms?.length || 0) + (parser.constructions?.length || 0)})</button>
            <button type="button" class="btn ${activeSubView === 'constraints' ? '' : 'ghost'}" data-psub="constraints">⚖️ HPSG & RRG Constraints (${totalConstraints})</button>
            <button type="button" class="btn ${activeSubView === 'embeddings' ? '' : 'ghost'}" data-psub="embeddings">🧬 Train Word & mOWL Vectors (${embVocab})</button>
            <button type="button" class="btn ${activeSubView === 'mowl-annotate' ? '' : 'ghost'}" data-psub="mowl-annotate">🏷️ mOWL Annotator</button>
          </div>
          <span class="pill">Multilevel FST • ${escapeHtml(cl.name)}</span>
        </div>
      </div>
      <div id="cp-sub-host"></div>
    `;

    body.querySelectorAll('[data-psub]').forEach((btn) => {
      btn.onclick = () => {
        activeSubView = btn.dataset.psub;
        render(body, cl, callbacks);
      };
    });

    const host = body.querySelector('#cp-sub-host');

    // ==================== 1. MULTILEVEL PARSE & TRANSLATE ====================
    if (activeSubView === 'parse') {
      const lastSentence = cl._lastParsedSentence || parser.corpusTexts?.[0]?.text || '';
      const lastAlignments = Array.isArray(cl._lastAlignments) ? cl._lastAlignments : [];
      let currentParseRes = lastSentence ? core.parseMultilevel(parser, lastSentence, { alignments: lastAlignments }) : null;
      const ontoRes =
        currentParseRes && window.MowlSemanticParser?.parseSentenceOntologically
          ? window.MowlSemanticParser.parseSentenceOntologically(scopeKey, lastSentence, currentParseRes, null, { autoTrain: true })
          : null;

      host.innerHTML = `
        <div class="card" style="border-left:4px solid #10b981;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">🔎 Multilevel Phonetic, Morphemic, Prosodic & Syntactic Parser — ${escapeHtml(cl.name)}</h3>
            <span class="pill">Word Embeddings: ${embVocab} terms</span>
          </div>
          <div class="row" style="margin-bottom:6px;gap:6px;">
            <input id="ps-sentence" value="${escapeHtml(lastSentence)}" placeholder="Type a sentence in ${escapeHtml(cl.name)}..." style="flex:1;" />
            <button type="button" class="btn" id="ps-run">Parse & Translate</button>
          </div>
          <div class="row" style="margin-bottom:10px;gap:6px;">
            <input id="ps-alignments" class="mono" value="${escapeHtml(lastAlignments.length ? JSON.stringify(lastAlignments) : '')}" placeholder="Optional word/phone alignment JSON (e.g. [{"unit":"tok","kind":"word","xmin":0,"xmax":0.5}])" style="flex:1;font-size:11px;" />
          </div>
          <div id="ps-output">${renderParseResultHtml(currentParseRes, ontoRes, cl.name, parser)}</div>
        </div>
      `;

      const bindParseOutputEvents = () => {
        host.querySelectorAll('.cp-rev-link').forEach((a) => {
          a.onclick = (e) => {
            e.preventDefault();
            const rev = a.dataset.rev || '';
            if (callbacks.onOpenReversal) callbacks.onOpenReversal(rev);
            else if (window.FlexDictionaryUI?.render) {
              const revHost = document.createElement('div');
              host.appendChild(revHost);
              window.FlexDictionaryUI.render(revHost, cl, callbacks);
            }
          };
        });

        const sendBtn = host.querySelector('#ps-send-vss');
        if (sendBtn && currentParseRes) {
          sendBtn.onclick = () => {
            const chosenForm = host.querySelector('#ps-send-formalism')?.value || 'rrg';
            const projected =
              currentParseRes.syntaxTreesByFormalism?.[chosenForm] ||
              currentParseRes.syntaxTreesByFormalism?.rrg ||
              currentParseRes.syntaxTreesByFormalism?.hpsg ||
              null;
            if (projected) {
              pendingVisualDoc = projected;
              activeSubView = 'visual-syntax';
              render(body, cl, callbacks);
            }
          };
        }
      };
      bindParseOutputEvents();

      host.querySelector('#ps-run').onclick = () => {
        const sent = host.querySelector('#ps-sentence').value.trim();
        if (!sent) return;
        let alignArr = [];
        const rawAlign = host.querySelector('#ps-alignments')?.value?.trim() || '';
        if (rawAlign) {
          try {
            const parsedAlign = JSON.parse(rawAlign);
            if (Array.isArray(parsedAlign)) alignArr = parsedAlign;
          } catch {
            // ignore malformed JSON
          }
        }
        cl._lastParsedSentence = sent;
        cl._lastAlignments = alignArr;
        currentParseRes = core.parseMultilevel(parser, sent, { alignments: alignArr });
        const nextOnto = window.MowlSemanticParser?.parseSentenceOntologically
          ? window.MowlSemanticParser.parseSentenceOntologically(scopeKey, sent, currentParseRes, null, { autoTrain: true })
          : null;
        host.querySelector('#ps-output').innerHTML = renderParseResultHtml(currentParseRes, nextOnto, cl.name, parser);
        bindParseOutputEvents();
      };
      return;
    }

    // ==================== 2. VISUAL SYNTAX CREATOR (ALL 7 FORMALISMS) ====================
    if (activeSubView === 'visual-syntax') {
      if (!window.VisualSyntaxStudio?.render) {
        host.innerHTML = `<div class="card"><p style="color:var(--muted);">VisualSyntaxStudio is not loaded on <code>window</code>.</p></div>`;
        return;
      }
      const docToLoad = pendingVisualDoc;
      pendingVisualDoc = null;
      activeStudioCtrl = window.VisualSyntaxStudio.render(host, {
        workspaceType,
        scopeKey,
        targetObject: cl,
        parser,
        initialDoc: docToLoad || undefined,
        onConstraintCompiled: () => {
          persist();
          window.StudioStore?.saveNow?.();
        },
        onSave: () => {
          persist();
        }
      });
      return;
    }

    // ==================== 3. PHONEMES, ALLOPHONES, IDIOMS, CONSTRUCTIONS & SPEECH ACTS ====================
    if (activeSubView === 'phon-prag') {
      host.innerHTML = `
        <div class="grid-2" style="align-items:start;">
          <div class="card" style="border-left:4px solid #0284c7;">
            <h3 style="margin-top:0;">🔊 Phonemes, Allophones & Prosody (${(parser.phonemes || []).length})</h3>
            <div class="row" style="gap:5px;margin-bottom:6px;flex-wrap:wrap;">
              <input id="ph-ipa" class="mono" placeholder="Phoneme IPA (e.g. p)" style="width:110px;" />
              <input id="ph-allo" class="mono" placeholder="Allophones (e.g. pʰ, b)" style="flex:1;" />
              <input id="ph-env" class="mono" placeholder="Env (e.g. V_V)" style="width:105px;" />
              <button type="button" class="btn" id="ph-add">+ Phoneme</button>
            </div>
            <div style="max-height:140px;overflow:auto;margin-bottom:10px;">
              ${(parser.phonemes || [])
                .map(
                  (p, i) => `<div class="row" style="justify-content:space-between;font-size:12px;padding:3px 0;border-bottom:1px solid var(--td-border);">
                    <span class="mono">/${escapeHtml(p.ipa)}/ → [${escapeHtml((p.allophones || []).map((a) => `${a.form}${a.env ? `@${a.env}` : ''}`).join(', ') || p.ipa)}]</span>
                    <button type="button" class="btn danger ph-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || '<div style="font-size:11.5px;color:var(--muted);">No phonemes registered in parser yet.</div>'}
            </div>

            <div class="row" style="gap:5px;margin-bottom:6px;flex-wrap:wrap;">
              <input id="pr-pat" class="mono" placeholder="Prosody/Tone regex" style="flex:1;" />
              <input id="pr-tone" placeholder="Tone" style="width:75px;" />
              <input id="pr-stress" placeholder="Stress" style="width:80px;" />
              <button type="button" class="btn secondary" id="pr-add">+ Prosody</button>
            </div>
            <div style="font-size:11.5px;color:var(--muted);">
              ${(parser.prosodyRules || []).map((r) => `<div>• <code>${escapeHtml(r.pattern)}</code> → tone:${escapeHtml(r.tone)} stress:${escapeHtml(r.stress)}</div>`).join('') || 'Default syllable/cadence prosody active.'}
            </div>
          </div>

          <div>
            <div class="card" style="border-left:4px solid #10b981;">
              <h3 style="margin-top:0;">🧩 Idioms & Multi-Word Phrases (${(parser.idioms || []).length})</h3>
              <div class="row" style="gap:5px;margin-bottom:6px;flex-wrap:wrap;">
                <input id="idm-phrase" placeholder="Idiom / Phrase *" style="flex:1;" />
                <input id="idm-mean" placeholder="Meaning / Translation *" style="flex:1;" />
                <button type="button" class="btn" id="idm-add">+ Idiom</button>
              </div>
              ${(parser.idioms || [])
                .map(
                  (m, i) => `<div class="row" style="justify-content:space-between;font-size:12px;padding:3px 0;border-bottom:1px solid var(--td-border);">
                    <span>"<strong>${escapeHtml(m.phrase)}</strong>" → ${escapeHtml(m.meaning)}</span>
                    <button type="button" class="btn danger idm-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || '<div style="font-size:11.5px;color:var(--muted);">No idioms added yet.</div>'}
            </div>

            <div class="card" style="border-left:4px solid #f59e0b;">
              <h3 style="margin-top:0;">📐 Constructions & 💬 Speech Acts (${(parser.constructions || []).length + (parser.speechActs || []).length})</h3>
              <div class="row" style="gap:5px;margin-bottom:6px;flex-wrap:wrap;">
                <input id="cxn-name" placeholder="Construction name" style="width:130px;" />
                <input id="cxn-slots" class="mono" placeholder="Slots (e.g. NP NUC NP)" style="flex:1;" />
                <button type="button" class="btn" id="cxn-add">+ Cxn</button>
              </div>
              <div class="row" style="gap:5px;margin-bottom:8px;flex-wrap:wrap;">
                <input id="sa-name" placeholder="Speech act" style="width:115px;" />
                <input id="sa-illoc" placeholder="Illocution (QUESTION)" style="width:120px;" />
                <input id="sa-trig" placeholder="Trigger/prosody" style="flex:1;" />
                <button type="button" class="btn secondary" id="sa-add">+ Speech Act</button>
              </div>
              <div style="font-size:11.5px;">
                ${(parser.constructions || []).map((c) => `<div>📐 <strong>${escapeHtml(c.name)}</strong>: <code>${escapeHtml(c.slots.join(' '))}</code></div>`).join('')}
                ${(parser.speechActs || []).map((s) => `<div>💬 <strong>${escapeHtml(s.name)}</strong> [${escapeHtml(s.illocution)}] triggers: ${escapeHtml((s.triggers || []).join(', '))}</div>`).join('')}
              </div>
            </div>
          </div>
        </div>
      `;

      host.querySelector('#ph-add').onclick = () => {
        const ipa = host.querySelector('#ph-ipa').value.trim();
        if (!ipa || !phonApi) return;
        const env = host.querySelector('#ph-env').value.trim();
        const allos = host.querySelector('#ph-allo').value.split(',').map((s) => s.trim()).filter(Boolean).map((form) => ({ form, env }));
        phonApi.addPhoneme(parser, { ipa, allophones: allos });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      host.querySelectorAll('.ph-del').forEach((btn) => {
        btn.onclick = () => { parser.phonemes.splice(Number(btn.dataset.i), 1); persist(); window.StudioStore?.saveNow?.(); render(body, cl, callbacks); };
      });
      host.querySelector('#pr-add').onclick = () => {
        const pattern = host.querySelector('#pr-pat').value.trim();
        if (!pattern || !phonApi) return;
        phonApi.addProsodyRule(parser, { pattern, tone: host.querySelector('#pr-tone').value.trim(), stress: host.querySelector('#pr-stress').value.trim() });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      host.querySelector('#idm-add').onclick = () => {
        const phrase = host.querySelector('#idm-phrase').value.trim();
        const meaning = host.querySelector('#idm-mean').value.trim();
        if (!phrase || !meaning || !pragApi) return;
        pragApi.addIdiom(parser, { phrase, meaning });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      host.querySelectorAll('.idm-del').forEach((btn) => {
        btn.onclick = () => { parser.idioms.splice(Number(btn.dataset.i), 1); persist(); window.StudioStore?.saveNow?.(); render(body, cl, callbacks); };
      });
      host.querySelector('#cxn-add').onclick = () => {
        const slots = host.querySelector('#cxn-slots').value.trim();
        if (!slots || !pragApi) return;
        pragApi.addConstruction(parser, { name: host.querySelector('#cxn-name').value.trim() || slots, slots });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      host.querySelector('#sa-add').onclick = () => {
        const name = host.querySelector('#sa-name').value.trim();
        if (!name || !pragApi) return;
        pragApi.addSpeechAct(parser, { name, illocution: host.querySelector('#sa-illoc').value.trim() || 'DIRECTIVE', triggers: host.querySelector('#sa-trig').value });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      return;
    }

    // ==================== 4. BIDIRECTIONAL HPSG GRAMMATICAL, PHONOTACTIC & INFO-STRUCT CONSTRAINTS ====================
    if (activeSubView === 'constraints') {
      const opts = getOpts();
      const gramList = parser.hpsgAvmConstraints || [];
      const phonList = parser.phonotacticsConstraints || [];
      const infoList = parser.infoStructConstraints || [];

      host.innerHTML = `
        <div class="card" style="border-left:4px solid #7c3aed;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
            <h3 style="margin:0;">⚖️ Grammatical HPSG & RRG Constraints (${gramList.length})</h3>
            <button type="button" class="btn secondary" id="hc-open-vss-new" style="padding:3px 9px;font-size:11px;">🌳 Author New Constraint in Visual Syntax Creator</button>
          </div>
          <div class="row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap;">
            <input id="hc-name" placeholder="Constraint Name *" style="flex:1;min-width:150px;" />
            <select id="hc-op">
              <option value="REQUIRE">REQUIRE</option>
              <option value="FORBID">FORBID</option>
              <option value="BOOST">BOOST</option>
            </select>
            <select id="hc-pos">${renderOptions([['', 'POS: Any'], ...opts.posTags], '')}</select>
            <select id="hc-rrg-node">${renderOptions([['', 'RRG Node: Any'], ...opts.rrgNodes.slice(1)], '')}</select>
            <select id="hc-rrg-layer">${renderOptions([['', 'RRG Layer: Any'], ...opts.rrgLayers], '')}</select>
            <input id="hc-req-feats" class="mono" placeholder="Req feats (e.g. IRR,SG)" style="width:130px;" />
            <input id="hc-req-stem" placeholder="Req stem name" style="width:120px;" />
            <button type="button" class="btn" id="hc-add">+ Add Constraint</button>
          </div>
          <div>
            ${gramList
              .map(
                (c, i) => `<div class="row" style="justify-content:space-between;padding:5px 8px;border-bottom:1px solid var(--td-border);font-size:12px;gap:6px;flex-wrap:wrap;">
                  <span>
                    <span class="pill">${escapeHtml(c.operator)}</span>
                    <strong>${escapeHtml(c.name)}</strong>
                    ${c.targetPos ? `[POS:${escapeHtml(c.targetPos)}]` : ''}
                    ${c.targetSyntacticNode ? `[RRG:${escapeHtml(c.targetSyntacticNode)}]` : ''}
                    ${(c.requiredFeatures || []).length ? `<span class="pill">FEATS:${escapeHtml(c.requiredFeatures.join(','))}</span>` : ''}
                    ${c.requiredStemName ? `<span class="pill">STEM:${escapeHtml(c.requiredStemName)}</span>` : ''}
                    ${c.requiresSlash ? `<span class="pill">SLASH</span>` : ''}
                  </span>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="btn ghost hc-edit-vss" data-domain="grammar" data-i="${i}" style="padding:1px 7px;font-size:10.5px;">🌳 Edit in Visual Syntax Creator</button>
                    <button type="button" class="btn danger hc-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No grammatical HPSG/RRG constraints added yet.</p>'}
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div class="card" style="border-left:4px solid #0284c7;">
            <h3 style="margin-top:0;">🔊 Compiled Phonotactic Constraints (${phonList.length})</h3>
            ${phonList
              .map(
                (p, i) => `<div class="row" style="justify-content:space-between;padding:5px 6px;border-bottom:1px solid var(--td-border);font-size:12px;gap:6px;flex-wrap:wrap;">
                  <span>
                    <span class="pill">${escapeHtml(p.operator || 'REQUIRE')}</span>
                    <strong>${escapeHtml(p.name)}</strong>
                    ${p.syllableTemplate ? `<span class="pill mono">SYLL:${escapeHtml(p.syllableTemplate)}</span>` : ''}
                    ${p.codaConstraint ? `<span class="pill mono">CODA:${escapeHtml(p.codaConstraint)}</span>` : ''}
                    ${p.harmonyRule ? `<span class="pill mono">HARM:${escapeHtml(p.harmonyRule)}</span>` : ''}
                    ${p.pattern ? `<span class="pill mono">/${escapeHtml(p.pattern)}/</span>` : ''}
                  </span>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="btn ghost hc-edit-vss" data-domain="phonotactics" data-i="${i}" style="padding:1px 7px;font-size:10.5px;">🌳 Edit in Visual Syntax Creator</button>
                    <button type="button" class="btn danger pc-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No compiled phonotactic HPSG constraints yet. Author a PHON AVM in the Visual Syntax Creator and click Compile & Push to Parser.</p>'}
          </div>

          <div class="card" style="border-left:4px solid #f59e0b;">
            <h3 style="margin-top:0;">💬 Compiled Information-Structural Constraints (${infoList.length})</h3>
            ${infoList
              .map(
                (ic, i) => `<div class="row" style="justify-content:space-between;padding:5px 6px;border-bottom:1px solid var(--td-border);font-size:12px;gap:6px;flex-wrap:wrap;">
                  <span>
                    <span class="pill">${escapeHtml(ic.operator || 'REQUIRE')}</span>
                    <strong>${escapeHtml(ic.name)}</strong>
                    <span class="pill">${escapeHtml(ic.role || 'FOCUS')}</span>
                    ${ic.position ? `<span class="pill mono">${escapeHtml(ic.position)}</span>` : ''}
                    ${ic.requiresSlashBinding ? `<span class="pill">SLASH</span>` : ''}
                    ${ic.requiredProsody ? `<span class="pill mono">PROS:${escapeHtml(ic.requiredProsody)}</span>` : ''}
                  </span>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="btn ghost hc-edit-vss" data-domain="info-structure" data-i="${i}" style="padding:1px 7px;font-size:10.5px;">🌳 Edit in Visual Syntax Creator</button>
                    <button type="button" class="btn danger ic-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No compiled information-structural HPSG constraints yet. Author an INFO-STR AVM in the Visual Syntax Creator and click Compile & Push to Parser.</p>'}
          </div>
        </div>
      `;

      host.querySelector('#hc-open-vss-new').onclick = () => {
        pendingVisualDoc = window.VisualSyntaxSchema?.getPreset?.('hpsg') || null;
        activeSubView = 'visual-syntax';
        render(body, cl, callbacks);
      };

      host.querySelectorAll('.hc-edit-vss').forEach((btn) => {
        btn.onclick = () => {
          const dom = btn.dataset.domain;
          const idx = Number(btn.dataset.i);
          const list = dom === 'phonotactics' ? phonList : dom === 'info-structure' ? infoList : gramList;
          const c = list[idx];
          if (!c) return;
          pendingVisualDoc = buildDocFromConstraint(c, dom, cl, parser, scopeKey);
          activeSubView = 'visual-syntax';
          render(body, cl, callbacks);
        };
      });

      host.querySelector('#hc-add').onclick = () => {
        const name = host.querySelector('#hc-name').value.trim();
        if (!name) return;
        if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
        const reqFeats = (host.querySelector('#hc-req-feats')?.value || '')
          .split(/[,\s]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        const reqStem = host.querySelector('#hc-req-stem')?.value?.trim() || null;
        parser.hpsgAvmConstraints.push({
          id: `hpsg-${Date.now()}`,
          name,
          operator: host.querySelector('#hc-op').value,
          targetPos: host.querySelector('#hc-pos').value || null,
          targetSyntacticNode: host.querySelector('#hc-rrg-node').value || null,
          targetRrgLayer: host.querySelector('#hc-rrg-layer').value || null,
          requiredFeatures: reqFeats,
          requiredStemName: reqStem,
          weight: 2,
          enabled: true
        });
        persist();
        window.StudioStore?.saveNow?.();
        render(body, cl, callbacks);
      };
      host.querySelectorAll('.hc-del').forEach((btn) => {
        btn.onclick = () => { parser.hpsgAvmConstraints.splice(Number(btn.dataset.i), 1); persist(); window.StudioStore?.saveNow?.(); render(body, cl, callbacks); };
      });
      host.querySelectorAll('.pc-del').forEach((btn) => {
        btn.onclick = () => { parser.phonotacticsConstraints.splice(Number(btn.dataset.i), 1); persist(); window.StudioStore?.saveNow?.(); render(body, cl, callbacks); };
      });
      host.querySelectorAll('.ic-del').forEach((btn) => {
        btn.onclick = () => { parser.infoStructConstraints.splice(Number(btn.dataset.i), 1); persist(); window.StudioStore?.saveNow?.(); render(body, cl, callbacks); };
      });
      return;
    }

    // ==================== 5. DUAL EMBEDDING TRAINER (WORD VECTORS + mOWL) ====================
    if (activeSubView === 'embeddings') {
      const existingCorpusText = (parser.corpusTexts || []).map((t) => t.text).join('\n');
      host.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <h3 style="margin:0;">🧬 Train Regular Word Embeddings & mOWL Vectors from Text Sets</h3>
            <span class="pill">Vocab: ${embVocab} • Texts: ${(parser.corpusTexts || []).length}</span>
          </div>
          <p style="font-size:12px;color:var(--muted);margin-top:0;">
            Enter one sentence/text per line. Training builds dense contextual word vectors blended with mOWL ontology class vectors to score and disambiguate parses.
          </p>
          <textarea id="emb-corpus-box" rows="6" style="width:100%;margin-bottom:8px;" placeholder="Enter training sentences in ${escapeHtml(cl.name)} (one per line)...">${escapeHtml(existingCorpusText)}</textarea>
          <div class="row" style="justify-content:space-between;gap:8px;">
            <label style="font-size:12px;">mOWL Influence Weight:
              <input id="emb-mowl-wt" type="number" step="0.1" min="0" max="5" value="${parser.mowlInfluence?.weight ?? 1.35}" style="width:68px;" />
            </label>
            <button type="button" class="btn" id="emb-train-btn">⚡ Train Word Vectors + Sync mOWL</button>
          </div>
          <div id="emb-train-status" style="font-size:11.5px;color:#10b981;margin-top:6px;"></div>
        </div>
        <div id="emb-mowl-host"></div>
      `;

      host.querySelector('#emb-train-btn').onclick = () => {
        const lines = host.querySelector('#emb-corpus-box').value
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        parser.corpusTexts = lines.map((text, idx) => ({ id: `txt-${idx + 1}`, title: `Text #${idx + 1}`, text }));
        if (!parser.mowlInfluence) parser.mowlInfluence = { scopeKey, weight: 1.35, classVectors: {} };
        parser.mowlInfluence.weight = Number(host.querySelector('#emb-mowl-wt').value) || 1.35;

        const stats = core.trainWordEmbeddings(parser, lines);
        if (window.MowlSemanticParser?.runFullTrainingPipeline) {
          window.MowlSemanticParser.runFullTrainingPipeline(scopeKey);
        }
        persist();
        window.StudioStore?.saveNow?.();
        host.querySelector('#emb-train-status').textContent = `✅ Trained ${stats.vocabSize} word vectors over ${stats.totalTokens} tokens and synced with mOWL.`;
      };

      if (window.MowlTrainerUI?.renderTrainerAndTester) {
        window.MowlTrainerUI.renderTrainerAndTester(host.querySelector('#emb-mowl-host'), scopeKey, {
          label: cl.name,
          initialSentence: cl._lastParsedSentence || parser.corpusTexts?.[0]?.text || '',
          grammaticalParseFn: (txt) => core.parseMultilevel(parser, txt),
          onSendToOntology: (ttl) => window.StudioOnto?.ingestTurtleIntoActiveGraph?.(ttl)
        });
      }
      return;
    }

    // ==================== 6. mOWL MANUAL ANNOTATOR ====================
    if (activeSubView === 'mowl-annotate') {
      if (window.MowlAnnotatorUI?.renderManualAnnotator) {
        window.MowlAnnotatorUI.renderManualAnnotator(host, scopeKey, {
          label: cl.name,
          initialText: cl._lastParsedSentence || parser.corpusTexts?.[0]?.text || '',
          grammaticalParseFn: (txt) => core.parseMultilevel(parser, txt),
          onCorpusChanged: () => callbacks.onParserChanged?.()
        });
      } else {
        host.innerHTML = `<div class="card"><p style="color:var(--muted);">MowlAnnotatorUI is not loaded.</p></div>`;
      }
    }
  }

  return { render };
})();