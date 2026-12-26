// web/app/studio_office.js
// Universal Office Workspace Layer:
// - Word-style multi-page Documents with {TERM-LINK}, [[term]] & [@source]
// - Excel-style Spreadsheets with formula evaluation & LaTeX tabular sync
// - Embedded & standalone Syntax & Tree Figures Panel (7-Formalism comparative derivations:
//   HPSG, RRG, MP/PSG, CCG, Pregroup, Montague <e,t>, CxG; optional language/conlang parser
//   linking for live FST/HPSG guardrail validation; direct LaTeX figure insertion into
//   Documents and Beamer presentation decks)
// - Capability-gated "Apply to Language Page" (disabled for Courses & Worldbuilding)
// - Workspace-scoped Binder tags & Visual Math / Visual Syntax generators
// - FLEx LIFT / SFM / XHTML dictionary export hooks & flexMeta / dictionaryConfig /
//   interlinearTexts normalization helpers

window.StudioOffice = (() => {
  let activeDocIdByOwner = new WeakMap();
  let activeSheetIdByOwner = new WeakMap();
  let activeSyntaxDocIdByOwner = new WeakMap();
  let activeSyntaxCtrlByContainer = new WeakMap();
  let docFilterTag = '';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function escapeTexFallback(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1');
  }

  function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore download errors in non-DOM contexts
    }
  }

  function canApplyLanguagePage(owner, options = {}) {
    if (window.OfficeLatexBridge?.canApplyToLanguagePage) {
      return window.OfficeLatexBridge.canApplyToLanguagePage(owner, options);
    }
    if (options.allowLanguagePageApply === false) return false;
    if (options.workspaceKind === 'courses' || options.workspaceKind === 'worldbuilding') return false;
    if (owner && (Array.isArray(owner.factions) || Array.isArray(owner.programs))) return false;
    return Boolean(options.allowLanguagePageApply);
  }

  function ensureWorkspaceBinder(owner) {
    if (!owner || typeof owner !== 'object') return { tags: [], itemTags: {} };
    if (!owner.binder || typeof owner.binder !== 'object') {
      owner.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(owner.binder.tags)) owner.binder.tags = [];
    if (!owner.binder.itemTags || typeof owner.binder.itemTags !== 'object') {
      owner.binder.itemTags = {};
    }
    return owner.binder;
  }

  function syncItemBinderTags(owner, itemKey, explicitTags = null) {
    const binder = ensureWorkspaceBinder(owner);
    if (Array.isArray(explicitTags)) {
      binder.itemTags[itemKey] = [...new Set(explicitTags.map((t) => String(t).trim()).filter(Boolean))];
    } else if (!Array.isArray(binder.itemTags[itemKey])) {
      binder.itemTags[itemKey] = [];
    }
    for (const lbl of binder.itemTags[itemKey]) {
      if (!binder.tags.some((t) => String(t.label || t).toLowerCase() === lbl.toLowerCase())) {
        binder.tags.push({ id: `btag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, label: lbl, category: 'Workspace' });
      }
    }
    return binder.itemTags[itemKey];
  }

  // ==================== FLEX / STORE NORMALIZATION HOOKS ====================

  function normalizeFlexEntryMeta(entry) {
    if (!entry || typeof entry !== 'object') return null;
    if (window.FlexDictionaryCore?.ensureEntryFlexMeta) {
      return window.FlexDictionaryCore.ensureEntryFlexMeta(entry);
    }
    if (!entry.flexMeta || typeof entry.flexMeta !== 'object') {
      entry.flexMeta = {};
    }
    const fm = entry.flexMeta;
    if (!Array.isArray(fm.senses) || !fm.senses.length) {
      fm.senses = [{
        id: `sns-${entry.id || Date.now()}`,
        senseNumber: 1,
        gloss: String(entry.gloss || '').trim(),
        definition: String(entry.definition || '').trim(),
        pos: String(entry.pos || 'LEX').trim(),
        semanticDomains: entry.ontoClass ? [{ code: '0', name: entry.ontoClass, owlClass: entry.ontoClass }] : [],
        reversals: entry.gloss ? [{ lang: 'en', form: String(entry.gloss).trim() }] : [],
        examples: []
      }];
    }
    if (!Array.isArray(fm.stemNames)) fm.stemNames = [];
    if (!Array.isArray(fm.complexForms)) fm.complexForms = [];
    if (!fm.etymology || typeof fm.etymology !== 'object') {
      fm.etymology = { protoForm: '', sourceLang: '', cognateSet: '', notes: '' };
    }
    if (typeof fm.cvPattern !== 'string') fm.cvPattern = '';
    if (!Array.isArray(fm.mediaRefs)) fm.mediaRefs = [];
    if (!Array.isArray(fm.customFields)) fm.customFields = [];
    if (typeof fm.entryType !== 'string') fm.entryType = 'main';
    if (typeof fm.mainEntryRef !== 'string') fm.mainEntryRef = '';
    return fm;
  }

  function normalizeWorkspaceFlexData(record) {
    if (!record || typeof record !== 'object') return record;
    if (window.FlexDictionaryCore?.ensureTargetState) {
      window.FlexDictionaryCore.ensureTargetState(record);
    } else {
      const defaultDictCfg = {
        layoutMode: 'lexeme',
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
      if (!Array.isArray(record.lexicon)) record.lexicon = [];
      record.dictionaryConfig = {
        ...defaultDictCfg,
        ...(record.dictionaryConfig && typeof record.dictionaryConfig === 'object' ? record.dictionaryConfig : {})
      };
      if (!Array.isArray(record.interlinearTexts)) record.interlinearTexts = [];
      if (!Array.isArray(record.stemNameRegistry)) record.stemNameRegistry = [];
      if (!Array.isArray(record.sendReceiveLog)) record.sendReceiveLog = [];
    }
    if (!Array.isArray(record.syntaxDocuments)) record.syntaxDocuments = [];
    if (!Array.isArray(record.presentations)) record.presentations = [];
    for (const entry of record.lexicon || []) {
      normalizeFlexEntryMeta(entry);
    }
    return record;
  }

  function normalizeStoreFlexFields(storeState) {
    if (!storeState || typeof storeState !== 'object') return storeState;
    for (const cl of storeState.conlangs || []) {
      normalizeWorkspaceFlexData(cl);
    }
    for (const lp of storeState.languagePages || []) {
      normalizeWorkspaceFlexData(lp);
    }
    return storeState;
  }

  // ==================== LIFT / SFM / XHTML EXPORT HOOKS ====================

  function exportLiftXml(owner) {
    if (!owner) return '';
    normalizeWorkspaceFlexData(owner);
    if (window.FlexDictionaryCore?.exportLiftXml) {
      return window.FlexDictionaryCore.exportLiftXml(owner);
    }
    return window.SharedLanguageStudioCore?.exportLiftDictionary?.(owner) || '';
  }

  function exportSfm(owner) {
    if (!owner) return '';
    normalizeWorkspaceFlexData(owner);
    if (window.FlexDictionaryCore?.exportSfm) {
      return window.FlexDictionaryCore.exportSfm(owner);
    }
    return window.SharedLanguageStudioCore?.exportSfmDictionary?.(owner) || '';
  }

  function exportXhtmlDictionary(owner) {
    if (!owner) return '';
    normalizeWorkspaceFlexData(owner);
    const title = owner.name || owner.languageName || owner.title || 'Dictionary';
    const cfg = owner.dictionaryConfig || {};
    const layoutMode = cfg.layoutMode || 'lexeme';
    const entries = Array.isArray(owner.lexicon) ? owner.lexicon : [];

    const entryHtml = entries.map((entry) => {
      const fm = normalizeFlexEntryMeta(entry) || {};
      const variants = (entry.variants || [])
        .map((v) => (typeof v === 'string' ? v : v?.form || ''))
        .filter(Boolean)
        .join(', ');
      const sensesHtml = (fm.senses || []).map((s, idx) => {
        const revs = (s.reversals || []).map((r) => `${r.form}${r.lang ? ` (${r.lang})` : ''}`).join(', ');
        const doms = (s.semanticDomains || []).map((d) => [d.code, d.name].filter(Boolean).join(' ')).join('; ');
        const exHtml = (s.examples || []).map((ex) =>
          `<div class="ex"><span class="vern">${escapeHtml(ex.vernacular)}</span>${ex.gloss ? ` <span class="gloss">[${escapeHtml(ex.gloss)}]</span>` : ''}${ex.translation ? ` <span class="tr">“${escapeHtml(ex.translation)}”</span>` : ''}</div>`
        ).join('');
        return `<div class="sense"><span class="num">${(fm.senses || []).length > 1 ? `${idx + 1}. ` : ''}</span><span class="pos">${escapeHtml(s.pos || entry.pos || '')}</span> <span class="gloss">${escapeHtml(s.gloss || entry.gloss || '')}</span>${s.definition && s.definition !== s.gloss ? ` — <span class="def">${escapeHtml(s.definition)}</span>` : ''}${doms ? ` <span class="dom">[SemDom: ${escapeHtml(doms)}]</span>` : ''}${revs ? ` <span class="rev">[Rev: ${escapeHtml(revs)}]</span>` : ''}${exHtml}</div>`;
      }).join('');

      return `  <article class="entry" data-entry-id="${escapeHtml(entry.id || '')}">
    <div class="headword"><strong>${escapeHtml(entry.form || '')}</strong>${entry.ipa ? ` <span class="ipa">[${escapeHtml(entry.ipa)}]</span>` : ''}${fm.cvPattern ? ` <span class="cv">(${escapeHtml(fm.cvPattern)})</span>` : ''}${entry.ontoClass ? ` <span class="mowl">${escapeHtml(entry.ontoClass)}</span>` : ''}</div>
    ${variants ? `    <div class="variants">Variants: ${escapeHtml(variants)}</div>` : ''}
${sensesHtml ? `    ${sensesHtml}` : ''}
  </article>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${escapeHtml(cfg.analysisLang || 'en')}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — Dictionary Export</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; max-width: 860px; margin: 2rem auto; line-height: 1.5; color: #111827; }
    .entry { border-bottom: 1px solid #e5e7eb; padding: 0.75rem 0; }
    .headword { font-size: 1.15rem; }
    .ipa, .cv, .dom, .rev { color: #4b5563; font-size: 0.9rem; }
    .pos { font-style: italic; color: #0369a1; font-weight: 600; }
    .mowl { background: #ede9fe; color: #5b21b6; padding: 0.1rem 0.4rem; border-radius: 0.25rem; font-size: 0.8rem; }
    .ex { margin-left: 1rem; font-size: 0.92rem; }
    .vern { font-style: italic; }
  </style>
</head>
<body data-layout="${escapeHtml(layoutMode)}">
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">Layout: ${escapeHtml(layoutMode)} • Entries: ${entries.length} • Interlinear Texts: ${(owner.interlinearTexts || []).length}</p>
  <main class="dictionary">
${entryHtml}
  </main>
</body>
</html>`;
  }

  // ==================== SYNTAX & TREE FIGURES PANEL (7 FORMALISMS + PARSER VALIDATION + DOC/BEAMER INSERT) ====================

  function listLinkableParsers() {
    const store = window.StudioStore?.get?.() || {};
    const out = [];
    for (const cl of store.conlangs || []) {
      out.push({
        ref: `conlang:${cl.id}`,
        kind: 'conlang',
        id: cl.id,
        label: `🗣️ Conlang: ${cl.name || cl.id} [${cl.parserCode || cl.languageCode || cl.id}]`,
        target: cl
      });
    }
    for (const lp of store.languagePages || []) {
      out.push({
        ref: `lang:${lp.id}`,
        kind: 'language',
        id: lp.id,
        label: `🌐 Language: ${lp.languageName || lp.id} [${lp.glottocodeOrIso || lp.languageCode || lp.id}]`,
        target: lp
      });
    }
    return out;
  }

  function resolveLinkedParserForOwner(owner, explicitRef = '') {
    const store = window.StudioStore?.get?.() || {};
    const items = listLinkableParsers();
    let ref = String(explicitRef || owner?.linkedParserRef || '').trim();

    // Auto-select owner if owner itself is a conlang or language page
    if (!ref && owner?.id) {
      if ((store.conlangs || []).some((c) => c.id === owner.id)) ref = `conlang:${owner.id}`;
      else if ((store.languagePages || []).some((l) => l.id === owner.id)) ref = `lang:${owner.id}`;
    }

    const match = items.find((it) => it.ref === ref);
    if (!match) {
      return {
        ref: '',
        kind: null,
        label: '',
        target: null,
        parser: owner?.parserState || null,
        scopeKey: owner?.id ? `office:${owner.id}` : 'office:default'
      };
    }

    let parser = null;
    if (match.kind === 'conlang') {
      parser =
        window.StudioConlang?.ensureConlangParser?.(match.target) ||
        window.ConlangParserCore?.getParserForConlang?.(match.target.id, { name: match.target.name }) ||
        match.target.parserState ||
        null;
    } else if (match.kind === 'language') {
      parser =
        window.StudioLanguageWorkspace?.buildParserProxyForPage?.(match.target) ||
        window.StudioLanguageWorkspace?.ensureLanguageParser?.(match.target) ||
        window.ConlangParserCore?.getParserForConlang?.(match.target.id, { name: match.target.languageName }) ||
        match.target.parserState ||
        null;
    }

    return {
      ref: match.ref,
      kind: match.kind,
      label: match.label,
      target: match.target,
      parser,
      scopeKey: match.ref
    };
  }

  function extractSentenceFromSyntaxDoc(sdoc) {
    if (!sdoc || !Array.isArray(sdoc.nodes)) return '';
    return sdoc.nodes
      .filter((n) => !n.isTrace && !n.isCopy && (n.word || n.fusionalMorphology?.surface))
      .map((n) => String(n.word || n.fusionalMorphology?.surface || '').trim())
      .filter(Boolean)
      .join(' ');
  }

  function wrapFigureLatex(latexBody, title = 'Syntax Derivation') {
    const cleanTitle = String(title || 'Syntax Derivation').replace(/[{}]/g, '');
    return [
      '\\begin{figure}[htbp]',
      '  \\centering',
      latexBody,
      `  \\caption{${cleanTitle}}`,
      '\\end{figure}'
    ].join('\n');
  }

  function insertSyntaxFigureIntoDocument(owner, docId, latexCode, figureTitle = 'Syntax Figure', wrapAsFigure = true, pageIndex = null) {
    if (!owner || !latexCode) return null;
    if (!Array.isArray(owner.documents)) owner.documents = [];
    const ownerName = owner.name || owner.title || owner.languageName || 'Workspace';

    let doc = (owner.documents || []).find((d) => d.id === docId) || null;
    if (!doc) {
      doc = normalizeDocument(null, owner.documents.length, ownerName);
      doc.title = `${ownerName} — Manuscript`;
      owner.documents.unshift(doc);
    } else {
      normalizeDocument(doc, 0, ownerName);
    }

    const snippet = wrapAsFigure ? wrapFigureLatex(latexCode, figureTitle) : latexCode;
    const targetIdx =
      Number.isInteger(pageIndex) && pageIndex >= 0 && pageIndex < doc.pages.length
        ? pageIndex
        : doc.pages.length - 1;
    const targetPage = doc.pages[targetIdx];

    appendLatexToPage(targetPage, `% --- Syntax Figure: ${figureTitle} ---\n${snippet}`);
    if (typeof doc.body === 'string') {
      doc.body = `${doc.body}\n\n${snippet}\n`;
    }
    if (typeof doc.latex === 'string') {
      doc.latex = `${doc.latex}\n\n${snippet}\n`;
    }
    doc.updatedAt = new Date().toISOString();
    activeDocIdByOwner.set(owner, doc.id);
    window.StudioStore?.saveNow?.();
    return doc;
  }

  function insertSyntaxFigureIntoBeamerDeck(owner, presId, latexCode, figureTitle = 'Syntactic Analysis') {
    if (!owner || !latexCode) return null;
    if (!Array.isArray(owner.presentations)) owner.presentations = [];
    const ownerName = owner.name || owner.title || owner.languageName || 'Workspace';

    let pres = (owner.presentations || []).find((p) => p.id === presId) || null;
    if (!pres) {
      pres = {
        id: `pres-${Date.now()}`,
        title: `${ownerName} — Beamer Deck`,
        theme: 'Madrid',
        slides: [],
        latex: '',
        updatedAt: new Date().toISOString()
      };
      owner.presentations.unshift(pres);
    }

    const cleanTitle = String(figureTitle || 'Syntactic Analysis').replace(/[{}]/g, '');
    const frameBlock = [
      `\\begin{frame}{${cleanTitle}}`,
      '  \\centering',
      '  \\resizebox{\\textwidth}{!}{%',
      latexCode,
      '  }',
      '\\end{frame}'
    ].join('\n');

    if (!Array.isArray(pres.slides)) pres.slides = [];
    pres.slides.push({
      id: `sl-${Date.now()}`,
      title: cleanTitle,
      body: frameBlock,
      content: frameBlock,
      latex: frameBlock,
      notes: 'Inserted from Visual Syntax Creator'
    });
    pres.latex = `${pres.latex || ''}\n\n${frameBlock}\n`;
    pres.updatedAt = new Date().toISOString();
    window.StudioStore?.saveNow?.();
    return pres;
  }

  /**
   * Renders a reusable Syntax & Tree Figures panel inside any workspace or Office view.
   * Supports all 7 formalisms (HPSG, RRG, MP/PSG, CCG, Pregroup, Montague <e,t>, CxG),
   * optional language/conlang parser linking with live FST + HPSG guardrail validation,
   * and direct LaTeX figure insertion into Documents and Beamer presentation decks.
   */
  function renderSyntaxFiguresPanel(container, owner, options = {}) {
    if (!container || !owner) return;
    ensureWorkspaceBinder(owner);
    if (!Array.isArray(owner.syntaxDocuments)) owner.syntaxDocuments = [];
    if (!Array.isArray(owner.documents)) owner.documents = [];
    if (!Array.isArray(owner.presentations)) owner.presentations = [];

    let lastValidation = null;
    let feedbackMsg = '';

    const destroyPrev = () => {
      const prev = activeSyntaxCtrlByContainer.get(container);
      if (prev) {
        prev.destroy?.();
        activeSyntaxCtrlByContainer.delete(container);
      }
    };

    const draw = () => {
      destroyPrev();
      const linkable = listLinkableParsers();
      const linked = resolveLinkedParserForOwner(owner, options.linkedParserRef || owner.linkedParserRef || '');
      const savedDocs = owner.syntaxDocuments || [];
      let activeSynId = options.preferredSyntaxDocId || activeSyntaxDocIdByOwner.get(owner) || savedDocs[0]?.id || null;
      const activeSynDoc = savedDocs.find((d) => d.id === activeSynId) || null;
      const defaultSentence = extractSentenceFromSyntaxDoc(activeSynDoc);
      const preferredDocId = options.preferredDocId || activeDocIdByOwner.get(owner) || owner.documents[0]?.id || '';

      const validationHtml = lastValidation
        ? (() => {
            const gr = lastValidation.guardrailReport;
            const viols = gr?.violations || [];
            const passed = gr ? gr.passed !== false && viols.length === 0 : true;
            return `
              <div style="margin-top:6px;padding:6px 9px;border-radius:5px;font-size:11.5px;border:1px solid ${passed ? '#86efac' : '#fca5a5'};background:${passed ? '#dcfce7' : '#fef2f2'};color:${passed ? '#166534' : '#991b1b'};">
                <strong>${passed ? '✅ Parser & HPSG Guardrails Passed' : `⚠️ ${viols.length} Guardrail Violation(s)`}</strong>
                — <code>${escapeHtml(lastValidation.input || '')}</code>
                ${lastValidation.glossLine ? ` • Gloss: <code>${escapeHtml(lastValidation.glossLine)}</code>` : ''}
                ${viols.map((v) => `<div style="margin-top:2px;">• [${escapeHtml((v.domain || 'grammar').toUpperCase())}] <strong>${escapeHtml(v.constraintName || v.constraintId)}:</strong> ${escapeHtml(v.message)}${v.repairHint ? ` <em>(${escapeHtml(v.repairHint)})</em>` : ''}</div>`).join('')}
              </div>`;
          })()
        : '';

      container.innerHTML = `
        <div class="card" style="border-left:4px solid #6366f1;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">🌳 Syntax & Tree Figures Panel (7 Formalisms)</h3>
              <div style="font-size:11.5px;color:var(--muted);">
                Comparative HPSG, RRG, MP/PSG, CCG, Pregroup, Montague <e,t> & CxG derivations with live parser validation and Document / Beamer LaTeX insertion.
              </div>
            </div>
            <div class="row" style="gap:6px;">
              <span class="pill">${savedDocs.length} Figure(s)</span>
              ${options.onClose ? `<button type="button" class="btn ghost" id="so-syn-close" style="padding:3px 8px;font-size:11px;">Close Panel</button>` : ''}
            </div>
          </div>

          <!-- Optional Language / Conlang Parser Linker + Live Validation -->
          <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:5px;margin-bottom:6px;">
            <label style="font-size:11.5px;font-weight:700;">🔗 Link Parser:</label>
            <select id="so-syn-parser-sel" style="min-width:215px;font-size:11.5px;">
              <option value="">(None — Standalone Comparative Derivation)</option>
              ${linkable.map((lp) => `<option value="${escapeHtml(lp.ref)}" ${lp.ref === linked.ref ? 'selected' : ''}>${escapeHtml(lp.label)}</option>`).join('')}
            </select>
            ${
              linked.parser
                ? `<input id="so-syn-val-inp" value="${escapeHtml(defaultSentence)}" placeholder="Sentence to validate against linked parser..." style="flex:1;min-width:170px;font-size:11.5px;" />
                   <button type="button" class="btn secondary" id="so-syn-val-btn" style="padding:3px 9px;font-size:11px;">⚡ Live Validate</button>`
                : `<span style="font-size:11px;color:var(--muted);">Select a Conlang or Language Page to enable live FST + HPSG guardrail validation.</span>`
            }
          </div>
          <div id="so-syn-val-out">${validationHtml}</div>

          <!-- Direct Insertion into Documents & Beamer Decks -->
          <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
            <strong style="font-size:11.5px;">📤 Insert Compiled LaTeX:</strong>
            <select id="so-syn-doc-sel" style="font-size:11.5px;max-width:200px;">
              <option value="">+ New Document</option>
              ${(owner.documents || []).map((d) => `<option value="${escapeHtml(d.id)}" ${d.id === preferredDocId ? 'selected' : ''}>📝 ${escapeHtml(d.title || d.id)}</option>`).join('')}
            </select>
            <button type="button" class="btn" id="so-syn-ins-doc" style="padding:3px 9px;font-size:11px;">📝 Insert into Document</button>

            <select id="so-syn-pres-sel" style="font-size:11.5px;max-width:200px;">
              <option value="">+ New Beamer Deck</option>
              ${(owner.presentations || []).map((p) => `<option value="${escapeHtml(p.id)}">📽️ ${escapeHtml(p.title || p.id)}</option>`).join('')}
            </select>
            <button type="button" class="btn secondary" id="so-syn-ins-beamer" style="padding:3px 9px;font-size:11px;">📽️ Insert into Beamer Deck</button>

            <label style="font-size:11px;display:inline-flex;align-items:center;gap:4px;">
              <input type="checkbox" id="so-syn-wrap-fig" checked /> Wrap in <code>\\begin{figure}</code>
            </label>
            ${feedbackMsg ? `<span style="font-size:11px;color:#059669;font-weight:700;">${escapeHtml(feedbackMsg)}</span>` : ''}
          </div>
        </div>

        <div id="so-syn-studio-host" style="margin-bottom:10px;"></div>

        ${
          savedDocs.length
            ? `<div class="card" style="padding:9px 11px;">
                 <strong style="font-size:12px;display:block;margin-bottom:6px;">📚 Saved Comparative Figures (${savedDocs.length})</strong>
                 <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(230px, 1fr));gap:7px;">
                   ${savedDocs
                     .map(
                       (sd) => `
                     <div class="card" style="padding:7px 9px;margin:0;background:var(--table-bg);border-left:3px solid #6366f1;">
                       <div class="row" style="justify-content:space-between;gap:4px;margin-bottom:3px;">
                         <strong style="font-size:11.5px;">${escapeHtml(sd.title || 'Untitled')}</strong>
                         <span class="pill" style="font-size:9.5px;">${escapeHtml(String(sd.formalism || 'hpsg').toUpperCase())}</span>
                       </div>
                       <div style="font-size:10.5px;color:var(--muted);margin-bottom:5px;">${(sd.nodes || []).length} nodes • ${(sd.edges || []).length} edges</div>
                       <div class="row" style="gap:4px;">
                         <button type="button" class="btn ghost so-syn-open" data-sid="${escapeHtml(sd.id)}" style="padding:2px 6px;font-size:10.5px;">Open</button>
                         <button type="button" class="btn ghost so-syn-copy" data-sid="${escapeHtml(sd.id)}" style="padding:2px 6px;font-size:10.5px;">Copy LaTeX</button>
                         <button type="button" class="btn danger so-syn-del" data-sid="${escapeHtml(sd.id)}" style="padding:2px 6px;font-size:10.5px;">Del</button>
                       </div>
                     </div>`
                     )
                     .join('')}
                 </div>
               </div>`
            : ''
        }
      `;

      const studioHost = container.querySelector('#so-syn-studio-host');
      let studioCtrl = null;
      if (window.VisualSyntaxStudio?.render) {
        studioCtrl = window.VisualSyntaxStudio.render(studioHost, {
          workspaceType: options.workspaceKind === 'conlang' ? 'conlang' : options.workspaceKind === 'langstudy' ? 'language' : 'research',
          scopeKey: linked.scopeKey,
          targetObject: owner,
          parser: linked.parser,
          initialDoc: activeSynDoc || undefined,
          onSave: (savedDoc) => {
            if (savedDoc?.id) activeSyntaxDocIdByOwner.set(owner, savedDoc.id);
            window.StudioStore?.saveNow?.();
            options.onSaved?.(savedDoc);
            options.onBinderChanged?.();
          },
          onConstraintCompiled: (_compiled, _doc, updatedParser) => {
            if (linked.kind === 'conlang' && linked.target && window.StudioConlang?.persistConlangParser) {
              window.StudioConlang.persistConlangParser(linked.target, updatedParser || linked.parser);
            } else if (linked.kind === 'language' && linked.target && window.StudioLanguageWorkspace?.persistLanguageParser) {
              window.StudioLanguageWorkspace.persistLanguageParser(linked.target, updatedParser || linked.parser);
            }
            window.StudioStore?.saveNow?.();
          },
          onInsertLatex: (tex, docObj) => {
            const targetDocId = container.querySelector('#so-syn-doc-sel')?.value || preferredDocId;
            const wrapFig = container.querySelector('#so-syn-wrap-fig')?.checked !== false;
            const insertedDoc = insertSyntaxFigureIntoDocument(
              owner,
              targetDocId,
              tex,
              docObj?.title || 'Syntax Figure',
              wrapFig,
              options.targetPageIndex ?? null
            );
            feedbackMsg = `✅ Inserted into "${insertedDoc?.title || 'Document'}"`;
            options.onInserted?.({ target: 'document', doc: insertedDoc, latex: tex });
            options.onBinderChanged?.();
            draw();
          }
        });
        if (studioCtrl) activeSyntaxCtrlByContainer.set(container, studioCtrl);
      } else {
        studioHost.innerHTML = `<div class="card"><p style="color:var(--muted);">VisualSyntaxStudio is not loaded on <code>window</code>.</p></div>`;
      }

      container.querySelector('#so-syn-close')?.addEventListener('click', () => {
        destroyPrev();
        options.onClose?.();
      });

      container.querySelector('#so-syn-parser-sel').onchange = (e) => {
        owner.linkedParserRef = e.target.value;
        lastValidation = null;
        window.StudioStore?.saveNow?.();
        draw();
      };

      const valBtn = container.querySelector('#so-syn-val-btn');
      if (valBtn && linked.parser) {
        valBtn.onclick = () => {
          const curDoc = studioCtrl?.getDoc?.() || activeSynDoc;
          const inpEl = container.querySelector('#so-syn-val-inp');
          const sentence = (inpEl?.value || '').trim() || extractSentenceFromSyntaxDoc(curDoc);
          if (!sentence) return;
          if (inpEl && !inpEl.value.trim()) inpEl.value = sentence;

          const parseRes = window.ConlangParserCore?.parseMultilevel
            ? window.ConlangParserCore.parseMultilevel(linked.parser, sentence)
            : window.AiAgentBridge?.parseAndGloss?.(sentence, {
                conlang: linked.kind === 'conlang' ? linked.target : null,
                parser: linked.parser,
                scopeKey: linked.scopeKey
              });
          const guardrailReport =
            parseRes?.guardrailReport ||
            window.HpsgConstraintCompiler?.validateParseAgainstGuardrails?.(linked.parser, parseRes) ||
            null;
          lastValidation = {
            input: sentence,
            glossLine: parseRes?.glossLine || '',
            guardrailReport
          };
          draw();
        };
      }

      const getCurrentLatexAndTitle = () => {
        const curDoc = studioCtrl?.getDoc?.() || activeSynDoc;
        const texBox = studioHost.querySelector('#vss-latex-out');
        const latex =
          texBox?.value?.trim() ||
          (curDoc && window.SyntaxLatexExporter?.exportLatex
            ? window.SyntaxLatexExporter.exportLatex(curDoc)
            : '');
        return { latex, title: curDoc?.title || 'Syntax Figure' };
      };

      container.querySelector('#so-syn-ins-doc').onclick = () => {
        const { latex, title } = getCurrentLatexAndTitle();
        if (!latex) return;
        const docId = container.querySelector('#so-syn-doc-sel').value;
        const wrapFig = container.querySelector('#so-syn-wrap-fig').checked;
        const insertedDoc = insertSyntaxFigureIntoDocument(owner, docId, latex, title, wrapFig, options.targetPageIndex ?? null);
        feedbackMsg = `✅ Inserted figure into "${insertedDoc?.title || 'Document'}"`;
        options.onInserted?.({ target: 'document', doc: insertedDoc, latex });
        options.onBinderChanged?.();
        draw();
      };

      container.querySelector('#so-syn-ins-beamer').onclick = () => {
        const { latex, title } = getCurrentLatexAndTitle();
        if (!latex) return;
        const presId = container.querySelector('#so-syn-pres-sel').value;
        const insertedPres = insertSyntaxFigureIntoBeamerDeck(owner, presId, latex, title);
        feedbackMsg = `✅ Inserted Beamer slide into "${insertedPres?.title || 'Beamer Deck'}"`;
        options.onInserted?.({ target: 'beamer', presentation: insertedPres, latex });
        options.onBinderChanged?.();
        draw();
      };

      container.querySelectorAll('.so-syn-open').forEach((btn) => {
        btn.onclick = () => {
          const picked = (owner.syntaxDocuments || []).find((d) => d.id === btn.dataset.sid);
          if (!picked) return;
          activeSyntaxDocIdByOwner.set(owner, picked.id);
          if (studioCtrl?.setDoc) studioCtrl.setDoc(picked);
          else draw();
        };
      });

      container.querySelectorAll('.so-syn-copy').forEach((btn) => {
        btn.onclick = () => {
          const picked = (owner.syntaxDocuments || []).find((d) => d.id === btn.dataset.sid);
          if (!picked || !window.SyntaxLatexExporter?.exportLatex) return;
          navigator.clipboard?.writeText(window.SyntaxLatexExporter.exportLatex(picked));
          feedbackMsg = `📋 Copied LaTeX for "${picked.title}"`;
          draw();
        };
      });

      container.querySelectorAll('.so-syn-del').forEach((btn) => {
        btn.onclick = () => {
          owner.syntaxDocuments = (owner.syntaxDocuments || []).filter((d) => d.id !== btn.dataset.sid);
          if (activeSyntaxDocIdByOwner.get(owner) === btn.dataset.sid) {
            activeSyntaxDocIdByOwner.set(owner, owner.syntaxDocuments[0]?.id || null);
          }
          window.StudioStore?.saveNow?.();
          options.onBinderChanged?.();
          draw();
        };
      });
    };

    draw();
  }

  function normalizeDocument(doc, index = 0, ownerName = 'Workspace') {
    if (!doc || typeof doc !== 'object') {
      return {
        id: `doc-${Date.now()}-${index}`,
        title: `${ownerName} Document ${index + 1}`,
        docClass: 'article',
        baseFontSize: 11,
        pages: [{ id: `pg-${Date.now()}-1`, title: 'Page 1', html: '<p></p>' }],
        binderTags: [],
        updatedAt: new Date().toISOString()
      };
    }
    if (!doc.id) doc.id = `doc-${Date.now()}-${index}`;
    if (!doc.title) doc.title = `${ownerName} Document ${index + 1}`;
    if (!doc.docClass) doc.docClass = 'article';
    if (!doc.baseFontSize) doc.baseFontSize = 11;
    if (!Array.isArray(doc.binderTags)) doc.binderTags = [];

    if (!Array.isArray(doc.pages) || !doc.pages.length) {
      const legacy = doc.htmlContent || doc.body || doc.content || '';
      const html = String(legacy).trim().startsWith('<')
        ? String(legacy)
        : `<p>${escapeHtml(legacy).replace(/\n/g, '<br/>')}</p>`;
      doc.pages = [{ id: `pg-${Date.now()}-1`, title: 'Page 1', html }];
    }
    return doc;
  }

  function ensureDocState(owner, preferredDocId = null) {
    if (!Array.isArray(owner.documents)) owner.documents = [];
    const ownerName = owner.name || owner.title || owner.languageName || 'Workspace';
    if (!owner.documents.length) {
      owner.documents.push(normalizeDocument(null, 0, ownerName));
    }
    owner.documents = owner.documents.map((d, i) => normalizeDocument(d, i, ownerName));

    let activeId = preferredDocId || activeDocIdByOwner.get(owner);
    if (!activeId || !owner.documents.some((d) => d.id === activeId)) {
      activeId = owner.documents[0].id;
    }
    activeDocIdByOwner.set(owner, activeId);
    const doc = owner.documents.find((d) => d.id === activeId) || owner.documents[0];
    doc.binderTags = syncItemBinderTags(owner, `doc:${doc.id}`, doc.binderTags);
    return doc;
  }

  function buildTermLookup(owner) {
    const lookup = new Map();
    const put = (key, meta) => {
      const k = String(key || '').trim().toLowerCase();
      if (k && !lookup.has(k)) lookup.set(k, meta);
    };

    for (const d of owner.documents || []) {
      put(d.title, { kind: 'doc', id: d.id, label: `Document: ${d.title}` });
    }
    for (const sh of owner.spreadsheets || []) {
      put(sh.title, { kind: 'sheet', id: sh.id, label: `Spreadsheet: ${sh.title}` });
    }
    for (const lx of owner.lexicon || []) {
      put(lx.form, { kind: 'lexeme', id: lx.id, label: `Lexeme: ${lx.form}` });
      put(lx.lemma, { kind: 'lexeme', id: lx.id, label: `Lemma: ${lx.lemma}` });
    }
    for (const e of window.KnowledgeCatalog?.BUILTIN_ENTITIES || []) {
      if (e.kind === 'Ontology Class' || e.kind === 'Linguistic Feature' || e.kind === 'Language') {
        put(e.name, { kind: 'catalog', id: e.id, label: `Atlas: ${e.name}` });
      }
    }
    return lookup;
  }

  function renderRichLinksHtml(rawText, owner) {
    const lookup = buildTermLookup(owner);
    const escaped = escapeHtml(rawText || '');

    // 1. [@source]
    let out = escaped.replace(/\[@([^\]]+)\]/g, (_, sid) => {
      const clean = sid.trim();
      return `<button type="button" class="btn ghost so-ref-btn" data-refid="${escapeHtml(clean)}" style="padding:1px 6px;font-size:11px;display:inline;">📎 @${escapeHtml(clean)}</button>`;
    });

    // 2. [[term]]
    out = out.replace(/\[\[([^\]]+)\]\]/g, (_, term) => {
      const clean = term.trim();
      const hit = lookup.get(clean.toLowerCase());
      return `<button type="button" class="btn ghost so-term-btn" data-term="${escapeHtml(clean)}" data-id="${escapeHtml(hit?.id || '')}" data-kind="${escapeHtml(hit?.kind || 'term')}" style="padding:1px 6px;font-size:11px;display:inline;border-color:#0284c7;">🔗 ${escapeHtml(clean)}</button>`;
    });

    // 3. {TERM-LINK} (pages, sections, docs, citations, atlas terms)
    out = out.replace(/\{([^{}\n]+)\}/g, (full, token) => {
      const clean = token.trim();
      if (!clean) return full;
      const pageMatch = clean.match(/^(?:page\s*)?(\d+)$/i);
      if (pageMatch) {
        return `<button type="button" class="btn ghost so-page-link" data-page="${Number(pageMatch[1]) - 1}" style="padding:1px 6px;font-size:11px;display:inline;border-color:#7c3aed;">📄 ${escapeHtml(clean)}</button>`;
      }
      const hit = lookup.get(clean.toLowerCase());
      return `<button type="button" class="btn ghost so-term-link" data-term="${escapeHtml(clean)}" data-id="${escapeHtml(hit?.id || '')}" data-kind="${escapeHtml(hit?.kind || 'term')}" style="padding:1px 6px;font-size:11px;display:inline;border-color:#0ea5e9;">✦ ${escapeHtml(clean)}</button>`;
    });

    return out.replace(/\n/g, '<br/>');
  }

  function compileDocLatex(doc) {
    if (window.OfficeLatexBridge?.compileDocumentToLatex) {
      return window.OfficeLatexBridge.compileDocumentToLatex(doc);
    }
    const pagesTex = (doc.pages || [])
      .map((p, i) => `% Page ${i + 1}\n${escapeTexFallback((p.html || '').replace(/<[^>]+>/g, ' '))}`)
      .join('\n\\newpage\n');
    return `\\documentclass{article}\n\\begin{document}\n\\title{${escapeTexFallback(doc.title)}}\n\\maketitle\n${pagesTex}\n\\end{document}`;
  }

  function parseDocLatex(tex, doc) {
    if (window.OfficeLatexBridge?.parseLatexToDocumentPages) {
      return window.OfficeLatexBridge.parseLatexToDocumentPages(tex, doc);
    }
    return {
      title: doc.title,
      pages: [{ id: `pg-${Date.now()}`, title: 'Page 1', html: `<p>${escapeHtml(tex)}</p>` }]
    };
  }

  function appendLatexToPage(pageObj, texSnippet) {
    const clean = String(texSnippet || '').trim();
    if (!clean) return;
    const blockHtml = `<pre data-raw-latex="${escapeHtml(clean)}" style="background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;white-space:pre-wrap;">${escapeHtml(clean)}</pre>`;
    pageObj.html = `${pageObj.html || ''}\n${blockHtml}`;
  }

  function renderWordEditor(container, owner, options = {}) {
    if (!container || !owner) return;
    ensureWorkspaceBinder(owner);
    normalizeWorkspaceFlexData(owner);
    const allowLp = canApplyLanguagePage(owner, options);
    const hasFlexLexicon = Array.isArray(owner.lexicon) && owner.lexicon.length > 0;
    const doc = ensureDocState(owner, options.preferredDocId || null);
    let pageIdx = 0;
    let viewMode = 'visual'; // 'visual' | 'split' | 'latex'
    let showSyntaxPanel = false;
    let latexDraft = compileDocLatex(doc);

    const draw = () => {
      const pages = doc.pages || [];
      pageIdx = Math.max(0, Math.min(pageIdx, pages.length - 1));
      const curPage = pages[pageIdx];

      const lp = owner.languagePage || { appliedDocIds: [], referencedSourceIds: [] };
      const isApplied = allowLp && Array.isArray(lp.appliedDocIds) && lp.appliedDocIds.includes(doc.id);

      const visibleDocs = (owner.documents || []).filter((d) => {
        if (!docFilterTag) return true;
        return (d.binderTags || []).some((t) => String(t).toLowerCase().includes(docFilterTag.toLowerCase()));
      });

      const allBinderLabels = [...new Set([
        ...(owner.binder?.tags || []).map((t) => t.label || t),
        ...(doc.binderTags || [])
      ])].filter(Boolean);

      container.innerHTML = `
        <div class="grid-2" style="align-items:start;grid-template-columns:250px 1fr;">
          <div class="card" style="padding:10px;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong>Documents (${owner.documents.length})</strong>
              <button type="button" class="btn" id="so-new-doc" style="padding:2px 8px;font-size:11px;">+ New</button>
            </div>
            <input id="so-doc-flt" value="${escapeHtml(docFilterTag)}" placeholder="Filter by binder tag..." style="width:100%;margin-bottom:8px;font-size:11.5px;" />
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${visibleDocs
                .map(
                  (d) => `
                <button type="button" class="btn ${d.id === doc.id ? '' : 'ghost'} so-pick-doc" data-did="${escapeHtml(d.id)}" style="justify-content:flex-start;text-align:left;font-size:12px;">
                  ${escapeHtml(d.title || d.id)}
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="card" style="border-left:4px solid #6366f1;">
            <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
              <input id="so-doc-title" value="${escapeHtml(doc.title)}" style="flex:1;min-width:210px;font-weight:700;" />
              <div class="row" style="gap:5px;flex-wrap:wrap;">
                <button type="button" class="btn ${viewMode === 'visual' ? '' : 'ghost'} so-vmode" data-vm="visual" style="padding:4px 8px;font-size:11px;">Visual</button>
                <button type="button" class="btn ${viewMode === 'split' ? '' : 'ghost'} so-vmode" data-vm="split" style="padding:4px 8px;font-size:11px;">⇄ Split LaTeX</button>
                <button type="button" class="btn ${viewMode === 'latex' ? '' : 'ghost'} so-vmode" data-vm="latex" style="padding:4px 8px;font-size:11px;">LaTeX (.tex)</button>
                <button type="button" class="btn ghost" id="so-gen-math" style="padding:4px 8px;font-size:11px;">∑ Math → LaTeX</button>
                <button type="button" class="btn ghost" id="so-gen-tree" style="padding:4px 8px;font-size:11px;">🌲 Syntax Modal</button>
                <button type="button" class="btn ${showSyntaxPanel ? 'secondary' : 'ghost'}" id="so-toggle-syntax-panel" style="padding:4px 8px;font-size:11px;">🌳 Syntax & Tree Figures (${(owner.syntaxDocuments || []).length})</button>
                ${
                  hasFlexLexicon || allowLp
                    ? `<button type="button" class="btn ghost" id="so-exp-lift" style="padding:4px 8px;font-size:11px;">⬇ LIFT</button>
                       <button type="button" class="btn ghost" id="so-exp-sfm" style="padding:4px 8px;font-size:11px;">⬇ SFM</button>
                       <button type="button" class="btn ghost" id="so-exp-xhtml" style="padding:4px 8px;font-size:11px;">⬇ XHTML</button>`
                    : ''
                }
                ${
                  allowLp
                    ? `<button type="button" class="btn ${isApplied ? 'secondary' : ''}" id="so-apply-lp" style="padding:4px 9px;font-size:11px;">
                        ${isApplied ? 'Applied to Language Page ✓' : 'Apply to Language Page'}
                      </button>`
                    : ''
                }
                <button type="button" class="btn danger" id="so-del-doc" style="padding:4px 8px;font-size:11px;">Delete</button>
              </div>
            </div>

            ${showSyntaxPanel ? `<div id="so-doc-syntax-panel-host" style="margin-bottom:10px;"></div>` : ''}

            <!-- Binder Tags Bar for Active Document -->
            <div class="row" style="gap:6px;margin-bottom:8px;padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;">
              <strong style="font-size:11.5px;">🏷️ Doc Tags:</strong>
              ${(doc.binderTags || [])
                .map((tg, ti) => `<span class="pill">${escapeHtml(tg)} <button type="button" class="so-rm-dtag" data-ti="${ti}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;">×</button></span>`)
                .join('')}
              <input id="so-add-dtag" list="so-dtag-list" placeholder="+ tag (Enter)" style="width:130px;padding:2px 6px;font-size:11.5px;" />
              <datalist id="so-dtag-list">
                ${allBinderLabels.map((lbl) => `<option value="${escapeHtml(lbl)}"></option>`).join('')}
              </datalist>
            </div>

            <!-- Page Switcher -->
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <div class="row" style="gap:5px;">
                ${pages.map((p, pi) => `<button type="button" class="btn ${pi === pageIdx ? 'secondary' : 'ghost'} so-pick-pg" data-pi="${pi}" style="padding:3px 8px;font-size:11px;">${escapeHtml(p.title || `Page ${pi + 1}`)}</button>`).join('')}
                <button type="button" class="btn ghost" id="so-add-pg" style="padding:3px 8px;font-size:11px;">+ Page</button>
              </div>
              <div class="row" style="gap:5px;">
                <button type="button" class="btn ghost" id="so-ins-link" style="padding:3px 8px;font-size:11px;">+ {TERM-LINK}</button>
                <button type="button" class="btn ghost" id="so-ins-term" style="padding:3px 8px;font-size:11px;">+ [[term]]</button>
                <button type="button" class="btn ghost" id="so-ins-ref" style="padding:3px 8px;font-size:11px;">+ [@source]</button>
              </div>
            </div>

            ${
              viewMode === 'latex'
                ? `
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <span style="font-size:11.5px;color:var(--muted);">Edit LaTeX directly and sync back to visual pages.</span>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn" id="so-compile-tex" style="padding:3px 8px;font-size:11px;">Compile Visual → LaTeX</button>
                    <button type="button" class="btn secondary" id="so-apply-tex" style="padding:3px 8px;font-size:11px;">⇄ Apply LaTeX → Visual</button>
                  </div>
                </div>
                <textarea id="so-tex-editor" class="mono" rows="16" style="width:100%;">${escapeHtml(latexDraft)}</textarea>
              `
                : `
                <div style="${viewMode === 'split' ? 'display:grid;grid-template-columns:1fr 1fr;gap:10px;' : ''}">
                  <div>
                    <div id="so-rich-editor" contenteditable="true" style="min-height:240px;padding:12px;border:1px solid var(--input-border);border-radius:4px;background:var(--input-bg);color:var(--input-text);line-height:1.6;overflow:auto;">${curPage.html || ''}</div>
                  </div>
                  ${
                    viewMode === 'split'
                      ? `<div>
                          <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                            <strong style="font-size:11.5px;">Bidirectional LaTeX</strong>
                            <button type="button" class="btn secondary" id="so-apply-tex" style="padding:2px 7px;font-size:10.5px;">⇄ Sync → Visual</button>
                          </div>
                          <textarea id="so-tex-editor" class="mono" rows="12" style="width:100%;">${escapeHtml(latexDraft)}</textarea>
                        </div>`
                      : ''
                  }
                </div>
              `
            }

            <div class="card" style="padding:10px;background:var(--table-bg);margin-top:10px;margin-bottom:0;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong style="font-size:12px;">Interactive {TERM-LINK}, [[term]] & [@source] Preview</strong>
                <span class="pill">${escapeHtml(options.workspaceLabel || owner.name || owner.title || '')}</span>
              </div>
              <div id="so-doc-preview" style="font-size:13px;line-height:1.6;">${renderRichLinksHtml(curPage.html || '', owner)}</div>
            </div>
          </div>
        </div>
      `;

      // Mount embedded Syntax & Tree Figures panel if toggled open
      if (showSyntaxPanel) {
        const synHost = container.querySelector('#so-doc-syntax-panel-host');
        if (synHost) {
          renderSyntaxFiguresPanel(synHost, owner, {
            workspaceKind: options.workspaceKind || 'project',
            preferredDocId: doc.id,
            targetPageIndex: pageIdx,
            onClose: () => {
              showSyntaxPanel = false;
              draw();
            },
            onInserted: () => {
              latexDraft = compileDocLatex(doc);
              options.onBinderChanged?.();
              draw();
            },
            onBinderChanged: options.onBinderChanged
          });
        }
      }

      // Wire sidebar & doc controls
      container.querySelector('#so-doc-flt').oninput = (e) => { docFilterTag = e.target.value; draw(); };
      container.querySelector('#so-new-doc').onclick = () => {
        const nd = normalizeDocument(null, owner.documents.length, owner.name || owner.title || 'Workspace');
        owner.documents.unshift(nd);
        activeDocIdByOwner.set(owner, nd.id);
        latexDraft = compileDocLatex(nd);
        window.StudioStore?.saveNow?.();
        options.onBinderChanged?.();
        draw();
      };
      container.querySelectorAll('.so-pick-doc').forEach((b) => {
        b.onclick = () => {
          activeDocIdByOwner.set(owner, b.dataset.did);
          pageIdx = 0;
          const nextDoc = ensureDocState(owner, b.dataset.did);
          latexDraft = compileDocLatex(nextDoc);
          draw();
        };
      });
      container.querySelector('#so-doc-title').oninput = (e) => {
        doc.title = e.target.value;
        doc.updatedAt = new Date().toISOString();
        window.StudioStore?.commit?.();
      };

      // LIFT / SFM / XHTML export hooks
      const baseSlug = String(owner.name || owner.languageName || owner.title || 'dictionary').replace(/\W+/g, '_');
      container.querySelector('#so-exp-lift')?.addEventListener('click', () => {
        downloadFile(`${baseSlug}.lift`, exportLiftXml(owner), 'application/xml;charset=utf-8');
      });
      container.querySelector('#so-exp-sfm')?.addEventListener('click', () => {
        downloadFile(`${baseSlug}.sfm`, exportSfm(owner));
      });
      container.querySelector('#so-exp-xhtml')?.addEventListener('click', () => {
        downloadFile(`${baseSlug}.xhtml`, exportXhtmlDictionary(owner), 'application/xhtml+xml;charset=utf-8');
      });

      // Doc binder tags
      container.querySelectorAll('.so-rm-dtag').forEach((b) => {
        b.onclick = () => {
          doc.binderTags.splice(Number(b.dataset.ti), 1);
          syncItemBinderTags(owner, `doc:${doc.id}`, doc.binderTags);
          window.StudioStore?.saveNow?.();
          options.onBinderChanged?.();
          draw();
        };
      });
      const addTagInp = container.querySelector('#so-add-dtag');
      if (addTagInp) {
        addTagInp.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const val = addTagInp.value.trim();
            if (!val) return;
            if (!doc.binderTags.includes(val)) doc.binderTags.push(val);
            syncItemBinderTags(owner, `doc:${doc.id}`, doc.binderTags);
            window.StudioStore?.saveNow?.();
            options.onBinderChanged?.();
            draw();
          }
        };
      }

      // View modes
      container.querySelectorAll('.so-vmode').forEach((b) => {
        b.onclick = () => {
          if (viewMode === 'visual') latexDraft = compileDocLatex(doc);
          viewMode = b.dataset.vm;
          draw();
        };
      });

      container.querySelector('#so-toggle-syntax-panel').onclick = () => {
        showSyntaxPanel = !showSyntaxPanel;
        draw();
      };

      // Pages & snippets
      container.querySelectorAll('.so-pick-pg').forEach((b) => { b.onclick = () => { pageIdx = Number(b.dataset.pi); draw(); }; });
      container.querySelector('#so-add-pg').onclick = () => {
        pages.push({ id: `pg-${Date.now()}`, title: `Page ${pages.length + 1}`, html: '<p></p>' });
        pageIdx = pages.length - 1;
        window.StudioStore?.saveNow?.();
        draw();
      };

      const insertSnippet = (token) => {
        curPage.html = `${curPage.html || ''} ${escapeHtml(token)}`;
        latexDraft = compileDocLatex(doc);
        window.StudioStore?.commit?.();
        draw();
      };
      container.querySelector('#so-ins-link').onclick = () => insertSnippet('{Section 1}');
      container.querySelector('#so-ins-term').onclick = () => insertSnippet('[[term]]');
      container.querySelector('#so-ins-ref').onclick = () => insertSnippet('[@source-id]');

      // Visual Math & 7-Formalism Visual Syntax generators
      container.querySelector('#so-gen-math').onclick = () => {
        const firstSheet = owner.spreadsheets?.[0] || null;
        const initModel = window.VisualMathStudio?.createDefaultModel
          ? { ...window.VisualMathStudio.createDefaultModel(), ...(window.OfficeLatexBridge?.inferMathBindingFromSheet?.(firstSheet) || {}) }
          : null;
        const onIns = (tex) => {
          appendLatexToPage(curPage, tex);
          latexDraft = compileDocLatex(doc);
          window.StudioStore?.saveNow?.();
          draw();
        };
        if (window.OfficeLatexBridge?.openVisualMathModal) window.OfficeLatexBridge.openVisualMathModal(initModel, onIns);
      };

      container.querySelector('#so-gen-tree').onclick = () => {
        const linked = resolveLinkedParserForOwner(owner);
        const onIns = (tex) => {
          appendLatexToPage(curPage, tex);
          latexDraft = compileDocLatex(doc);
          window.StudioStore?.saveNow?.();
          draw();
        };
        if (window.VisualSyntaxStudio?.openModal) {
          window.VisualSyntaxStudio.openModal({
            workspaceType: options.workspaceKind === 'conlang' ? 'conlang' : options.workspaceKind === 'langstudy' ? 'language' : 'research',
            scopeKey: linked.scopeKey,
            targetObject: owner,
            parser: linked.parser,
            onInsertLatex: onIns
          });
        } else if (window.OfficeLatexBridge?.openVisualTreeModal) {
          window.OfficeLatexBridge.openVisualTreeModal(onIns);
        } else if (window.StudioLatex?.openVisualStructureBuilder) {
          window.StudioLatex.openVisualStructureBuilder(onIns);
        }
      };

      // Rich editor & LaTeX sync
      const richEd = container.querySelector('#so-rich-editor');
      if (richEd) {
        richEd.oninput = () => {
          curPage.html = richEd.innerHTML;
          doc.updatedAt = new Date().toISOString();
          container.querySelector('#so-doc-preview').innerHTML = renderRichLinksHtml(curPage.html, owner);
          wirePreviewLinks();
          window.StudioStore?.commit?.();
        };
      }

      const texEd = container.querySelector('#so-tex-editor');
      if (texEd) {
        texEd.oninput = () => { latexDraft = texEd.value; };
      }
      container.querySelector('#so-compile-tex')?.addEventListener('click', () => {
        latexDraft = compileDocLatex(doc);
        draw();
      });
      container.querySelector('#so-apply-tex')?.addEventListener('click', () => {
        const parsed = parseDocLatex(texEd ? texEd.value : latexDraft, doc);
        doc.title = parsed.title || doc.title;
        doc.pages = parsed.pages;
        pageIdx = 0;
        latexDraft = compileDocLatex(doc);
        window.StudioStore?.saveNow?.();
        draw();
      });

      // Language page apply (gated)
      const applyLpBtn = container.querySelector('#so-apply-lp');
      if (applyLpBtn && allowLp) {
        applyLpBtn.onclick = () => {
          if (!owner.languagePage) owner.languagePage = { appliedDocIds: [], appliedSpreadsheetIds: [], referencedSourceIds: [] };
          if (!Array.isArray(owner.languagePage.appliedDocIds)) owner.languagePage.appliedDocIds = [];
          if (!owner.languagePage.appliedDocIds.includes(doc.id)) owner.languagePage.appliedDocIds.push(doc.id);
          const allHtml = pages.map((p) => p.html || '').join('\n');
          const refs = [...allHtml.matchAll(/\[@([^\]]+)\]/g)].map((m) => m[1].trim());
          if (!Array.isArray(owner.languagePage.referencedSourceIds)) owner.languagePage.referencedSourceIds = [];
          for (const r of refs) {
            if (!owner.languagePage.referencedSourceIds.includes(r)) owner.languagePage.referencedSourceIds.push(r);
          }
          window.StudioStore?.saveNow?.();
          draw();
        };
      }

      container.querySelector('#so-del-doc').onclick = () => {
        const idx = owner.documents.findIndex((d) => d.id === doc.id);
        if (idx < 0) return;
        owner.documents.splice(idx, 1);
        if (owner.languagePage?.appliedDocIds) {
          owner.languagePage.appliedDocIds = owner.languagePage.appliedDocIds.filter((id) => id !== doc.id);
        }
        delete owner.binder.itemTags[`doc:${doc.id}`];
        activeDocIdByOwner.delete(owner);
        window.StudioStore?.saveNow?.();
        options.onBinderChanged?.();
        draw();
      };

      function wirePreviewLinks() {
        const prev = container.querySelector('#so-doc-preview');
        if (!prev) return;
        prev.querySelectorAll('.so-page-link').forEach((b) => {
          b.onclick = () => { pageIdx = Math.max(0, Math.min(pages.length - 1, Number(b.dataset.page) || 0)); draw(); };
        });
        prev.querySelectorAll('.so-term-btn').forEach((b) => {
          b.onclick = () => {
            const kind = b.dataset.kind;
            const id = b.dataset.id;
            const term = b.dataset.term;
            if (kind === 'doc' && id) { activeDocIdByOwner.set(owner, id); draw(); }
            else if (window.StudioTerms?.focusEntity) window.StudioTerms.focusEntity(id || term);
          };
        });
        prev.querySelectorAll('.so-ref-btn').forEach((b) => {
          b.onclick = () => {
            const refId = b.dataset.refid;
            if (window.StudioPdfReader?.openPaperModal) {
              const store = window.StudioStore?.get?.();
              const hit = (store?.papers || []).find((p) => p.id === refId || p.title === refId);
              if (hit) { window.StudioPdfReader.openPaperModal(hit.id); return; }
            }
            if (window.StudioTerms?.focusEntity) window.StudioTerms.focusEntity(refId);
          };
        });
      }

      wirePreviewLinks();
    };

    draw();
  }

  function compileSheetLatex(sheet) {
    if (window.OfficeLatexBridge?.compileSheetToLatex) {
      return window.OfficeLatexBridge.compileSheetToLatex(sheet);
    }
    const rows = (sheet.rows || []).map((r) => (r || []).map(escapeTexFallback).join(' & ') + ' \\\\').join('\n');
    return `\\begin{tabular}{ll}\n${rows}\n\\end{tabular}`;
  }

  function renderExcelEditor(container, owner, preferredSheetId = null, options = {}) {
    if (!container || !owner) return;
    ensureWorkspaceBinder(owner);
    const allowLp = canApplyLanguagePage(owner, options);

    if (!Array.isArray(owner.spreadsheets)) owner.spreadsheets = [];
    if (!owner.spreadsheets.length) {
      owner.spreadsheets.push({
        id: `sheet-${Date.now()}`,
        title: 'Paradigm Sheet',
        binderTags: [],
        rows: [
          ['Category', 'Form', 'Gloss', 'Notes', 'Example'],
          ['', '', '', '', '']
        ]
      });
    }

    const activeId = preferredSheetId || activeSheetIdByOwner.get(owner) || owner.spreadsheets[0].id;
    activeSheetIdByOwner.set(owner, activeId);
    const sheet = owner.spreadsheets.find((s) => s.id === activeId) || owner.spreadsheets[0];
    let showLatexBox = false;
    let sheetLatex = compileSheetLatex(sheet);

    const draw = () => {
      const cols = Math.max(2, ...(sheet.rows || []).map((r) => (r || []).length));
      const lp = owner.languagePage || { appliedSpreadsheetIds: [] };
      const isApplied = allowLp && Array.isArray(lp.appliedSpreadsheetIds) && lp.appliedSpreadsheetIds.includes(sheet.id);

      container.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
            <div class="row" style="gap:6px;">
              <select id="so-sh-sel">
                ${owner.spreadsheets.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === sheet.id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('')}
              </select>
              <input id="so-sh-title" value="${escapeHtml(sheet.title)}" style="font-weight:700;" />
              <button type="button" class="btn" id="so-sh-new">+ Sheet</button>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn ghost" id="so-sh-add-row">+ Row</button>
              <button type="button" class="btn ghost" id="so-sh-math">∑ Math Code</button>
              <button type="button" class="btn ghost" id="so-sh-tree">🌳 Syntax / HPSG</button>
              <button type="button" class="btn ghost" id="so-sh-tex-toggle">${showLatexBox ? 'Hide LaTeX' : '⇄ LaTeX Table'}</button>
              ${
                allowLp
                  ? `<button type="button" class="btn ${isApplied ? 'secondary' : ''}" id="so-sh-apply-lp">
                      ${isApplied ? 'Applied to Language Page ✓' : 'Apply to Language Page'}
                    </button>`
                  : ''
              }
            </div>
          </div>

          <div style="overflow:auto;">
            <table>
              <tbody>
                ${(sheet.rows || [])
                  .map(
                    (row, rIdx) => `
                  <tr>
                    ${Array.from({ length: cols }, (_, cIdx) => `
                      <td><input class="so-cell mono" data-r="${rIdx}" data-c="${cIdx}" value="${escapeHtml(row?.[cIdx] ?? '')}" style="width:100%;min-width:110px;${rIdx === 0 ? 'font-weight:700;' : ''}" /></td>
                    `).join('')}
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          ${
            showLatexBox
              ? `<div style="margin-top:10px;">
                  <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                    <strong style="font-size:12px;">Bidirectional LaTeX Tabular</strong>
                    <div class="row" style="gap:5px;">
                      <button type="button" class="btn ghost" id="so-sh-tex-compile" style="padding:2px 8px;font-size:11px;">Sheet → LaTeX</button>
                      <button type="button" class="btn secondary" id="so-sh-tex-apply" style="padding:2px 8px;font-size:11px;">⇄ LaTeX → Sheet</button>
                    </div>
                  </div>
                  <textarea id="so-sh-tex-area" class="mono" rows="6" style="width:100%;">${escapeHtml(sheetLatex)}</textarea>
                </div>`
              : ''
          }
        </div>
      `;

      container.querySelector('#so-sh-sel').onchange = (e) => {
        activeSheetIdByOwner.set(owner, e.target.value);
        renderExcelEditor(container, owner, e.target.value, options);
      };
      container.querySelector('#so-sh-title').oninput = (e) => {
        sheet.title = e.target.value;
        window.StudioStore?.commit?.();
      };
      container.querySelector('#so-sh-new').onclick = () => {
        const ns = {
          id: `sheet-${Date.now()}`,
          title: `Sheet ${owner.spreadsheets.length + 1}`,
          binderTags: [],
          rows: [['Category', 'Form', 'Gloss', 'Notes', 'Example'], ['', '', '', '', '']]
        };
        owner.spreadsheets.push(ns);
        activeSheetIdByOwner.set(owner, ns.id);
        window.StudioStore?.saveNow?.();
        options.onBinderChanged?.();
        renderExcelEditor(container, owner, ns.id, options);
      };
      container.querySelector('#so-sh-add-row').onclick = () => {
        sheet.rows.push(Array.from({ length: cols }, () => ''));
        window.StudioStore?.saveNow?.();
        draw();
      };
      container.querySelector('#so-sh-math').onclick = () => {
        const binding = window.OfficeLatexBridge?.inferMathBindingFromSheet?.(sheet) || {};
        const initModel = window.VisualMathStudio?.createDefaultModel
          ? { ...window.VisualMathStudio.createDefaultModel(), ...binding }
          : null;
        window.OfficeLatexBridge?.openVisualMathModal?.(initModel, (tex) => {
          sheet.rows.push(['Formula', tex, '', '', '']);
          window.StudioStore?.saveNow?.();
          draw();
        });
      };
      container.querySelector('#so-sh-tree').onclick = () => {
        const linked = resolveLinkedParserForOwner(owner);
        const onIns = (tex) => {
          sheet.rows.push(['Syntax / HPSG', tex, '', '', '']);
          window.StudioStore?.saveNow?.();
          draw();
        };
        if (window.VisualSyntaxStudio?.openModal) {
          window.VisualSyntaxStudio.openModal({
            workspaceType: options.workspaceKind === 'conlang' ? 'conlang' : options.workspaceKind === 'langstudy' ? 'language' : 'research',
            scopeKey: linked.scopeKey,
            targetObject: owner,
            parser: linked.parser,
            onInsertLatex: onIns
          });
        } else if (window.OfficeLatexBridge?.openVisualTreeModal) {
          window.OfficeLatexBridge.openVisualTreeModal(onIns);
        } else if (window.StudioLatex?.openVisualStructureBuilder) {
          window.StudioLatex.openVisualStructureBuilder(onIns);
        }
      };
      container.querySelector('#so-sh-tex-toggle').onclick = () => {
        showLatexBox = !showLatexBox;
        sheetLatex = compileSheetLatex(sheet);
        draw();
      };
      container.querySelector('#so-sh-tex-compile')?.addEventListener('click', () => {
        sheetLatex = compileSheetLatex(sheet);
        draw();
      });
      container.querySelector('#so-sh-tex-apply')?.addEventListener('click', () => {
        const raw = container.querySelector('#so-sh-tex-area')?.value || '';
        if (window.OfficeLatexBridge?.parseLatexToSheetRows) {
          sheet.rows = window.OfficeLatexBridge.parseLatexToSheetRows(raw);
          sheetLatex = compileSheetLatex(sheet);
          window.StudioStore?.saveNow?.();
          draw();
        }
      });

      const applyLpBtn = container.querySelector('#so-sh-apply-lp');
      if (applyLpBtn && allowLp) {
        applyLpBtn.onclick = () => {
          if (!owner.languagePage) owner.languagePage = { appliedDocIds: [], appliedSpreadsheetIds: [], referencedSourceIds: [] };
          if (!Array.isArray(owner.languagePage.appliedSpreadsheetIds)) owner.languagePage.appliedSpreadsheetIds = [];
          if (!owner.languagePage.appliedSpreadsheetIds.includes(sheet.id)) owner.languagePage.appliedSpreadsheetIds.push(sheet.id);
          window.StudioStore?.saveNow?.();
          draw();
        };
      }

      container.querySelectorAll('.so-cell').forEach((inp) => {
        inp.oninput = () => {
          const r = Number(inp.dataset.r);
          const c = Number(inp.dataset.c);
          if (!sheet.rows[r]) sheet.rows[r] = [];
          sheet.rows[r][c] = inp.value;
          window.StudioStore?.commit?.();
        };
      });
    };

    draw();
  }

  return {
    ensureWorkspaceBinder,
    syncItemBinderTags,
    normalizeFlexEntryMeta,
    normalizeWorkspaceFlexData,
    normalizeStoreFlexFields,
    exportLiftXml,
    exportSfm,
    exportXhtmlDictionary,
    renderRichLinksHtml,
    renderSyntaxFiguresPanel,
    insertSyntaxFigureIntoDocument,
    insertSyntaxFigureIntoBeamerDeck,
    renderWordEditor,
    renderExcelEditor
  };
})();