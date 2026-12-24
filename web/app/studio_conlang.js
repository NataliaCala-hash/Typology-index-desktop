// web/app/studio_conlang.js
// Unified Conlang Studio Shell:
// - Shares SharedLanguageStudioCore.SHARED_TABS with StudioLanguageWorkspace
// - Persists cl.parserCode / cl.languageCode via LanguageWorkspaceAiBridge
// - Syncs grammarConfig, Word2Vec text/parallel corpora, FST/RRG parser, mOWL & AI Agent
window.StudioConlang = (() => {
  let activeConlangId = null;
  let activeTab = 'overview';
  let activeSpreadsheetId = null;
  let activePresId = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function createDefaultConlang(index = 1) {
    const id = `conlang-${Date.now()}-${index}`;
    const code = `cl-${index}`;
    const cl = {
      id,
      name: `Conlang ${index}`,
      parserCode: code,
      languageCode: code,
      familyCode: 'Constructed / A Priori',
      description: '',
      lexicon: [],
      grammarConfig: {
        wordOrder: 'SVO',
        syllableTemplate: '(C)(C)V(C)',
        consonants: 'p t k m n l r s h',
        vowels: 'a e i o u',
        phonotacticsRules: '',
        morphologyNotes: '',
        syntaxNotes: ''
      },
      parallelCorpus: [],
      textCorpusLines: [],
      asrTextGrids: [],
      word2vec: { langKey: code, dim: 32, window: 2, vectors: {}, trainedTexts: 0, trainedPairs: 0, updatedAt: null },
      pendingAiProposals: [],
      practiceHistory: [],
      fontProject: null,
      diachronicStages: [],
      documents: [],
      spreadsheets: [],
      notebooks: [],
      presentations: []
    };
    window.SharedLanguageStudioCore?.ensureConfig?.(cl);
    return cl;
  }

  function ensureConlangShape(cl) {
    window.SharedLanguageStudioCore?.ensureConfig?.(cl);
    if (window.LanguageWorkspaceAiBridge?.ensureConlangCode) {
      window.LanguageWorkspaceAiBridge.ensureConlangCode(cl);
    } else if (!cl.parserCode) {
      cl.parserCode = String(cl.code || cl.id || 'cl-1').toLowerCase();
      cl.languageCode = cl.parserCode;
    }
    if (!Array.isArray(cl.lexicon)) cl.lexicon = [];
    if (!Array.isArray(cl.pendingAiProposals)) cl.pendingAiProposals = [];
    if (!Array.isArray(cl.practiceHistory)) cl.practiceHistory = [];
    if (!Array.isArray(cl.documents)) cl.documents = [];
    if (!Array.isArray(cl.spreadsheets)) cl.spreadsheets = [];
    if (!Array.isArray(cl.notebooks)) cl.notebooks = [];
    if (!Array.isArray(cl.presentations)) cl.presentations = [];
    if (window.StudioOffice?.ensureWorkspaceBinder) {
      window.StudioOffice.ensureWorkspaceBinder(cl);
    }
    return cl;
  }

  function ensureConlangParser(cl) {
    if (!cl) return null;
    ensureConlangShape(cl);
    const core = window.ConlangParserCore;
    const fstApi = window.ConlangFstCgParser;
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;

    let parser = core?.getParserForConlang
      ? core.getParserForConlang(cl.id, {
          name: cl.name,
          languageCode: cl.parserCode,
          parserCode: cl.parserCode,
          scopeKey
        })
      : fstApi?.getParserForConlang
      ? fstApi.getParserForConlang(cl.id, { name: cl.name })
      : cl.parserState || null;

    if (
      cl.parserState &&
      typeof cl.parserState === 'object' &&
      parser &&
      (!parser.lexicon || parser.lexicon.length === 0) &&
      (cl.parserState.lexicon?.length ||
        cl.parserState.hpsgAvmConstraints?.length ||
        cl.parserState.rrgPatterns?.length ||
        cl.parserState.corpusTexts?.length)
    ) {
      parser = core?.setParserForConlang
        ? core.setParserForConlang(cl.id, { ...parser, ...cl.parserState, conlangId: cl.id, name: cl.name })
        : { ...parser, ...cl.parserState, conlangId: cl.id, name: cl.name };
    }

    if (parser && window.ConlangMorphLexiconFst?.addLexeme) {
      for (const lx of cl.lexicon || []) {
        window.ConlangMorphLexiconFst.addLexeme(parser, lx);
      }
    }

    if (parser) {
      parser.languageCode = cl.parserCode;
      parser.parserCode = cl.parserCode;
      parser.mowlInfluence = {
        ...(parser.mowlInfluence || {}),
        scopeKey,
        weight: parser.mowlInfluence?.weight ?? 1.35
      };
      if (cl.word2vec?.vectors && Object.keys(cl.word2vec.vectors).length) {
        parser.embeddings = {
          ...(parser.embeddings || {}),
          vectors: { ...(parser.embeddings?.vectors || {}), ...cl.word2vec.vectors }
        };
      }
      window.SharedLanguageStudioCore?.syncAllSubsystems?.(cl, parser, scopeKey);
      cl.parserState = parser;
    }

    return parser;
  }

  function persistConlangParser(cl, parser) {
    if (!cl || !parser) return;
    ensureConlangShape(cl);
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;
    parser.name = cl.name;
    parser.languageCode = cl.parserCode;
    parser.parserCode = cl.parserCode;
    parser.mowlInfluence = { ...(parser.mowlInfluence || {}), scopeKey };
    cl.parserState = parser;
    if (window.ConlangParserCore?.setParserForConlang) {
      window.ConlangParserCore.setParserForConlang(cl.id, parser);
    } else if (window.ConlangFstCgParser?.setParserForConlang) {
      window.ConlangFstCgParser.setParserForConlang(cl.id, parser);
    }
    window.SharedLanguageStudioCore?.syncAllSubsystems?.(cl, parser, scopeKey);
    window.StudioStore?.commit?.();
  }

  function render(container) {
    const store = window.StudioStore?.get?.() || {};
    if (!Array.isArray(store.conlangs)) store.conlangs = [];
    if (!store.conlangs.length) store.conlangs.push(createDefaultConlang(1));

    if (!activeConlangId || !store.conlangs.some((c) => c.id === activeConlangId)) {
      activeConlangId = store.conlangs[0].id;
    }

    const cl = store.conlangs.find((c) => c.id === activeConlangId);
    ensureConlangShape(cl);
    const parser = ensureConlangParser(cl);
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`;
    const shared = window.SharedLanguageStudioCore;
    const tabs = shared?.SHARED_TABS || [
      ['overview', '🧭 Overview'],
      ['phonology', '🔊 Phonotactics'],
      ['lexicon', '📖 Lexicon'],
      ['grammar', '📐 Syntax & Grammar'],
      ['parser', '⚙️ Parser'],
      ['corpora', '📚 Corpora & Word2Vec'],
      ['embeddings', '🧬 Embeddings'],
      ['mowl', '🧠 mOWL'],
      ['practice', '🎙️ Practice'],
      ['ai-agent', '🤖 AI & Proposals'],
      ['docs', '📄 Docs & Sheets']
    ];

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #f59e0b;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <select id="cl-sel" style="font-weight:700;">
              ${store.conlangs.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === cl.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
            <input id="cl-name" value="${escapeHtml(cl.name)}" placeholder="Conlang Name" style="min-width:170px;font-weight:700;" />
            <input id="cl-code" class="mono" value="${escapeHtml(cl.parserCode)}" placeholder="Parser Code" style="width:120px;" />
            <input id="cl-fam" value="${escapeHtml(cl.familyCode || '')}" placeholder="Branch / Typology" style="width:155px;" />
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill">Code: ${escapeHtml(cl.parserCode)}</span>
            <span class="pill">Scope: ${escapeHtml(scopeKey)}</span>
            <button type="button" class="btn" id="cl-new">+ New Conlang</button>
            <button type="button" class="btn secondary" id="cl-save">Save</button>
          </div>
        </div>
      </div>

      <div class="subtabs">
        ${tabs.map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-cltab="${k}">${lbl}</button>`).join('')}
      </div>

      <div id="cl-tab-body"></div>
    `;

    container.querySelector('#cl-sel').onchange = (e) => {
      activeConlangId = e.target.value;
      activeSpreadsheetId = null;
      activePresId = null;
      render(container);
    };

    container.querySelector('#cl-name').oninput = (e) => {
      cl.name = e.target.value;
      if (parser) parser.name = cl.name;
      window.StudioStore?.commit?.();
    };

    container.querySelector('#cl-code').oninput = (e) => {
      const next = e.target.value.trim() || `cl-${cl.id.slice(-4)}`;
      cl.parserCode = next;
      cl.languageCode = next;
      if (cl.word2vec) cl.word2vec.langKey = next;
      if (parser) {
        parser.parserCode = next;
        parser.languageCode = next;
      }
      shared?.syncAllSubsystems?.(cl, parser, scopeKey);
      window.StudioStore?.commit?.();
    };

    container.querySelector('#cl-fam').oninput = (e) => {
      cl.familyCode = e.target.value;
      window.StudioStore?.commit?.();
    };

    container.querySelector('#cl-new').onclick = () => {
      const nextCl = createDefaultConlang(store.conlangs.length + 1);
      store.conlangs.unshift(nextCl);
      activeConlangId = nextCl.id;
      ensureConlangParser(nextCl);
      window.StudioStore?.saveNow?.();
      render(container);
    };

    container.querySelector('#cl-save').onclick = () => {
      if (parser) persistConlangParser(cl, parser);
      window.StudioStore?.saveNow?.();
    };

    container.querySelectorAll('[data-cltab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.cltab;
        render(container);
      };
    });

    renderTabBody(container.querySelector('#cl-tab-body'), container, cl, parser, scopeKey);
  }

  function renderTabBody(body, outerContainer, cl, parser, scopeKey) {
    if (!body) return;
    const shared = window.SharedLanguageStudioCore;

    if (activeTab === 'overview') {
      const w2vVocab = Object.keys(cl.word2vec?.vectors || {}).length;
      const mowlCorpus = window.MowlCorpusStore?.getCorpus?.(scopeKey);
      body.innerHTML = `
        <div id="cl-ov-cfg" style="margin-bottom:10px;"></div>
        <div class="grid-3" style="gap:10px;margin-bottom:10px;">
          <div class="card" style="margin:0;"><strong>📖 Lexicon</strong><div style="font-size:18px;font-weight:700;">${cl.lexicon.length}</div><div style="font-size:11px;color:var(--muted);">Entries & allolexes</div></div>
          <div class="card" style="margin:0;"><strong>🧬 Word2Vec</strong><div style="font-size:18px;font-weight:700;">${w2vVocab}</div><div style="font-size:11px;color:var(--muted);">${cl.textCorpusLines.length} lines • ${cl.parallelCorpus.length} pairs</div></div>
          <div class="card" style="margin:0;"><strong>🧠 mOWL</strong><div style="font-size:18px;font-weight:700;">${(mowlCorpus?.sentences?.length || 0) + (mowlCorpus?.lexicalBindings?.length || 0)}</div><div style="font-size:11px;color:var(--muted);">Ontological parses & bindings</div></div>
        </div>
        <div class="card">
          <h3 style="margin-top:0;">Quick Bidirectional Translation & Parse Test (${escapeHtml(cl.parserCode)})</h3>
          <div class="row" style="gap:6px;margin-bottom:8px;">
            <select id="cl-ov-dir">
              <option value="l2-to-en">${escapeHtml(cl.name)} → English</option>
              <option value="en-to-l2">English → ${escapeHtml(cl.name)}</option>
            </select>
            <input id="cl-ov-inp" placeholder="Enter sentence..." style="flex:1;" />
            <button type="button" class="btn" id="cl-ov-run">⇄ Translate & Parse</button>
          </div>
          <div id="cl-ov-out" class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;">Ready.</div>
        </div>
      `;
      shared?.renderConfigEditor?.(body.querySelector('#cl-ov-cfg'), cl, parser, scopeKey, () => persistConlangParser(cl, parser));
      body.querySelector('#cl-ov-run').onclick = () => {
        const dir = body.querySelector('#cl-ov-dir').value;
        const txt = body.querySelector('#cl-ov-inp').value.trim();
        if (!txt) return;
        const tr = shared?.translateBidirectional?.(cl, parser, txt, dir);
        const seg = window.LanguageWorkspaceAiBridge?.segmentText?.(txt, { conlang: cl, parser });
        body.querySelector('#cl-ov-out').textContent = JSON.stringify({ translation: tr, parse: seg }, null, 2);
      };
      return;
    }

    if (activeTab === 'phonology') {
      body.innerHTML = `<div id="cl-phon-cfg"></div><div id="cl-font-host"></div><div id="cl-evo-host"></div>`;
      shared?.renderConfigEditor?.(body.querySelector('#cl-phon-cfg'), cl, parser, scopeKey, () => persistConlangParser(cl, parser));
      if (window.ConlangFontStudio?.render) {
        window.ConlangFontStudio.render(body.querySelector('#cl-font-host'), cl);
      }
      if (window.ConlangEvolutionStudio?.render) {
        window.ConlangEvolutionStudio.render(body.querySelector('#cl-evo-host'), cl, {
          onChanged: () => persistConlangParser(cl, parser)
        });
      }
      return;
    }

    if (activeTab === 'lexicon') {
      if (window.ConlangLexiconUI?.render) {
        window.ConlangLexiconUI.render(body, cl, {
          ensureParser: () => ensureConlangParser(cl),
          persistParser: (_c, p) => persistConlangParser(cl, p),
          onLexiconChanged: () => {
            shared?.trainWord2Vec?.(cl, parser);
            persistConlangParser(cl, parser);
          }
        });
      } else {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">ConlangLexiconUI is not loaded.</p></div>`;
      }
      return;
    }

    if (activeTab === 'grammar') {
      body.innerHTML = `<div id="cl-gram-cfg"></div><div id="cl-gram-parser"></div>`;
      shared?.renderConfigEditor?.(body.querySelector('#cl-gram-cfg'), cl, parser, scopeKey, () => persistConlangParser(cl, parser));
      window.ConlangParserUI?.render?.(body.querySelector('#cl-gram-parser'), cl, {
        ensureParser: () => ensureConlangParser(cl),
        persistParser: (_c, p) => persistConlangParser(cl, p),
        onParserChanged: () => persistConlangParser(cl, parser)
      });
      return;
    }

    if (activeTab === 'parser') {
      window.ConlangParserUI?.render?.(body, cl, {
        ensureParser: () => ensureConlangParser(cl),
        persistParser: (_c, p) => persistConlangParser(cl, p),
        onParserChanged: () => persistConlangParser(cl, parser)
      });
      return;
    }

    if (activeTab === 'corpora') {
      shared?.renderCorporaAndTranslator?.(body, cl, parser, scopeKey, () => {
        persistConlangParser(cl, parser);
      });
      return;
    }

    if (activeTab === 'embeddings') {
      body.innerHTML = `<div id="cl-emb-w2v"></div><div id="cl-emb-mowl"></div>`;
      shared?.renderCorporaAndTranslator?.(body.querySelector('#cl-emb-w2v'), cl, parser, scopeKey, () => persistConlangParser(cl, parser));
      window.MowlTrainerUI?.renderTrainerAndTester?.(body.querySelector('#cl-emb-mowl'), scopeKey, {
        label: cl.name,
        initialSentence: cl._lastParsedSentence || cl.textCorpusLines?.[0] || '',
        extraTextLines: cl.textCorpusLines || [],
        grammaticalParseFn: (txt) => window.ConlangParserCore?.parseMultilevel?.(parser, txt),
        onSendToOntology: (ttl) => window.StudioOnto?.ingestTurtleIntoActiveGraph?.(ttl)
      });
      return;
    }

    if (activeTab === 'mowl') {
      window.MowlWorkspaceBridges?.attachToConlang?.(body, cl, {
        onConlangUpdated: () => persistConlangParser(cl, parser)
      });
      return;
    }

    if (activeTab === 'practice') {
      body.innerHTML = `<div id="cl-prac-agent"></div><div id="cl-prac-tr"></div>`;
      window.AiAgentUI?.render?.(body.querySelector('#cl-prac-agent'), {
        scopeKey,
        conlang: cl,
        parser,
        langCode: cl.parserCode,
        ttlBody: window.StudioOnto?.exportTurtle?.() || '',
        onChanged: () => persistConlangParser(cl, parser)
      });
      shared?.renderCorporaAndTranslator?.(body.querySelector('#cl-prac-tr'), cl, parser, scopeKey, () => persistConlangParser(cl, parser));
      return;
    }

    if (activeTab === 'ai-agent') {
      window.ConlangAiStudioUI?.renderAiAgentTab?.(body, outerContainer, cl, parser, {
        persistParser: (_c, p) => persistConlangParser(cl, p),
        onParserChanged: () => persistConlangParser(cl, parser),
        onLexiconChanged: () => persistConlangParser(cl, parser)
      });
      return;
    }

    if (activeTab === 'docs') {
      body.innerHTML = `<div id="cl-docs-word"></div><div id="cl-docs-excel"></div>`;
      window.StudioOffice?.renderWordEditor?.(body.querySelector('#cl-docs-word'), cl, { workspaceLabel: cl.name });
      window.StudioOffice?.renderExcelEditor?.(body.querySelector('#cl-docs-excel'), cl, activeSpreadsheetId);
    }
  }

  return {
    render,
    ensureConlangParser,
    persistConlangParser
  };
})();