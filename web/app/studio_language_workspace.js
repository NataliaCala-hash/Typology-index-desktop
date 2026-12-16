// web/app/studio_language_workspace.js
// Dedicated Language Learning & Study Workspace:
// Includes Yucatec Maya (yua) project with full apertium-yua morphological & syntactic
// parser import (.lexc, .twol, .rlx, .spellrelax, .udx), translation/corpus integration,
// Practice Mode supporting both Q&A + Answer Correction AND Sentence -> Interlinear Gloss + Correction,
// and structured multi-section synchronization with Terms & Atlas (Workspace 7).
window.StudioLanguageWorkspace = (() => {
  let activeLangPageId = null;
  let activeTab = 'overview';
  let activeGrammarModel = 'avm'; // 'avm' | 'hpsg' | 'syntaxtree' | 'parser'
  let activeSpreadsheetId = null;
  let activeDocId = null;
  let activePresId = null;
  let binderFilterTag = '';
  let activeAudio = null;
  let lastVoiceDiag = '';
  let lastLinguisticCheck = null;
  let lastGlossCheck = null;
  let currentGlossExercise = null;
  let glossCycleIdx = 0;
  let selectedTreeNodeId = 'n-root';
  let typeAnimTimer = null;
  let questionCycleIdx = 0;

  const LANGUAGE_VOICE_PRESETS = [
    { code: 'es', label: 'Español — Yucatec / Mesoamerica fallback (es)' },
    { code: 'fr', label: 'Français (fr)' },
    { code: 'de', label: 'Deutsch (de)' },
    { code: 'it', label: 'Italiano (it)' },
    { code: 'pt', label: 'Português (pt)' },
    { code: 'ja', label: '日本語 (ja)' },
    { code: 'ko', label: '한국어 (ko)' },
    { code: 'zh-CN', label: '中文 普通话 (zh-CN)' },
    { code: 'ar', label: 'العربية (ar)' },
    { code: 'hi', label: 'हिन्दी (hi)' },
    { code: 'ru', label: 'Русский (ru)' },
    { code: 'la', label: 'Latina (la)' },
    { code: 'en', label: 'English (en)' }
  ];

  const DEFAULT_PROMPTS_BY_LANG = {
    fr: [
      'Bonjour ! Comment t’appelles-tu et qu’est-ce que tu étudies aujourd’hui ?',
      'Peux-tu décrire une phrase complexe avec une proposition subordonnée ?',
      'Quelle est la différence entre l’imparfait et le passé composé dans ton exemple ?'
    ],
    es: [
      '¡Hola! ¿Cómo describes el orden de palabras y la concordancia en tu oración?',
      '¿Puedes dar un ejemplo de modo subjuntivo en contexto?'
    ],
    de: [
      'Hallo! Wie funktioniert die Verbstellung im Hauptsatz und Nebensatz?',
      'Kannst du ein Beispiel mit Kasusmarkierung bilden?'
    ],
    en: [
      'Hello! Describe a key typological or morphosyntactic pattern in the language you are studying.',
      'Give an example sentence and explain how its arguments and tense/aspect are marked.'
    ]
  };

  const TRANSLATION_CORPUS_SOURCES = [
    {
      name: 'apertium-yua (Morphological & Syntactic Parser)',
      url: 'https://github.com/apertium/apertium-yua.git',
      role: 'Morphotactics (.lexc), morphophonology (.twol), CG rules (.rlx), spellrelax, and UD tags (.udx).'
    },
    {
      name: 'ELAR (Endangered Languages Archive)',
      url: 'https://www.elararchive.org/',
      role: 'Archival audio/video recordings, ELAN annotations, and glossed texts.'
    },
    {
      name: 'Pangloss Collection (CNRS)',
      url: 'https://pangloss.cnrs.fr/?lang=en',
      role: 'Time-aligned audio/text transcriptions and interlinear glosses.'
    },
    {
      name: 'OLAC (Open Language Archives Community)',
      url: 'http://www.language-archives.org/',
      role: 'ISO-639-3 (yua) language archive discovery metadata.'
    },
    {
      name: 'TalkBank / CLARIN / ORTOLANG',
      url: 'https://talkbank.org/',
      role: 'Spoken discourse corpora, European language resources, and linguistic repositories.'
    },
    {
      name: 'Sketch Engine / GloWbE / Common Voice / OpenSLR / LDC',
      url: 'https://www.sketchengine.eu/',
      role: 'Corpus concordances, web dialects, and speech/text datasets.'
    }
  ];

  function getImporter() {
    return window.ApertiumYuaImporter || null;
  }

  function normalizeGtLangCode(langCode) {
    const raw = String(langCode || 'es').trim();
    if (!raw) return 'es';
    const low = raw.toLowerCase();
    if (low === 'yua') return 'es';
    if (low === 'zh-cn' || low === 'zh') return 'zh-CN';
    return raw.split('-')[0].toLowerCase();
  }

  function detectLangCodeFromPage(page) {
    const hay = `${page.languageName || ''} ${page.glottocodeOrIso || ''} ${page.familyCode || ''}`.toLowerCase();
    if (/\b(yua|yucatec|maya)\b/.test(hay)) return 'yua';
    if (/\b(fr|french|français)\b/.test(hay)) return 'fr';
    if (/\b(es|spanish|español)\b/.test(hay)) return 'es';
    if (/\b(de|german|deutsch)\b/.test(hay)) return 'de';
    if (/^[a-z]{2,3}(-[A-Z]{2})?$/.test((page.glottocodeOrIso || '').trim())) {
      return page.glottocodeOrIso.trim().toLowerCase();
    }
    return 'yua';
  }

  function createYucatecMayaPage() {
    const imp = getImporter();
    const parsed = imp ? imp.createDefaultParsedModel() : null;
    const firstQ = imp ? imp.generateQuestionFromParser(parsed, 0).question : 'Bix a k’aaba’?';

    return {
      id: 'lang-page-yucatec-maya-yua',
      languageName: 'Yucatec Maya (Maaya T’aan)',
      familyCode: 'Mayan / Yucatecan',
      glottocodeOrIso: 'yua',
      binderTags: ['yucatec-maya', 'yua', 'apertium-yua', 'mayan'],
      importedParser: parsed,
      assignedFeatures: [
        {
          id: 'feat-yua-erg-split',
          name: 'Split Ergativity / Aspect-Based Alignment',
          area: 'Morphosyntax',
          value: 'Completive vs. Incompletive',
          notes: 'Set A & Set B markers across aspectual frames.',
          binderTags: ['yua', 'alignment'],
          linkedSheetId: ''
        },
        {
          id: 'feat-yua-apertium-fst',
          name: 'apertium-yua Finite-State Morphosyntax',
          area: 'Morphology & CG',
          value: 'lexc + twol + rlx + spellrelax + udx',
          notes: 'Imported from https://github.com/apertium/apertium-yua.git',
          binderTags: ['yua', 'apertium-yua'],
          linkedSheetId: ''
        }
      ],
      assignedSemiotics: [
        {
          id: 'sem-yua-deixis',
          name: 'Demonstrative & Spatial Deixis (-a’, -o’)',
          area: 'Pragmatics & Deixis',
          realization: 'Proximal (-a’) vs. Distal (-o’)',
          notes: 'Encodes spatial/discourse anchoring.',
          binderTags: ['yua', 'deixis']
        }
      ],
      lexicon: (parsed?.lexiconEntries || []).map((lx, idx) => ({
        id: `lx-yua-${idx}`,
        form: lx.lemma,
        ipa: '',
        pos: lx.pos,
        gloss: lx.gloss,
        binderTags: ['yua', 'apertium-yua']
      })),
      grammarSketch: {
        phonologyNotes: 'Ejective/glottalized consonants (p’, t’, k’, ch’, ts’), glottal stop <’>, tone & vowel length.',
        morphosyntaxNotes: 'Integrated with https://github.com/apertium/apertium-yua.git (.lexc, .twol, .rlx, .spellrelax, .udx).',
        compiledTreeLatex: '',
        avmPairs: [
          { path: 'LANG', value: 'yua' },
          { path: 'PARSER', value: 'apertium-yua' }
        ],
        hpsgConstraints: [
          {
            id: 'hc-yua-1',
            ruleName: 'apertium-yua CG & Morphotactics',
            path: 'LEXC | TWOL | RLX',
            constraint: 'Active stem & constraint rules',
            active: true
          }
        ],
        syntaxTree: createDefaultSyntaxTree(),
        binderTags: ['yua', 'apertium-yua', 'grammar']
      },
      practiceSession: {
        voiceLang: 'yua',
        practiceKind: 'qa', // 'qa' | 'gloss'
        currentQuestion: firstQ,
        userResponse: '',
        userGloss: '',
        autoSpeakResponse: true,
        binderTags: ['yua', 'practice', 'apertium-yua'],
        history: []
      },
      notebooks: [
        {
          id: 'nb-yua-1',
          title: 'Yucatec Maya — apertium-yua & Corpus Notes',
          body: 'Repository: https://github.com/apertium/apertium-yua.git\nIncludes .lexc, .twol, .rlx, .spellrelax, and .udx rules plus ELAR, Pangloss, OLAC, TalkBank, CLARIN, ORTOLANG, and Sketch Engine.',
          binderTags: ['yua', 'apertium-yua']
        }
      ],
      documents: [],
      spreadsheets: [],
      papers: [
        {
          id: 'pp-yua-1',
          title: 'apertium-yua Repository (https://github.com/apertium/apertium-yua.git)',
          notes: 'Morphological and syntactic parser for Yucatec Maya.',
          binderTags: ['yua', 'apertium-yua']
        }
      ],
      presentations: []
    };
  }

  function applyImportedParserToPage(page, parsedModel) {
    if (!page || !parsedModel) return;
    page.importedParser = parsedModel;

    const existingForms = new Set((page.lexicon || []).map((w) => String(w.form || '').toLowerCase()));
    for (const lx of parsedModel.lexiconEntries || []) {
      const key = String(lx.lemma || '').toLowerCase();
      if (key && !existingForms.has(key)) {
        existingForms.add(key);
        page.lexicon.unshift({
          id: `lx-imp-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          form: lx.lemma,
          ipa: '',
          pos: lx.pos || 'YUA',
          gloss: lx.gloss || 'apertium-yua entry',
          binderTags: ['yua', 'apertium-yua']
        });
      }
    }

    for (const rlx of parsedModel.rlxConstraints || []) {
      const cid = `hc-rlx-${rlx.id}`;
      if (!(page.grammarSketch.hpsgConstraints || []).some((c) => c.id === cid || c.ruleName === rlx.name)) {
        page.grammarSketch.hpsgConstraints.push({
          id: cid,
          ruleName: rlx.name,
          path: rlx.context || 'RLX',
          constraint: rlx.note,
          active: true
        });
      }
    }
  }

  // ==================== STRUCTURED TERMS & CATALOG SYNCHRONIZATION ====================
  function buildCatalogEntityFromLanguagePage(page) {
    ensurePageShape(page);
    const catalogId = `lang-study-entity-${page.id}`;
    const pModel = page.importedParser;

    const structuredSections = [
      {
        heading: 'Language Overview',
        items: [
          `Language: ${page.languageName || 'Target Language'}`,
          `Code: ${page.glottocodeOrIso || 'unspecified'}`,
          `Family / Area: ${page.familyCode || 'unspecified'}`,
          `Binder Tags: ${(page.binderTags || []).join(', ') || 'none'}`
        ]
      },
      {
        heading: `Typological Features (${page.assignedFeatures.length})`,
        items: page.assignedFeatures.length
          ? page.assignedFeatures.map((f) => `${f.name} [${f.area || 'Typology'}]: ${f.value || 'Present'}${f.notes ? ` — ${f.notes}` : ''}`)
          : ['No typological features assigned yet.']
      },
      {
        heading: `Semiotic & Pragmatic Features (${page.assignedSemiotics.length})`,
        items: page.assignedSemiotics.length
          ? page.assignedSemiotics.map((s) => `${s.name} [${s.area || 'Semiotics'}]: ${s.realization || 'Encoded'}${s.notes ? ` — ${s.notes}` : ''}`)
          : ['No semiotic features assigned yet.']
      },
      {
        heading: `Lexicon (${page.lexicon.length} Entries)`,
        items: page.lexicon.length
          ? page.lexicon.slice(0, 20).map((w) => `${w.form}${w.pos ? ` (${w.pos})` : ''} — ${w.gloss}`)
          : ['No lexicon entries yet.']
      },
      {
        heading: 'Imported apertium-yua Parser & Grammar Sketch',
        items: [
          `Source: ${pModel?.repoUrl || 'https://github.com/apertium/apertium-yua.git'} (${pModel?.sourceMode || 'seed'})`,
          `Loaded Files: ${(pModel?.filesLoaded || []).join(', ') || 'built-in seed'}`,
          `Lexicon Stems: ${(pModel?.lexiconEntries || []).length} | TWOL Rules: ${(pModel?.twolRules || []).length} | RLX Rules: ${(pModel?.rlxConstraints || []).length}`,
          page.grammarSketch?.phonologyNotes ? `Phonology: ${page.grammarSketch.phonologyNotes}` : 'Phonology: (none)',
          page.grammarSketch?.morphosyntaxNotes ? `Morphosyntax: ${page.grammarSketch.morphosyntaxNotes}` : 'Morphosyntax: (none)'
        ]
      },
      {
        heading: 'Translation & Corpus Resources',
        items: TRANSLATION_CORPUS_SOURCES.map((src) => `${src.name} (${src.url}) — ${src.role}`)
      }
    ];

    return {
      id: catalogId,
      sourceLangPageId: page.id,
      kind: 'Language',
      area: page.familyCode || 'Language Study Workspace',
      name: page.languageName || 'Target Language',
      iso: page.glottocodeOrIso || '',
      family: page.familyCode || 'Language Study',
      description: `${page.languageName} (${page.glottocodeOrIso || 'lang'}) — structured study dossier.`,
      dossierSections: structuredSections
    };
  }

  function renderStructuredDossierHtml(entity) {
    const sections = entity?.dossierSections || [];
    if (!sections.length) return '';
    return `
      <div class="grid-2" style="gap:10px;margin-top:10px;align-items:start;">
        ${sections.map((sec) => `
          <div class="card" style="padding:10px 12px;margin-bottom:0;border-left:3px solid #0284c7;">
            <h4 style="margin:0 0 6px 0;font-size:12.5px;">${sec.heading}</h4>
            <ul style="margin:0;padding-left:16px;font-size:12px;line-height:1.45;">
              ${(sec.items || []).map((it) => `<li>${it}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    `;
  }

  function installTermsDossierHook() {
    if (window.StudioTerms && !window.StudioTerms._dossierHooked) {
      window.StudioTerms._dossierHooked = true;
      const origRender = window.StudioTerms.render;
      if (typeof origRender === 'function') {
        window.StudioTerms.render = function (container, ...rest) {
          syncAllPagesToCatalog();
          const ret = origRender.call(this, container, ...rest);
          const observer = new MutationObserver(() => {
            const store = window.StudioStore?.get?.();
            const allEnts = [
              ...(window.KnowledgeCatalog?.BUILTIN_ENTITIES || []),
              ...(store?.customEntities || [])
            ];
            const activeDossierEnt = allEnts.find(
              (e) => Array.isArray(e.dossierSections) && container.textContent.includes(e.name)
            );
            if (activeDossierEnt && !container.querySelector('.lw-terms-structured-dossier')) {
              const wrap = document.createElement('div');
              wrap.className = 'lw-terms-structured-dossier';
              wrap.innerHTML = renderStructuredDossierHtml(activeDossierEnt);
              container.appendChild(wrap);
            }
          });
          observer.observe(container, { childList: true, subtree: true });
          return ret;
        };
      }
    }
  }

  function syncPageToCatalog(page, persist = false) {
    if (!page) return null;
    installTermsDossierHook();
    const entity = buildCatalogEntityFromLanguagePage(page);

    if (window.KnowledgeCatalog && Array.isArray(window.KnowledgeCatalog.BUILTIN_ENTITIES)) {
      const list = window.KnowledgeCatalog.BUILTIN_ENTITIES;
      const idx = list.findIndex((e) => e.id === entity.id || e.sourceLangPageId === page.id);
      if (idx >= 0) list[idx] = entity;
      else list.unshift(entity);
    }

    const store = window.StudioStore?.get?.();
    if (store) {
      if (!Array.isArray(store.customEntities)) store.customEntities = [];
      const cIdx = store.customEntities.findIndex((e) => e.id === entity.id || e.sourceLangPageId === page.id);
      if (cIdx >= 0) store.customEntities[cIdx] = entity;
      else store.customEntities.unshift(entity);
      if (persist) window.StudioStore?.saveNow?.();
    }

    return entity;
  }

  function syncAllPagesToCatalog() {
    installTermsDossierHook();
    const store = window.StudioStore?.get?.();
    if (!store || !Array.isArray(store.languagePages)) return;
    for (const p of store.languagePages) {
      syncPageToCatalog(p, false);
    }
  }

  // ==================== AUDIO & TYPING ====================
  function playAudioUrl(srcUrl, cleanAfter = false) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(srcUrl);
        activeAudio = audio;
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          if (activeAudio === audio) activeAudio = null;
          if (cleanAfter && srcUrl.startsWith('blob:')) {
            try { URL.revokeObjectURL(srcUrl); } catch {}
          }
          resolve(ok);
        };
        const timer = setTimeout(() => finish(true), 15000);
        audio.onended = () => { clearTimeout(timer); finish(true); };
        audio.onerror = () => { clearTimeout(timer); finish(false); };
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => { clearTimeout(timer); finish(false); });
        }
      } catch {
        resolve(false);
      }
    });
  }

  function animateTypedSentenceIntoBox(boxEl, text, onDone) {
    if (typeAnimTimer) { clearInterval(typeAnimTimer); typeAnimTimer = null; }
    const full = String(text || '');
    if (!boxEl) { onDone?.(); return; }
    boxEl.value = '';
    let i = 0;
    typeAnimTimer = setInterval(() => {
      i += 1;
      boxEl.value = full.slice(0, i);
      if (i >= full.length) { clearInterval(typeAnimTimer); typeAnimTimer = null; onDone?.(); }
    }, 22);
  }

  async function speakRemoteGoogleTranslate(text, langCode, onStatus) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return false;
    const tl = normalizeGtLangCode(langCode);
    if (activeAudio) { try { activeAudio.pause(); } catch {} activeAudio = null; }

    if (window.typologyDesktop?.synthesizeSpeech) {
      if (onStatus) onStatus(`🎙️ Synthesizing speech (${tl}) via speech pipeline...`);
      const res = await window.typologyDesktop.synthesizeSpeech({ text: cleanText, lang: tl });
      if (res?.ok && res.audioUrl) {
        const played = await playAudioUrl(res.audioUrl, false);
        if (played) {
          lastVoiceDiag = `${res.engine} (${res.voiceUsed})`;
          if (onStatus) onStatus(`✅ Spoke (${tl}) using ${res.voiceUsed} [${res.engine}].`);
          return true;
        }
      }
    }

    if ('speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices?.() || [];
      const targetVoice = voices.find((v) => {
        const vLang = (v.lang || '').toLowerCase();
        if (tl !== 'en' && vLang.startsWith('en')) return false;
        return vLang === tl.toLowerCase() || vLang.startsWith(`${tl.toLowerCase()}-`);
      });
      if (targetVoice) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = targetVoice.lang;
        utter.voice = targetVoice;
        window.speechSynthesis.speak(utter);
        lastVoiceDiag = `Browser Voice (${targetVoice.name})`;
        if (onStatus) onStatus(`✅ Spoke using ${targetVoice.name} (${targetVoice.lang}).`);
        return true;
      }
    }

    lastVoiceDiag = `No ${tl} TTS voice available`;
    if (onStatus) onStatus(`⚠️ No "${tl}" speech voice available in this environment.`);
    return false;
  }

  // ==================== SYNTAX TREE & STORE HELPERS ====================
  function createDefaultSyntaxTree() {
    return {
      id: 'n-root', label: 'CP', role: 'Clause', features: '[+FIN]', terminal: '',
      children: [
        { id: 'n-subj', label: 'DP', role: 'Subj', features: '[+NOM]', terminal: 'tene’', children: [] },
        { id: 'n-vp', label: 'VP', role: 'Pred', features: '[CVC]', terminal: 'kin taal', children: [] }
      ]
    };
  }
  function cloneTree(node) { return JSON.parse(JSON.stringify(node)); }
  function findNodeById(node, targetId) {
    if (!node) return null;
    if (node.id === targetId) return node;
    for (const ch of node.children || []) { const f = findNodeById(ch, targetId); if (f) return f; }
    return null;
  }
  function findParentAndIndex(root, targetId, parent = null) {
    if (!root) return null;
    if (root.id === targetId) return { parent, node: root };
    for (let i = 0; i < (root.children || []).length; i++) { const res = findParentAndIndex(root.children[i], targetId, root); if (res) return res; }
    return null;
  }
  function layoutSyntaxTree(root) {
    const levelGapY = 78, nodeWidth = 104, nodeGapX = 18;
    let leafCounter = 0;
    function assignX(node, depth) {
      node._depth = depth; node._y = 34 + depth * levelGapY;
      if (!node.children || !node.children.length) { node._x = 24 + leafCounter * (nodeWidth + nodeGapX) + nodeWidth / 2; leafCounter += 1; return node._x; }
      const childXs = node.children.map((ch) => assignX(ch, depth + 1));
      node._x = (childXs[0] + childXs[childXs.length - 1]) / 2;
      return node._x;
    }
    assignX(root, 0);
    const nodes = [], edges = [];
    let maxX = 240, maxY = 160;
    function collect(node) {
      nodes.push(node); maxX = Math.max(maxX, node._x + nodeWidth / 2 + 24); maxY = Math.max(maxY, node._y + 44);
      for (const ch of node.children || []) { edges.push({ from: node, to: ch }); collect(ch); }
    }
    collect(root);
    return { nodes, edges, width: Math.ceil(maxX), height: Math.ceil(maxY), nodeWidth };
  }
  function treeToBracketString(node) {
    if (!node) return '';
    const head = `${node.label || 'XP'}${node.features ? node.features : ''}`;
    const kids = (node.children || []).map(treeToBracketString).join(' ');
    const term = node.terminal ? ` "${node.terminal}"` : '';
    if (!kids) return `[${head}${term}]`;
    return `[${head} ${kids}${term}]`;
  }

  function renderVisualSyntaxTreeBuilder(hostEl, treeObj, onChange, titleLabel = 'Visual Syntax Tree Creator', onInsertTex = null) {
    if (!hostEl) return;
    if (!treeObj || !treeObj.id) { treeObj = createDefaultSyntaxTree(); onChange?.(cloneTree(treeObj)); }
    if (!findNodeById(treeObj, selectedTreeNodeId)) selectedTreeNodeId = treeObj.id;
    const activeNode = findNodeById(treeObj, selectedTreeNodeId) || treeObj;
    const layout = layoutSyntaxTree(cloneTree(treeObj));

    hostEl.innerHTML = `
      <div class="card" style="padding:10px;margin-bottom:0;border-left:3px solid #0284c7;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <strong>🌳 ${titleLabel}</strong>
          <div class="row" style="gap:5px;">
            ${window.VisualTreeStudio?.openModal ? `<button type="button" class="btn" id="st-open-vts" style="padding:3px 8px;font-size:11px;">🌲 Open Visual Tree Studio</button>` : ''}
            <button type="button" class="btn ghost" id="st-add-child" style="padding:3px 8px;font-size:11px;">+ Child</button>
            <button type="button" class="btn ghost" id="st-add-sibling" style="padding:3px 8px;font-size:11px;">+ Sibling</button>
            <button type="button" class="btn danger" id="st-del-node" style="padding:3px 8px;font-size:11px;">Delete</button>
            <button type="button" class="btn ghost" id="st-reset-tree" style="padding:3px 8px;font-size:11px;">Reset</button>
          </div>
        </div>
        <div class="grid-2" style="align-items:start;">
          <div style="background:#ffffff;border:1px solid var(--card-border);border-radius:6px;padding:8px;overflow:auto;max-height:290px;">
            <svg width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" style="display:block;min-width:100%;">
              ${layout.edges.map((e) => `<line x1="${e.from._x}" y1="${e.from._y + 16}" x2="${e.to._x}" y2="${e.to._y - 16}" stroke="#475569" stroke-width="1.5" />`).join('')}
              ${layout.nodes.map((n) => {
                const isSel = n.id === selectedTreeNodeId;
                const halfW = layout.nodeWidth / 2;
                return `<g class="st-svg-node" data-nid="${n.id}" style="cursor:pointer;">
                  <rect x="${n._x - halfW}" y="${n._y - 16}" width="${layout.nodeWidth}" height="${n.terminal ? 40 : 32}" rx="6"
                    fill="${isSel ? '#dbeafe' : '#f8fafc'}" stroke="${isSel ? '#1d4ed8' : '#64748b'}" stroke-width="${isSel ? '2.4' : '1.4'}" />
                  <text x="${n._x}" y="${n._y - 1}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${n.label || 'XP'}</text>
                  <text x="${n._x}" y="${n._y + 11}" text-anchor="middle" font-size="8.5" fill="#0369a1">${n.features || n.role || ''}</text>
                  ${n.terminal ? `<text x="${n._x}" y="${n._y + 21}" text-anchor="middle" font-size="9" font-style="italic" fill="#1e293b">${n.terminal}</text>` : ''}
                </g>`;
              }).join('')}
            </svg>
          </div>
          <div class="card" style="padding:10px;margin-bottom:0;">
            <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Selected Node: <span class="pill">${activeNode.label}</span></div>
            <div class="grid-2" style="gap:8px;margin-bottom:8px;">
              <label style="font-size:11.5px;">Category / Label <input id="st-node-lbl" value="${(activeNode.label || '').replace(/"/g, '&quot;')}" style="width:100%;" /></label>
              <label style="font-size:11.5px;">Syntactic Role <input id="st-node-role" value="${(activeNode.role || '').replace(/"/g, '&quot;')}" style="width:100%;" /></label>
            </div>
            <div class="grid-2" style="gap:8px;margin-bottom:8px;">
              <label style="font-size:11.5px;">Features <input id="st-node-feat" class="mono" value="${(activeNode.features || '').replace(/"/g, '&quot;')}" style="width:100%;" /></label>
              <label style="font-size:11.5px;">Lexical / Morph Form <input id="st-node-term" class="mono" value="${(activeNode.terminal || '').replace(/"/g, '&quot;')}" style="width:100%;" /></label>
            </div>
            <div class="mono" style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11px;overflow:auto;">${treeToBracketString(treeObj)}</div>
          </div>
        </div>
      </div>
    `;
    const commitTree = () => { onChange?.(cloneTree(treeObj)); renderVisualSyntaxTreeBuilder(hostEl, treeObj, onChange, titleLabel, onInsertTex); };
    const openVtsBtn = hostEl.querySelector('#st-open-vts');
    if (openVtsBtn && window.VisualTreeStudio?.openModal) openVtsBtn.onclick = () => window.VisualTreeStudio.openModal((tex) => onInsertTex?.(tex));
    hostEl.querySelectorAll('.st-svg-node').forEach((gEl) => { gEl.onclick = () => { selectedTreeNodeId = gEl.dataset.nid; renderVisualSyntaxTreeBuilder(hostEl, treeObj, onChange, titleLabel, onInsertTex); }; });
    hostEl.querySelector('#st-add-child').onclick = () => { const c = { id: `n-${Date.now()}-${Math.floor(Math.random() * 1000)}`, label: 'NP', role: 'Arg', features: '[+DEF]', terminal: '', children: [] }; activeNode.children.push(c); selectedTreeNodeId = c.id; commitTree(); };
    hostEl.querySelector('#st-add-sibling').onclick = () => { const info = findParentAndIndex(treeObj, activeNode.id); if (!info || !info.parent) return; const s = { id: `n-${Date.now()}-${Math.floor(Math.random() * 1000)}`, label: 'XP', role: 'Adj', features: '', terminal: '', children: [] }; info.parent.children.push(s); selectedTreeNodeId = s.id; commitTree(); };
    hostEl.querySelector('#st-del-node').onclick = () => { const info = findParentAndIndex(treeObj, activeNode.id); if (!info || !info.parent) return; info.parent.children = info.parent.children.filter((c) => c.id !== activeNode.id); selectedTreeNodeId = info.parent.id; commitTree(); };
    hostEl.querySelector('#st-reset-tree').onclick = () => { treeObj = createDefaultSyntaxTree(); selectedTreeNodeId = treeObj.id; commitTree(); };
    hostEl.querySelector('#st-node-lbl').oninput = (e) => { activeNode.label = e.target.value; onChange?.(cloneTree(treeObj)); };
    hostEl.querySelector('#st-node-role').oninput = (e) => { activeNode.role = e.target.value; onChange?.(cloneTree(treeObj)); };
    hostEl.querySelector('#st-node-feat').oninput = (e) => { activeNode.features = e.target.value; onChange?.(cloneTree(treeObj)); };
    hostEl.querySelector('#st-node-term').oninput = (e) => { activeNode.terminal = e.target.value; onChange?.(cloneTree(treeObj)); };
  }

  function ensureStoreArrays(store) {
    if (!Array.isArray(store.languagePages)) store.languagePages = [];
  }

  function createDefaultLanguagePage(index = 1) {
    return {
      id: `lang-page-${Date.now()}-${index}`,
      languageName: index === 1 ? 'Yucatec Maya (Maaya T’aan)' : `Target Language ${index}`,
      familyCode: index === 1 ? 'Mayan / Yucatecan' : '',
      glottocodeOrIso: index === 1 ? 'yua' : '',
      binderTags: ['lang-study'],
      importedParser: getImporter()?.createDefaultParsedModel?.() || null,
      assignedFeatures: [],
      assignedSemiotics: [],
      lexicon: [],
      grammarSketch: {
        phonologyNotes: '',
        morphosyntaxNotes: '',
        compiledTreeLatex: '',
        avmPairs: [{ path: 'CAT', value: 'V' }],
        hpsgConstraints: [{ id: 'hc-1', ruleName: 'Head-Feature Principle', path: 'SYNSEM|LOCAL|CAT|HEAD', constraint: '== DTR|HEAD', active: true }],
        syntaxTree: createDefaultSyntaxTree(),
        binderTags: ['grammar']
      },
      practiceSession: {
        voiceLang: index === 1 ? 'yua' : 'fr',
        practiceKind: 'qa',
        currentQuestion: index === 1 ? (getImporter()?.generateQuestionFromParser?.(getImporter().createDefaultParsedModel(), 0).question || 'Bix a k’aaba’?') : DEFAULT_PROMPTS_BY_LANG.fr[0],
        userResponse: '',
        userGloss: '',
        autoSpeakResponse: true,
        binderTags: ['practice'],
        history: []
      },
      notebooks: [], documents: [], spreadsheets: [], papers: [], presentations: []
    };
  }

  function ensureYucatecProjectExists(store) {
    if (!store.languagePages.some((p) => p.id === 'lang-page-yucatec-maya-yua' || /\byua\b|yucatec/i.test(p.languageName || ''))) {
      store.languagePages.unshift(createYucatecMayaPage());
    }
  }

  function ensurePageShape(page) {
    if (!Array.isArray(page.binderTags)) page.binderTags = ['lang-study'];
    if (!page.importedParser && getImporter()) page.importedParser = getImporter().createDefaultParsedModel();
    if (!Array.isArray(page.assignedFeatures)) page.assignedFeatures = [];
    if (!Array.isArray(page.assignedSemiotics)) page.assignedSemiotics = [];
    if (!Array.isArray(page.lexicon)) page.lexicon = [];
    if (!Array.isArray(page.notebooks)) page.notebooks = [];
    if (!Array.isArray(page.documents)) page.documents = [];
    if (!Array.isArray(page.spreadsheets)) page.spreadsheets = [];
    if (!Array.isArray(page.papers)) page.papers = [];
    if (!Array.isArray(page.presentations)) page.presentations = [];
    if (!page.grammarSketch) {
      page.grammarSketch = { phonologyNotes: '', morphosyntaxNotes: '', compiledTreeLatex: '', avmPairs: [], hpsgConstraints: [], syntaxTree: createDefaultSyntaxTree(), binderTags: ['grammar'] };
    }
    if (!page.practiceSession) {
      const g = detectLangCodeFromPage(page);
      page.practiceSession = { voiceLang: g, practiceKind: 'qa', currentQuestion: (DEFAULT_PROMPTS_BY_LANG[g] || DEFAULT_PROMPTS_BY_LANG.en)[0], userResponse: '', userGloss: '', autoSpeakResponse: true, binderTags: ['practice'], history: [] };
    }
    if (!page.practiceSession.practiceKind) page.practiceSession.practiceKind = 'qa';
    if (page.practiceSession.userGloss === undefined) page.practiceSession.userGloss = '';
  }

  function parseBinderTagInput(raw) { return String(raw || '').split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean); }
  function renderBinderTagsEditor(hostId, tagsArray, onUpdate) {
    const host = document.getElementById(hostId);
    if (!host) return;
    host.innerHTML = `<div class="row" style="gap:6px;align-items:center;"><span style="font-size:11.5px;font-weight:700;">🏷️ Binder Tags:</span>${(tagsArray || []).map((tg, idx) => `<span class="pill" style="display:inline-flex;align-items:center;gap:4px;">${tg} <button type="button" class="lw-rm-tag" data-tidx="${idx}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;padding:0 2px;">&times;</button></span>`).join('')}<input class="lw-add-tag-inp" placeholder="+ Add binder tag (Enter)" style="width:165px;padding:3px 7px;font-size:11.5px;" /></div>`;
    host.querySelectorAll('.lw-rm-tag').forEach((btn) => { btn.onclick = () => { tagsArray.splice(Number(btn.dataset.tidx), 1); onUpdate(tagsArray); }; });
    const inp = host.querySelector('.lw-add-tag-inp');
    if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const added = parseBinderTagInput(inp.value); if (added.length) { for (const a of added) if (!tagsArray.includes(a)) tagsArray.push(a); inp.value = ''; onUpdate(tagsArray); } } };
  }

  function avmToLatex(avmPairs) {
    const rows = (avmPairs || []).filter((r) => r.path || r.value).map((r) => `\\text{${(r.path || 'FEAT').replace(/[\\{}%$&_#]/g, '')}} & [${(r.value || '').replace(/[\\{}%$&_#]/g, '')}]`).join(' \\\\ ');
    return `\\left[ \\begin{array}{l|l} ${rows || '\\text{CAT} & [\\text{S}]'} \\end{array} \\right]`;
  }
  function hpsgToLatex(constraints) {
    const active = (constraints || []).filter((c) => c.active !== false);
    const rows = active.map((c) => `\\text{${(c.ruleName || 'Constraint').replace(/[\\{}%$&_#]/g, '')}}:\\; \\langle ${(c.path || '').replace(/[\\{}%$&_#]/g, '')} \\rangle \\; ${(c.constraint || '').replace(/[\\{}%$&_#]/g, '')}`).join(' \\\\ ');
    return `\\left[ \\begin{array}{l} ${rows || '\\text{No active HPSG constraints}'} \\end{array} \\right]`;
  }
  function createLinkedParadigmSheet(page, featureObj) {
    const shortTitle = (featureObj.name || 'Feature').replace(/^WALS\s+\d+[A-Z]?:\s*/i, '').slice(0, 34);
    const sheet = { id: `lw-sheet-${Date.now()}-${Math.floor(Math.random() * 1000)}`, title: `${shortTitle} Paradigm`, binderTags: ['paradigm', 'typology'], linkedFeatureId: featureObj.id, rows: [['Environment / Cell', 'Form', 'Gloss', 'Binder Tag', 'Notes'], ['', '', '', 'paradigm', '']] };
    page.spreadsheets.push(sheet);
    featureObj.linkedSheetId = sheet.id;
    return sheet;
  }

  function render(container) {
    const store = window.StudioStore?.get?.() || {};
    ensureStoreArrays(store);
    if (!store.languagePages.length) store.languagePages.push(createDefaultLanguagePage(1));
    ensureYucatecProjectExists(store);
    window.StudioStore?.commit?.();
    syncAllPagesToCatalog();

    if (!activeLangPageId || !store.languagePages.some((p) => p.id === activeLangPageId)) activeLangPageId = store.languagePages[0].id;
    const page = store.languagePages.find((p) => p.id === activeLangPageId);
    ensurePageShape(page);
    syncPageToCatalog(page, false);

    const corpusCount = window.CorpusCatalogCore?.getAllEntries?.().length || 0;

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:12px;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;">
          <div class="row">
            <label style="font-size:12px;"><strong>Language Page:</strong>
              <select id="lw-page-sel" style="font-weight:700;">
                ${store.languagePages.map((p) => `<option value="${p.id}" ${p.id === page.id ? 'selected' : ''}>${p.languageName}</option>`).join('')}
              </select>
            </label>
            <input id="lw-lang-name" value="${(page.languageName || '').replace(/"/g, '&quot;')}" placeholder="Language Name" style="min-width:190px;font-weight:700;" />
            <input id="lw-lang-code" value="${(page.glottocodeOrIso || '').replace(/"/g, '&quot;')}" placeholder="Code (yua, fr)" style="width:110px;" />
            <input id="lw-lang-fam" value="${(page.familyCode || '').replace(/"/g, '&quot;')}" placeholder="Family / Area" style="width:150px;" />
          </div>
          <div class="row">
            <button type="button" class="btn ghost" id="lw-open-catalog-page">🌍 Open in Terms &amp; Catalog</button>
            <button type="button" class="btn" id="lw-new-page">+ New Language Page</button>
            <button type="button" class="btn secondary" id="lw-save-page">Save Language Page</button>
          </div>
        </div>
        <div class="row" style="justify-content:space-between;gap:10px;">
          <div id="lw-page-tags-host" style="flex:1;"></div>
          <div class="row" style="gap:6px;">
            <span style="font-size:11.5px;font-weight:700;">Filter Binder Tag:</span>
            <input id="lw-binder-filter" value="${binderFilterTag.replace(/"/g, '&quot;')}" placeholder="Filter by binder tag..." style="width:170px;padding:3px 7px;font-size:11.5px;" />
            ${binderFilterTag ? `<button type="button" class="btn ghost" id="lw-clear-filter" style="padding:2px 7px;font-size:11px;">Clear</button>` : ''}
          </div>
        </div>
      </div>

      <div class="subtabs">
        ${[
          ['overview', `🧩 Features (${page.assignedFeatures.length + page.assignedSemiotics.length})`],
          ['lexicon', `📖 Lexicon (${page.lexicon.length})`],
          ['grammar', '📐 Grammar & apertium-yua Parser'],
          ['corpora', `📚 Corpora &amp; Glosses (${corpusCount})`],
          ['practice', `🎙️ Practice Mode (${page.practiceSession.history.length})`],
          ['notebooks', `📓 Notebooks (${page.notebooks.length})`],
          ['documents', `📄 Documents (${page.documents.length})`],
          ['spreadsheets', `📊 Spreadsheets (${page.spreadsheets.length})`],
          ['papers', `📑 Papers (${page.papers.length})`],
          ['presentations', `📽️ Presentations (${page.presentations.length})`]
        ].map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-lwtab="${k}">${lbl}</button>`).join('')}
      </div>

      <div id="lw-tab-body"></div>
    `;

    renderBinderTagsEditor('lw-page-tags-host', page.binderTags, (nextTags) => { page.binderTags = nextTags; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); render(container); });
    container.querySelector('#lw-open-catalog-page').onclick = () => {
      const entity = syncPageToCatalog(page, true);
      if (window.StudioTerms?.focusEntity && entity) window.StudioTerms.focusEntity(entity.id);
      else if (window.StudioApp?.switchWorkspace) window.StudioApp.switchWorkspace('terms');
    };
    container.querySelector('#lw-page-sel').onchange = (e) => { activeLangPageId = e.target.value; activeSpreadsheetId = null; activeDocId = null; activePresId = null; lastLinguisticCheck = null; lastGlossCheck = null; currentGlossExercise = null; render(container); };
    container.querySelector('#lw-lang-name').oninput = (e) => { page.languageName = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    container.querySelector('#lw-lang-code').oninput = (e) => { page.glottocodeOrIso = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    container.querySelector('#lw-lang-fam').oninput = (e) => { page.familyCode = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    container.querySelector('#lw-new-page').onclick = () => { const nextPage = createDefaultLanguagePage(store.languagePages.length + 1); store.languagePages.unshift(nextPage); activeLangPageId = nextPage.id; syncPageToCatalog(nextPage, true); render(container); };
    container.querySelector('#lw-save-page').onclick = () => syncPageToCatalog(page, true);
    container.querySelector('#lw-binder-filter').oninput = (e) => { binderFilterTag = e.target.value.trim().toLowerCase(); renderTabBody(container.querySelector('#lw-tab-body'), container, page); };
    const clr = container.querySelector('#lw-clear-filter');
    if (clr) clr.onclick = () => { binderFilterTag = ''; render(container); };
    container.querySelectorAll('[data-lwtab]').forEach((btn) => { btn.onclick = () => { activeTab = btn.dataset.lwtab; render(container); }; });
    renderTabBody(container.querySelector('#lw-tab-body'), container, page);
  }

  function matchesBinderFilter(tags) {
    if (!binderFilterTag) return true;
    return (Array.isArray(tags) ? tags : []).some((t) => String(t).toLowerCase().includes(binderFilterTag));
  }

  function renderTabBody(body, outerContainer, page) {
    if (!body) return;
    if (activeTab === 'overview') renderFeaturesAndSemioticsTab(body, outerContainer, page);
    else if (activeTab === 'lexicon') renderLexiconTab(body, page);
    else if (activeTab === 'grammar') renderGrammarSketchTab(body, page);
    else if (activeTab === 'corpora') renderCorporaAndGlossesTab(body, outerContainer, page);
    else if (activeTab === 'practice') renderPracticeModeTab(body, page);
    else if (activeTab === 'notebooks') renderNotebooksTab(body, page);
    else if (activeTab === 'documents') renderDocumentsTab(body, page);
    else if (activeTab === 'spreadsheets') renderSpreadsheetsTab(body, page);
    else if (activeTab === 'papers') renderPapersTab(body, page);
    else if (activeTab === 'presentations') renderPresentationsTab(body, page);
  }

  function renderGrammarSketchTab(body, page) {
    const gs = page.grammarSketch;
    const imp = getImporter();
    const pModel = page.importedParser || imp?.createDefaultParsedModel?.();

    body.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">📐 Grammar Sketch &amp; apertium-yua Morphological/Syntactic Parser</h3>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn ${activeGrammarModel === 'parser' ? '' : 'ghost'}" id="lw-gm-parser" style="padding:4px 9px;font-size:11.5px;">⚙️ Import apertium-yua</button>
            <button type="button" class="btn ${activeGrammarModel === 'avm' ? '' : 'ghost'}" id="lw-gm-avm" style="padding:4px 9px;font-size:11.5px;">[ AVM ]</button>
            <button type="button" class="btn ${activeGrammarModel === 'hpsg' ? '' : 'ghost'}" id="lw-gm-hpsg" style="padding:4px 9px;font-size:11.5px;">⚖️ CG / HPSG</button>
            <button type="button" class="btn ${activeGrammarModel === 'syntaxtree' ? '' : 'ghost'}" id="lw-gm-stree" style="padding:4px 9px;font-size:11.5px;">🌳 Syntax Tree</button>
          </div>
        </div>
        <div id="lw-gs-tags" style="margin-bottom:10px;"></div>
        <div class="grid-2" style="margin-bottom:12px;">
          <label style="font-size:12px;">Phonology &amp; Morphophonemics <textarea id="lw-gs-phon" rows="2" style="width:100%;">${gs.phonologyNotes || ''}</textarea></label>
          <label style="font-size:12px;">Morphosyntax &amp; apertium-yua Notes <textarea id="lw-gs-morph" rows="2" style="width:100%;">${gs.morphosyntaxNotes || ''}</textarea></label>
        </div>
        <div id="lw-gs-visual-host"></div>
      </div>
    `;

    renderBinderTagsEditor('lw-gs-tags', gs.binderTags, (nextTags) => { gs.binderTags = nextTags; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); });
    body.querySelector('#lw-gs-phon').oninput = (e) => { gs.phonologyNotes = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    body.querySelector('#lw-gs-morph').oninput = (e) => { gs.morphosyntaxNotes = e.target.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); };
    body.querySelector('#lw-gm-parser').onclick = () => { activeGrammarModel = 'parser'; renderGrammarSketchTab(body, page); };
    body.querySelector('#lw-gm-avm').onclick = () => { activeGrammarModel = 'avm'; renderGrammarSketchTab(body, page); };
    body.querySelector('#lw-gm-hpsg').onclick = () => { activeGrammarModel = 'hpsg'; renderGrammarSketchTab(body, page); };
    body.querySelector('#lw-gm-stree').onclick = () => { activeGrammarModel = 'syntaxtree'; renderGrammarSketchTab(body, page); };

    const visHost = body.querySelector('#lw-gs-visual-host');

    if (activeGrammarModel === 'parser') {
      visHost.innerHTML = `
        <div class="card" style="padding:10px;margin-bottom:0;border-left:3px solid #10b981;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <strong>Import Morphological &amp; Syntactic Parser: <code>https://github.com/apertium/apertium-yua.git</code></strong>
              <div style="font-size:11px;color:var(--muted);">Status: <strong>${pModel?.sourceMode || 'seed'}</strong> • Lexicon: ${(pModel?.lexiconEntries || []).length} • TWOL: ${(pModel?.twolRules || []).length} • RLX: ${(pModel?.rlxConstraints || []).length}</div>
            </div>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn" id="yua-fetch-gh" style="padding:4px 9px;font-size:11px;">🌐 Fetch from GitHub</button>
              <label class="btn secondary" style="padding:4px 9px;font-size:11px;cursor:pointer;">
                📁 Select .lexc/.twol/.rlx/.spellrelax/.udx
                <input type="file" id="yua-file-picker" multiple style="display:none;" />
              </label>
            </div>
          </div>
          <div id="yua-imp-status" style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">
            Import files from a local clone of <code>apertium-yua</code> or paste .lexc / .twol / .rlx rules below and click <strong>Parse &amp; Apply Rules</strong>.
          </div>
          <div class="grid-3" style="gap:8px;margin-bottom:8px;">
            <label style="font-size:11px;">.lexc Morphotactics <textarea id="yua-raw-lexc" class="mono" rows="5" style="width:100%;" placeholder="taal:taal V;\nk’aaba’:k’aaba’ N;"></textarea></label>
            <label style="font-size:11px;">.twol Morphophonology <textarea id="yua-raw-twol" class="mono" rows="5" style="width:100%;" placeholder='"glottal" p’:%p’ => ...'></textarea></label>
            <label style="font-size:11px;">.rlx Constraint Grammar <textarea id="yua-raw-rlx" class="mono" rows="5" style="width:100%;" placeholder="SELECT (V) IF (0 (IV)) ;"></textarea></label>
          </div>
          <button type="button" class="btn secondary" id="yua-parse-paste" style="padding:4px 10px;font-size:11.5px;">✓ Parse &amp; Apply Rules to Parser</button>
        </div>
      `;

      const stEl = visHost.querySelector('#yua-imp-status');
      visHost.querySelector('#yua-fetch-gh').onclick = async () => {
        if (!imp) return;
        stEl.textContent = '🌐 Fetching apertium-yua rules from GitHub...';
        const res = await imp.importFromGitHubRaw();
        applyImportedParserToPage(page, res.model);
        syncPageToCatalog(page, true);
        stEl.textContent = res.ok
          ? `✅ Imported apertium-yua from GitHub (${res.model.filesLoaded.join(', ')}).`
          : `⚠️ ${res.error}`;
        renderGrammarSketchTab(body, page);
      };

      visHost.querySelector('#yua-file-picker').onchange = async (e) => {
        if (!imp) return;
        const res = await imp.importFromFileList(e.target.files);
        if (res.ok) {
          applyImportedParserToPage(page, res.model);
          syncPageToCatalog(page, true);
          stEl.textContent = `✅ Imported ${res.model.filesLoaded.join(', ')} into Yucatec Maya parser.`;
          renderGrammarSketchTab(body, page);
        }
      };

      visHost.querySelector('#yua-parse-paste').onclick = () => {
        if (!imp) return;
        const bundle = {
          lexc: visHost.querySelector('#yua-raw-lexc').value,
          twol: visHost.querySelector('#yua-raw-twol').value,
          rlx: visHost.querySelector('#yua-raw-rlx').value
        };
        const merged = imp.assembleFromBundle(bundle, 'pasted-rules');
        applyImportedParserToPage(page, merged);
        syncPageToCatalog(page, true);
        stEl.textContent = `✅ Parsed and applied pasted apertium-yua rules (${merged.lexiconEntries.length} stems, ${merged.rlxConstraints.length} CG rules).`;
        renderGrammarSketchTab(body, page);
      };
      return;
    }

    if (activeGrammarModel === 'syntaxtree') {
      renderVisualSyntaxTreeBuilder(visHost, gs.syntaxTree, (nextTree) => { gs.syntaxTree = nextTree; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }, 'Grammar Sketch Syntax Tree');
      return;
    }

    if (activeGrammarModel === 'hpsg') {
      visHost.innerHTML = `<div class="card" style="padding:10px;margin-bottom:0;"><div class="row" style="justify-content:space-between;margin-bottom:8px;"><strong>CG / HPSG Structural Constraints</strong><button type="button" class="btn" id="lw-hpsg-add" style="padding:3px 8px;font-size:11px;">+ Add Constraint</button></div>${(gs.hpsgConstraints || []).map((hc, idx) => `<div class="row" style="margin-bottom:6px;gap:6px;"><input type="checkbox" class="lw-hc-act" data-i="${idx}" ${hc.active !== false ? 'checked' : ''} /><input class="lw-hc-name" data-i="${idx}" value="${(hc.ruleName || '').replace(/"/g, '&quot;')}" style="width:185px;font-weight:700;" /><input class="lw-hc-path mono" data-i="${idx}" value="${(hc.path || '').replace(/"/g, '&quot;')}" style="flex:1;" /><input class="lw-hc-val mono" data-i="${idx}" value="${(hc.constraint || '').replace(/"/g, '&quot;')}" style="flex:1;" /><button type="button" class="btn danger lw-hc-del" data-i="${idx}" style="padding:2px 6px;font-size:10.5px;">&times;</button></div>`).join('')}<div class="mono" style="margin-top:8px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;overflow:auto;">${hpsgToLatex(gs.hpsgConstraints)}</div></div>`;
      visHost.querySelector('#lw-hpsg-add').onclick = () => { gs.hpsgConstraints.push({ id: `hc-${Date.now()}`, ruleName: 'New CG Constraint', path: 'RLX', constraint: '== VAL', active: true }); syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); };
      visHost.querySelectorAll('.lw-hc-act').forEach((el) => (el.onchange = () => { gs.hpsgConstraints[Number(el.dataset.i)].active = el.checked; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); }));
      visHost.querySelectorAll('.lw-hc-name').forEach((el) => (el.oninput = () => { gs.hpsgConstraints[Number(el.dataset.i)].ruleName = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      visHost.querySelectorAll('.lw-hc-path').forEach((el) => (el.oninput = () => { gs.hpsgConstraints[Number(el.dataset.i)].path = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      visHost.querySelectorAll('.lw-hc-val').forEach((el) => (el.oninput = () => { gs.hpsgConstraints[Number(el.dataset.i)].constraint = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      visHost.querySelectorAll('.lw-hc-del').forEach((btn) => (btn.onclick = () => { gs.hpsgConstraints.splice(Number(btn.dataset.i), 1); syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); }));
      return;
    }

    visHost.innerHTML = `<div class="card" style="padding:10px;margin-bottom:0;"><div class="row" style="justify-content:space-between;margin-bottom:8px;"><strong>Attribute-Value Matrix (AVM)</strong><button type="button" class="btn" id="lw-avm-add" style="padding:3px 8px;font-size:11px;">+ Add Attribute</button></div>${(gs.avmPairs || []).map((pair, idx) => `<div class="row" style="margin-bottom:6px;"><input class="lw-avm-k mono" data-i="${idx}" value="${(pair.path || '').replace(/"/g, '&quot;')}" style="width:150px;" /><span>:</span><input class="lw-avm-v mono" data-i="${idx}" value="${(pair.value || '').replace(/"/g, '&quot;')}" style="flex:1;" /><button type="button" class="btn danger lw-avm-del" data-i="${idx}" style="padding:2px 6px;font-size:10.5px;">&times;</button></div>`).join('')}<div class="mono" style="margin-top:8px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;overflow:auto;">${avmToLatex(gs.avmPairs)}</div></div>`;
    visHost.querySelector('#lw-avm-add').onclick = () => { gs.avmPairs.push({ path: 'FEAT', value: 'VAL' }); syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); };
    visHost.querySelectorAll('.lw-avm-k').forEach((inp) => (inp.oninput = () => { gs.avmPairs[Number(inp.dataset.i)].path = inp.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
    visHost.querySelectorAll('.lw-avm-v').forEach((inp) => (inp.oninput = () => { gs.avmPairs[Number(inp.dataset.i)].value = inp.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
    visHost.querySelectorAll('.lw-avm-del').forEach((btn) => (btn.onclick = () => { gs.avmPairs.splice(Number(btn.dataset.i), 1); syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderGrammarSketchTab(body, page); }));
  }

  function renderPracticeModeTab(body, page) {
    const ps = page.practiceSession;
    const imp = getImporter();
    const pModel = page.importedParser || imp?.createDefaultParsedModel?.();
    const presetCodes = new Set(LANGUAGE_VOICE_PRESETS.map((p) => p.code));
    const isGlossMode = ps.practiceKind === 'gloss';

    if (isGlossMode && !currentGlossExercise && imp?.generateGlossExerciseFromParser) {
      currentGlossExercise = imp.generateGlossExerciseFromParser(pModel, glossCycleIdx);
    }

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #10b981;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;">
          <div class="row" style="gap:6px;">
            <h3 style="margin:0;">🎙️ Practice Mode</h3>
            <button type="button" class="btn ${!isGlossMode ? '' : 'ghost'}" id="lw-pm-kind-qa" style="padding:3px 9px;font-size:11px;">💬 Q&amp;A + Correction</button>
            <button type="button" class="btn ${isGlossMode ? '' : 'ghost'}" id="lw-pm-kind-gloss" style="padding:3px 9px;font-size:11px;">🏷️ Sentence → Gloss &amp; Correct</button>
            <label style="font-size:12px;"><strong>Lang:</strong>
              <select id="lw-pm-lang" style="font-weight:700;">
                <option value="yua" ${ps.voiceLang === 'yua' ? 'selected' : ''}>Yucatec Maya (yua + apertium-yua)</option>
                ${LANGUAGE_VOICE_PRESETS.map((p) => `<option value="${p.code}" ${ps.voiceLang === p.code ? 'selected' : ''}>${p.label}</option>`).join('')}
                ${!presetCodes.has(ps.voiceLang) && ps.voiceLang && ps.voiceLang !== 'yua' ? `<option value="${ps.voiceLang}" selected>${ps.voiceLang}</option>` : ''}
              </select>
            </label>
            <input id="lw-pm-custom-code" value="${(ps.voiceLang || '').replace(/"/g, '&quot;')}" placeholder="Code (yua, fr)" style="width:95px;font-size:11.5px;" />
          </div>
          <div class="row" style="gap:8px;">
            <button type="button" class="btn ghost" id="lw-pm-next-q" style="padding:4px 9px;font-size:11.5px;">${isGlossMode ? '🎲 New Sentence to Gloss' : '❓ Generate Question'}</button>
            <label style="font-size:11.5px;cursor:pointer;"><input type="checkbox" id="lw-pm-auto" ${ps.autoSpeakResponse !== false ? 'checked' : ''} /> Auto-Audio</label>
          </div>
        </div>

        <div id="lw-pm-tags" style="margin-bottom:10px;"></div>

        ${
          isGlossMode
            ? `
            <div class="grid-2" style="align-items:start;">
              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>1. Generated Example Sentence (${ps.voiceLang || 'yua'})</strong>
                  <button type="button" class="btn" id="lw-pm-speak-ex" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                </div>
                <div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:13px;font-weight:700;margin-bottom:6px;">
                  ${currentGlossExercise?.sentence || 'Kin taal ti’ nah.'}
                </div>
                <div style="font-size:11.5px;color:var(--muted);margin-bottom:6px;">
                  Translation clue: <em>${currentGlossExercise?.translation || 'I come to/at the house.'}</em>
                </div>
                <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">
                  ${lastVoiceDiag ? `Last status: ${lastVoiceDiag}` : `Parser stems: ${(pModel?.lexiconEntries || []).length} | UD tags: ${(pModel?.udMappings || []).length}.`}
                </div>
              </div>

              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>2. Enter Interlinear Gloss</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-check-gloss" style="padding:3px 9px;font-size:11px;">🔍 Check Gloss</button>
                    <button type="button" class="btn" id="lw-pm-submit-gloss" style="padding:3px 9px;font-size:11px;">✓ Submit Gloss</button>
                  </div>
                </div>
                <textarea id="lw-pm-gloss-input" class="mono" rows="4" style="width:100%;" placeholder="e.g., INCP-1SG.A COME PREP HOUSE">${ps.userGloss || ''}</textarea>
              </div>
            </div>

            <div id="lw-pm-gloss-diagnostics" style="margin-top:10px;">
              ${
                lastGlossCheck
                  ? `
                  <div class="card" style="padding:10px 12px;margin-bottom:0;border-left:4px solid ${lastGlossCheck.ok ? '#10b981' : '#f59e0b'};">
                    <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                      <strong>${lastGlossCheck.ok ? '✅ Gloss Verified by apertium-yua' : '✏️ Gloss Correction & Guidance'}</strong>
                      <span class="pill">apertium-yua</span>
                    </div>
                    <div class="mono" style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;margin-bottom:8px;">
                      <div><strong>Morphemes:</strong> ${lastGlossCheck.suggestedMorphemes || ''}</div>
                      <div><strong>Reference Gloss:</strong> ${lastGlossCheck.suggestedGloss || ''}</div>
                    </div>
                    <div class="grid-2" style="gap:10px;font-size:11.5px;">
                      <div><strong>How to Correct / Improve Gloss</strong><ul style="margin:4px 0 0 16px;padding:0;">${(lastGlossCheck.corrections || []).map((c) => `<li>${c}</li>`).join('')}</ul></div>
                      <div><strong>Matched Parser Morphemes</strong><ul style="margin:4px 0 0 16px;padding:0;">${(lastGlossCheck.matchedMorphemes || []).map((m) => `<li>${m}</li>`).join('')}</ul></div>
                    </div>
                  </div>`
                  : ''
              }
            </div>
          `
            : `
            <div class="grid-2" style="align-items:start;">
              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>1. Question Prompt (${ps.voiceLang || 'yua'})</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-type-q" style="padding:3px 8px;font-size:11px;">⌨️ Type Out</button>
                    <button type="button" class="btn" id="lw-pm-ask-voice" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                  </div>
                </div>
                <textarea id="lw-pm-question" rows="4" style="width:100%;margin-bottom:8px;">${ps.currentQuestion || ''}</textarea>
                <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">${lastVoiceDiag ? `Last status: ${lastVoiceDiag}` : `Parser stems: ${(pModel?.lexiconEntries || []).length} | CG rules: ${(pModel?.rlxConstraints || []).length}.`}</div>
              </div>

              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>2. Your Answer (${ps.voiceLang || 'yua'})</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-check-only" style="padding:3px 9px;font-size:11px;">🔍 Check &amp; Correct</button>
                    <button type="button" class="btn secondary" id="lw-pm-repeat-voice" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                    <button type="button" class="btn" id="lw-pm-submit-turn" style="padding:3px 9px;font-size:11px;">✓ Check &amp; Submit</button>
                  </div>
                </div>
                <textarea id="lw-pm-response" rows="4" style="width:100%;" placeholder="Type your answer to the question...">${ps.userResponse || ''}</textarea>
              </div>
            </div>

            <div id="lw-pm-diagnostics" style="margin-top:10px;">
              ${lastLinguisticCheck ? `
                <div class="card" style="padding:10px 12px;margin-bottom:0;border-left:4px solid ${lastLinguisticCheck.ok ? '#10b981' : '#f59e0b'};">
                  <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                    <strong>${lastLinguisticCheck.ok ? '✅ Parser Check Passed' : '✏️ Corrected Response & Parser Diagnostics'}</strong>
                    <span class="pill">apertium-yua</span>
                  </div>
                  ${lastLinguisticCheck.correctedText ? `<div class="mono" style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;margin-bottom:8px;"><strong>Suggested / Normalized Form:</strong> ${lastLinguisticCheck.correctedText}</div>` : ''}
                  <div class="grid-3" style="gap:10px;font-size:11.5px;">
                    <div><strong>1. Spelling / Spellrelax</strong><ul style="margin:4px 0 0 16px;padding:0;">${(lastLinguisticCheck.spellingCorrections || []).map((s) => `<li>${s}</li>`).join('')}</ul></div>
                    <div><strong>2. Morphology (.lexc / .twol)</strong><ul style="margin:4px 0 0 16px;padding:0;">${(lastLinguisticCheck.morphologicalAnalysis || []).map((m) => `<li>${m}</li>`).join('')}</ul></div>
                    <div><strong>3. Syntax / CG (.rlx)</strong><ul style="margin:4px 0 0 16px;padding:0;">${(lastLinguisticCheck.syntacticCorrections || []).map((x) => `<li>${x}</li>`).join('')}</ul></div>
                  </div>
                </div>
              ` : ''}
            </div>
          `
        }
      </div>

      <div class="card">
        <h3 style="margin-top:0;">Practice Log (${ps.history.filter((h) => matchesBinderFilter(h.binderTags)).length} Turns)</h3>
        <div id="lw-pm-history">
          ${ps.history.filter((h) => matchesBinderFilter(h.binderTags)).map((item, idx) => `
            <div class="card" style="padding:9px 11px;margin-bottom:8px;border-left:4px solid #10b981;">
              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <div><span class="pill">${item.lang || ps.voiceLang}</span> ${item.checkSummary ? `<span class="pill">${item.checkSummary}</span>` : ''} ${(item.binderTags || []).map((t) => `<span class="pill">${t}</span>`).join('')}</div>
                <div class="row" style="gap:5px;">
                  <button type="button" class="btn ghost lw-pm-play-q" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🔊 Q</button>
                  <button type="button" class="btn ghost lw-pm-play-a" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🔊 A</button>
                  <button type="button" class="btn danger lw-pm-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">&times;</button>
                </div>
              </div>
              <div style="font-size:12px;"><strong>${item.kind === 'gloss' ? 'Sentence' : 'Q'}:</strong> ${item.question}</div>
              <div style="font-size:12px;margin-top:3px;"><strong>${item.kind === 'gloss' ? 'Gloss' : 'A'}:</strong> ${item.response}</div>
            </div>
          `).join('') || '<p style="color:var(--muted);font-size:12px;">No practice turns recorded yet.</p>'}
        </div>
      </div>
    `;

    renderBinderTagsEditor('lw-pm-tags', ps.binderTags, (nextTags) => { ps.binderTags = nextTags; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); renderPracticeModeTab(body, page); });

    const statusEl = body.querySelector('#lw-pm-status');
    body.querySelector('#lw-pm-kind-qa').onclick = () => { ps.practiceKind = 'qa'; window.StudioStore?.commit?.(); renderPracticeModeTab(body, page); };
    body.querySelector('#lw-pm-kind-gloss').onclick = () => {
      ps.practiceKind = 'gloss';
      if (!currentGlossExercise && imp?.generateGlossExerciseFromParser) {
        currentGlossExercise = imp.generateGlossExerciseFromParser(pModel, glossCycleIdx);
      }
      window.StudioStore?.commit?.();
      renderPracticeModeTab(body, page);
    };

    body.querySelector('#lw-pm-lang').onchange = (e) => { ps.voiceLang = e.target.value; body.querySelector('#lw-pm-custom-code').value = ps.voiceLang; window.StudioStore?.commit?.(); renderPracticeModeTab(body, page); };
    body.querySelector('#lw-pm-custom-code').oninput = (e) => { ps.voiceLang = e.target.value.trim() || 'yua'; window.StudioStore?.commit?.(); };
    body.querySelector('#lw-pm-auto').onchange = (e) => { ps.autoSpeakResponse = e.target.checked; window.StudioStore?.commit?.(); };

    body.querySelector('#lw-pm-next-q').onclick = () => {
      if (isGlossMode) {
        glossCycleIdx += 1;
        lastGlossCheck = null;
        currentGlossExercise = imp?.generateGlossExerciseFromParser
          ? imp.generateGlossExerciseFromParser(pModel, glossCycleIdx)
          : { sentence: 'Kin taal ti’ nah.', translation: 'I come to/at the house.', expectedGloss: 'INCP-1SG.A COME PREP HOUSE', expectedMorphemes: 'k-in taal ti’ nah', corrections: [] };
        renderPracticeModeTab(body, page);
        return;
      }

      questionCycleIdx += 1;
      let nextQ = '';
      if (imp) {
        nextQ = imp.generateQuestionFromParser(pModel, questionCycleIdx).question;
      } else {
        const bank = DEFAULT_PROMPTS_BY_LANG[normalizeGtLangCode(ps.voiceLang)] || DEFAULT_PROMPTS_BY_LANG.en;
        nextQ = bank[questionCycleIdx % bank.length];
      }
      ps.currentQuestion = nextQ;
      window.StudioStore?.commit?.();
      animateTypedSentenceIntoBox(body.querySelector('#lw-pm-question'), nextQ);
    };

    if (isGlossMode) {
      const gArea = body.querySelector('#lw-pm-gloss-input');
      gArea.oninput = (e) => { ps.userGloss = e.target.value; window.StudioStore?.commit?.(); };

      body.querySelector('#lw-pm-speak-ex').onclick = () => {
        if (currentGlossExercise?.sentence) {
          speakRemoteGoogleTranslate(currentGlossExercise.sentence, ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; });
        }
      };

      const runGlossCheck = () => {
        ps.userGloss = gArea.value.trim();
        lastGlossCheck = imp?.checkAndCorrectGloss
          ? imp.checkAndCorrectGloss(ps.userGloss, currentGlossExercise, pModel)
          : { ok: true, suggestedGloss: '', suggestedMorphemes: '', matchedMorphemes: [], corrections: ['Checked.'] };
        renderPracticeModeTab(body, page);
      };

      body.querySelector('#lw-pm-check-gloss').onclick = runGlossCheck;
      body.querySelector('#lw-pm-submit-gloss').onclick = async () => {
        const gText = gArea.value.trim();
        if (!gText) { gArea.focus(); return; }
        ps.userGloss = gText;
        lastGlossCheck = imp?.checkAndCorrectGloss
          ? imp.checkAndCorrectGloss(gText, currentGlossExercise, pModel)
          : { ok: true, suggestedGloss: '', suggestedMorphemes: '', matchedMorphemes: [], corrections: ['Checked.'] };
        ps.history.unshift({
          id: `pm-${Date.now()}`,
          kind: 'gloss',
          lang: ps.voiceLang,
          question: currentGlossExercise?.sentence || 'Sentence',
          response: gText,
          checkSummary: lastGlossCheck.ok ? 'Gloss OK' : 'Gloss Fixed',
          binderTags: [...(ps.binderTags || ['practice', 'gloss'])],
          timestamp: new Date().toISOString()
        });
        syncPageToCatalog(page, true);
        if (ps.autoSpeakResponse !== false && currentGlossExercise?.sentence) {
          await speakRemoteGoogleTranslate(currentGlossExercise.sentence, ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; });
        }
        renderPracticeModeTab(body, page);
      };
    } else {
      const qArea = body.querySelector('#lw-pm-question');
      const rArea = body.querySelector('#lw-pm-response');
      body.querySelector('#lw-pm-type-q').onclick = () => { if (qArea.value.trim()) animateTypedSentenceIntoBox(qArea, qArea.value.trim()); };
      qArea.oninput = (e) => { ps.currentQuestion = e.target.value; window.StudioStore?.commit?.(); };
      rArea.oninput = (e) => { ps.userResponse = e.target.value; window.StudioStore?.commit?.(); };

      const runCheck = (qText, rText) => {
        if (imp) return imp.analyzeAndCorrectResponse(rText, pModel, qText);
        return { ok: true, correctedText: rText, spellingCorrections: ['Checked.'], morphologicalAnalysis: [], syntacticCorrections: [] };
      };

      body.querySelector('#lw-pm-check-only').onclick = () => {
        ps.userResponse = rArea.value.trim();
        lastLinguisticCheck = runCheck(qArea.value, ps.userResponse);
        renderPracticeModeTab(body, page);
      };

      body.querySelector('#lw-pm-ask-voice').onclick = () => { if (!qArea.value.trim()) return; ps.currentQuestion = qArea.value.trim(); speakRemoteGoogleTranslate(ps.currentQuestion, ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; }); };
      body.querySelector('#lw-pm-repeat-voice').onclick = () => { if (!rArea.value.trim()) return; ps.userResponse = rArea.value.trim(); speakRemoteGoogleTranslate(ps.userResponse, ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; }); };

      body.querySelector('#lw-pm-submit-turn').onclick = async () => {
        const qText = qArea.value.trim();
        const rText = rArea.value.trim();
        if (!rText) { rArea.focus(); return; }
        ps.currentQuestion = qText;
        ps.userResponse = rText;
        lastLinguisticCheck = runCheck(qText, rText);
        ps.history.unshift({
          id: `pm-${Date.now()}`,
          kind: 'qa',
          lang: ps.voiceLang,
          question: qText || '(Prompt)',
          response: rText,
          checkSummary: lastLinguisticCheck.ok ? 'Parser OK' : 'Corrected',
          binderTags: [...(ps.binderTags || ['practice'])],
          timestamp: new Date().toISOString()
        });
        syncPageToCatalog(page, true);
        if (ps.autoSpeakResponse !== false) {
          await speakRemoteGoogleTranslate(rText, ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; });
        }
        renderPracticeModeTab(body, page);
      };
    }

    body.querySelectorAll('.lw-pm-play-q').forEach((btn) => { btn.onclick = () => { const it = ps.history[Number(btn.dataset.i)]; if (it?.question) speakRemoteGoogleTranslate(it.question, it.lang || ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; }); }; });
    body.querySelectorAll('.lw-pm-play-a').forEach((btn) => { btn.onclick = () => { const it = ps.history[Number(btn.dataset.i)]; if (it?.response) speakRemoteGoogleTranslate(it.response, it.lang || ps.voiceLang, (msg) => { if (statusEl) statusEl.textContent = msg; }); }; });
    body.querySelectorAll('.lw-pm-del').forEach((btn) => { btn.onclick = () => { ps.history.splice(Number(btn.dataset.i), 1); syncPageToCatalog(page, true); renderPracticeModeTab(body, page); }; });
  }

  function renderCorporaAndGlossesTab(body, outerContainer, page) {
    const core = window.CorpusCatalogCore;
    const repos = core?.getRepositories?.() || [];
    const filterRepo = page._corpRepoFilter || 'all';
    const filterQuery = page._corpQueryFilter || '';
    const results = core?.searchEntries?.({ repo: filterRepo, query: filterQuery }) || [];

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #6366f1;margin-bottom:10px;">
        <h3 style="margin:0 0 6px 0;">🔗 Translation &amp; Corpus Resources (apertium-yua &amp; Archives)</h3>
        <div class="grid-2" style="gap:8px;font-size:11.5px;">
          ${TRANSLATION_CORPUS_SOURCES.map((s) => `<div style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;"><strong>${s.name}</strong><br/><span style="color:var(--muted);">${s.role}</span></div>`).join('')}
        </div>
      </div>
      <div class="card" style="border-left:4px solid #6366f1;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h3 style="margin:0;">📚 Written, Audio &amp; Gloss Corpora</h3>
          <span class="pill">${results.length} Resources</span>
        </div>
        <div class="row" style="margin-bottom:10px;">
          <select id="lw-corp-repo" style="font-weight:700;"><option value="all" ${filterRepo === 'all' ? 'selected' : ''}>All 11 Corpus Repositories</option>${repos.map((r) => `<option value="${r.id}" ${filterRepo === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
          <input id="lw-corp-q" value="${filterQuery.replace(/"/g, '&quot;')}" placeholder="Search language, gloss, morpheme, tag..." style="flex:1;" />
        </div>
        <div id="lw-corp-status" style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">Browse written texts, audio samples, and interlinear glosses.</div>
        <div id="lw-corp-list">${results.map((item, idx) => `<div class="card" style="padding:10px;margin-bottom:8px;"><div class="row" style="justify-content:space-between;margin-bottom:4px;"><div><span class="pill">${item.repositoryLabel}</span> <strong>${item.language}</strong> <span style="font-size:11px;color:var(--muted);">• ${item.medium}</span></div><div class="row" style="gap:5px;"><button type="button" class="btn ghost lw-corp-audio" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🔊 Audio</button><button type="button" class="btn secondary lw-corp-drill" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🎙️ Send to Practice</button><button type="button" class="btn lw-corp-lex" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">+ Lexicon</button></div></div><div style="font-size:12px;margin-bottom:5px;">${item.writtenText}</div>${(item.glosses || []).map((g) => `<div class="mono" style="padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;"><div><strong>Text:</strong> ${g.surface}</div><div><strong>Gloss:</strong> ${g.gloss}</div><div><strong>Translation:</strong> ${g.translation}</div></div>`).join('')}</div>`).join('')}</div>
      </div>
    `;

    const stEl = body.querySelector('#lw-corp-status');
    body.querySelector('#lw-corp-repo').onchange = (e) => { page._corpRepoFilter = e.target.value; renderCorporaAndGlossesTab(body, outerContainer, page); };
    body.querySelector('#lw-corp-q').oninput = (e) => { page._corpQueryFilter = e.target.value; renderCorporaAndGlossesTab(body, outerContainer, page); };
    body.querySelectorAll('.lw-corp-audio').forEach((btn) => { btn.onclick = () => { const it = results[Number(btn.dataset.i)]; speakRemoteGoogleTranslate(it?.glosses?.[0]?.surface || it?.writtenText || '', it?.langCode || page.practiceSession.voiceLang, (msg) => { if (stEl) stEl.textContent = msg; }); }; });
    body.querySelectorAll('.lw-corp-drill').forEach((btn) => { btn.onclick = () => { const it = results[Number(btn.dataset.i)]; const built = core?.buildLessonPromptFromEntry?.(it); if (!built) return; page.practiceSession.currentQuestion = built.spokenText; activeTab = 'practice'; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); render(outerContainer); }; });
    body.querySelectorAll('.lw-corp-lex').forEach((btn) => { btn.onclick = () => { const it = results[Number(btn.dataset.i)]; const g0 = it?.glosses?.[0]; if (!g0) return; page.lexicon.unshift({ id: `lx-${Date.now()}`, form: g0.surface, ipa: g0.morphemes || '', pos: it.repositoryLabel, gloss: `${g0.gloss} — "${g0.translation}"`, binderTags: ['corpus', it.repository] }); syncPageToCatalog(page, true); if (stEl) stEl.textContent = `✅ Added "${g0.surface}" to Lexicon & Catalog.`; }; });
  }

  function renderFeaturesAndSemioticsTab(body, outerContainer, page) {
    const catalog = window.KnowledgeCatalog?.BUILTIN_ENTITIES || [];
    const allFeatures = catalog.filter((e) => e.kind === 'Linguistic Feature');
    const allSemiotics = catalog.filter((e) => e.kind === 'Social Norm & Semiotics');
    body.innerHTML = `<div class="grid-2" style="align-items:start;"><div class="card" style="max-height:72vh;overflow:auto;"><h3 style="margin-top:0;">Add Typological Features</h3><input id="lw-feat-search" placeholder="Search typological features..." style="width:100%;margin-bottom:8px;" /><div id="lw-feat-cat-list" style="max-height:240px;overflow:auto;margin-bottom:14px;"></div><h3 style="margin-top:6px;">Add Semiotic Features</h3><input id="lw-sem-search" placeholder="Search semiotic features..." style="width:100%;margin-bottom:8px;" /><div id="lw-sem-cat-list" style="max-height:240px;overflow:auto;"></div></div><div class="card" style="max-height:72vh;overflow:auto;"><h3 style="margin-top:0;">${page.languageName} — Typological (${page.assignedFeatures.length})</h3><div id="lw-assigned-feats" style="margin-bottom:14px;"></div><h3 style="margin-top:6px;">${page.languageName} — Semiotic (${page.assignedSemiotics.length})</h3><div id="lw-assigned-sems"></div></div></div>`;

    const drawFeatCat = (q = '') => {
      const addedIds = new Set(page.assignedFeatures.map((x) => x.id));
      const rows = allFeatures.filter((f) => !q || `${f.name} ${f.area} ${f.description}`.toLowerCase().includes(q));
      const host = body.querySelector('#lw-feat-cat-list');
      host.innerHTML = rows.slice(0, 40).map((f) => `<div class="card" style="padding:8px 10px;margin-bottom:6px;"><div class="row" style="justify-content:space-between;"><div><span class="pill">${f.area || 'Typology'}</span> <strong>${f.name}</strong></div><button type="button" class="btn ${addedIds.has(f.id) ? 'secondary' : ''} lw-add-f" data-id="${f.id}" ${addedIds.has(f.id) ? 'disabled' : ''} style="padding:3px 8px;font-size:11px;">${addedIds.has(f.id) ? 'Added ✓' : '+ Feature'}</button></div></div>`).join('');
      host.querySelectorAll('.lw-add-f').forEach((btn) => { btn.onclick = () => { const item = allFeatures.find((x) => x.id === btn.dataset.id); if (!item) return; page.assignedFeatures.unshift({ id: item.id, name: item.name, area: item.area || 'Typology', value: 'Present', notes: '', binderTags: ['typology'], linkedSheetId: '' }); syncPageToCatalog(page, true); renderFeaturesAndSemioticsTab(body, outerContainer, page); }; });
    };
    const drawSemCat = (q = '') => {
      const addedIds = new Set(page.assignedSemiotics.map((x) => x.id));
      const rows = allSemiotics.filter((s) => !q || `${s.name} ${s.area} ${s.description}`.toLowerCase().includes(q));
      const host = body.querySelector('#lw-sem-cat-list');
      host.innerHTML = rows.slice(0, 40).map((s) => `<div class="card" style="padding:8px 10px;margin-bottom:6px;"><div class="row" style="justify-content:space-between;"><div><span class="pill">${s.area || 'Semiotics'}</span> <strong>${s.name}</strong></div><button type="button" class="btn ${addedIds.has(s.id) ? 'secondary' : ''} lw-add-s" data-id="${s.id}" ${addedIds.has(s.id) ? 'disabled' : ''} style="padding:3px 8px;font-size:11px;">${addedIds.has(s.id) ? 'Added ✓' : '+ Semiotic'}</button></div></div>`).join('');
      host.querySelectorAll('.lw-add-s').forEach((btn) => { btn.onclick = () => { const item = allSemiotics.find((x) => x.id === btn.dataset.id); if (!item) return; page.assignedSemiotics.unshift({ id: item.id, name: item.name, area: item.area || 'Semiotics', realization: 'Encoded', notes: '', binderTags: ['semiotics'] }); syncPageToCatalog(page, true); renderFeaturesAndSemioticsTab(body, outerContainer, page); }; });
    };
    const drawAssigned = () => {
      const fHost = body.querySelector('#lw-assigned-feats');
      const ff = page.assignedFeatures.filter((af) => matchesBinderFilter(af.binderTags));
      fHost.innerHTML = ff.length ? ff.map((af, idx) => `<div class="card" style="padding:9px 11px;margin-bottom:8px;border-left:4px solid #0ea5e9;"><div class="row" style="justify-content:space-between;margin-bottom:5px;"><div><span class="pill">${af.area}</span> <strong>${af.name}</strong></div><button type="button" class="btn danger lw-rem-f" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Remove</button></div><div class="grid-2"><input class="lw-f-val" data-i="${idx}" value="${(af.value || '').replace(/"/g, '&quot;')}" /><input class="lw-f-notes" data-i="${idx}" value="${(af.notes || '').replace(/"/g, '&quot;')}" /></div></div>`).join('') : '<p style="color:var(--muted);font-size:12px;">None.</p>';
      fHost.querySelectorAll('.lw-f-val').forEach((el) => (el.oninput = () => { page.assignedFeatures[Number(el.dataset.i)].value = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      fHost.querySelectorAll('.lw-f-notes').forEach((el) => (el.oninput = () => { page.assignedFeatures[Number(el.dataset.i)].notes = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      fHost.querySelectorAll('.lw-rem-f').forEach((b) => (b.onclick = () => { page.assignedFeatures.splice(Number(b.dataset.i), 1); syncPageToCatalog(page, true); renderFeaturesAndSemioticsTab(body, outerContainer, page); }));

      const sHost = body.querySelector('#lw-assigned-sems');
      const fs = page.assignedSemiotics.filter((as) => matchesBinderFilter(as.binderTags));
      sHost.innerHTML = fs.length ? fs.map((as, idx) => `<div class="card" style="padding:9px 11px;margin-bottom:8px;border-left:4px solid #a855f7;"><div class="row" style="justify-content:space-between;margin-bottom:5px;"><div><span class="pill">${as.area}</span> <strong>${as.name}</strong></div><button type="button" class="btn danger lw-rem-s" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Remove</button></div><div class="grid-2"><input class="lw-s-real" data-i="${idx}" value="${(as.realization || '').replace(/"/g, '&quot;')}" /><input class="lw-s-notes" data-i="${idx}" value="${(as.notes || '').replace(/"/g, '&quot;')}" /></div></div>`).join('') : '<p style="color:var(--muted);font-size:12px;">None.</p>';
      sHost.querySelectorAll('.lw-s-real').forEach((el) => (el.oninput = () => { page.assignedSemiotics[Number(el.dataset.i)].realization = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      sHost.querySelectorAll('.lw-s-notes').forEach((el) => (el.oninput = () => { page.assignedSemiotics[Number(el.dataset.i)].notes = el.value; syncPageToCatalog(page, false); window.StudioStore?.commit?.(); }));
      sHost.querySelectorAll('.lw-rem-s').forEach((b) => (b.onclick = () => { page.assignedSemiotics.splice(Number(b.dataset.i), 1); syncPageToCatalog(page, true); renderFeaturesAndSemioticsTab(body, outerContainer, page); }));
    };

    body.querySelector('#lw-feat-search').oninput = (e) => drawFeatCat(e.target.value.toLowerCase());
    body.querySelector('#lw-sem-search').oninput = (e) => drawSemCat(e.target.value.toLowerCase());
    drawFeatCat(''); drawSemCat(''); drawAssigned();
  }

  function renderLexiconTab(body, page) {
    const filtered = page.lexicon.filter((w) => matchesBinderFilter(w.binderTags));
    body.innerHTML = `<div class="card"><div class="row" style="margin-bottom:10px;"><input id="lw-lx-form" placeholder="Form *" /><input id="lw-lx-ipa" placeholder="/IPA/" style="width:120px;" /><input id="lw-lx-pos" placeholder="POS" style="width:120px;" /><input id="lw-lx-gloss" placeholder="Gloss *" style="flex:1;" /><button type="button" class="btn" id="lw-lx-add">+ Add</button></div><table><thead><tr><th>Form</th><th>IPA</th><th>POS</th><th>Gloss</th><th>Action</th></tr></thead><tbody>${filtered.map((w, idx) => `<tr><td><strong>${w.form}</strong></td><td class="mono">${w.ipa || ''}</td><td>${w.pos || ''}</td><td>${w.gloss}</td><td><button type="button" class="btn danger lw-lx-del" data-i="${idx}" style="padding:2px 7px;font-size:11px;">Delete</button></td></tr>`).join('')}</tbody></table></div>`;
    body.querySelector('#lw-lx-add').onclick = () => { const form = body.querySelector('#lw-lx-form').value.trim(); const gloss = body.querySelector('#lw-lx-gloss').value.trim(); if (!form || !gloss) return; page.lexicon.unshift({ id: `lx-${Date.now()}`, form, ipa: body.querySelector('#lw-lx-ipa').value.trim(), pos: body.querySelector('#lw-lx-pos').value.trim(), gloss, binderTags: ['lexicon'] }); syncPageToCatalog(page, true); renderLexiconTab(body, page); };
    body.querySelectorAll('.lw-lx-del').forEach((btn) => { btn.onclick = () => { page.lexicon.splice(Number(btn.dataset.i), 1); syncPageToCatalog(page, true); renderLexiconTab(body, page); }; });
  }

  function renderNotebooksTab(body, page) {
    const items = page.notebooks.filter((n) => matchesBinderFilter(n.binderTags));
    body.innerHTML = `<div class="card"><div class="row" style="margin-bottom:10px;"><input id="lw-nb-title" placeholder="Notebook Title *" style="min-width:200px;" /><button type="button" class="btn" id="lw-nb-add">+ New Notebook</button></div>${items.map((nb, idx) => `<div class="card" style="padding:10px;margin-bottom:8px;"><div class="row" style="justify-content:space-between;margin-bottom:6px;"><strong>${nb.title}</strong><button type="button" class="btn danger lw-nb-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Delete</button></div><textarea class="lw-nb-body mono" data-i="${idx}" rows="4" style="width:100%;">${nb.body || ''}</textarea></div>`).join('')}</div>`;
    body.querySelector('#lw-nb-add').onclick = () => { const t = body.querySelector('#lw-nb-title').value.trim(); if (!t) return; page.notebooks.unshift({ id: `nb-${Date.now()}`, title: t, body: '', binderTags: ['notebook'] }); syncPageToCatalog(page, true); renderNotebooksTab(body, page); };
    body.querySelectorAll('.lw-nb-body').forEach((ta) => (ta.oninput = () => { page.notebooks[Number(ta.dataset.i)].body = ta.value; window.StudioStore?.commit?.(); }));
    body.querySelectorAll('.lw-nb-del').forEach((b) => (b.onclick = () => { page.notebooks.splice(Number(b.dataset.i), 1); syncPageToCatalog(page, true); renderNotebooksTab(body, page); }));
  }

  function renderDocumentsTab(body, page) {
    const items = page.documents.filter((d) => matchesBinderFilter(d.binderTags));
    if (!activeDocId && items.length) activeDocId = items[0].id;
    const curDoc = items.find((d) => d.id === activeDocId) || items[0] || null;
    body.innerHTML = `<div class="grid-2" style="grid-template-columns:260px 1fr;align-items:start;"><div class="card"><div class="row" style="margin-bottom:8px;"><input id="lw-doc-new-title" placeholder="Document Title *" style="flex:1;" /><button type="button" class="btn" id="lw-doc-add" style="padding:5px 9px;">+ Doc</button></div>${items.map((d) => `<div class="card" style="padding:8px 10px;margin-bottom:6px;cursor:pointer;border-left:3px solid ${curDoc && d.id === curDoc.id ? '#0ea5e9' : 'transparent'};" data-docid="${d.id}"><strong>${d.title}</strong></div>`).join('')}</div><div class="card">${curDoc ? `<div class="row" style="justify-content:space-between;margin-bottom:8px;"><input id="lw-doc-title-ed" value="${(curDoc.title || '').replace(/"/g, '&quot;')}" style="flex:1;font-weight:700;" /><button type="button" class="btn danger" id="lw-doc-del-cur" style="padding:4px 9px;font-size:11px;">Delete</button></div><textarea id="lw-doc-body-ed" rows="7" style="width:100%;margin-bottom:10px;">${curDoc.content || ''}</textarea>` : '<p style="color:var(--muted);">No document selected.</p>'}<div id="lw-doc-syntax-tree-host"></div></div></div>`;
    body.querySelectorAll('[data-docid]').forEach((el) => { el.onclick = () => { activeDocId = el.dataset.docid; renderDocumentsTab(body, page); }; });
    body.querySelector('#lw-doc-add').onclick = () => { const t = body.querySelector('#lw-doc-new-title').value.trim(); if (!t) return; const doc = { id: `doc-${Date.now()}`, title: t, content: '', binderTags: ['document'] }; page.documents.unshift(doc); activeDocId = doc.id; syncPageToCatalog(page, true); renderDocumentsTab(body, page); };
    if (curDoc) {
      body.querySelector('#lw-doc-title-ed').oninput = (e) => { curDoc.title = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-doc-body-ed').oninput = (e) => { curDoc.content = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-doc-del-cur').onclick = () => { page.documents = page.documents.filter((x) => x.id !== curDoc.id); activeDocId = page.documents[0]?.id || null; syncPageToCatalog(page, true); renderDocumentsTab(body, page); };
    }
    renderVisualSyntaxTreeBuilder(body.querySelector('#lw-doc-syntax-tree-host'), page.grammarSketch.syntaxTree, (nextTree) => { page.grammarSketch.syntaxTree = nextTree; window.StudioStore?.commit?.(); }, 'Document Visual Syntax Tree');
  }

  function renderSpreadsheetsTab(body, page) {
    if (window.StudioOffice?.renderExcelEditor) { window.StudioOffice.renderExcelEditor(body, page, activeSpreadsheetId); return; }
    body.innerHTML = `<div class="card"><p style="color:var(--muted);">Spreadsheets module unavailable.</p></div>`;
  }

  function renderPapersTab(body, page) {
    const items = page.papers.filter((p) => matchesBinderFilter(p.binderTags));
    body.innerHTML = `<div class="card"><div class="row" style="margin-bottom:10px;"><input id="lw-pp-title" placeholder="Paper / Resource *" style="flex:1;" /><button type="button" class="btn" id="lw-pp-add">+ Add</button></div>${items.map((pp, idx) => `<div class="card" style="padding:10px;margin-bottom:8px;"><div class="row" style="justify-content:space-between;margin-bottom:5px;"><strong>${pp.title}</strong><button type="button" class="btn danger lw-pp-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Delete</button></div><textarea class="lw-pp-notes" data-i="${idx}" rows="2" style="width:100%;">${pp.notes || ''}</textarea></div>`).join('')}</div>`;
    body.querySelector('#lw-pp-add').onclick = () => { const t = body.querySelector('#lw-pp-title').value.trim(); if (!t) return; page.papers.unshift({ id: `pp-${Date.now()}`, title: t, notes: '', binderTags: ['paper'] }); syncPageToCatalog(page, true); renderPapersTab(body, page); };
    body.querySelectorAll('.lw-pp-notes').forEach((ta) => (ta.oninput = () => { page.papers[Number(ta.dataset.i)].notes = ta.value; window.StudioStore?.commit?.(); }));
    body.querySelectorAll('.lw-pp-del').forEach((b) => (b.onclick = () => { page.papers.splice(Number(b.dataset.i), 1); syncPageToCatalog(page, true); renderPapersTab(body, page); }));
  }

  function renderPresentationsTab(body, page) {
    const items = page.presentations.filter((pr) => matchesBinderFilter(pr.binderTags));
    if (!activePresId && items.length) activePresId = items[0].id;
    const curPres = items.find((p) => p.id === activePresId) || items[0] || null;
    body.innerHTML = `<div class="grid-2" style="grid-template-columns:260px 1fr;align-items:start;"><div class="card"><div class="row" style="margin-bottom:8px;"><input id="lw-pr-new-title" placeholder="Deck Title *" style="flex:1;" /><button type="button" class="btn" id="lw-pr-add" style="padding:5px 9px;">+ Deck</button></div>${items.map((pr) => `<div class="card" style="padding:8px 10px;margin-bottom:6px;cursor:pointer;border-left:3px solid ${curPres && pr.id === curPres.id ? '#a855f7' : 'transparent'};" data-presid="${pr.id}"><strong>${pr.title}</strong></div>`).join('')}</div><div class="card">${curPres ? `<input id="lw-pr-title-ed" value="${(curPres.title || '').replace(/"/g, '&quot;')}" style="width:100%;font-weight:700;margin-bottom:8px;" /><textarea id="lw-sl-bullets" rows="5" style="width:100%;">${curPres.slides?.[0]?.bullets || ''}</textarea>` : '<p style="color:var(--muted);">No deck selected.</p>'}</div></div>`;
    body.querySelectorAll('[data-presid]').forEach((el) => { el.onclick = () => { activePresId = el.dataset.presid; renderPresentationsTab(body, page); }; });
    body.querySelector('#lw-pr-add').onclick = () => { const t = body.querySelector('#lw-pr-new-title').value.trim(); if (!t) return; const deck = { id: `pr-${Date.now()}`, title: t, slides: [{ title: 'Slide 1', bullets: '', notes: '' }], _slideIdx: 0, binderTags: ['presentation'] }; page.presentations.unshift(deck); activePresId = deck.id; syncPageToCatalog(page, true); renderPresentationsTab(body, page); };
    if (curPres) {
      body.querySelector('#lw-pr-title-ed').oninput = (e) => { curPres.title = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-sl-bullets').oninput = (e) => { if (!curPres.slides?.[0]) curPres.slides = [{ title: 'Slide 1', bullets: '', notes: '' }]; curPres.slides[0].bullets = e.target.value; window.StudioStore?.commit?.(); };
    }
  }

  return { render, syncAllPagesToCatalog, syncPageToCatalog, renderStructuredDossierHtml };
})();