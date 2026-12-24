// web/app/mowl_annotator_ui.js
// Step 6 of the mOWL-style Ontological Corpus Parser pipeline.
// Reusable UI widget for manually annotating sentences and lexemes with OWL classes
// and inter-entity relations scoped strictly per workspace (`scopeKey`).

window.MowlAnnotatorUI = (() => {
  const FALLBACK_CLASSES = [
    { id: 'bfo:BFO_0000001', label: 'entity (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000015', label: 'process (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000019', label: 'quality (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000023', label: 'role (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000029', label: 'site (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000031', label: 'generically dependent continuant (BFO)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000040', label: 'material entity (BFO)', ontology: 'BFO 2020' },
    { id: 'cco:InformationContentEntity', label: 'InformationContentEntity (CCO)', ontology: 'CCO' },
    { id: 'cco:ActOfCommunication', label: 'ActOfCommunication (CCO)', ontology: 'CCO' },
    { id: 'cco:Agent', label: 'Agent (CCO)', ontology: 'CCO' },
    { id: 'cco:Person', label: 'Person (CCO)', ontology: 'CCO' },
    { id: 'dul:Entity', label: 'Entity (DUL)', ontology: 'DUL' },
    { id: 'dul:Event', label: 'Event (DUL)', ontology: 'DUL' },
    { id: 'dul:Object', label: 'Object (DUL)', ontology: 'DUL' },
    { id: 'dul:InformationObject', label: 'InformationObject (DUL)', ontology: 'DUL' },
    { id: 'dul:Situation', label: 'Situation (DUL)', ontology: 'DUL' },
    { id: 'dul:Description', label: 'Description (DUL)', ontology: 'DUL' },
    { id: 'dul:Quality', label: 'Quality (DUL)', ontology: 'DUL' },
    { id: 'dul:Role', label: 'Role (DUL)', ontology: 'DUL' }
  ];

  const FALLBACK_PROPERTIES = [
    { id: 'cco:has_agent', label: 'cco:has_agent', ontology: 'CCO' },
    { id: 'cco:is_about', label: 'cco:is_about', ontology: 'CCO' },
    { id: 'cco:has_input', label: 'cco:has_input', ontology: 'CCO' },
    { id: 'cco:has_output', label: 'cco:has_output', ontology: 'CCO' },
    { id: 'cco:is_cause_of', label: 'cco:is_cause_of', ontology: 'CCO' },
    { id: 'cco:occurs_on', label: 'cco:occurs_on', ontology: 'CCO' },
    { id: 'dul:hasParticipant', label: 'dul:hasParticipant', ontology: 'DUL' },
    { id: 'dul:involvesAgent', label: 'dul:involvesAgent', ontology: 'DUL' },
    { id: 'dul:hasLocation', label: 'dul:hasLocation', ontology: 'DUL' },
    { id: 'dul:expresses', label: 'dul:expresses', ontology: 'DUL' },
    { id: 'dul:realizes', label: 'dul:realizes', ontology: 'DUL' },
    { id: 'dul:satisfies', label: 'dul:satisfies', ontology: 'DUL' },
    { id: 'dul:hasPart', label: 'dul:hasPart', ontology: 'DUL' },
    { id: 'dul:hasQuality', label: 'dul:hasQuality', ontology: 'DUL' },
    { id: 'bfo:BFO_0000056', label: 'bfo:BFO_0000056 (participates in)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000055', label: 'bfo:BFO_0000055 (realizes)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000176', label: 'bfo:BFO_0000176 (continuant part of)', ontology: 'BFO 2020' },
    { id: 'bfo:BFO_0000197', label: 'bfo:BFO_0000197 (inheres in)', ontology: 'BFO 2020' },
    { id: 'rdf:type', label: 'rdf:type', ontology: 'RDF' },
    { id: 'rdfs:subClassOf', label: 'rdfs:subClassOf', ontology: 'RDFS' }
  ];

  const ONTO_ROLES = [
    ['', 'Role: Auto'],
    ['ACTOR', 'ACTOR / Agent'],
    ['UNDERGOER', 'UNDERGOER / Patient'],
    ['PROCESS', 'PROCESS / Event'],
    ['LOCATION', 'LOCATION / Site'],
    ['QUALITY', 'QUALITY / Attribute'],
    ['INSTRUMENT', 'INSTRUMENT'],
    ['THEME', 'THEME / Content'],
    ['OPERATOR', 'OPERATOR / Modality'],
    ['SITUATION', 'SITUATION / Frame']
  ];

  const draftStateMap = new Map();

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getOntologyClassOptions(ontFilter = 'ALL') {
    const byId = new Map();
    const pushItem = (id, label, ontology = 'Custom') => {
      const cleanId = String(id || '').trim();
      if (!cleanId || byId.has(cleanId)) return;
      if (ontFilter && ontFilter !== 'ALL' && ontology !== ontFilter && ontology !== 'Custom') return;
      byId.set(cleanId, { id: cleanId, label: label || cleanId, ontology });
    };

    const customEnts = window.StudioOnto?.getCustomHierarchyEntities?.() || [];
    for (const e of customEnts) {
      if (e.kind === 'Ontology Class') pushItem(e.id, `${e.name} [${e.id}]`, e.ontology || 'Custom');
    }

    const builtins = window.KnowledgeCatalog?.BUILTIN_ENTITIES || [];
    for (const e of builtins) {
      if (e.kind === 'Ontology Class') pushItem(e.id, `${e.name} [${e.id}]`, e.ontology || 'Catalog');
    }

    if (!byId.size) {
      for (const fb of FALLBACK_CLASSES) pushItem(fb.id, `${fb.label} [${fb.id}]`, fb.ontology);
    }

    return [...byId.values()].sort((a, b) => {
      if (a.ontology === 'Custom' && b.ontology !== 'Custom') return -1;
      if (b.ontology === 'Custom' && a.ontology !== 'Custom') return 1;
      return a.label.localeCompare(b.label);
    });
  }

  function getOntologyPropertyOptions(ontFilter = 'ALL') {
    const byId = new Map();
    const pushItem = (id, label, ontology = 'Custom') => {
      const cleanId = String(id || '').trim();
      if (!cleanId || byId.has(cleanId)) return;
      if (ontFilter && ontFilter !== 'ALL' && ontology !== ontFilter && ontology !== 'Custom') return;
      byId.set(cleanId, { id: cleanId, label: label || cleanId, ontology });
    };

    const customEnts = window.StudioOnto?.getCustomHierarchyEntities?.() || [];
    for (const e of customEnts) {
      if (e.kind === 'Ontology Property') pushItem(e.id, `${e.name} [${e.id}]`, e.ontology || 'Custom');
    }

    for (const fb of FALLBACK_PROPERTIES) pushItem(fb.id, fb.label, fb.ontology);

    const builtins = window.KnowledgeCatalog?.BUILTIN_ENTITIES || [];
    for (const e of builtins) {
      if (e.kind === 'Ontology Property') pushItem(e.id, `${e.name} [${e.id}]`, e.ontology || 'Catalog');
    }

    return [...byId.values()];
  }

  function renderSelectOptions(items, selectedVal = '', emptyLabel = '— Select —') {
    const head = `<option value="">${escapeHtml(emptyLabel)}</option>`;
    const body = items
      .map((it) => {
        const val = typeof it === 'string' ? it : it.id;
        const lbl = typeof it === 'string' ? it : it.label;
        return `<option value="${escapeHtml(val)}" ${val === selectedVal ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
      })
      .join('');
    return head + body;
  }

  function getDraft(scopeKey, initialText = '') {
    if (!draftStateMap.has(scopeKey)) {
      draftStateMap.set(scopeKey, {
        editingSentenceId: null,
        text: initialText || '',
        translation: '',
        notes: '',
        ontFilter: 'ALL',
        tokens: [],
        relations: [],
        alsoSaveBindings: true
      });
    }
    return draftStateMap.get(scopeKey);
  }

  function renderManualAnnotator(container, scopeKey, options = {}) {
    if (!container) return;
    const storeApi = window.MowlCorpusStore;
    if (!storeApi) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);">MowlCorpusStore is not loaded on <code>window</code>.</p></div>`;
      return;
    }

    const corpus = storeApi.getCorpus(scopeKey, { label: options.label || scopeKey });
    const draft = getDraft(scopeKey, options.initialText || '');
    const classOpts = getOntologyClassOptions(draft.ontFilter);
    const propOpts = getOntologyPropertyOptions(draft.ontFilter);
    const wordTokens = (draft.tokens || []).filter((t) => !t.isPunct);

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #8b5cf6;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🏷️ Manual Ontological Corpus Annotator</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Annotate sentences with OWL classes & relations for <strong>${escapeHtml(options.label || scopeKey)}</strong> <span class="mono">(${escapeHtml(scopeKey)})</span>.
            </div>
          </div>
          <div class="row" style="gap:6px;">
            <select id="ma-ont-filter" style="font-size:11.5px;">
              <option value="ALL" ${draft.ontFilter === 'ALL' ? 'selected' : ''}>All Ontologies (BFO/CCO/DUL/DLP/Custom)</option>
              <option value="BFO 2020" ${draft.ontFilter === 'BFO 2020' ? 'selected' : ''}>BFO 2020</option>
              <option value="CCO" ${draft.ontFilter === 'CCO' ? 'selected' : ''}>CCO</option>
              <option value="DUL" ${draft.ontFilter === 'DUL' ? 'selected' : ''}>DUL</option>
              <option value="DLP" ${draft.ontFilter === 'DLP' ? 'selected' : ''}>DLP</option>
            </select>
            <span class="pill">${corpus.sentences.length} Parses • ${corpus.lexicalBindings.length} Bindings</span>
          </div>
        </div>

        <div class="row" style="margin-bottom:6px;gap:6px;">
          <input id="ma-text" value="${escapeHtml(draft.text)}" placeholder="Enter sentence to annotate ontologically *" style="flex:1.5;" />
          <input id="ma-trans" value="${escapeHtml(draft.translation)}" placeholder="Free translation (optional)" style="flex:1;" />
          <button type="button" class="btn secondary" id="ma-tokenize">⚙️ Tokenize & Suggest Classes</button>
        </div>

        ${
          wordTokens.length
            ? `
          <div style="margin-top:8px;margin-bottom:10px;overflow:auto;">
            <table>
              <thead>
                <tr>
                  <th>Token / Lemma</th>
                  <th>POS / RRG</th>
                  <th>Gloss</th>
                  <th>OWL Class</th>
                  <th>Onto Role</th>
                </tr>
              </thead>
              <tbody>
                ${draft.tokens
                  .map((t, idx) => {
                    if (t.isPunct) return '';
                    return `
                    <tr>
                      <td class="mono"><strong>${escapeHtml(t.surface)}</strong>${t.lemma && t.lemma !== t.surface ? ` <span style="color:var(--muted);">(${escapeHtml(t.lemma)})</span>` : ''}</td>
                      <td class="mono" style="font-size:11px;">${escapeHtml(t.pos || '—')} / ${escapeHtml(t.rrgNode || t.syntacticNode || '—')}</td>
                      <td><input class="ma-tok-gloss mono" data-i="${idx}" value="${escapeHtml(t.gloss || '')}" style="width:110px;font-size:11px;padding:3px 5px;" /></td>
                      <td>
                        <select class="ma-tok-cls" data-i="${idx}" style="max-width:250px;font-size:11.5px;">
                          ${renderSelectOptions(classOpts, t.ontoClass || '', '— Select OWL Class —')}
                        </select>
                      </td>
                      <td>
                        <select class="ma-tok-role" data-i="${idx}" style="font-size:11.5px;">
                          ${ONTO_ROLES.map(([v, l]) => `<option value="${v}" ${(t.ontoRole || '') === v ? 'selected' : ''}>${l}</option>`).join('')}
                        </select>
                      </td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="card" style="padding:8px 10px;margin-bottom:8px;background:var(--table-bg);">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12px;">🔗 Ontological Relations Between Tokens</strong>
              <span style="font-size:11px;color:var(--muted);">Subject Token → OWL Property → Object Token</span>
            </div>
            <div class="row" style="gap:6px;margin-bottom:6px;">
              <select id="ma-rel-src" style="flex:1;font-size:11.5px;">
                ${wordTokens.map((t) => `<option value="${escapeHtml(t.surface)}">${escapeHtml(t.surface)}${t.ontoClass ? ` (${escapeHtml(t.ontoClass)})` : ''}</option>`).join('')}
              </select>
              <select id="ma-rel-prop" style="flex:1.2;font-size:11.5px;">
                ${renderSelectOptions(propOpts, 'cco:has_agent', '— Select OWL Property —')}
              </select>
              <select id="ma-rel-tgt" style="flex:1;font-size:11.5px;">
                ${wordTokens.map((t, i) => `<option value="${escapeHtml(t.surface)}" ${i === wordTokens.length - 1 ? 'selected' : ''}>${escapeHtml(t.surface)}${t.ontoClass ? ` (${escapeHtml(t.ontoClass)})` : ''}</option>`).join('')}
              </select>
              <button type="button" class="btn ghost" id="ma-add-rel" style="padding:4px 9px;font-size:11.5px;">+ Add Relation</button>
            </div>
            <div id="ma-rel-list">
              ${(draft.relations || [])
                .map(
                  (r, rIdx) => `
                  <div class="row" style="justify-content:space-between;padding:3px 6px;border-bottom:1px solid var(--td-border);font-size:11.5px;">
                    <span class="mono"><strong>${escapeHtml(r.source)}</strong> —[<em>${escapeHtml(r.relation)}</em>]→ <strong>${escapeHtml(r.target)}</strong></span>
                    <button type="button" class="btn danger ma-del-rel" data-ri="${rIdx}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || '<div style="font-size:11px;color:var(--muted);">No relations added yet.</div>'}
            </div>
          </div>

          <div class="row" style="justify-content:space-between;gap:8px;">
            <label style="font-size:11.5px;cursor:pointer;">
              <input type="checkbox" id="ma-sync-bind" ${draft.alsoSaveBindings ? 'checked' : ''} /> Also save token → OWL Class bindings for reuse
            </label>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="ma-clear-draft">Clear</button>
              <button type="button" class="btn" id="ma-save-sent">${draft.editingSentenceId ? '💾 Update Sentence Parse' : '💾 Save Manual Parse to Corpus'}</button>
            </div>
          </div>`
            : `<div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">Enter a sentence above and click <strong>Tokenize & Suggest Classes</strong> to annotate tokens and relations.</div>`
        }
      </div>

      <div class="card" style="border-left:4px solid #0ea5e9;padding:10px 12px;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:12.5px;">📌 Quick Lexeme / Morpheme → OWL Class Binding</strong>
          <span class="pill">${corpus.lexicalBindings.length} Saved</span>
        </div>
        <div class="row" style="gap:6px;margin-bottom:8px;">
          <input id="ma-b-form" placeholder="Form / Lemma *" style="width:130px;" />
          <input id="ma-b-gloss" placeholder="Gloss (optional)" style="width:120px;" />
          <select id="ma-b-cls" style="flex:1;">
            ${renderSelectOptions(classOpts, '', '— Select OWL Class —')}
          </select>
          <button type="button" class="btn secondary" id="ma-b-add">+ Bind</button>
        </div>
        <div style="max-height:130px;overflow:auto;">
          ${corpus.lexicalBindings
            .slice(0, 20)
            .map(
              (b) => `
              <div class="row" style="justify-content:space-between;padding:3px 0;border-bottom:1px solid var(--td-border);font-size:11.5px;">
                <span class="mono"><strong>${escapeHtml(b.form)}</strong>${b.gloss ? ` (${escapeHtml(b.gloss)})` : ''} → <span class="pill">${escapeHtml(b.ontoClass || b.ontoProperty)}</span></span>
                <button type="button" class="btn danger ma-del-bind" data-bid="${escapeHtml(b.id)}" style="padding:1px 6px;font-size:10px;">×</button>
              </div>`
            )
            .join('') || '<div style="font-size:11.5px;color:var(--muted);">No direct bindings yet.</div>'}
        </div>
      </div>

      <div class="card" style="padding:10px 12px;">
        <strong style="font-size:12.5px;">📚 Saved Gold-Standard Ontological Parses (${corpus.sentences.length})</strong>
        <div style="margin-top:6px;max-height:220px;overflow:auto;">
          ${corpus.sentences
            .map(
              (s) => `
              <div class="card" style="padding:7px 10px;margin-bottom:6px;border-left:3px solid #10b981;">
                <div class="row" style="justify-content:space-between;margin-bottom:3px;">
                  <strong>${escapeHtml(s.text)}</strong>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="btn ghost ma-edit-sent" data-sid="${escapeHtml(s.id)}" style="padding:2px 7px;font-size:10.5px;">Edit</button>
                    <button type="button" class="btn danger ma-del-sent" data-sid="${escapeHtml(s.id)}" style="padding:2px 7px;font-size:10.5px;">×</button>
                  </div>
                </div>
                ${s.translation ? `<div style="font-size:11.5px;color:var(--muted);font-style:italic;">"${escapeHtml(s.translation)}"</div>` : ''}
                <div class="mono" style="font-size:11px;margin-top:3px;">
                  ${(s.tokens || []).filter((t) => t.ontoClass).map((t) => `${escapeHtml(t.surface)}:${escapeHtml(t.ontoClass)}`).join(' • ') || 'No classes assigned'}
                </div>
              </div>`
            )
            .join('') || '<p style="font-size:12px;color:var(--muted);margin:6px 0 0;">No manual ontological parses saved for this workspace yet.</p>'}
        </div>
      </div>
    `;

    container.querySelector('#ma-ont-filter').onchange = (e) => {
      draft.ontFilter = e.target.value;
      renderManualAnnotator(container, scopeKey, options);
    };
    container.querySelector('#ma-text').oninput = (e) => { draft.text = e.target.value; };
    container.querySelector('#ma-trans').oninput = (e) => { draft.translation = e.target.value; };

    container.querySelector('#ma-tokenize').onclick = () => {
      const txt = container.querySelector('#ma-text').value.trim();
      if (!txt) return;
      draft.text = txt;
      draft.translation = container.querySelector('#ma-trans').value.trim();

      const gramParse = typeof options.grammaticalParseFn === 'function' ? options.grammaticalParseFn(txt) : null;
      const semApi = window.MowlSemanticParser;

      if (semApi?.parseSentenceOntologically) {
        const pre = semApi.parseSentenceOntologically(scopeKey, txt, gramParse, null, { autoTrain: false });
        draft.tokens = (pre.tokens || []).map((t) => ({
          surface: t.surface,
          lemma: t.lemma,
          gloss: t.gloss,
          pos: t.pos,
          rrgNode: t.syntacticNode,
          ontoClass: t.ontoClass || '',
          ontoRole: '',
          isPunct: Boolean(t.isPunct)
        }));
        draft.relations = (pre.relations || []).map((r) => ({
          source: r.sourceSurface,
          sourceClass: r.sourceClass,
          relation: r.relation,
          target: r.targetSurface,
          targetClass: r.targetClass
        }));
      } else {
        const toks = txt.match(/[\p{L}\p{M}\p{N}_’'ʼ-]+/gu) || [];
        draft.tokens = toks.map((w) => ({
          surface: w,
          lemma: w.toLowerCase(),
          gloss: '',
          pos: '',
          rrgNode: '',
          ontoClass: '',
          ontoRole: '',
          isPunct: false
        }));
        draft.relations = [];
      }

      renderManualAnnotator(container, scopeKey, options);
    };

    container.querySelectorAll('.ma-tok-gloss').forEach((inp) => {
      inp.oninput = () => { draft.tokens[Number(inp.dataset.i)].gloss = inp.value; };
    });
    container.querySelectorAll('.ma-tok-cls').forEach((sel) => {
      sel.onchange = () => { draft.tokens[Number(sel.dataset.i)].ontoClass = sel.value; };
    });
    container.querySelectorAll('.ma-tok-role').forEach((sel) => {
      sel.onchange = () => { draft.tokens[Number(sel.dataset.i)].ontoRole = sel.value; };
    });

    const addRelBtn = container.querySelector('#ma-add-rel');
    if (addRelBtn) {
      addRelBtn.onclick = () => {
        const src = container.querySelector('#ma-rel-src').value;
        const prop = container.querySelector('#ma-rel-prop').value;
        const tgt = container.querySelector('#ma-rel-tgt').value;
        if (!src || !prop || !tgt) return;
        const sTok = draft.tokens.find((t) => t.surface === src);
        const tTok = draft.tokens.find((t) => t.surface === tgt);
        draft.relations.push({
          source: src,
          sourceClass: sTok?.ontoClass || '',
          relation: prop,
          target: tgt,
          targetClass: tTok?.ontoClass || ''
        });
        renderManualAnnotator(container, scopeKey, options);
      };
    }

    container.querySelectorAll('.ma-del-rel').forEach((btn) => {
      btn.onclick = () => {
        draft.relations.splice(Number(btn.dataset.ri), 1);
        renderManualAnnotator(container, scopeKey, options);
      };
    });

    const syncChk = container.querySelector('#ma-sync-bind');
    if (syncChk) syncChk.onchange = (e) => { draft.alsoSaveBindings = e.target.checked; };

    const clrBtn = container.querySelector('#ma-clear-draft');
    if (clrBtn) {
      clrBtn.onclick = () => {
        draft.editingSentenceId = null;
        draft.text = '';
        draft.translation = '';
        draft.tokens = [];
        draft.relations = [];
        renderManualAnnotator(container, scopeKey, options);
      };
    }

    const saveSentBtn = container.querySelector('#ma-save-sent');
    if (saveSentBtn) {
      saveSentBtn.onclick = () => {
        if (!draft.text.trim()) return;
        storeApi.addManualSentenceParse(
          scopeKey,
          {
            id: draft.editingSentenceId || undefined,
            text: draft.text.trim(),
            translation: draft.translation.trim(),
            tokens: draft.tokens.filter((t) => !t.isPunct),
            relations: draft.relations
          },
          true
        );

        if (draft.alsoSaveBindings) {
          for (const t of draft.tokens) {
            if (!t.isPunct && t.ontoClass) {
              storeApi.addLexicalOntologyBinding(
                scopeKey,
                { form: t.surface, lemma: t.lemma, gloss: t.gloss, pos: t.pos, ontoClass: t.ontoClass },
                false
              );
            }
          }
          storeApi.saveToStore(true);
        }

        draft.editingSentenceId = null;
        draft.text = '';
        draft.translation = '';
        draft.tokens = [];
        draft.relations = [];
        options.onCorpusChanged?.();
        renderManualAnnotator(container, scopeKey, options);
      };
    }

    container.querySelector('#ma-b-add').onclick = () => {
      const form = container.querySelector('#ma-b-form').value.trim();
      const gloss = container.querySelector('#ma-b-gloss').value.trim();
      const ontoClass = container.querySelector('#ma-b-cls').value;
      if (!form || !ontoClass) return;
      storeApi.addLexicalOntologyBinding(scopeKey, { form, lemma: form, gloss, ontoClass }, true);
      options.onCorpusChanged?.();
      renderManualAnnotator(container, scopeKey, options);
    };

    container.querySelectorAll('.ma-del-bind').forEach((btn) => {
      btn.onclick = () => {
        storeApi.removeLexicalOntologyBinding(scopeKey, btn.dataset.bid, true);
        options.onCorpusChanged?.();
        renderManualAnnotator(container, scopeKey, options);
      };
    });

    container.querySelectorAll('.ma-edit-sent').forEach((btn) => {
      btn.onclick = () => {
        const s = corpus.sentences.find((x) => x.id === btn.dataset.sid);
        if (!s) return;
        draft.editingSentenceId = s.id;
        draft.text = s.text;
        draft.translation = s.translation || '';
        draft.tokens = (s.tokens || []).map((t) => ({ ...t, isPunct: false }));
        draft.relations = (s.relations || []).map((r) => ({ ...r }));
        renderManualAnnotator(container, scopeKey, options);
      };
    });

    container.querySelectorAll('.ma-del-sent').forEach((btn) => {
      btn.onclick = () => {
        storeApi.removeManualSentenceParse(scopeKey, btn.dataset.sid, true);
        options.onCorpusChanged?.();
        renderManualAnnotator(container, scopeKey, options);
      };
    });
  }

  return {
    getOntologyClassOptions,
    getOntologyPropertyOptions,
    renderManualAnnotator
  };
})();