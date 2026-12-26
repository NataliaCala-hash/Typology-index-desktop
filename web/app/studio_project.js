// web/app/studio_project.js
// Research Projects Studio: Project-Scoped Binder, Notebook, mOWL Semantic Corpus,
// Syntax & Tree Figures (7-Formalism Comparative Derivations + Parser Validation +
// Direct Document & Beamer LaTeX Insertion), Bibliography, Uniform Bidirectional
// Documents, Spreadsheets, Presentations & Find Papers.
window.StudioProject = (() => {
  let activeProjectId = null;
  let activeTab = 'binder';
  let preferredDocId = null;
  let preferredSheetId = null;
  let preferredSyntaxDocId = null;
  let binderViewMode = 'grouped'; // 'grouped' | 'items'
  let binderTypeFilter = 'ALL';
  let binderSearch = '';
  let activeSyntaxCtrl = null;
  let lastValidationResult = null;
  let lastInsertFeedback = '';

  function escapeAttr(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function destroyActiveSyntaxCtrl() {
    if (activeSyntaxCtrl) {
      activeSyntaxCtrl.destroy?.();
      activeSyntaxCtrl = null;
    }
  }

  function ensureProjectShape(p) {
    if (!p || typeof p !== 'object') return p;
    if (!p.title) p.title = 'Untitled Research Project';
    if (!p.description) p.description = '';
    if (!Array.isArray(p.bibliography)) p.bibliography = [];
    if (!Array.isArray(p.documents)) p.documents = [];
    if (!Array.isArray(p.spreadsheets)) p.spreadsheets = [];
    if (!Array.isArray(p.presentations)) p.presentations = [];
    if (!Array.isArray(p.syntaxDocuments)) p.syntaxDocuments = [];
    if (typeof p.linkedParserRef !== 'string') p.linkedParserRef = '';
    if (!Array.isArray(p.notebook)) {
      p.notebook = [
        {
          id: `nb-${Date.now()}`,
          title: 'Analysis Cell 1',
          lang: 'python',
          code: '# Python / R analysis or research notes\nprint("Research project ready")',
          output: ''
        }
      ];
    }
    if (!p.binder || typeof p.binder !== 'object') {
      p.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(p.binder.tags)) p.binder.tags = [];
    if (!p.binder.itemTags || typeof p.binder.itemTags !== 'object') p.binder.itemTags = {};
    if (window.StudioOffice?.ensureWorkspaceBinder) {
      window.StudioOffice.ensureWorkspaceBinder(p);
    }
    return p;
  }

  function addPaperToProject(project, paperId, initialAnnotation = '') {
    ensureProjectShape(project);
    if (project.bibliography.some((e) => e.paperId === paperId)) return false;
    project.bibliography.unshift({
      paperId,
      annotation: initialAnnotation,
      addedAt: new Date().toISOString()
    });
    return true;
  }

  function syncProjectDocumentTags(proj) {
    ensureProjectShape(proj);
    for (const doc of proj.documents || []) {
      const key = `doc:${doc.id}`;
      const fromBinder = Array.isArray(proj.binder.itemTags[key]) ? proj.binder.itemTags[key] : [];
      const fromDoc = Array.isArray(doc.binderTags) ? doc.binderTags : [];
      const merged = Array.from(new Set([...fromBinder, ...fromDoc].map((t) => String(t).trim()).filter(Boolean)));
      proj.binder.itemTags[key] = merged;
      doc.binderTags = merged;
      for (const lbl of merged) {
        if (!proj.binder.tags.some((t) => t.label.toLowerCase() === lbl.toLowerCase())) {
          proj.binder.tags.push({
            id: `btag-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            label: lbl,
            category: 'Custom Keyword'
          });
        }
      }
    }
  }

  function syncPreferredSheetId(proj) {
    if (!Array.isArray(proj.spreadsheets) || !proj.spreadsheets.length) {
      preferredSheetId = null;
      return;
    }
    if (!preferredSheetId || !proj.spreadsheets.some((s) => s.id === preferredSheetId)) {
      preferredSheetId = proj.spreadsheets[0].id;
    }
  }

  // ==================== LINKED LANGUAGE / CONLANG PARSER RESOLUTION ====================

  function listLinkableParsers(store) {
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

  function resolveLinkedParser(proj, store) {
    const ref = String(proj?.linkedParserRef || '').trim();
    if (!ref) return { ref: '', kind: null, label: '', target: null, parser: null, scopeKey: `project:${proj?.id || 'default'}` };

    const items = listLinkableParsers(store);
    const match = items.find((it) => it.ref === ref);
    if (!match) return { ref: '', kind: null, label: '', target: null, parser: null, scopeKey: `project:${proj?.id || 'default'}` };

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

  // ==================== DIRECT LATEX INSERTION INTO DOCUMENTS & BEAMER DECKS ====================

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

  function insertLatexIntoProjectDocument(proj, docId, latexCode, figureTitle, wrapAsFigure = true) {
    ensureProjectShape(proj);
    let doc = (proj.documents || []).find((d) => d.id === docId) || null;
    if (!doc) {
      doc = {
        id: `doc-${Date.now()}`,
        title: `${proj.title} — Manuscript`,
        docClass: 'article',
        body: '',
        latex: '',
        pages: [{ id: `pg-${Date.now()}`, title: 'Page 1', content: '' }],
        binderTags: ['syntax-figure'],
        updatedAt: new Date().toISOString()
      };
      proj.documents.unshift(doc);
    }

    const snippet = wrapAsFigure ? wrapFigureLatex(latexCode, figureTitle) : latexCode;
    const block = `\n\n% --- Syntax Figure: ${figureTitle} ---\n${snippet}\n`;

    if (Array.isArray(doc.pages) && doc.pages.length) {
      const targetPage = doc.pages[doc.pages.length - 1];
      targetPage.content = `${targetPage.content || ''}${block}`;
    }
    doc.body = `${doc.body || ''}${block}`;
    if (typeof doc.latex === 'string') {
      doc.latex = `${doc.latex}${block}`;
    }
    doc.updatedAt = new Date().toISOString();
    preferredDocId = doc.id;
    StudioStore.saveNow();
    return doc;
  }

  function insertLatexIntoBeamerDeck(proj, presId, latexCode, figureTitle) {
    ensureProjectShape(proj);
    let pres = (proj.presentations || []).find((p) => p.id === presId) || null;
    if (!pres) {
      pres = {
        id: `pres-${Date.now()}`,
        title: `${proj.title} — Beamer Deck`,
        theme: 'Madrid',
        slides: [],
        latex: '',
        updatedAt: new Date().toISOString()
      };
      proj.presentations.unshift(pres);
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
      notes: 'Generated from Visual Syntax Creator'
    });
    pres.latex = `${pres.latex || ''}\n\n${frameBlock}\n`;
    pres.updatedAt = new Date().toISOString();
    StudioStore.saveNow();
    return pres;
  }

  // ==================== BINDER ASSETS ====================

  function collectProjectAssets(proj, store) {
    syncProjectDocumentTags(proj);
    const assets = [];

    for (const entry of proj.bibliography || []) {
      const paper = (store.papers || []).find((x) => x.id === entry.paperId);
      assets.push({
        key: `paper:${entry.paperId}`,
        id: entry.paperId,
        type: 'Paper',
        icon: '📄',
        title: paper ? paper.title : '[Removed Library Paper]',
        subtitle: paper ? `${paper.authors || 'Unknown Authors'} • ${(paper.domains || []).join(', ')}` : '',
        tab: 'bibliography'
      });
    }

    for (const sdoc of proj.syntaxDocuments || []) {
      assets.push({
        key: `syntax:${sdoc.id}`,
        id: sdoc.id,
        type: 'Syntax Figure',
        icon: '🌳',
        title: sdoc.title || 'Untitled Syntax Figure',
        subtitle: `${String(sdoc.formalism || 'hpsg').toUpperCase()} • ${(sdoc.nodes || []).length} nodes, ${(sdoc.edges || []).length} edges`,
        tab: 'syntax'
      });
    }

    for (const doc of proj.documents || []) {
      const pageCount = Array.isArray(doc.pages) && doc.pages.length ? doc.pages.length : 1;
      assets.push({
        key: `doc:${doc.id}`,
        id: doc.id,
        type: 'Document',
        icon: '📝',
        title: doc.title || 'Untitled Document',
        subtitle: `${pageCount} page(s) • Bidirectional LaTeX (${doc.docClass || 'article'})`,
        tab: 'documents'
      });
    }

    for (const sh of proj.spreadsheets || []) {
      assets.push({
        key: `sheet:${sh.id}`,
        id: sh.id,
        type: 'Spreadsheet',
        icon: '📊',
        title: sh.title || 'Untitled Spreadsheet',
        subtitle: `${(sh.rows || []).length} rows`,
        tab: 'spreadsheets'
      });
    }

    for (const pres of proj.presentations || []) {
      assets.push({
        key: `slide:${pres.id}`,
        id: pres.id,
        type: 'Presentation',
        icon: '📽️',
        title: pres.title || 'Untitled Presentation',
        subtitle: `${(pres.slides || []).length || 1} slides`,
        tab: 'presentations'
      });
    }

    for (const cell of proj.notebook || []) {
      assets.push({
        key: `nb:${cell.id}`,
        id: cell.id,
        type: 'Notebook',
        icon: '📓',
        title: cell.title || `${(cell.lang || 'python').toUpperCase()} Cell`,
        subtitle: `Language: ${(cell.lang || 'python').toUpperCase()}`,
        tab: 'notebook'
      });
    }

    return assets;
  }

  function refreshProjectTabCounters(container, proj) {
    const bTab = container.querySelector('[data-ptab="binder"]');
    if (bTab) bTab.textContent = `🗂️ Binder (${proj.binder.tags.length} Tags)`;
    const synTab = container.querySelector('[data-ptab="syntax"]');
    if (synTab) synTab.textContent = `🌳 Syntax & Tree Figures (${(proj.syntaxDocuments || []).length})`;
    const dTab = container.querySelector('[data-ptab="documents"]');
    if (dTab) dTab.textContent = `📝 Documents (${proj.documents.length})`;
    const sTab = container.querySelector('[data-ptab="spreadsheets"]');
    if (sTab) sTab.textContent = `📊 Spreadsheets (${proj.spreadsheets.length})`;
    const pTab = container.querySelector('[data-ptab="presentations"]');
    if (pTab) pTab.textContent = `📽️ Presentations (${proj.presentations.length})`;
  }

  function render(container) {
    destroyActiveSyntaxCtrl();
    const store = StudioStore.get();
    if (!Array.isArray(store.projects)) store.projects = [];
    if (!store.projects.length) {
      store.projects.push(
        ensureProjectShape({
          id: `proj-${Date.now()}`,
          title: 'Primary Research Project',
          description: 'Interdisciplinary research workspace.',
          binder: { tags: [], itemTags: {} }
        })
      );
      StudioStore.saveNow();
    }

    if (!activeProjectId || !store.projects.some((p) => p.id === activeProjectId)) {
      activeProjectId = store.projects[0].id;
    }
    const proj = ensureProjectShape(store.projects.find((p) => p.id === activeProjectId));
    syncProjectDocumentTags(proj);
    syncPreferredSheetId(proj);

    const badge = document.getElementById('badge-projects');
    if (badge) badge.textContent = store.projects.length;

    const mowlScopeKey = window.MowlCorpusStore?.makeScopeKey?.('project', proj.id) || `project:${proj.id}`;
    const mowlCorpus = window.MowlCorpusStore?.getCorpus?.(mowlScopeKey, { label: proj.title });
    const mowlCount = (mowlCorpus?.sentences?.length || 0) + (mowlCorpus?.lexicalBindings?.length || 0);

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;justify-content:space-between;">
        <div class="row">
          <select id="pr-sel" style="min-width:220px;font-weight:700;">
            ${store.projects.map((p) => `<option value="${p.id}" ${p.id === proj.id ? 'selected' : ''}>${escapeAttr(p.title)}</option>`).join('')}
          </select>
          <input id="pr-title" value="${escapeAttr(proj.title)}" style="min-width:230px;font-weight:700;" />
          <button type="button" class="btn" id="pr-new">+ New Project</button>
          <button type="button" class="btn secondary" id="pr-save">Save Project</button>
        </div>
        ${store.projects.length > 1 ? `<button type="button" class="btn danger" id="pr-del">Delete Project</button>` : ''}
      </div>

      <div class="subtabs">
        ${[
          ['binder', `🗂️ Binder (${proj.binder.tags.length} Tags)`],
          ['syntax', `🌳 Syntax & Tree Figures (${proj.syntaxDocuments.length})`],
          ['notebook', `📓 Notebook (${proj.notebook.length})`],
          ['mowl', `🧠 mOWL Semantic Corpus (${mowlCount})`],
          ['bibliography', `📚 Bibliography (${proj.bibliography.length})`],
          ['documents', `📝 Documents (${proj.documents.length})`],
          ['spreadsheets', `📊 Spreadsheets (${proj.spreadsheets.length})`],
          ['presentations', `📽️ Presentations (${proj.presentations.length})`],
          ['find', '🔍 Find Papers']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ptab="${k}">${lbl}</button>`)
          .join('')}
      </div>

      <div id="pr-body"></div>
    `;

    container.querySelector('#pr-sel').onchange = (e) => {
      activeProjectId = e.target.value;
      preferredDocId = null;
      preferredSheetId = null;
      preferredSyntaxDocId = null;
      lastValidationResult = null;
      lastInsertFeedback = '';
      render(container);
    };
    container.querySelector('#pr-title').oninput = (e) => {
      proj.title = e.target.value;
      const opt = container.querySelector(`#pr-sel option[value="${proj.id}"]`);
      if (opt) opt.textContent = proj.title;
      StudioStore.commit();
    };
    container.querySelector('#pr-save').onclick = () => StudioStore.saveNow();
    container.querySelector('#pr-new').onclick = () => {
      const np = ensureProjectShape({
        id: `proj-${Date.now()}`,
        title: `Research Project ${store.projects.length + 1}`,
        binder: { tags: [], itemTags: {} }
      });
      store.projects.unshift(np);
      activeProjectId = np.id;
      preferredDocId = null;
      preferredSheetId = null;
      preferredSyntaxDocId = null;
      StudioStore.saveNow();
      render(container);
    };
    const delBtn = container.querySelector('#pr-del');
    if (delBtn) {
      delBtn.onclick = () => {
        store.projects = store.projects.filter((p) => p.id !== proj.id);
        activeProjectId = store.projects[0].id;
        preferredDocId = null;
        preferredSheetId = null;
        preferredSyntaxDocId = null;
        StudioStore.saveNow();
        render(container);
      };
    }

    container.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ptab;
        render(container);
      };
    });

    const body = container.querySelector('#pr-body');

    if (activeTab === 'binder') {
      renderBinderTab(body, container, proj, store);
    } else if (activeTab === 'syntax') {
      renderSyntaxFiguresTab(body, container, proj, store);
    } else if (activeTab === 'notebook') {
      renderNotebookTab(body, proj);
    } else if (activeTab === 'mowl') {
      if (window.MowlWorkspaceBridges?.attachToProject) {
        window.MowlWorkspaceBridges.attachToProject(body, proj, {
          onProjectUpdated: () => render(container)
        });
      } else {
        body.innerHTML = '<div class="card"><p style="color:var(--muted);">MowlWorkspaceBridges is not loaded on <code>window</code>.</p></div>';
      }
    } else if (activeTab === 'bibliography') {
      renderBibliographyTab(body, container, proj, store);
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, proj, {
        preferredDocId,
        workspaceLabel: proj.title,
        workspaceKind: 'project',
        allowLanguagePageApply: false,
        onBinderChanged: () => {
          syncProjectDocumentTags(proj);
          refreshProjectTabCounters(container, proj);
        }
      });
    } else if (activeTab === 'spreadsheets') {
      syncPreferredSheetId(proj);
      StudioOffice.renderExcelEditor(body, proj, preferredSheetId, {
        workspaceLabel: proj.title,
        workspaceKind: 'project',
        allowLanguagePageApply: false,
        onBinderChanged: () => {
          const sel = body.querySelector('#so-sh-sel');
          if (sel?.value) preferredSheetId = sel.value;
          refreshProjectTabCounters(container, proj);
        }
      });
      const sel = body.querySelector('#so-sh-sel');
      if (sel) {
        if (sel.value) preferredSheetId = sel.value;
        sel.addEventListener('change', (e) => {
          preferredSheetId = e.target.value;
        });
      }
    } else if (activeTab === 'presentations') {
      StudioOffice.renderPowerPointEditor(body, proj);
    } else if (activeTab === 'find') {
      StudioScholar.renderFindPapers(body, {
        targetProjectId: proj.id,
        onPaperAttached: () => {
          activeTab = 'bibliography';
          render(container);
        }
      });
    }
  }

  // ==================== SYNTAX & TREE FIGURES PANEL ====================

  function renderSyntaxFiguresTab(body, outerContainer, proj, store) {
    destroyActiveSyntaxCtrl();
    const linkableParsers = listLinkableParsers(store);
    const linked = resolveLinkedParser(proj, store);
    const activeDoc =
      (preferredSyntaxDocId && (proj.syntaxDocuments || []).find((d) => d.id === preferredSyntaxDocId)) ||
      proj.syntaxDocuments?.[0] ||
      null;
    const defaultTestSentence = extractSentenceFromSyntaxDoc(activeDoc);

    const renderValidationBanner = () => {
      if (!lastValidationResult) return '';
      const gr = lastValidationResult.guardrailReport;
      const viols = gr?.violations || [];
      const passed = gr ? gr.passed !== false && viols.length === 0 : true;
      return `
        <div style="margin-top:8px;padding:7px 10px;border-radius:6px;font-size:11.5px;border:1px solid ${passed ? '#86efac' : '#fca5a5'};background:${passed ? '#dcfce7' : '#fef2f2'};color:${passed ? '#166534' : '#991b1b'};">
          <div>
            <strong>${passed ? '✅ Parser & HPSG Guardrails Passed' : `⚠️ ${viols.length} Guardrail Violation(s)`}</strong>
            — <code>${escapeAttr(lastValidationResult.input || '')}</code>
            ${lastValidationResult.glossLine ? ` • Gloss: <code>${escapeAttr(lastValidationResult.glossLine)}</code>` : ''}
          </div>
          ${
            viols.length
              ? viols
                  .map(
                    (v) =>
                      `<div style="margin-top:3px;">• [${escapeAttr((v.domain || 'grammar').toUpperCase())}] <strong>${escapeAttr(v.constraintName || v.constraintId)}:</strong> ${escapeAttr(v.message)}${v.repairHint ? ` <em>(${escapeAttr(v.repairHint)})</em>` : ''}</div>`
                  )
                  .join('')
              : ''
          }
        </div>
      `;
    };

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #6366f1;margin-bottom:10px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🌳 Syntax & Tree Figures — Comparative Multi-Formalism Studio</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Build comparative derivations across HPSG, RRG, MP/PSG, CCG, Pregroup, Montague <e,t>, and CxG, optionally link a language/conlang parser for live validation, and insert LaTeX figures into Documents or Beamer decks.
            </div>
          </div>
          <span class="pill">${(proj.syntaxDocuments || []).length} Saved Figure(s)</span>
        </div>

        <!-- Optional Language / Conlang Parser Linker + Live Validation -->
        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;padding:7px 9px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;margin-bottom:8px;">
          <label style="font-size:11.5px;font-weight:700;">🔗 Link Parser:</label>
          <select id="pr-syn-parser-sel" style="min-width:230px;font-size:11.5px;">
            <option value="">(None — Standalone Comparative Derivation)</option>
            ${linkableParsers
              .map(
                (lp) =>
                  `<option value="${escapeAttr(lp.ref)}" ${lp.ref === linked.ref ? 'selected' : ''}>${escapeAttr(lp.label)}</option>`
              )
              .join('')}
          </select>
          ${
            linked.parser
              ? `<input id="pr-syn-val-inp" value="${escapeAttr(defaultTestSentence)}" placeholder="Sentence to validate against linked parser..." style="flex:1;min-width:190px;font-size:11.5px;" />
                 <button type="button" class="btn secondary" id="pr-syn-val-btn" style="padding:4px 9px;font-size:11.5px;">⚡ Live Validate</button>`
              : `<span style="font-size:11.5px;color:var(--muted);">Link any Conlang or Language Page to enable live FST/HPSG guardrail validation and lexicon lookup.</span>`
          }
        </div>
        <div id="pr-syn-val-out">${renderValidationBanner()}</div>

        <!-- Direct LaTeX Figure Insertion Bar (Documents & Beamer Decks) -->
        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
          <strong style="font-size:11.5px;">📤 Insert Compiled LaTeX Figure:</strong>
          <select id="pr-syn-doc-sel" style="font-size:11.5px;max-width:210px;">
            <option value="">+ New Manuscript Document</option>
            ${(proj.documents || []).map((d) => `<option value="${escapeAttr(d.id)}" ${d.id === preferredDocId ? 'selected' : ''}>📝 ${escapeAttr(d.title || 'Untitled Document')}</option>`).join('')}
          </select>
          <button type="button" class="btn" id="pr-syn-ins-doc" style="padding:4px 9px;font-size:11.5px;">📝 Insert into Document</button>

          <select id="pr-syn-pres-sel" style="font-size:11.5px;max-width:210px;">
            <option value="">+ New Beamer Deck</option>
            ${(proj.presentations || []).map((p) => `<option value="${escapeAttr(p.id)}">📽️ ${escapeAttr(p.title || 'Untitled Presentation')}</option>`).join('')}
          </select>
          <button type="button" class="btn secondary" id="pr-syn-ins-beamer" style="padding:4px 9px;font-size:11.5px;">📽️ Insert into Beamer Deck</button>

          <label style="font-size:11px;display:inline-flex;align-items:center;gap:4px;">
            <input type="checkbox" id="pr-syn-wrap-fig" checked /> Wrap in <code>\\begin{figure}</code>
          </label>
          ${lastInsertFeedback ? `<span style="font-size:11.5px;color:#059669;font-weight:700;">${escapeAttr(lastInsertFeedback)}</span>` : ''}
        </div>
      </div>

      <!-- Embedded VisualSyntaxStudio -->
      <div id="pr-syn-studio-host" style="margin-bottom:10px;"></div>

      <!-- Comparative Saved Figures Shelf -->
      <div class="card" style="padding:10px 12px;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:12.5px;">📚 Comparative Figures in "${escapeAttr(proj.title)}" (${(proj.syntaxDocuments || []).length})</strong>
          <span style="font-size:11px;color:var(--muted);">Click any figure to load it into the canvas or clone it into another formalism.</span>
        </div>
        ${
          (proj.syntaxDocuments || []).length
            ? `<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:8px;">
                 ${proj.syntaxDocuments
                   .map(
                     (sd) => `
                   <div class="card" style="padding:8px 10px;margin:0;background:var(--table-bg);border-left:3px solid #6366f1;">
                     <div class="row" style="justify-content:space-between;gap:4px;margin-bottom:4px;">
                       <strong style="font-size:12px;">${escapeAttr(sd.title || 'Untitled')}</strong>
                       <span class="pill" style="font-size:10px;">${escapeAttr(String(sd.formalism || 'hpsg').toUpperCase())}</span>
                     </div>
                     <div style="font-size:11px;color:var(--muted);margin-bottom:6px;">
                       ${(sd.nodes || []).length} nodes • ${(sd.edges || []).length} edges
                     </div>
                     <div class="row" style="gap:4px;flex-wrap:wrap;">
                       <button type="button" class="btn ghost pr-syn-open" data-sid="${escapeAttr(sd.id)}" style="padding:2px 7px;font-size:10.5px;">Open</button>
                       <button type="button" class="btn ghost pr-syn-copy-tex" data-sid="${escapeAttr(sd.id)}" style="padding:2px 7px;font-size:10.5px;">Copy LaTeX</button>
                       <button type="button" class="btn danger pr-syn-del" data-sid="${escapeAttr(sd.id)}" style="padding:2px 7px;font-size:10.5px;">Del</button>
                     </div>
                   </div>`
                   )
                   .join('')}
               </div>`
            : '<p style="font-size:12px;color:var(--muted);margin:0;">Save a diagram above to build a comparative multi-formalism figure library for this research project.</p>'
        }
      </div>
    `;

    // Mount VisualSyntaxStudio
    const studioHost = body.querySelector('#pr-syn-studio-host');
    if (window.VisualSyntaxStudio?.render) {
      activeSyntaxCtrl = window.VisualSyntaxStudio.render(studioHost, {
        workspaceType: 'research',
        scopeKey: linked.scopeKey,
        targetObject: proj,
        parser: linked.parser,
        initialDoc: activeDoc || undefined,
        onSave: (savedDoc) => {
          preferredSyntaxDocId = savedDoc?.id || preferredSyntaxDocId;
          StudioStore.saveNow();
          refreshProjectTabCounters(outerContainer, proj);
        },
        onConstraintCompiled: (_compiled, _doc, updatedParser) => {
          if (linked.kind === 'conlang' && linked.target && window.StudioConlang?.persistConlangParser) {
            window.StudioConlang.persistConlangParser(linked.target, updatedParser || linked.parser);
          } else if (linked.kind === 'language' && linked.target && window.StudioLanguageWorkspace?.persistLanguageParser) {
            window.StudioLanguageWorkspace.persistLanguageParser(linked.target, updatedParser || linked.parser);
          }
          StudioStore.saveNow();
        },
        onInsertLatex: (tex, doc) => {
          const docId = body.querySelector('#pr-syn-doc-sel')?.value || '';
          const wrapFig = body.querySelector('#pr-syn-wrap-fig')?.checked !== false;
          const targetDoc = insertLatexIntoProjectDocument(proj, docId, tex, doc?.title || 'Syntax Figure', wrapFig);
          lastInsertFeedback = `✅ Inserted into "${targetDoc.title}"`;
          refreshProjectTabCounters(outerContainer, proj);
          renderSyntaxFiguresTab(body, outerContainer, proj, store);
        }
      });
    } else {
      studioHost.innerHTML = `<div class="card"><p style="color:var(--muted);">VisualSyntaxStudio is not loaded on <code>window</code>.</p></div>`;
    }

    // Parser linker change
    body.querySelector('#pr-syn-parser-sel').onchange = (e) => {
      proj.linkedParserRef = e.target.value;
      lastValidationResult = null;
      StudioStore.saveNow();
      renderSyntaxFiguresTab(body, outerContainer, proj, store);
    };

    // Live validation against linked parser
    const valBtn = body.querySelector('#pr-syn-val-btn');
    if (valBtn && linked.parser) {
      valBtn.onclick = () => {
        const currentDoc = activeSyntaxCtrl?.getDoc?.() || activeDoc;
        const inpEl = body.querySelector('#pr-syn-val-inp');
        const sentence = (inpEl?.value || '').trim() || extractSentenceFromSyntaxDoc(currentDoc);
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
        lastValidationResult = {
          input: sentence,
          glossLine: parseRes?.glossLine || '',
          guardrailReport
        };
        body.querySelector('#pr-syn-val-out').innerHTML = renderValidationBanner();
      };
    }

    // Helper to grab current compiled LaTeX from the embedded studio
    const getCurrentLatexAndTitle = () => {
      const currentDoc = activeSyntaxCtrl?.getDoc?.() || activeDoc;
      const texBox = studioHost.querySelector('#vss-latex-out');
      const latex =
        texBox?.value?.trim() ||
        (currentDoc && window.SyntaxLatexExporter?.exportLatex
          ? window.SyntaxLatexExporter.exportLatex(currentDoc)
          : '');
      return { latex, title: currentDoc?.title || 'Syntax Figure' };
    };

    // Insert into Document
    body.querySelector('#pr-syn-ins-doc').onclick = () => {
      const { latex, title } = getCurrentLatexAndTitle();
      if (!latex) return;
      const docId = body.querySelector('#pr-syn-doc-sel').value;
      const wrapFig = body.querySelector('#pr-syn-wrap-fig').checked;
      const doc = insertLatexIntoProjectDocument(proj, docId, latex, title, wrapFig);
      lastInsertFeedback = `✅ Inserted figure into "${doc.title}"`;
      refreshProjectTabCounters(outerContainer, proj);
      renderSyntaxFiguresTab(body, outerContainer, proj, store);
    };

    // Insert into Beamer Deck
    body.querySelector('#pr-syn-ins-beamer').onclick = () => {
      const { latex, title } = getCurrentLatexAndTitle();
      if (!latex) return;
      const presId = body.querySelector('#pr-syn-pres-sel').value;
      const pres = insertLatexIntoBeamerDeck(proj, presId, latex, title);
      lastInsertFeedback = `✅ Inserted Beamer slide into "${pres.title}"`;
      refreshProjectTabCounters(outerContainer, proj);
      renderSyntaxFiguresTab(body, outerContainer, proj, store);
    };

    // Saved comparative figures actions
    body.querySelectorAll('.pr-syn-open').forEach((btn) => {
      btn.onclick = () => {
        preferredSyntaxDocId = btn.dataset.sid;
        const picked = (proj.syntaxDocuments || []).find((d) => d.id === preferredSyntaxDocId);
        if (picked && activeSyntaxCtrl?.setDoc) {
          activeSyntaxCtrl.setDoc(picked);
        } else {
          renderSyntaxFiguresTab(body, outerContainer, proj, store);
        }
      };
    });

    body.querySelectorAll('.pr-syn-copy-tex').forEach((btn) => {
      btn.onclick = () => {
        const picked = (proj.syntaxDocuments || []).find((d) => d.id === btn.dataset.sid);
        if (!picked || !window.SyntaxLatexExporter?.exportLatex) return;
        const tex = window.SyntaxLatexExporter.exportLatex(picked);
        navigator.clipboard?.writeText(tex);
        lastInsertFeedback = `📋 Copied LaTeX for "${picked.title}"`;
        renderSyntaxFiguresTab(body, outerContainer, proj, store);
      };
    });

    body.querySelectorAll('.pr-syn-del').forEach((btn) => {
      btn.onclick = () => {
        proj.syntaxDocuments = (proj.syntaxDocuments || []).filter((d) => d.id !== btn.dataset.sid);
        if (preferredSyntaxDocId === btn.dataset.sid) preferredSyntaxDocId = proj.syntaxDocuments[0]?.id || null;
        StudioStore.saveNow();
        refreshProjectTabCounters(outerContainer, proj);
        renderSyntaxFiguresTab(body, outerContainer, proj, store);
      };
    });
  }

  function renderBinderTab(body, outerContainer, proj, store) {
    const lingFeatures = (window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).filter((e) => e.kind === 'Linguistic Feature');
    const semFeatures = (window.KnowledgeCatalog?.BUILTIN_ENTITIES || []).filter((e) => e.kind === 'Social Norm & Semiotics');
    const assets = collectProjectAssets(proj, store);

    const addBinderTag = (label, category) => {
      const clean = String(label || '').trim();
      if (!clean) return;
      if (!proj.binder.tags.some((t) => t.label.toLowerCase() === clean.toLowerCase())) {
        proj.binder.tags.push({
          id: `btag-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          label: clean,
          category
        });
        StudioStore.saveNow();
      }
      render(outerContainer);
    };

    const assignTagToAsset = (assetKey, tagLabel) => {
      if (!tagLabel) return;
      if (!Array.isArray(proj.binder.itemTags[assetKey])) proj.binder.itemTags[assetKey] = [];
      if (!proj.binder.itemTags[assetKey].includes(tagLabel)) {
        proj.binder.itemTags[assetKey].push(tagLabel);
        if (assetKey.startsWith('doc:')) {
          const doc = (proj.documents || []).find((d) => `doc:${d.id}` === assetKey);
          if (doc) doc.binderTags = [...proj.binder.itemTags[assetKey]];
        }
        StudioStore.saveNow();
        renderBinderTab(body, outerContainer, proj, store);
      }
    };

    const removeTagFromAsset = (assetKey, tagLabel) => {
      if (!Array.isArray(proj.binder.itemTags[assetKey])) return;
      proj.binder.itemTags[assetKey] = proj.binder.itemTags[assetKey].filter((t) => t !== tagLabel);
      if (assetKey.startsWith('doc:')) {
        const doc = (proj.documents || []).find((d) => `doc:${d.id}` === assetKey);
        if (doc) doc.binderTags = [...proj.binder.itemTags[assetKey]];
      }
      StudioStore.saveNow();
      renderBinderTab(body, outerContainer, proj, store);
    };

    const openAsset = (asset) => {
      if (asset.type === 'Paper') {
        StudioPdfReader.openPaperModal(asset.id);
      } else {
        if (asset.type === 'Document') preferredDocId = asset.id;
        if (asset.type === 'Spreadsheet') preferredSheetId = asset.id;
        if (asset.type === 'Syntax Figure') preferredSyntaxDocId = asset.id;
        activeTab = asset.tab;
        render(outerContainer);
      }
    };

    const filteredAssets = assets.filter((a) => {
      if (binderTypeFilter !== 'ALL' && a.type !== binderTypeFilter) return false;
      if (binderSearch) {
        const tags = (proj.binder.itemTags[a.key] || []).join(' ');
        if (!`${a.title} ${a.subtitle} ${a.type} ${tags}`.toLowerCase().includes(binderSearch)) return false;
      }
      return true;
    });

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #38bdf8;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🗂️ ${escapeAttr(proj.title)} — Research Binder</h3>
            <div style="font-size:12px;color:var(--muted);">Project-specific binder tags for papers, syntax figures, documents, spreadsheets, slides, and notebook cells.</div>
          </div>
          <div class="row">
            <button type="button" class="btn ${binderViewMode === 'grouped' ? '' : 'ghost'}" id="bd-view-grouped">📑 Grouped by Feature / Keyword</button>
            <button type="button" class="btn ${binderViewMode === 'items' ? '' : 'ghost'}" id="bd-view-items">📋 All Project Items (${assets.length})</button>
          </div>
        </div>

        <div class="grid-3" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Add Linguistic Feature Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <select id="bd-ling-sel" style="flex:1;min-width:0;">
                ${lingFeatures.map((f) => `<option value="${escapeAttr(f.name)}">${escapeAttr(f.area)}: ${escapeAttr(f.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="bd-add-ling">+ Add</button>
            </div>
          </div>

          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Add Semiotics / Social Norm Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <select id="bd-sem-sel" style="flex:1;min-width:0;">
                ${semFeatures.map((s) => `<option value="${escapeAttr(s.name)}">${escapeAttr(s.area)}: ${escapeAttr(s.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="bd-add-sem">+ Add</button>
            </div>
          </div>

          <div>
            <label style="font-size:11.5px;display:block;margin-bottom:3px;">Write Custom Keyword Divider</label>
            <div class="row" style="flex-wrap:nowrap;">
              <input id="bd-custom-in" placeholder="e.g., EEG Design 2, Chapter 1..." style="flex:1;min-width:0;" />
              <button type="button" class="btn" id="bd-add-custom">+ Add</button>
            </div>
          </div>
        </div>

        <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--td-border);">
          <strong style="font-size:12px;">Active Project Binder Dividers (${proj.binder.tags.length}):</strong>
          <div class="row" style="margin-top:4px;gap:5px;">
            ${
              proj.binder.tags.length
                ? proj.binder.tags
                    .map(
                      (t, idx) => `
                  <span class="pill" style="border-color:${
                    t.category === 'Linguistic Feature' ? '#38bdf8' : t.category === 'Semiotics & Norms' ? '#a855f7' : '#f59e0b'
                  };">
                    ${t.category === 'Linguistic Feature' ? '🧩' : t.category === 'Semiotics & Norms' ? '🎭' : '🏷️'} ${escapeAttr(t.label)}
                    <button type="button" class="bd-del-tag" data-i="${idx}" style="background:none;border:none;color:inherit;font-weight:700;cursor:pointer;margin-left:4px;">×</button>
                  </span>`
                    )
                    .join('')
                : '<span style="font-size:12px;color:var(--muted);">No dividers added yet for this project.</span>'
            }
          </div>
        </div>
      </div>

      <div class="card" style="padding:10px 14px;">
        <div class="row">
          <select id="bd-type-filter">
            <option value="ALL" ${binderTypeFilter === 'ALL' ? 'selected' : ''}>All Asset Types (${assets.length})</option>
            <option value="Paper" ${binderTypeFilter === 'Paper' ? 'selected' : ''}>📄 Papers</option>
            <option value="Syntax Figure" ${binderTypeFilter === 'Syntax Figure' ? 'selected' : ''}>🌳 Syntax Figures</option>
            <option value="Document" ${binderTypeFilter === 'Document' ? 'selected' : ''}>📝 Documents</option>
            <option value="Spreadsheet" ${binderTypeFilter === 'Spreadsheet' ? 'selected' : ''}>📊 Spreadsheets</option>
            <option value="Presentation" ${binderTypeFilter === 'Presentation' ? 'selected' : ''}>📽️ Presentations</option>
            <option value="Notebook" ${binderTypeFilter === 'Notebook' ? 'selected' : ''}>📓 Notebook Cells</option>
          </select>
          <input id="bd-search" value="${escapeAttr(binderSearch)}" placeholder="Filter binder items by title, type, or feature/keyword..." style="flex:1;" />
        </div>
      </div>

      <div id="bd-content-host"></div>
    `;

    body.querySelector('#bd-view-grouped').onclick = () => { binderViewMode = 'grouped'; renderBinderTab(body, outerContainer, proj, store); };
    body.querySelector('#bd-view-items').onclick = () => { binderViewMode = 'items'; renderBinderTab(body, outerContainer, proj, store); };
    body.querySelector('#bd-add-ling').onclick = () => addBinderTag(body.querySelector('#bd-ling-sel').value, 'Linguistic Feature');
    body.querySelector('#bd-add-sem').onclick = () => addBinderTag(body.querySelector('#bd-sem-sel').value, 'Semiotics & Norms');
    body.querySelector('#bd-add-custom').onclick = () => addBinderTag(body.querySelector('#bd-custom-in').value, 'Custom Keyword');
    body.querySelector('#bd-custom-in').onkeydown = (e) => {
      if (e.key === 'Enter') addBinderTag(e.target.value, 'Custom Keyword');
    };
    body.querySelectorAll('.bd-del-tag').forEach((btn) => {
      btn.onclick = () => {
        const removed = proj.binder.tags.splice(Number(btn.dataset.i), 1)[0];
        if (removed) {
          for (const k of Object.keys(proj.binder.itemTags)) {
            proj.binder.itemTags[k] = (proj.binder.itemTags[k] || []).filter((x) => x !== removed.label);
          }
          (proj.documents || []).forEach((d) => {
            if (Array.isArray(d.binderTags)) d.binderTags = d.binderTags.filter((x) => x !== removed.label);
          });
        }
        StudioStore.saveNow();
        render(outerContainer);
      };
    });

    body.querySelector('#bd-type-filter').onchange = (e) => {
      binderTypeFilter = e.target.value;
      renderBinderTab(body, outerContainer, proj, store);
    };
    body.querySelector('#bd-search').oninput = (e) => {
      binderSearch = e.target.value.toLowerCase();
      renderBinderTab(body, outerContainer, proj, store);
    };

    const host = body.querySelector('#bd-content-host');

    const renderAssetRow = (asset) => {
      const assigned = proj.binder.itemTags[asset.key] || [];
      const availableToAssign = proj.binder.tags.filter((t) => !assigned.includes(t.label));
      return `
        <div class="row" style="justify-content:space-between;padding:8px 10px;border-bottom:1px solid var(--td-border);">
          <div style="flex:1;min-width:220px;">
            <div>
              <span>${asset.icon}</span>
              <strong>${escapeAttr(asset.title)}</strong>
              <span class="pill">${asset.type}</span>
            </div>
            ${asset.subtitle ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${escapeAttr(asset.subtitle)}</div>` : ''}
            <div class="row" style="margin-top:4px;gap:4px;">
              ${assigned
                .map(
                  (lbl) =>
                    `<span class="pill" style="font-size:10.5px;">${escapeAttr(lbl)} <button type="button" class="bd-untag" data-akey="${escapeAttr(asset.key)}" data-lbl="${escapeAttr(lbl)}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;">×</button></span>`
                )
                .join('')}
            </div>
          </div>
          <div class="row" style="gap:6px;">
            ${
              availableToAssign.length
                ? `<select class="bd-assign-sel" data-akey="${escapeAttr(asset.key)}" style="font-size:11.5px;padding:4px 6px;max-width:190px;">
                    <option value="">+ Tag with Feature/Keyword...</option>
                    ${availableToAssign.map((t) => `<option value="${escapeAttr(t.label)}">${escapeAttr(t.label)}</option>`).join('')}
                  </select>`
                : ''
            }
            <button type="button" class="btn ghost bd-open-asset" data-akey="${escapeAttr(asset.key)}" style="padding:4px 9px;font-size:11.5px;">Open →</button>
          </div>
        </div>`;
    };

    if (binderViewMode === 'grouped') {
      const sections = proj.binder.tags.map((tag) => {
        const matching = filteredAssets.filter((a) => (proj.binder.itemTags[a.key] || []).includes(tag.label));
        return `
          <div class="card" style="border-left:4px solid ${
            tag.category === 'Linguistic Feature' ? '#38bdf8' : tag.category === 'Semiotics & Norms' ? '#a855f7' : '#f59e0b'
          };padding:12px;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div>
                <strong style="font-size:14px;">${tag.category === 'Linguistic Feature' ? '🧩' : tag.category === 'Semiotics & Norms' ? '🎭' : '🏷️'} ${escapeAttr(tag.label)}</strong>
                <span class="pill">${tag.category}</span>
              </div>
              <span class="pill">${matching.length} items</span>
            </div>
            ${
              matching.length
                ? matching.map(renderAssetRow).join('')
                : `<div style="font-size:12px;color:var(--muted);padding:6px 0;">No items tagged with "${escapeAttr(tag.label)}" yet. Switch to <strong>All Project Items</strong> or tag items below.</div>`
            }
          </div>`;
      });

      const untagged = filteredAssets.filter((a) => !(proj.binder.itemTags[a.key] || []).length);
      sections.push(`
        <div class="card" style="padding:12px;opacity:0.95;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong>📂 Unsorted / Untagged Project Items</strong>
            <span class="pill">${untagged.length} items</span>
          </div>
          ${untagged.length ? untagged.map(renderAssetRow).join('') : '<div style="font-size:12px;color:var(--muted);">All project items are sorted into binder dividers.</div>'}
        </div>`);

      host.innerHTML = sections.join('');
    } else {
      host.innerHTML = `
        <div class="card" style="padding:12px;">
          <h4 style="margin:0 0 8px 0;">All Project Assets (${filteredAssets.length})</h4>
          ${filteredAssets.length ? filteredAssets.map(renderAssetRow).join('') : '<p style="color:var(--muted);">No project items match this filter.</p>'}
        </div>`;
    }

    host.querySelectorAll('.bd-assign-sel').forEach((sel) => {
      sel.onchange = () => {
        if (sel.value) assignTagToAsset(sel.dataset.akey, sel.value);
      };
    });
    host.querySelectorAll('.bd-untag').forEach((btn) => {
      btn.onclick = () => removeTagFromAsset(btn.dataset.akey, btn.dataset.lbl);
    });
    host.querySelectorAll('.bd-open-asset').forEach((btn) => {
      btn.onclick = () => {
        const asset = assets.find((a) => a.key === btn.dataset.akey);
        if (asset) openAsset(asset);
      };
    });
  }

  function renderNotebookTab(body, proj) {
    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;">
          <h3 style="margin:0;">📓 Interactive Research Notebook (Python, R & Notes)</h3>
          <div class="row">
            <button type="button" class="btn" id="nb-add-py">+ Python Cell</button>
            <button type="button" class="btn secondary" id="nb-add-r">+ R Cell</button>
            <button type="button" class="btn ghost" id="nb-add-md">+ Notes Cell</button>
          </div>
        </div>
      </div>
      <div id="nb-cells">
        ${proj.notebook
          .map(
            (cell, idx) => `
          <div class="card" style="border-left:4px solid ${cell.lang === 'r' ? '#2563eb' : cell.lang === 'markdown' ? '#eab308' : '#16a34a'};">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div class="row" style="flex:1;">
                <span class="pill">${(cell.lang || 'python').toUpperCase()}</span>
                <input class="nb-title" data-i="${idx}" value="${escapeAttr(cell.title)}" style="font-weight:700;flex:1;" />
              </div>
              <div class="row">
                ${cell.lang !== 'markdown' ? `<button type="button" class="btn nb-run" data-i="${idx}">▶ Run</button>` : ''}
                <button type="button" class="btn danger nb-del" data-i="${idx}">Delete</button>
              </div>
            </div>
            <textarea class="nb-code mono" data-i="${idx}" rows="5" style="width:100%;">${escapeAttr(cell.code || '')}</textarea>
            ${cell.output ? `<pre class="mono" style="margin-top:8px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;overflow:auto;">${escapeAttr(cell.output)}</pre>` : ''}
          </div>`
          )
          .join('')}
      </div>
    `;

    const addCell = (lang) => {
      proj.notebook.push({
        id: `nb-${Date.now()}`,
        title: `${lang.toUpperCase()} Cell ${proj.notebook.length + 1}`,
        lang,
        code: '',
        output: ''
      });
      StudioStore.saveNow();
      renderNotebookTab(body, proj);
    };

    body.querySelector('#nb-add-py').onclick = () => addCell('python');
    body.querySelector('#nb-add-r').onclick = () => addCell('r');
    body.querySelector('#nb-add-md').onclick = () => addCell('markdown');

    body.querySelectorAll('.nb-title').forEach((el) => (el.oninput = () => { proj.notebook[Number(el.dataset.i)].title = el.value; StudioStore.commit(); }));
    body.querySelectorAll('.nb-code').forEach((el) => (el.oninput = () => { proj.notebook[Number(el.dataset.i)].code = el.value; StudioStore.commit(); }));
    body.querySelectorAll('.nb-del').forEach((b) => (b.onclick = () => { proj.notebook.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); renderNotebookTab(body, proj); }));
    body.querySelectorAll('.nb-run').forEach((b) => {
      b.onclick = async () => {
        const cell = proj.notebook[Number(b.dataset.i)];
        b.textContent = 'Running...';
        try {
          if (cell.lang === 'python' && window.CodeRunner?.runPython) {
            cell.output = await window.CodeRunner.runPython(cell.code);
          } else if (cell.lang === 'r' && window.CodeRunner?.runR) {
            cell.output = await window.CodeRunner.runR(cell.code);
          } else if (cell.lang === 'r' && window.typologyDesktop?.runR) {
            const res = await window.typologyDesktop.runR(cell.code);
            cell.output = res.stdout || res.stderr || JSON.stringify(res);
          } else {
            cell.output = 'Runtime bridge not available for this cell language.';
          }
        } catch (err) {
          cell.output = `Error: ${err.message}`;
        }
        StudioStore.saveNow();
        renderNotebookTab(body, proj);
      };
    });
  }

  function renderBibliographyTab(body, outerContainer, proj, store) {
    const attachedIds = new Set(proj.bibliography.map((b) => b.paperId));
    const available = (store.papers || []).filter((p) => !attachedIds.has(p.id));

    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">📚 Project Bibliography (${proj.bibliography.length})</h3>
          <button type="button" class="btn ghost" id="bib-goto-find">+ Find New Papers</button>
        </div>
        <div class="row">
          <select id="bib-lib-sel" style="flex:1;">
            ${
              available.length
                ? available.map((p) => `<option value="${p.id}">${escapeAttr(p.title)} (${escapeAttr(p.authors || 'Unknown')})</option>`).join('')
                : '<option value="">All Library papers are already in this bibliography</option>'
            }
          </select>
          <button type="button" class="btn" id="bib-add" ${available.length ? '' : 'disabled'}>+ Add from Library</button>
        </div>
      </div>

      ${
        proj.bibliography.length
          ? proj.bibliography
              .map((entry, idx) => {
                const p = (store.papers || []).find((x) => x.id === entry.paperId);
                return `
                <div class="card" style="border-left:4px solid #0284c7;">
                  <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                    <strong>${p ? escapeAttr(p.title) : '[Removed Library Paper]'}</strong>
                    <div class="row">
                      ${p ? `<button type="button" class="btn secondary bib-open" data-pid="${p.id}">Open Scanned PDF & Quotes</button>` : ''}
                      <button type="button" class="btn danger bib-rem" data-i="${idx}">Remove</button>
                    </div>
                  </div>
                  ${p ? `<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">${escapeAttr(p.authors || 'Unknown Authors')} • ${escapeAttr((p.domains || []).join(', '))}</div>` : ''}
                  <textarea class="bib-ann" data-i="${idx}" rows="2" style="width:100%;" placeholder="Project-specific annotation...">${escapeAttr(entry.annotation || '')}</textarea>
                </div>`;
              })
              .join('')
          : '<div class="card" style="color:var(--muted);">No papers in this project bibliography yet.</div>'
      }
    `;

    body.querySelector('#bib-goto-find').onclick = () => {
      activeTab = 'find';
      render(outerContainer);
    };
    body.querySelector('#bib-add').onclick = () => {
      const pid = body.querySelector('#bib-lib-sel').value;
      if (!pid) return;
      addPaperToProject(proj, pid);
      StudioStore.saveNow();
      render(outerContainer);
    };
    body.querySelectorAll('.bib-open').forEach((b) => (b.onclick = () => StudioPdfReader.openPaperModal(b.dataset.pid)));
    body.querySelectorAll('.bib-ann').forEach((ta) => (ta.oninput = () => { proj.bibliography[Number(ta.dataset.i)].annotation = ta.value; StudioStore.commit(); }));
    body.querySelectorAll('.bib-rem').forEach((b) => (b.onclick = () => { proj.bibliography.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); render(outerContainer); }));
  }

  return { render, addPaperToProject };
})();