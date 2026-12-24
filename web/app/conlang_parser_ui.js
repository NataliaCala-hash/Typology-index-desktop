// web/app/conlang_parser_ui.js
// File 5 of 5: Multi-Level Conlang Parser UI
// Unites:
//   - Multilevel Parse & Translation (phonetic/prosodic/boundary stream, morphemes, gloss, translation, RRG tree)
//   - Phonology, Allophones & Prosody Rules (ConlangPhonologyFst)
//   - Idioms, Constructions, Speech Acts & Bidirectional HPSG/RRG Constraints (ConlangPragmaticsGrammarFst)
//   - Dual Vector Trainer: Regular Word Embeddings (ConlangParserCore) + mOWL Ontology Trainer (MowlTrainerUI)
//   - mOWL Manual Ontological Annotator (MowlAnnotatorUI)

window.ConlangParserUI = (() => {
  let activeSubView = 'parse'; // 'parse' | 'phon-prag' | 'constraints' | 'embeddings' | 'mowl-annotate'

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
        <div><strong>${escapeHtml(treeNode.label)}</strong>${treeNode.gloss ? ` [${escapeHtml(treeNode.gloss)}]` : ''}${treeNode.surface ? ` ← "${escapeHtml(treeNode.surface)}"` : ''}</div>
        ${kids.map(renderRrgTreeHtml).join('')}
      </div>
    `;
  }

  function renderParseResultHtml(res, ontoRes, clName) {
    if (!res) {
      return `<p style="color:var(--muted);font-size:12px;">Enter a sentence in <strong>${escapeHtml(clName)}</strong> to segment phonetically & morphologically, mark tone/stress/prosody/boundaries, decode idioms & speech acts, gloss, and translate.</p>`;
    }

    const ontoByIdx = new Map((ontoRes?.tokens || []).map((t) => [t.index, t]));
    const spans = res.spans || { idioms: [], constructions: [], speechActs: [] };

    return `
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
        </div>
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
              <th>Morphemes</th>
              <th>POS / RRG</th>
              <th>Gloss</th>
              <th>mOWL Class</th>
              <th>Emb / Score</th>
            </tr>
          </thead>
          <tbody>
            ${(res.tokens || [])
              .filter((t) => t.pos !== 'PUNCT')
              .map((t) => {
                const ot = ontoByIdx.get(t.index);
                const ph = t.phonology || {};
                return `
                  <tr>
                    <td><strong>${escapeHtml(t.surface)}</strong></td>
                    <td class="mono" style="font-size:11px;">${escapeHtml(ph.ipa || t.surface)}<br/><span style="color:var(--muted);">${escapeHtml((ph.syllables || []).join('·'))}</span></td>
                    <td class="mono" style="font-size:11px;">${escapeHtml([ph.tone, ph.stress, ph.prosody].filter(Boolean).join(' / ') || '—')}</td>
                    <td class="mono">${escapeHtml((t.morphemes || []).join('-'))}</td>
                    <td class="mono" style="font-size:11px;">${escapeHtml(t.pos)} / ${escapeHtml(t.syntacticNode)}</td>
                    <td class="mono">${escapeHtml((t.glossParts || []).join('.'))}</td>
                    <td class="mono">${ot?.ontoClass ? `<span class="pill">🧠 ${escapeHtml(ot.ontoClass)}</span>` : '—'}</td>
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

    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;
    const embVocab = Object.keys(parser.embeddings?.vectors || {}).length;

    body.innerHTML = `
      <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid #7c3aed;">
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <div class="row" style="gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn ${activeSubView === 'parse' ? '' : 'ghost'}" data-psub="parse">🔎 Multilevel Parse & Translate</button>
            <button type="button" class="btn ${activeSubView === 'phon-prag' ? '' : 'ghost'}" data-psub="phon-prag">🔊 Phonemes, Idioms & Speech Acts (${(parser.phonemes?.length || 0) + (parser.idioms?.length || 0) + (parser.constructions?.length || 0)})</button>
            <button type="button" class="btn ${activeSubView === 'constraints' ? '' : 'ghost'}" data-psub="constraints">⚖️ HPSG & RRG Constraints (${(parser.hpsgAvmConstraints?.length || 0) + (parser.rrgPatterns?.length || 0)})</button>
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
      const parseRes = lastSentence ? core.parseMultilevel(parser, lastSentence) : null;
      const ontoRes =
        parseRes && window.MowlSemanticParser?.parseSentenceOntologically
          ? window.MowlSemanticParser.parseSentenceOntologically(scopeKey, lastSentence, parseRes, null, { autoTrain: true })
          : null;

      host.innerHTML = `
        <div class="card" style="border-left:4px solid #10b981;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">🔎 Multilevel Phonetic, Morphemic, Prosodic & Syntactic Parser — ${escapeHtml(cl.name)}</h3>
            <span class="pill">Word Embeddings: ${embVocab} terms</span>
          </div>
          <div class="row" style="margin-bottom:10px;gap:6px;">
            <input id="ps-sentence" value="${escapeHtml(lastSentence)}" placeholder="Type a sentence in ${escapeHtml(cl.name)}..." style="flex:1;" />
            <button type="button" class="btn" id="ps-run">Parse & Translate</button>
          </div>
          <div id="ps-output">${renderParseResultHtml(parseRes, ontoRes, cl.name)}</div>
        </div>
      `;

      host.querySelector('#ps-run').onclick = () => {
        const sent = host.querySelector('#ps-sentence').value.trim();
        if (!sent) return;
        cl._lastParsedSentence = sent;
        const nextParse = core.parseMultilevel(parser, sent);
        const nextOnto = window.MowlSemanticParser?.parseSentenceOntologically
          ? window.MowlSemanticParser.parseSentenceOntologically(scopeKey, sent, nextParse, null, { autoTrain: true })
          : null;
        host.querySelector('#ps-output').innerHTML = renderParseResultHtml(nextParse, nextOnto, cl.name);
      };
      return;
    }

    // ==================== 2. PHONEMES, ALLOPHONES, IDIOMS, CONSTRUCTIONS & SPEECH ACTS ====================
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

    // ==================== 3. BIDIRECTIONAL HPSG + RRG CONSTRAINTS ====================
    if (activeSubView === 'constraints') {
      const opts = getOpts();
      host.innerHTML = `
        <div class="card" style="border-left:4px solid #7c3aed;">
          <h3 style="margin-top:0;">⚖️ Bidirectional HPSG & RRG Constraints (${(parser.hpsgAvmConstraints || []).length})</h3>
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
            <button type="button" class="btn" id="hc-add">+ Add Constraint</button>
          </div>
          <div>
            ${(parser.hpsgAvmConstraints || [])
              .map(
                (c, i) => `<div class="row" style="justify-content:space-between;padding:5px 8px;border-bottom:1px solid var(--td-border);font-size:12px;">
                  <span><span class="pill">${escapeHtml(c.operator)}</span> <strong>${escapeHtml(c.name)}</strong> ${c.targetPos ? `[POS:${escapeHtml(c.targetPos)}]` : ''} ${c.targetSyntacticNode ? `[RRG:${escapeHtml(c.targetSyntacticNode)}]` : ''}</span>
                  <button type="button" class="btn danger hc-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No HPSG/RRG constraints added yet.</p>'}
          </div>
        </div>
      `;

      host.querySelector('#hc-add').onclick = () => {
        const name = host.querySelector('#hc-name').value.trim();
        if (!name) return;
        if (!Array.isArray(parser.hpsgAvmConstraints)) parser.hpsgAvmConstraints = [];
        parser.hpsgAvmConstraints.push({
          id: `hpsg-${Date.now()}`,
          name,
          operator: host.querySelector('#hc-op').value,
          targetPos: host.querySelector('#hc-pos').value || null,
          targetSyntacticNode: host.querySelector('#hc-rrg-node').value || null,
          targetRrgLayer: host.querySelector('#hc-rrg-layer').value || null,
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
      return;
    }

    // ==================== 4. DUAL EMBEDDING TRAINER (WORD VECTORS + mOWL) ====================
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

    // ==================== 5. mOWL MANUAL ANNOTATOR ====================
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