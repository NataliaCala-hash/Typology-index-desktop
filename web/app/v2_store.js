// web/app/v2_store.js
window.TypologyStore = (() => {
  let state = {
    version: 2,
    papers: [],
    projects: [],
    conlangs: [],
    courses: [],
    customFamilies: [],
    customOntologies: [],
    orthographies: [],
    customFonts: [],
    documents: [],
    presentations: []
  };

  let saveTimer = null;
  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => {
      try { fn(state); } catch (e) { console.error(e); }
    });
  }

  async function init() {
    if (window.typologyDesktop?.loadLibrary) {
      const diskState = await window.typologyDesktop.loadLibrary();
      state = { ...state, ...diskState };

      window.typologyDesktop.onPaperIngested((paper) => {
        if (!state.papers.some((p) => p.id === paper.id)) {
          state.papers.unshift(paper);
        }
        persistNow();
        notify();
      });
    } else {
      const cached = localStorage.getItem('typology_v2_fallback');
      if (cached) state = { ...state, ...JSON.parse(cached) };
    }
    notify();
    return state;
  }

  function persistNow() {
    if (window.typologyDesktop?.saveLibrary) {
      window.typologyDesktop.saveLibrary(state);
    } else {
      localStorage.setItem('typology_v2_fallback', JSON.stringify(state));
    }
  }

  function commit() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 250);
    notify();
  }

  return {
    init,
    get: () => state,
    commit,
    persistNow,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})();