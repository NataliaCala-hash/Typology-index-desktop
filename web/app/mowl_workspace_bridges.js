// web/app/mowl_workspace_bridges.js
// Step 11: Cross-workspace adapter layer connecting the mOWL ontological corpus parser
// into Ontology Creator (StudioOnto), Language Learning Studio (StudioLanguageWorkspace),
// Research Projects (StudioProject), and Conlang Studio (StudioConlang).

window.MowlWorkspaceBridges = (() => {
  const bridgeViewState = new Map(); // scopeKey -> 'annotate' | 'train'

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveSubTab(scopeKey) {
    return bridgeViewState.get(scopeKey) || 'train';
  }

  function setActiveSubTab(scopeKey, tab) {
    bridgeViewState.set(scopeKey, tab);
  }

  /**
   * Appends a 4-tier morphosyntactic + mOWL ontological LaTeX gloss block into
   * the first (or newly created) document of any StudioOffice-compatible workspace
   * (Research Project, Conlang, or Language Page) while keeping multi-page `pages`
   * authoritative and compatible with StudioOffice.
   */
  function insertOntoGlossIntoDocument(ownerObj, latexGloss, titleHint = 'mOWL Ontological Gloss') {
    if (!ownerObj || !latexGloss) return false;
    if (!Array.isArray(ownerObj.documents)) ownerObj.documents = [];

    if (!ownerObj.documents.length) {
      ownerObj.documents.push({
        id: `doc-${Date.now()}`,
        title: `${ownerObj.title || ownerObj.languageName || ownerObj.name || 'Workspace'} Ontological Glosses`,
        docClass: 'article',
        pages: [{ id: `pg-${Date.now()}`, title: 'Page 1', html: '<h1>Ontological Corpus Glosses</h1>' }],
        binderTags: ['mowl', 'ontology-gloss']
      });
    }

    const doc = ownerObj.documents[0];
    if (!Array.isArray(doc.pages) || !doc.pages.length) {
      const seedHtml = doc.htmlContent || doc.body || '';
      doc.pages = [{ id: `pg-${Date.now()}`, title: 'Page 1', html: seedHtml }];
    }

    const blockHtml = `
      <h3>${escapeHtml(titleHint)}</h3>
      <pre data-raw-latex="${escapeHtml(latexGloss)}" style="background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #8b5cf6;font-family:monospace;white-space:pre-wrap;">${escapeHtml(latexGloss)}</pre>
    `;

    const lastPage = doc.pages[doc.pages.length - 1];
    lastPage.html = `${lastPage.html || ''}\n${blockHtml}`;
    window.StudioStore?.saveNow?.();
    return true;
  }

  /**
   * Injects a runnable Python mOWL + gensim Word2Vec training cell into a Research Project's
   * interactive notebook and tags it in the project's isolated binder.
   */
  function sendParseToProjectNotebook(proj, scopeKey, customCode = null) {
    if (!proj) return null;
    if (!Array.isArray(proj.notebook)) proj.notebook = [];

    const code =
      customCode ||
      window.MowlEmbeddingTrainer?.exportPythonMowlScript?.(scopeKey, {
        ttlFileName: `${(proj.title || 'project').replace(/\W+/g, '_')}_ontology.ttl`,
        walksFileName: `${String(scopeKey || 'mowl').replace(/\W+/g, '_')}_walks.txt`
      }) ||
      '# mOWL trainer unavailable';

    const cell = {
      id: `nb-mowl-${Date.now()}`,
      title: `mOWL Random-Walk Embeddings (${scopeKey})`,
      lang: 'python',
      code,
      output: ''
    };
    proj.notebook.unshift(cell);

    if (proj.binder && typeof proj.binder === 'object') {
      if (!Array.isArray(proj.binder.tags)) proj.binder.tags = [];
      if (!proj.binder.itemTags || typeof proj.binder.itemTags !== 'object') proj.binder.itemTags = {};
      if (!proj.binder.tags.some((t) => t.label.toLowerCase() === 'mowl')) {
        proj.binder.tags.push({ id: `btag-mowl-${Date.now()}`, label: 'mOWL', category: 'Custom Keyword' });
      }
      proj.binder.itemTags[`nb:${cell.id}`] = ['mOWL'];
    }

    window.StudioStore?.saveNow?.();
    return cell;
  }

  /**
   * Builds a grammatical parse function for a Language Study page using ApertiumYuaImporter
   * (if available) or falling back to the page's lexicon entries.
   */
  function buildLanguageGrammaticalParseFn(page) {
    return (text) => {
      const imp = window.ApertiumYuaImporter;
      if (imp?.glossYucatecText && page?.importedParser) {
        const res = imp.glossYucatecText(text, page.importedParser);
        if (res?.ok && Array.isArray(res.tokens) && res.tokens.length) {
          return {
            input: text,
            morphemeLine: res.morphemeLine || text,
            glossLine: res.glossLine || '',
            tokens: res.tokens.map((t) => ({
              surface: t.surface,
              lemma: t.normalized || t.surface,
              morphemes: String(t.morphemes || t.surface).split('-'),
              glossParts: String(t.gloss || t.surface).split('.'),
              pos: t.pos || t.ud || 'UNK',
              syntacticNode: /^(V|VERB)$/i.test(t.pos || t.ud || '') ? 'NUC' : 'RP',
              rrgLayer: /^(V|VERB)$/i.test(t.pos || t.ud || '') ? 'NUCLEUS' : 'CORE'
            }))
          };
        }
      }

      // Lexicon-based fallback for any non-Yucatec language study page
      const lexMap = new Map();
      for (const w of page?.lexicon || []) {
        if (w.form) lexMap.set(String(w.form).trim().toLowerCase(), w);
      }
      const rawToks = String(text || '').match(/[\p{L}\p{M}\p{N}_’'ʼ-]+/gu) || [];
      return {
        input: text,
        tokens: rawToks.map((tok) => {
          const hit = lexMap.get(tok.toLowerCase());
          const pos = String(hit?.pos || 'UNK').toUpperCase();
          return {
            surface: tok,
            lemma: hit?.form || tok.toLowerCase(),
            morphemes: [tok],
            glossParts: [hit?.gloss || tok.toUpperCase()],
            pos,
            syntacticNode: /^(V|VERB)$/.test(pos) ? 'NUC' : 'RP',
            rrgLayer: /^(V|VERB)$/.test(pos) ? 'NUCLEUS' : 'CORE'
          };
        })
      };
    };
  }

  /**
   * Builds a grammatical parse function for a Conlang using ConlangFstCgParser.
   */
  function buildConlangGrammaticalParseFn(cl) {
    return (text) => {
      const api = window.ConlangFstCgParser;
      if (!api || !cl) return null;
      const parser = api.getParserForConlang(cl.id, { name: cl.name });
      return api.parseAndGloss(parser, text);
    };
  }

  /**
   * Shared shell renderer for Ontology, Language Study, and Research Project bridges.
   */
  function renderBridgeShell(container, cfg) {
    if (!container) return;
    const {
      scopeKey,
      title,
      subtitle,
      accentColor = '#8b5cf6',
      extraToolbarHtml = '',
      initialText = '',
      grammaticalParseFn = null,
      onSendToOntology = null,
      onSendToLatex = null,
      onExportPythonScript = null,
      onMountExtra = null
    } = cfg;

    const activeView = getActiveSubTab(scopeKey);
    const corpus = window.MowlCorpusStore?.getCorpus?.(scopeKey, { label: title });

    container.innerHTML = `
      <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid ${accentColor};">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div>
            <h3 style="margin:0;">${escapeHtml(title)}</h3>
            <div style="font-size:11.5px;color:var(--muted);">${escapeHtml(subtitle)}</div>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn ${activeView === 'train' ? '' : 'ghost'}" data-mbview="train">⚡ Train &amp; Parse</button>
            <button type="button" class="btn ${activeView === 'annotate' ? '' : 'ghost'}" data-mbview="annotate">🏷️ Manual Annotator (${corpus?.sentences?.length || 0})</button>
          </div>
        </div>
        ${extraToolbarHtml ? `<div id="mb-extra-bar" class="row" style="gap:6px;padding-top:6px;border-top:1px solid var(--td-border);">${extraToolbarHtml}</div>` : ''}
        <div id="mb-toast" style="display:none;font-size:11.5px;color:#10b981;margin-top:6px;"></div>
      </div>
      <div id="mb-host"></div>
    `;

    const showToast = (msg) => {
      const el = container.querySelector('#mb-toast');
      if (!el) return;
      el.textContent = msg;
      el.style.display = 'block';
    };

    container.querySelectorAll('[data-mbview]').forEach((btn) => {
      btn.onclick = () => {
        setActiveSubTab(scopeKey, btn.dataset.mbview);
        renderBridgeShell(container, cfg);
      };
    });

    if (typeof onMountExtra === 'function') {
      onMountExtra(container, showToast, () => renderBridgeShell(container, cfg));
    }

    const host = container.querySelector('#mb-host');
    if (activeView === 'annotate') {
      window.MowlAnnotatorUI?.renderManualAnnotator?.(host, scopeKey, {
        label: title,
        initialText,
        grammaticalParseFn,
        onCorpusChanged: () => renderBridgeShell(container, cfg)
      });
    } else {
      window.MowlTrainerUI?.renderTrainerAndTester?.(host, scopeKey, {
        label: title,
        initialSentence: initialText,
        grammaticalParseFn,
        onSendToOntology: (ttl) => {
          if (typeof onSendToOntology === 'function') onSendToOntology(ttl, showToast);
          else if (window.StudioOnto?.ingestTurtleIntoActiveGraph) {
            window.StudioOnto.ingestTurtleIntoActiveGraph(ttl);
            showToast('✅ Ingested ontological triples into StudioOnto.');
          }
        },
        onSendToLatex: onSendToLatex ? (tex) => onSendToLatex(tex, showToast) : null,
        onExportPythonScript: onExportPythonScript ? (py) => onExportPythonScript(py, showToast) : null
      });
    }
  }

  // ==================== 1. ONTOLOGY CREATOR BRIDGE ====================
  function attachToOntology(container, ont, callbacks = {}) {
    if (!container || !ont) return;
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('ont', ont.id || ont.name) || `ont:${ont.id || 'default'}`;

    // Pin default config to this ontology so random walks prioritize its classes/properties
    window.MowlCorpusStore?.updateConfig?.(scopeKey, { onlyOntologyId: ont.id || null }, false);

    renderBridgeShell(container, {
      scopeKey,
      title: `🧠 mOWL Walks & Semantic Parser — ${ont.name || 'Active Ontology'}`,
      subtitle: 'Project this .ttl ontology into a graph, run random walks, annotate corpus sentences, and write inferred triples back to .ttl.',
      accentColor: '#7c3aed',
      extraToolbarHtml: `
        <button type="button" class="btn ghost" id="mb-ont-preview-graph" style="padding:3px 9px;font-size:11px;">📊 Inspect Projected Graph Stats</button>
        <button type="button" class="btn ghost" id="mb-ont-export-walks" style="padding:3px 9px;font-size:11px;">💾 Export Random Walks (.txt)</button>
      `,
      onSendToOntology: (ttl, showToast) => {
        ont.ttlBody = `${(ont.ttlBody || '').trim()}\n\n# --- Inferred by mOWL Semantic Parser ---\n${ttl}`;
        window.StudioOnto?.ingestTurtleIntoActiveGraph?.(ttl);
        window.StudioStore?.saveNow?.();
        callbacks.onOntologyUpdated?.();
        showToast('✅ Appended ontological sentence triples to active .ttl and ran reasoner.');
      },
      onMountExtra: (root, showToast) => {
        root.querySelector('#mb-ont-preview-graph')?.addEventListener('click', () => {
          const g = window.MowlGraphProjector?.projectFromTurtle?.(ont.ttlBody || '', {
            ontologyName: ont.name,
            bidirectional: true
          });
          if (g) {
            window.MowlGraphProjector.mergeCatalogHierarchy(g, 'ALL', { bidirectional: true });
            const st = window.MowlGraphProjector.getGraphStats(g);
            showToast(`📊 Projected Graph: ${st.nodeCount} nodes (${st.classCount} classes, ${st.instanceCount} instances, ${st.propertyCount} properties) • ${st.edgeCount} directed edges.`);
          }
        });

        root.querySelector('#mb-ont-export-walks')?.addEventListener('click', () => {
          const res = window.MowlSemanticParser?.runFullTrainingPipeline?.(scopeKey);
          if (!res?.ok) return;
          const txt = window.MowlRandomWalker?.exportWalkCorpusText?.(res.walkResult) || '';
          const fileName = `${(ont.name || 'ontology').replace(/\W+/g, '_')}_mowl_walks.txt`;
          if (window.typologyDesktop?.exportFile) {
            window.typologyDesktop.exportFile({ defaultName: fileName, content: txt, isBase64: false });
          } else {
            const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = fileName;
            a.click();
          }
          showToast(`💾 Exported ${res.walkResult.stats.totalSequences} walk sequences to ${fileName}.`);
        });
      }
    });
  }

  // ==================== 2. LANGUAGE LEARNING STUDIO BRIDGE ====================
  function attachToLanguagePage(container, page, callbacks = {}) {
    if (!container || !page) return;
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    const sampleText = page.practiceSession?.fullGlossSourceText || page.practiceSession?.currentQuestion || '';

    renderBridgeShell(container, {
      scopeKey,
      title: `📘 mOWL Ontological Meaning — ${page.languageName || 'Language Page'}`,
      subtitle: 'Attach OWL classes & inter-entity relations to Yucatec / target-language sentences beyond morphological glossing.',
      accentColor: '#0ea5e9',
      initialText: sampleText,
      grammaticalParseFn: buildLanguageGrammaticalParseFn(page),
      extraToolbarHtml: `
        <button type="button" class="btn ghost" id="mb-lang-seed-corpus" style="padding:3px 9px;font-size:11px;">📥 Import Sample Glosses from Corpus Catalog</button>
      `,
      onSendToLatex: (tex, showToast) => {
        insertOntoGlossIntoDocument(page, tex, `${page.languageName || 'Language'} — mOWL Gloss`);
        callbacks.onPageUpdated?.();
        showToast('✅ Inserted 4-tier ontological LaTeX gloss into Language Page Documents.');
      },
      onMountExtra: (root, showToast, rerender) => {
        root.querySelector('#mb-lang-seed-corpus')?.addEventListener('click', () => {
          const entries = window.CorpusCatalogCore?.searchEntries?.({
            repo: 'all',
            query: page.glottocodeOrIso || page.languageName || ''
          }) || [];
          let added = 0;
          for (const ent of entries.slice(0, 5)) {
            const g0 = ent.glosses?.[0];
            if (!g0?.surface) continue;
            window.MowlCorpusStore?.addManualSentenceParse?.(
              scopeKey,
              {
                text: g0.surface,
                translation: g0.translation || '',
                source: ent.repository || 'corpus-catalog',
                tokens: String(g0.surface).split(/\s+/).map((w) => ({ surface: w, lemma: w.toLowerCase(), gloss: '' })),
                relations: []
              },
              false
            );
            added++;
          }
          window.MowlCorpusStore?.saveToStore?.(true);
          showToast(added ? `📥 Imported ${added} corpus sentence(s) into annotator.` : 'No matching corpus entries found for this language code.');
          if (added) rerender();
        });
      }
    });
  }

  // ==================== 3. RESEARCH PROJECTS BRIDGE ====================
  function attachToProject(container, proj, callbacks = {}) {
    if (!container || !proj) return;
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('project', proj.id) || `project:${proj.id}`;
    const otherCorpora = (window.MowlCorpusStore?.listCorpora?.() || []).filter((c) => c.scopeKey !== scopeKey);

    renderBridgeShell(container, {
      scopeKey,
      title: `🧪 mOWL Semantic Corpus — ${proj.title || 'Research Project'}`,
      subtitle: 'Combine ontologies, conlang/language corpora, and manual parses; push Python mOWL scripts to Notebook or LaTeX glosses to Documents.',
      accentColor: '#10b981',
      extraToolbarHtml: `
        <select id="mb-proj-import-sel" style="font-size:11.5px;max-width:250px;">
          <option value="">Import Parses/Bindings from Workspace...</option>
          ${otherCorpora.map((c) => `<option value="${escapeHtml(c.scopeKey)}">${escapeHtml(c.label)} (${c.sentenceCount} parses, ${c.bindingCount} bindings)</option>`).join('')}
        </select>
        <button type="button" class="btn ghost" id="mb-proj-import-btn" style="padding:3px 9px;font-size:11px;">📥 Merge into Project Corpus</button>
        <button type="button" class="btn secondary" id="mb-proj-nb-btn" style="padding:3px 9px;font-size:11px;margin-left:auto;">📓 Send Python mOWL Script to Notebook</button>
      `,
      onSendToLatex: (tex, showToast) => {
        insertOntoGlossIntoDocument(proj, tex, `${proj.title || 'Project'} — mOWL Ontological Gloss`);
        callbacks.onProjectUpdated?.();
        showToast('✅ Inserted 4-tier ontological LaTeX gloss into Project Documents.');
      },
      onExportPythonScript: (pyCode, showToast) => {
        sendParseToProjectNotebook(proj, scopeKey, pyCode);
        callbacks.onProjectUpdated?.();
        showToast('📓 Added runnable Python mOWL cell to Project Notebook (tagged "mOWL" in Binder).');
      },
      onMountExtra: (root, showToast, rerender) => {
        root.querySelector('#mb-proj-import-btn')?.addEventListener('click', () => {
          const srcKey = root.querySelector('#mb-proj-import-sel')?.value;
          if (!srcKey || !window.MowlCorpusStore) return;
          const json = window.MowlCorpusStore.exportCorpusJson(srcKey);
          window.MowlCorpusStore.importCorpusJson(scopeKey, json, true);
          showToast(`📥 Merged annotations and bindings from ${srcKey} into this project.`);
          rerender();
        });

        root.querySelector('#mb-proj-nb-btn')?.addEventListener('click', () => {
          sendParseToProjectNotebook(proj, scopeKey);
          callbacks.onProjectUpdated?.();
          showToast('📓 Added runnable Python mOWL cell to Project Notebook (tagged "mOWL" in Binder).');
        });
      }
    });
  }

  // ==================== 4. CONLANG STUDIO BRIDGE ====================
  function attachToConlang(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;

    renderBridgeShell(container, {
      scopeKey,
      title: `🗣️ mOWL Ontological Layer — ${cl.name || 'Conlang'}`,
      subtitle: 'Pair RRG/HPSG parses from ConlangFstCgParser with trained mOWL ontology embeddings.',
      accentColor: '#f59e0b',
      initialText: cl._lastParsedSentence || '',
      grammaticalParseFn: buildConlangGrammaticalParseFn(cl),
      onSendToLatex: (tex, showToast) => {
        insertOntoGlossIntoDocument(cl, tex, `${cl.name || 'Conlang'} — mOWL Gloss`);
        callbacks.onConlangUpdated?.();
        showToast('✅ Inserted 4-tier ontological LaTeX gloss into Conlang Documents.');
      }
    });
  }

  return {
    attachToOntology,
    attachToLanguagePage,
    attachToProject,
    attachToConlang,
    sendParseToProjectNotebook,
    insertOntoGlossIntoDocument,
    buildLanguageGrammaticalParseFn,
    buildConlangGrammaticalParseFn
  };
})();
