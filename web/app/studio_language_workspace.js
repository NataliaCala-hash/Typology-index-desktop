// web/app/studio_language_workspace.js
// Unified Natural-Language Learning Workspace Shell:
// - Shares SharedLanguageStudioCore.SHARED_TABS with StudioConlang
// - Syncs glottocodeOrIso, voiceLang, parserCode & scopeKey via LanguageWorkspaceAiBridge
// - Strictly gates ApertiumYuaImporter to Yucatec Maya (yua) pages
// - Shares Word2Vec text/TextGrid corpus training, bidirectional L2 <-> en translation,
//   unified phonotactics/morphology/lexicon/syntax config, mOWL, practice & AI bridge.

window.StudioLanguageWorkspace = (() => {
  let activePageId = null;
  let activeTab = 'overview';
  let activeSpreadsheetId = null;
  let binderFilterTags = [];
  let binderFilterMode = 'ANY';
  let lastVoiceDiag = '';
  let activeAudioCtx = null;

  const VOICE_PRESETS = [
    { code: 'en', label: 'English (en)' },
    { code: 'fr', label: 'French (fr)' },
    { code: 'es', label: 'Spanish (es)' },
    { code: 'de', label: 'German (de)' },
    { code: 'pt', label: 'Portuguese (pt)' },
    { code: 'it', label: 'Italian (it)' },
    { code: 'ru', label: 'Russian (ru)' },
    { code: 'ar', label: 'Arabic (ar)' },
    { code: 'zh', label: 'Mandarin (zh)' },
    { code: 'ja', label: 'Japanese (ja)' },
    { code: 'ko', label: 'Korean (ko)' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function isYucatecMayaPage(page) {
    if (!page) return false;
    if (window.LanguageWorkspaceAiBridge?.isYucatecMaya) {
      return window.LanguageWorkspaceAiBridge.isYucatecMaya(page);
    }
    if (page.id === 'lang-page-yucatec-maya-yua') return true;
    const code = String(page.glottocodeOrIso || page.languageCode || '').trim().toLowerCase();
    return code === 'yua' || /\b(yucatec|maya)\b/i.test(String(page.languageName || ''));
  }

  function ensurePageShape(page) {
    if (!page || typeof page !== 'object') return page;
    window.SharedLanguageStudioCore?.ensureConfig?.(page);
    if (window.LanguageWorkspaceAiBridge?.ensureLanguageCodes) {
      window.LanguageWorkspaceAiBridge.ensureLanguageCodes(page);
    }
    if (!Array.isArray(page.lexicon)) page.lexicon = [];
    if (!Array.isArray(page.documents)) page.documents = [];
    if (!Array.isArray(page.spreadsheets)) page.spreadsheets = [];
    if (!Array.isArray(page.notebooks)) page.notebooks = [];
    if (!Array.isArray(page.presentations)) page.presentations = [];
    if (!Array.isArray(page.pendingAiProposals)) page.pendingAiProposals = [];
    if (!page.practiceSession || typeof page.practiceSession !== 'object') {
      page.practiceSession = {
        voiceLang: page.glottocodeOrIso || 'und',
        practiceKind: 'qa',
        currentQuestion: '',
        userResponse: '',
        userGloss: '',
        fullGlossSourceText: '',
        asrTextGridRaw: '',
        autoSpeakResponse: true,
        binderTags: ['practice'],
        history: []
      };
    }
    if (!Array.isArray(page.practiceSession.history)) page.practiceSession.history = [];
    if (window.StudioOffice?.ensureWorkspaceBinder) {
      window.StudioOffice.ensureWorkspaceBinder(page);
    }
    return page;
  }

  function ensureLanguageParser(page) {
    if (!page) return null;
    ensurePageShape(page);
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    const core = window.ConlangParserCore;
    let parser = page.parserState || null;

    if (core?.getParserForConlang) {
      parser = core.getParserForConlang(scopeKey, {
        id: scopeKey,
        name: page.languageName || page.id,
        languageCode: page.glottocodeOrIso || 'und',
        parserCode: page.parserCode,
        scopeKey
      });
      if (page.parserState && (!parser.lexicon || parser.lexicon.length === 0) && page.parserState.lexicon?.length) {
        parser = core.setParserForConlang(scopeKey, { ...parser, ...page.parserState, conlangId: scopeKey });
      }
    }

    if (parser && window.ConlangMorphLexiconFst?.addLexeme) {
      for (const lx of page.lexicon || []) {
        window.ConlangMorphLexiconFst.addLexeme(parser, lx);
      }
    }

    if (parser && page.word2vec?.vectors && Object.keys(page.word2vec.vectors).length) {
      parser.embeddings = {
        ...(parser.embeddings || {}),
        vectors: { ...(parser.embeddings?.vectors || {}), ...page.word2vec.vectors }
      };
    }

    if (parser) {
      parser.languageCode = page.glottocodeOrIso || 'und';
      parser.parserCode = page.parserCode;
      parser.mowlInfluence = { ...(parser.mowlInfluence || {}), scopeKey };
      window.SharedLanguageStudioCore?.syncAllSubsystems?.(page, parser, scopeKey);
      page.parserState = parser;
    }
    return parser;
  }

  function persistLanguageParser(page, parser) {
    if (!page || !parser) return;
    ensurePageShape(page);
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    parser.languageCode = page.glottocodeOrIso || 'und';
    parser.parserCode = page.parserCode;
    parser.mowlInfluence = { ...(parser.mowlInfluence || {}), scopeKey };
    page.parserState = parser;
    if (window.ConlangParserCore?.setParserForConlang) {
      window.ConlangParserCore.setParserForConlang(scopeKey, parser);
    }
    window.SharedLanguageStudioCore?.syncAllSubsystems?.(page, parser, scopeKey);
    window.StudioStore?.commit?.();
  }

  function matchesBinderFilter(tags) {
    if (!binderFilterTags.length) return true;
    const set = new Set((tags || []).map((t) => String(t).toLowerCase()));
    return binderFilterMode === 'ALL'
      ? binderFilterTags.every((t) => set.has(t.toLowerCase()))
      : binderFilterTags.some((t) => set.has(t.toLowerCase()));
  }

  function speakText(text, langCode = 'en', onStatus = null) {
    const clean = String(text || '').trim();
    if (!clean) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        if (typeof window.speechSynthesis === 'undefined') {
          lastVoiceDiag = 'Speech synthesis unavailable in this environment.';
          onStatus?.(lastVoiceDiag);
          resolve(false);
          return;
        }
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = String(langCode || 'en').split('-')[0];
        utter.onend = () => {
          lastVoiceDiag = `Spoke (${utter.lang})`;
          onStatus?.(lastVoiceDiag);
          resolve(true);
        };
        utter.onerror = () => {
          lastVoiceDiag = `TTS fallback for ${utter.lang}`;
          onStatus?.(lastVoiceDiag);
          resolve(false);
        };
        window.speechSynthesis.speak(utter);
      } catch {
        resolve(false);
      }
    });
  }

  function animateTypedSentenceIntoBox(el, text) {
    if (!el) return;
    el.value = '';
    let i = 0;
    const step = () => {
      if (i >= text.length) return;
      el.value += text[i++];
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function createDefaultPage(index = 1) {
    const id = `lang-page-${Date.now()}-${index}`;
    const page = {
      id,
      languageName: `Language ${index}`,
      glottocodeOrIso: 'und',
      languageCode: 'und',
      parserCode: 'und-parser',
      familyCode: 'Natural Language',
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
      word2vec: { langKey: 'und', dim: 32, window: 2, vectors: {}, trainedTexts: 0, trainedPairs: 0, updatedAt: null },
      pendingAiProposals: [],
      documents: [],
      spreadsheets: [],
      notebooks: [],
      presentations: [],
      practiceSession: {
        voiceLang: 'und',
        practiceKind: 'qa',
        currentQuestion: '',
        userResponse: '',
        userGloss: '',
        fullGlossSourceText: '',
        asrTextGridRaw: '',
        autoSpeakResponse: true,
        binderTags: ['practice'],
        history: []
      }
    };
    ensurePageShape(page);
    return page;
  }

  function render(container) {
    const store = window.StudioStore?.get?.() || {};
    if (!Array.isArray(store.languagePages)) store.languagePages = [];
    if (!store.languagePages.length) store.languagePages.push(createDefaultPage(1));

    if (!activePageId || !store.languagePages.some((p) => p.id === activePageId)) {
      activePageId = store.languagePages[0].id;
    }

    const page = store.languagePages.find((p) => p.id === activePageId);
    ensurePageShape(page);
    const parser = ensureLanguageParser(page);
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    const isYua = isYucatecMayaPage(page);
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
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <select id="lw-sel" style="font-weight:700;">
              ${store.languagePages.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === page.id ? 'selected' : ''}>${escapeHtml(p.languageName || p.id)}</option>`).join('')}
            </select>
            <input id="lw-name" value="${escapeHtml(page.languageName || '')}" placeholder="Language Name" style="min-width:170px;font-weight:700;" />
            <input id="lw-iso" class="mono" value="${escapeHtml(page.glottocodeOrIso || '')}" placeholder="ISO / Glottocode" style="width:110px;" />
            <input id="lw-fam" value="${escapeHtml(page.familyCode || '')}" placeholder="Family" style="width:150px;" />
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill">Code: ${escapeHtml(page.glottocodeOrIso)}</span>
            <span class="pill">${isYua ? 'apertium-yua gated ON' : 'scoped parser'}</span>
            <button type="button" class="btn" id="lw-new">+ New Language</button>
            <button type="button" class="btn secondary" id="lw-save">Save</button>
          </div>
        </div>
      </div>

      <div class="subtabs">
        ${tabs.map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-lwtab="${k}">${lbl}</button>`).join('')}
      </div>

      <div id="lw-tab-body"></div>
    `;

    container.querySelector('#lw-sel').onchange = (e) => {
      activePageId = e.target.value;
      activeSpreadsheetId = null;
      window.LanguageWorkspacePracticeUI?.resetTurnCache?.();
      render(container);
    };

    container.querySelector('#lw-name').oninput = (e) => {
      page.languageName = e.target.value;
      if (parser) parser.name = page.languageName;
      window.StudioStore?.commit?.();
    };

    container.querySelector('#lw-iso').oninput = (e) => {
      const next = e.target.value.trim() || 'und';
      page.glottocodeOrIso = next;
      page.languageCode = next;
      page.parserCode = `${window.LanguageWorkspaceAiBridge?.slugCode?.(next, 'und') || next}-parser`;
      if (page.practiceSession) page.practiceSession.voiceLang = next;
      if (page.word2vec) page.word2vec.langKey = next;
      shared?.syncAllSubsystems?.(page, parser, scopeKey);
      window.StudioStore?.commit?.();
    };

    container.querySelector('#lw-fam').oninput = (e) => {
      page.familyCode = e.target.value;
      window.StudioStore?.commit?.();
    };

    container.querySelector('#lw-new').onclick = () => {
      const nextPage = createDefaultPage(store.languagePages.length + 1);
      store.languagePages.unshift(nextPage);
      activePageId = nextPage.id;
      window.LanguageWorkspacePracticeUI?.resetTurnCache?.();
      window.StudioStore?.saveNow?.();
      render(container);
    };

    container.querySelector('#lw-save').onclick = () => {
      persistLanguageParser(page, parser);
      window.StudioStore?.saveNow?.();
    };

    container.querySelectorAll('[data-lwtab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.lwtab;
        render(container);
      };
    });

    renderTabBody(container.querySelector('#lw-tab-body'), container, page, parser, scopeKey, isYua);
  }

  function renderTabBody(body, outerContainer, page, parser, scopeKey, isYua) {
    if (!body) return;
    const shared = window.SharedLanguageStudioCore;

    if (activeTab === 'overview') {
      const w2vVocab = Object.keys(page.word2vec?.vectors || {}).length;
      const mowlCorpus = window.MowlCorpusStore?.getCorpus?.(scopeKey);
      body.innerHTML = `
        <div id="lw-ov-cfg" style="margin-bottom:10px;"></div>
        <div class="grid-3" style="gap:10px;margin-bottom:10px;">
          <div class="card" style="margin:0;"><strong>📖 Lexicon</strong><div style="font-size:18px;font-weight:700;">${page.lexicon.length}</div><div style="font-size:11px;color:var(--muted);">Entries & gloss hints</div></div>
          <div class="card" style="margin:0;"><strong>🧬 Word2Vec</strong><div style="font-size:18px;font-weight:700;">${w2vVocab}</div><div style="font-size:11px;color:var(--muted);">${page.textCorpusLines.length} lines • ${page.parallelCorpus.length} pairs</div></div>
          <div class="card" style="margin:0;"><strong>🧠 mOWL</strong><div style="font-size:18px;font-weight:700;">${(mowlCorpus?.sentences?.length || 0) + (mowlCorpus?.lexicalBindings?.length || 0)}</div><div style="font-size:11px;color:var(--muted);">Ontological parses & bindings</div></div>
        </div>
        <div class="card">
          <h3 style="margin-top:0;">Quick Bidirectional Translation & Segmentation (${escapeHtml(page.glottocodeOrIso)})</h3>
          <div class="row" style="gap:6px;margin-bottom:8px;">
            <select id="lw-ov-dir">
              <option value="l2-to-en">${escapeHtml(page.languageName)} → English</option>
              <option value="en-to-l2">English → ${escapeHtml(page.languageName)}</option>
            </select>
            <input id="lw-ov-inp" placeholder="Enter sentence..." style="flex:1;" />
            <button type="button" class="btn" id="lw-ov-run">⇄ Translate & Segment</button>
          </div>
          <div id="lw-ov-out" class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;">Ready.</div>
        </div>
      `;
      shared?.renderConfigEditor?.(body.querySelector('#lw-ov-cfg'), page, parser, scopeKey, () => persistLanguageParser(page, parser));
      body.querySelector('#lw-ov-run').onclick = () => {
        const dir = body.querySelector('#lw-ov-dir').value;
        const txt = body.querySelector('#lw-ov-inp').value.trim();
        if (!txt) return;
        const tr = shared?.translateBidirectional?.(page, parser, txt, dir);
        const seg = window.LanguageWorkspaceAiBridge?.segmentText?.(txt, { page, parser });
        body.querySelector('#lw-ov-out').textContent = JSON.stringify({ translation: tr, parse: seg }, null, 2);
      };
      return;
    }

    if (activeTab === 'phonology') {
      body.innerHTML = `<div id="lw-phon-cfg"></div>`;
      shared?.renderConfigEditor?.(body.querySelector('#lw-phon-cfg'), page, parser, scopeKey, () => persistLanguageParser(page, parser));
      return;
    }

    if (activeTab === 'lexicon') {
      if (window.ConlangLexiconUI?.render) {
        window.ConlangLexiconUI.render(body, page, {
          ensureParser: () => ensureLanguageParser(page),
          persistParser: (_p, pr) => persistLanguageParser(page, pr),
          onLexiconChanged: () => {
            shared?.trainWord2Vec?.(page, parser);
            persistLanguageParser(page, parser);
          }
        });
      } else {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">ConlangLexiconUI is not loaded.</p></div>`;
      }
      return;
    }

    if (activeTab === 'grammar') {
      body.innerHTML = `<div id="lw-gram-cfg"></div><div id="lw-gram-parser"></div>`;
      shared?.renderConfigEditor?.(body.querySelector('#lw-gram-cfg'), page, parser, scopeKey, () => persistLanguageParser(page, parser));
      window.ConlangParserUI?.render?.(body.querySelector('#lw-gram-parser'), page, {
        ensureParser: () => ensureLanguageParser(page),
        persistParser: (_p, pr) => persistLanguageParser(page, pr),
        onParserChanged: () => persistLanguageParser(page, parser)
      });
      return;
    }

    if (activeTab === 'parser') {
      if (isYua && window.ApertiumYuaImporter?.renderParserTab) {
        window.ApertiumYuaImporter.renderParserTab(body, page, {
          onParserChanged: () => persistLanguageParser(page, parser)
        });
        return;
      }
      window.ConlangParserUI?.render?.(body, page, {
        ensureParser: () => ensureLanguageParser(page),
        persistParser: (_p, pr) => persistLanguageParser(page, pr),
        onParserChanged: () => persistLanguageParser(page, parser)
      });
      return;
    }

    if (activeTab === 'corpora') {
      shared?.renderCorporaAndTranslator?.(body, page, parser, scopeKey, () => persistLanguageParser(page, parser));
      return;
    }

    if (activeTab === 'embeddings') {
      body.innerHTML = `<div id="lw-emb-w2v"></div><div id="lw-emb-mowl"></div>`;
      shared?.renderCorporaAndTranslator?.(body.querySelector('#lw-emb-w2v'), page, parser, scopeKey, () => persistLanguageParser(page, parser));
      window.MowlTrainerUI?.renderTrainerAndTester?.(body.querySelector('#lw-emb-mowl'), scopeKey, {
        label: page.languageName,
        initialSentence: page.practiceSession?.fullGlossSourceText || page.textCorpusLines?.[0] || '',
        extraTextLines: page.textCorpusLines || [],
        grammaticalParseFn: window.MowlWorkspaceBridges?.buildLanguageGrammaticalParseFn?.(page),
        onSendToOntology: (ttl) => window.StudioOnto?.ingestTurtleIntoActiveGraph?.(ttl)
      });
      return;
    }

    if (activeTab === 'mowl') {
      window.MowlWorkspaceBridges?.attachToLanguagePage?.(body, page, {
        onPageUpdated: () => persistLanguageParser(page, parser)
      });
      return;
    }

    if (activeTab === 'practice') {
      window.LanguageWorkspacePracticeUI?.renderPracticeTab?.(body, page, {
        voicePresets: VOICE_PRESETS,
        isYucatecMayaPage,
        ensureLanguageParser,
        persistLanguageParser,
        matchesBinderFilter,
        speakText,
        animateTypedSentenceIntoBox,
        getLastVoiceDiag: () => lastVoiceDiag,
        syncPageToCatalog: (p, immediate) => {
          if (immediate) window.StudioStore?.saveNow?.();
          else window.StudioStore?.commit?.();
        }
      });
      return;
    }

    if (activeTab === 'ai-agent') {
      window.ConlangAiStudioUI?.renderAiAgentTab?.(body, outerContainer, page, parser, {
        persistParser: (_p, pr) => persistLanguageParser(page, pr),
        onParserChanged: () => persistLanguageParser(page, parser),
        onLexiconChanged: () => persistLanguageParser(page, parser)
      });
      return;
    }

    if (activeTab === 'docs') {
      body.innerHTML = `<div id="lw-docs-word"></div><div id="lw-docs-excel"></div>`;
      window.StudioOffice?.renderWordEditor?.(body.querySelector('#lw-docs-word'), page, { workspaceLabel: page.languageName });
      window.StudioOffice?.renderExcelEditor?.(body.querySelector('#lw-docs-excel'), page, activeSpreadsheetId);
    }
  }

  return {
    render,
    ensureLanguageParser,
    persistLanguageParser,
    isYucatecMayaPage,
    speakText
  };
})();