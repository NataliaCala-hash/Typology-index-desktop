// web/app/corpus_catalog_core.js
// Core Corpus & Gloss Engine for Interactive Language Learning:
// Registers written, audio, and glossed entries across Pangloss, TalkBank, ORTOLANG,
// CLARIN, GloWbE, Sketch Engine, OpenSLR, Mozilla Common Voice, LDC, OLAC, and ELAR.
window.CorpusCatalogCore = (() => {
  const entries = [];
  const repositoryMeta = {
    pangloss: { name: 'Pangloss', kind: 'Audio/Video + Interlinear Gloss Archive', url: 'https://pangloss.cnrs.fr/?lang=en' },
    talkbank: { name: 'TalkBank', kind: 'Transcript & Multimedia Discourse Corpora', url: 'https://talkbank.org/' },
    ortolang: { name: 'ORTOLANG', kind: 'French & Multilingual Language Resources Repository', url: 'https://www.ortolang.fr/en/home/' },
    clarin: { name: 'CLARIN', kind: 'European Language Resources Infrastructure', url: 'https://www.clarin.eu/' },
    glowbe: { name: 'GloWbE', kind: 'Corpus of Global Web-Based English (Dialectal Web Text)', url: 'https://www.english-corpora.org/glowbe/' },
    sketchengine: { name: 'Sketch Engine', kind: 'Multi-Language Concordance & Word Sketch Platform', url: 'https://www.sketchengine.eu/' },
    openslr: { name: 'OpenSLR', kind: 'Open Speech and Language Resources', url: 'https://www.openslr.org/' },
    commonvoice: { name: 'Mozilla Common Voice', kind: 'Open Multi-Language Speech Dataset', url: 'https://commonvoice.mozilla.org/' },
    ldc: { name: 'Linguistic Data Consortium', kind: 'LDC Speech, Text & Annotated Corpora', url: 'https://www.ldc.upenn.edu/' },
    olac: { name: 'OLAC', kind: 'Open Language Archives Community Catalog', url: 'http://www.language-archives.org/' },
    elar: { name: 'ELAR', kind: 'Endangered Languages Archive (Audio/Video + Annotations)', url: 'https://www.elararchive.org/' }
  };

  function registerEntries(list) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || !item.id) continue;
      const idx = entries.findIndex((x) => x.id === item.id);
      if (idx >= 0) entries[idx] = item;
      else entries.push(item);
    }
  }

  function getAllEntries() {
    return entries.slice();
  }

  function getRepositories() {
    return Object.entries(repositoryMeta).map(([id, meta]) => ({ id, ...meta }));
  }

  function searchEntries({ repo = '', query = '', lang = '' } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const l = String(lang || '').trim().toLowerCase();
    return entries.filter((item) => {
      if (repo && repo !== 'all' && item.repository !== repo) return false;
      if (l && !`${item.language || ''} ${item.langCode || ''}`.toLowerCase().includes(l)) return false;
      if (!q) return true;
      const glossText = (item.glosses || [])
        .map((g) => `${g.surface || ''} ${g.morphemes || ''} ${g.gloss || ''} ${g.translation || ''}`)
        .join(' ');
      const blob = `${item.title || ''} ${item.language || ''} ${item.repositoryLabel || ''} ${item.writtenText || ''} ${glossText} ${(item.tags || []).join(' ')}`.toLowerCase();
      return blob.includes(q);
    });
  }

  function buildLessonPromptFromEntry(entry) {
    const firstGloss = entry.glosses?.[0];
    if (firstGloss) {
      return {
        promptText: `Analyze & translate (${entry.repositoryLabel} • ${entry.language}): "${firstGloss.surface}" — Gloss: [${firstGloss.gloss}]`,
        spokenText: firstGloss.surface || entry.writtenText || entry.title,
        expectedTranslation: firstGloss.translation || ''
      };
    }
    return {
      promptText: `Study sample (${entry.repositoryLabel} • ${entry.language}): ${entry.writtenText || entry.title}`,
      spokenText: entry.writtenText || entry.title,
      expectedTranslation: ''
    };
  }

  function playSampleAudio(entry, onStatus) {
    if (!entry) return;
    if (entry.audioUrl) {
      try {
        const audio = new Audio(entry.audioUrl);
        if (onStatus) onStatus(`🔊 Playing corpus audio (${entry.repositoryLabel})...`);
        audio.onended = () => { if (onStatus) onStatus(`✅ Finished corpus audio.`); };
        audio.onerror = () => {
          if (onStatus) onStatus(`ℹ️ External stream unavailable offline; opening archive link.`);
          if (window.typologyDesktop?.openExternal && entry.sourceUrl) {
            window.typologyDesktop.openExternal(entry.sourceUrl);
          }
        };
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return;
      } catch {}
    }

    const text = entry.glosses?.[0]?.surface || entry.writtenText || entry.title;
    if ('speechSynthesis' in window && text) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (entry.langCode) u.lang = entry.langCode;
        window.speechSynthesis.speak(u);
        if (onStatus) onStatus(`🔊 Read aloud sample (${entry.language || entry.langCode || 'target'}).`);
      } catch {}
    }
  }

  return {
    registerEntries,
    getAllEntries,
    getRepositories,
    searchEntries,
    buildLessonPromptFromEntry,
    playSampleAudio
  };
})();