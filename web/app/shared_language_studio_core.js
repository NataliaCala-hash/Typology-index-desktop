// web/app/shared_language_studio_core.js
// Shared engine for Language Workspace and Conlang Studio:
//   - Unified tab definitions
//   - Per-language scoping (no cross-language bleed during AI / parser / mOWL queries)
//   - Praat TextGrid -> text corpus & parallel corpus conversion
//   - User-extensible Word2Vec embedding layer (appendable texts, training, cosine lookup)
//   - Bidirectional L2 <-> English translation (parallel exact + lexicon + parser + Word2Vec)
//   - Single-source-of-truth phonotactics, morphology, lexicon & syntax sync into
//     ConlangParserCore, AI Agent Bridge, mOWL, and ASR adapters.

window.SharedLanguageStudioCore = (() => {
  const SHARED_TABS = [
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

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}_’'ʼ-]+/gu) || [];
  }

  function resolveLanguageKey(target, parser = null) {
    if (!target) return parser?.conlangId || 'default';
    const raw =
      target.parserCode ||
      target.glottocodeOrIso ||
      target.languageCode ||
      target.id ||
      parser?.conlangId ||
      target.name ||
      target.languageName ||
      'default';
    return String(raw).trim().toLowerCase() || 'default';
  }

  function ensureConfig(target) {
    if (!target.grammarConfig || typeof target.grammarConfig !== 'object') {
      target.grammarConfig = {
        wordOrder: 'SVO',
        syllableTemplate: '(C)(C)V(C)',
        consonants: 'p t k m n l r s h',
        vowels: 'a e i o u',
        phonotacticsRules: '',
        morphologyNotes: '',
        syntaxNotes: ''
      };
    }
    if (!Array.isArray(target.parallelCorpus)) target.parallelCorpus = [];
    if (!Array.isArray(target.textCorpusLines)) target.textCorpusLines = [];
    if (!Array.isArray(target.asrTextGrids)) target.asrTextGrids = [];
    if (!target.word2vec || typeof target.word2vec !== 'object') {
      target.word2vec = {
        langKey: resolveLanguageKey(target),
        dim: 32,
        window: 2,
        vectors: {},
        trainedTexts: 0,
        trainedPairs: 0,
        updatedAt: null
      };
    }
    return target;
  }

  function parseTextGrid(rawText) {
    const src = String(rawText || '');
    const tierMap = new Map();
    const itemBlocks = src.split(/(?=item\s*\[\d+\]:)/i);

    for (const blk of itemBlocks) {
      const nameMatch = blk.match(/name\s*=\s*"([^"]*)"/i);
      const tierName = (nameMatch?.[1] || 'tx').trim().toLowerCase();
      const re = /intervals\s*\[\d+\]:\s*xmin\s*=\s*([0-9.]+)\s*xmax\s*=\s*([0-9.]+)\s*text\s*=\s*"([\s\S]*?)"/gi;
      const intervals = [];
      let m;
      while ((m = re.exec(blk)) !== null) {
        const text = m[3].replace(/""/g, '"').trim();
        if (text) intervals.push({ xmin: Number(m[1]), xmax: Number(m[2]), text });
      }
      if (intervals.length) {
        const prev = tierMap.get(tierName) || [];
        tierMap.set(tierName, prev.concat(intervals));
      }
    }

    const txTier = tierMap.get('tx') || tierMap.get('text') || tierMap.get('transcript') || [];
    const glTier = tierMap.get('gl') || tierMap.get('gloss') || [];
    const ftTier = tierMap.get('ft') || tierMap.get('translation') || tierMap.get('en') || [];

    const findOverlap = (tier, xmin, xmax) => {
      const mid = (xmin + xmax) / 2;
      return tier
        .filter((iv) => iv.xmin <= mid && mid <= iv.xmax)
        .map((iv) => iv.text)
        .join(' ')
        .trim();
    };

    if (txTier.length) {
      return txTier.map((iv) => ({
        xmin: iv.xmin,
        xmax: iv.xmax,
        l2: iv.text,
        gloss: findOverlap(glTier, iv.xmin, iv.xmax),
        en: findOverlap(ftTier, iv.xmin, iv.xmax)
      }));
    }

    return src
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, i) => {
        const parts = line.includes('||')
          ? line.split('||').map((s) => s.trim())
          : line.split('\t').map((s) => s.trim());
        return { xmin: i * 2, xmax: (i + 1) * 2, l2: parts[0] || '', gloss: parts[1] || '', en: parts[2] || '' };
      });
  }

  /**
   * Converts Praat TextGrid intervals (or raw lines) into plain text corpus lines
   * ready for the normal Word2Vec embedding layer.
   */
  function textGridToCorpusLines(rawText, { includeGloss = false, includeTranslation = false } = {}) {
    const rows = parseTextGrid(rawText);
    const lines = [];
    for (const r of rows) {
      if (r.l2) lines.push(r.l2);
      if (includeGloss && r.gloss) lines.push(r.gloss);
      if (includeTranslation && r.en) lines.push(r.en);
    }
    return lines;
  }

  function importParallelCorpus(target, rows = [], sourceLabel = 'corpus') {
    ensureConfig(target);
    const seen = new Set(target.parallelCorpus.map((r) => `${r.l2}::${r.en}`.toLowerCase()));
    let added = 0;
    for (const r of rows) {
      const l2 = String(r.l2 || '').trim();
      const en = String(r.en || '').trim();
      const gloss = String(r.gloss || '').trim();
      if (!l2 && !en) continue;
      const key = `${l2}::${en}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      target.parallelCorpus.push({
        id: `pc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        l2,
        gloss,
        en,
        xmin: r.xmin ?? null,
        xmax: r.xmax ?? null,
        source: sourceLabel
      });
      if (l2) addWord2VecTexts(target, [l2], { autoTrain: false });
      added++;
    }
    return added;
  }

  /**
   * Regularly append text lines to this language's normal Word2Vec corpus,
   * optionally re-training vectors immediately.
   */
  function addWord2VecTexts(target, texts = [], { parser = null, autoTrain = true } = {}) {
    ensureConfig(target);
    const seen = new Set(target.textCorpusLines.map((t) => String(t).toLowerCase()));
    let added = 0;
    const list = Array.isArray(texts) ? texts : String(texts || '').split(/\r?\n/);
    for (const raw of list) {
      const line = String(raw || '').trim();
      if (!line) continue;
      const key = line.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      target.textCorpusLines.push(line);
      added++;
    }
    if (autoTrain && added > 0) {
      trainWord2Vec(target, parser);
    }
    return added;
  }

  function importTextGridAsCorpus(target, rawText, sourceLabel = 'textgrid', parser = null) {
    ensureConfig(target);
    const rows = parseTextGrid(rawText);
    const addedPairs = importParallelCorpus(target, rows, sourceLabel);
    const lines = textGridToCorpusLines(rawText, { includeGloss: true, includeTranslation: false });
    const addedLines = addWord2VecTexts(target, lines, { parser, autoTrain: true });
    target.asrTextGrids.unshift({
      id: `tg-${Date.now()}`,
      source: sourceLabel,
      intervalCount: rows.length,
      importedAt: new Date().toISOString()
    });
    return { intervals: rows.length, addedPairs, addedLines };
  }

  function trainWord2Vec(target, parser = null, opts = {}) {
    ensureConfig(target);
    const langKey = resolveLanguageKey(target, parser);
    const core = window.ConlangParserCore;
    const dim = Number(opts.dim || target.word2vec.dim || 32);
    const win = Number(opts.window || target.word2vec.window || 2);
    const vectors = {};

    const ensureVec = (tok) => {
      if (!vectors[tok]) {
        vectors[tok] = core?.hashTokenToVector
          ? core.hashTokenToVector(tok, dim).slice()
          : new Array(dim).fill(0);
      }
      return vectors[tok];
    };

    const allTexts = [
      ...(target.textCorpusLines || []),
      ...(target.parallelCorpus || []).flatMap((p) => [p.l2, p.en]),
      ...(target.lexicon || []).flatMap((w) => [w.form || w.lemma || '', w.gloss || ''])
    ].filter(Boolean);

    for (const txt of allTexts) {
      const toks = tokenize(txt);
      for (let i = 0; i < toks.length; i++) {
        const c = toks[i];
        const cVec = ensureVec(c);
        for (let o = -win; o <= win; o++) {
          if (o === 0) continue;
          const ctx = toks[i + o];
          if (!ctx) continue;
          const ctxVec = ensureVec(ctx);
          const w = 1 / Math.abs(o);
          for (let d = 0; d < dim; d++) {
            cVec[d] += ctxVec[d] * w * 0.2;
            ctxVec[d] += cVec[d] * w * 0.1;
          }
        }
      }
    }

    if (core?.normalizeVector) {
      for (const k of Object.keys(vectors)) vectors[k] = core.normalizeVector(vectors[k]);
    }

    const updatedAt = new Date().toISOString();
    target.word2vec = {
      langKey,
      dim,
      window: win,
      vectors,
      trainedTexts: allTexts.length,
      trainedPairs: target.parallelCorpus.length,
      updatedAt
    };

    if (parser) {
      parser.embeddings = {
        dim,
        window: win,
        vectors,
        trainedTexts: allTexts.length,
        lastTrainedAt: updatedAt
      };
      parser.corpusTexts = [
        ...(target.textCorpusLines || []).map((line, i) => ({
          id: `w2v-${langKey}-${i}`,
          title: `text-corpus-${langKey}`,
          text: line
        })),
        ...(target.parallelCorpus || []).map((p, i) => ({
          id: p.id || `pc-${langKey}-${i}`,
          title: p.source || 'parallel',
          text: p.l2,
          translation: p.en
        }))
      ];
    }

    return { langKey, vocabSize: Object.keys(vectors).length, texts: allTexts.length, pairs: target.parallelCorpus.length };
  }

  function translateBidirectional(target, parser, text, direction = 'l2-to-en') {
    ensureConfig(target);
    const langKey = resolveLanguageKey(target, parser);
    const clean = String(text || '').trim();
    if (!clean) return { langKey, direction, input: '', output: '', gloss: '', method: 'empty' };

    const low = clean.toLowerCase();
    const pairs = target.parallelCorpus || [];

    const exact =
      direction === 'en-to-l2'
        ? pairs.find((p) => p.en && p.en.toLowerCase() === low)
        : pairs.find((p) => p.l2 && p.l2.toLowerCase() === low);
    if (exact) {
      return {
        langKey,
        direction,
        input: clean,
        output: direction === 'en-to-l2' ? exact.l2 : exact.en,
        gloss: exact.gloss || '',
        method: 'parallel-exact'
      };
    }

    const l2ToEn = new Map();
    const enToL2 = new Map();
    for (const lx of target.lexicon || []) {
      const form = String(lx.form || lx.lemma || '').trim().toLowerCase();
      const gloss = String(lx.gloss || '').trim().toLowerCase();
      if (form && gloss) {
        if (!l2ToEn.has(form)) l2ToEn.set(form, gloss);
        if (!enToL2.has(gloss)) enToL2.set(gloss, form);
      }
    }
    for (const p of pairs) {
      const l2Toks = tokenize(p.l2);
      const enToks = tokenize(p.en);
      if (l2Toks.length === 1 && enToks.length === 1) {
        l2ToEn.set(l2Toks[0], enToks[0]);
        enToL2.set(enToks[0], l2Toks[0]);
      }
    }

    const core = window.ConlangParserCore;
    const vecs = target.word2vec?.vectors || {};
    const nearestByVec = (queryTok, allowedSet) => {
      const qv = vecs[queryTok];
      if (!qv || !core?.cosineSimilarity) return null;
      let best = null;
      let bestScore = 0.35;
      for (const [cand, cv] of Object.entries(vecs)) {
        if (cand === queryTok) continue;
        if (allowedSet && !allowedSet.has(cand)) continue;
        const sim = core.cosineSimilarity(qv, cv);
        if (sim > bestScore) {
          bestScore = sim;
          best = cand;
        }
      }
      return best;
    };

    const srcTokens = tokenize(clean);
    const outTokens = [];
    const glossTokens = [];
    const enVocab = new Set(pairs.flatMap((p) => tokenize(p.en)));
    const l2Vocab = new Set(pairs.flatMap((p) => tokenize(p.l2)));

    if (direction === 'l2-to-en') {
      const parsed = parser && core?.parseMultilevel ? core.parseMultilevel(parser, clean) : null;
      for (const tok of srcTokens) {
        const pTok = parsed?.tokens?.find((t) => String(t.surface || '').toLowerCase() === tok);
        const mapped =
          l2ToEn.get(tok) ||
          (pTok?.translation && pTok.translation.toLowerCase() !== tok ? pTok.translation : null) ||
          nearestByVec(tok, enVocab) ||
          `[${tok}]`;
        outTokens.push(mapped);
        glossTokens.push(pTok?.glossParts?.join('.') || mapped.toUpperCase());
      }
    } else {
      for (const tok of srcTokens) {
        const mapped = enToL2.get(tok) || nearestByVec(tok, l2Vocab) || `[${tok}]`;
        outTokens.push(mapped);
        glossTokens.push(tok.toUpperCase());
      }
    }

    return {
      langKey,
      direction,
      input: clean,
      output: outTokens.join(' '),
      gloss: glossTokens.join(' '),
      method: 'lexicon+parser+word2vec'
    };
  }

  function syncAllSubsystems(target, parser = null, scopeKey = '') {
    ensureConfig(target);
    const langKey = resolveLanguageKey(target, parser);
    const cfg = target.grammarConfig;

    if (parser) {
      parser.languageCode = langKey;
      parser.syntaxConfig = {
        ...(parser.syntaxConfig || {}),
        wordOrder: cfg.wordOrder || null,
        syllableTemplate: cfg.syllableTemplate || null
      };
      if (scopeKey) {
        parser.mowlInfluence = {
          ...(parser.mowlInfluence || {}),
          scopeKey
        };
      }
    }

    if (window.MowlCorpusStore && scopeKey) {
      const corpus = window.MowlCorpusStore.getCorpus(scopeKey, { label: target.name || target.languageName || scopeKey });
      corpus.meta = {
        ...(corpus.meta || {}),
        langKey,
        wordOrder: cfg.wordOrder,
        syllableTemplate: cfg.syllableTemplate,
        parserCode: target.parserCode || target.glottocodeOrIso || ''
      };
    }
    window.StudioStore?.commit?.();
  }

  function renderConfigEditor(host, target, parser, scopeKey, onChanged) {
    if (!host || !target) return;
    ensureConfig(target);
    const langKey = resolveLanguageKey(target, parser);
    const cfg = target.grammarConfig;
    const esc = (s) => String(s ?? '').replace(/&/g, '&').replace(/"/g, '"').replace(/</g, '<');

    host.innerHTML = `
      <div class="card" style="border-left:4px solid #7c3aed;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <h3 style="margin:0;">🎛️ Unified Phonotactics, Morphology, Lexicon & Syntax Config</h3>
          <span class="pill">Scoped: ${esc(langKey)}</span>
        </div>
        <div class="grid-3" style="gap:8px;margin-bottom:8px;">
          <label style="font-size:12px;">Word Order <input id="cfg-wo" value="${esc(cfg.wordOrder)}" placeholder="SVO / SOV / VSO" style="width:100%;" /></label>
          <label style="font-size:12px;">Syllable Template <input id="cfg-syl" class="mono" value="${esc(cfg.syllableTemplate)}" style="width:100%;" /></label>
          <label style="font-size:12px;">Consonants <input id="cfg-cons" class="mono" value="${esc(cfg.consonants)}" style="width:100%;" /></label>
        </div>
        <div class="grid-2" style="gap:8px;margin-bottom:8px;">
          <label style="font-size:12px;">Vowels <input id="cfg-vows" class="mono" value="${esc(cfg.vowels)}" style="width:100%;" /></label>
          <label style="font-size:12px;">Phonotactics / TWOL / Prosody Rules <input id="cfg-prules" class="mono" value="${esc(cfg.phonotacticsRules)}" style="width:100%;" /></label>
        </div>
        <div class="grid-2" style="gap:8px;">
          <label style="font-size:12px;">Morphology & Allomorph Notes <textarea id="cfg-morph" rows="2" style="width:100%;">${esc(cfg.morphologyNotes)}</textarea></label>
          <label style="font-size:12px;">Syntax & RRG/HPSG Notes <textarea id="cfg-syn" rows="2" style="width:100%;">${esc(cfg.syntaxNotes)}</textarea></label>
        </div>
      </div>
    `;

    const bind = (sel, key) => {
      host.querySelector(sel).oninput = (e) => {
        cfg[key] = e.target.value;
        syncAllSubsystems(target, parser, scopeKey);
        onChanged?.();
      };
    };
    bind('#cfg-wo', 'wordOrder');
    bind('#cfg-syl', 'syllableTemplate');
    bind('#cfg-cons', 'consonants');
    bind('#cfg-vows', 'vowels');
    bind('#cfg-prules', 'phonotacticsRules');
    bind('#cfg-morph', 'morphologyNotes');
    bind('#cfg-syn', 'syntaxNotes');
  }

  function renderCorporaAndTranslator(host, target, parser, scopeKey, onChanged) {
    if (!host || !target) return;
    ensureConfig(target);
    const langKey = resolveLanguageKey(target, parser);
    const esc = (s) => String(s ?? '').replace(/&/g, '&').replace(/</g, '<').replace(/"/g, '"');
    const w2v = target.word2vec;
    let lastTr = null;
    let statusMsg = '';

    const draw = () => {
      host.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">📚 Parallel Text & ASR TextGrid → Word2Vec + Bidirectional Translator</h3>
              <div style="font-size:11.5px;color:var(--muted);">
                Lang: <span class="pill">${esc(langKey)}</span> •
                ${target.textCorpusLines.length} text lines •
                ${target.parallelCorpus.length} parallel pairs •
                Word2Vec vocab: <strong>${Object.keys(w2v.vectors || {}).length}</strong>
              </div>
            </div>
            <div class="row" style="gap:6px;">
              <label class="btn ghost" style="padding:4px 9px;font-size:11px;cursor:pointer;">
                📂 Import .TextGrid / .tsv
                <input type="file" id="w2v-file" accept=".TextGrid,.tsv,.txt" style="display:none;" />
              </label>
              <button type="button" class="btn secondary" id="w2v-train" style="padding:4px 9px;font-size:11px;">⚡ Train Word2Vec</button>
            </div>
          </div>

          <textarea id="w2v-raw" class="mono" rows="4" style="width:100%;margin-bottom:6px;" placeholder="Paste Praat TextGrid, plain text lines for Word2Vec, or L2 || gloss || English"></textarea>
          <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:6px;">
            <span style="font-size:11.5px;color:#0284c7;">${esc(statusMsg)}</span>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="w2v-append-text" style="padding:4px 10px;font-size:11.5px;">+ Add to Word2Vec Text Layer</button>
              <button type="button" class="btn" id="w2v-import-btn" style="padding:4px 10px;font-size:11.5px;">+ Import TextGrid / Parallel</button>
            </div>
          </div>

          <div class="row" style="gap:6px;margin-bottom:6px;">
            <select id="tr-dir" style="font-weight:700;">
              <option value="l2-to-en">${esc(langKey)} → English</option>
              <option value="en-to-l2">English → ${esc(langKey)}</option>
            </select>
            <input id="tr-input" placeholder="Enter sentence to translate..." style="flex:1;" />
            <button type="button" class="btn" id="tr-run">⇄ Translate</button>
          </div>
          ${
            lastTr
              ? `<div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:12px;">
                  <div><strong>Output:</strong> ${esc(lastTr.output)}</div>
                  ${lastTr.gloss ? `<div><strong>Gloss:</strong> ${esc(lastTr.gloss)}</div>` : ''}
                  <div style="font-size:10.5px;color:var(--muted);">Lang: ${esc(lastTr.langKey)} • Method: ${esc(lastTr.method)}</div>
                </div>`
              : ''
          }
        </div>
      `;

      host.querySelector('#w2v-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const txt = await f.text();
        const stats = importTextGridAsCorpus(target, txt, f.name, parser);
        statusMsg = `Imported ${stats.intervals} interval(s), ${stats.addedPairs} pair(s), ${stats.addedLines} Word2Vec line(s) from ${f.name} [${langKey}].`;
        syncAllSubsystems(target, parser, scopeKey);
        onChanged?.();
        draw();
      };

      host.querySelector('#w2v-append-text').onclick = () => {
        const raw = host.querySelector('#w2v-raw').value;
        const added = addWord2VecTexts(target, raw.split(/\r?\n/), { parser, autoTrain: true });
        statusMsg = `Appended ${added} line(s) to ${langKey} Word2Vec text layer and retrained.`;
        syncAllSubsystems(target, parser, scopeKey);
        onChanged?.();
        draw();
      };

      host.querySelector('#w2v-import-btn').onclick = () => {
        const raw = host.querySelector('#w2v-raw').value;
        const stats = importTextGridAsCorpus(target, raw, 'manual-paste', parser);
        statusMsg = `Imported ${stats.intervals} row(s), ${stats.addedPairs} pair(s), ${stats.addedLines} Word2Vec line(s) [${langKey}].`;
        syncAllSubsystems(target, parser, scopeKey);
        onChanged?.();
        draw();
      };

      host.querySelector('#w2v-train').onclick = () => {
        const stats = trainWord2Vec(target, parser);
        statusMsg = `Trained Word2Vec for ${langKey} (${stats.vocabSize} terms over ${stats.texts} texts, ${stats.pairs} pairs).`;
        syncAllSubsystems(target, parser, scopeKey);
        onChanged?.();
        draw();
      };

      host.querySelector('#tr-run').onclick = () => {
        const dir = host.querySelector('#tr-dir').value;
        const inp = host.querySelector('#tr-input').value;
        lastTr = translateBidirectional(target, parser, inp, dir);
        draw();
      };
    };

    draw();
  }

  return {
    SHARED_TABS,
    resolveLanguageKey,
    ensureConfig,
    parseTextGrid,
    textGridToCorpusLines,
    importParallelCorpus,
    addWord2VecTexts,
    importTextGridAsCorpus,
    trainWord2Vec,
    translateBidirectional,
    syncAllSubsystems,
    renderConfigEditor,
    renderCorporaAndTranslator
  };
})();