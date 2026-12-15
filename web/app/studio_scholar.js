// web/app/studio_scholar.js
// Interdisciplinary Library & Paper Finder with 7-Domain & Dual-Border Auto-Classification
window.StudioScholar = (() => {
  const DOMAINS = [
    'Philosophy',
    'Neuroscience/Psychology',
    'Linguistics',
    'Sociology/History/Anthropology',
    'Political Science & Economics',
    'Mathematics & Physics',
    'Computation & Data Science'
  ];

  const DOMAIN_KEYWORDS = {
    'Philosophy': [
      'philosophy', 'ontology', 'ontological', 'epistemology', 'epistemic', 'metaphysics', 'metaphysical',
      'semantics', 'pragmatics', 'logic', 'modal', 'truth', 'reference', 'phenomenology', 'ethics',
      'intentionality', 'consciousness', 'mereology', 'formal ontology', 'bfo', 'dolce', 'speech act',
      'frege', 'russell', 'wittgenstein', 'quine', 'kripke', 'montague', 'davidson', 'searle'
    ],
    'Neuroscience/Psychology': [
      'neuroscience', 'psychology', 'psycholinguistics', 'neurolinguistics', 'eeg', 'erp', 'n400', 'p600',
      'lan', 'san', 'fmri', 'meg', 'cortex', 'cortical', 'brain', 'neural', 'cognitive', 'cognition',
      'memory', 'attention', 'perception', 'processing', 'reaction time', 'eye-tracking', 'acquisition',
      'aphasia', 'oscillation', 'delta', 'beta', 'theta', 'gamma', 'itpc', 'surprisal', 'cloze', 'behavioral'
    ],
    'Linguistics': [
      'linguistics', 'linguistic', 'typology', 'typological', 'phonetics', 'phonology', 'morphology',
      'morphosyntax', 'syntax', 'syntactic', 'grammatical', 'grammar', 'lexicon', 'valency', 'ergative',
      'absolutive', 'obviative', 'proximate', 'switch-reference', 'serial verb', 'polysynthetic', 'creole',
      'pidgin', 'wals', 'apics', 'glottolog', 'consonant', 'vowel', 'tone', 'prosody', 'syllable',
      'construction grammar', 'minimalist', 'hpsg', 'rrg', 'lfg'
    ],
    'Sociology/History/Anthropology': [
      'sociology', 'sociological', 'history', 'historical', 'anthropology', 'anthropological', 'ethnography',
      'ethnographic', 'culture', 'cultural', 'society', 'social', 'community', 'kinship', 'ritual',
      'colonial', 'postcolonial', 'diaspora', 'migration', 'archaeology', 'diachronic', 'sociolinguistics',
      'ideology', 'identity', 'institution', 'indigenous', 'oral tradition', 'folklore', 'demography'
    ],
    'Political Science & Economics': [
      'economics', 'economic', 'econometrics', 'econometric', 'macroeconomics', 'microeconomics', 'gdp',
      'inflation', 'monetary', 'fiscal', 'trade', 'tariff', 'market', 'game theory', 'mechanism design',
      'political', 'politics', 'geopolitics', 'governance', 'democracy', 'authoritarian', 'election',
      'voting', 'policy', 'public policy', 'constitution', 'statecraft', 'sovereignty', 'diplomacy',
      'welfare', 'inequality', 'labor market', 'central bank', 'causal inference', 'difference-in-differences'
    ],
    'Mathematics & Physics': [
      'mathematics', 'mathematical', 'theorem', 'proof', 'algebra', 'topology', 'topological', 'geometry',
      'calculus', 'differential equation', 'stochastic', 'probability', 'bayesian', 'statistical mechanics',
      'physics', 'quantum', 'relativity', 'thermodynamics', 'entropy', 'electromagnetism', 'optics',
      'mechanics', 'manifold', 'category theory', 'group theory', 'linear algebra', 'eigenvalue',
      'fourier', 'wavelet', 'dynamical system', 'chaos', 'econometrics', 'estimator', 'asymptotic'
    ],
    'Computation & Data Science': [
      'computation', 'computational', 'computer science', 'data science', 'machine learning', 'deep learning',
      'neural network', 'transformer', 'llm', 'large language model', 'nlp', 'natural language processing',
      'algorithm', 'complexity', 'graph theory', 'database', 'sparql', 'rdf', 'owl', 'knowledge graph',
      'python', 'r package', 'regression', 'classification', 'clustering', 'benchmark', 'training',
      'optimization', 'gradient', 'embedding', 'vector', 'simulation', 'agent-based', 'econometrics'
    ]
  };

  // Explicit interdisciplinary bridge rules that guarantee dual-tag assignment
  const BRIDGE_RULES = [
    { re: /\beconometric(s|al)?\b/i, pair: ['Political Science & Economics', 'Mathematics & Physics'] },
    { re: /\b(nlp|natural language processing|computational linguistics|large language model|llm)\b/i, pair: ['Linguistics', 'Computation & Data Science'] },
    { re: /\b(neurolinguistic|psycholinguistic|eeg.*grammar|erp.*syntax)\b/i, pair: ['Linguistics', 'Neuroscience/Psychology'] },
    { re: /\b(political philosophy|philosophy of economics|social choice)\b/i, pair: ['Philosophy', 'Political Science & Economics'] },
    { re: /\b(computational social science|digital humanities)\b/i, pair: ['Sociology/History/Anthropology', 'Computation & Data Science'] },
    { re: /\b(mathematical physics|quantum computing)\b/i, pair: ['Mathematics & Physics', 'Computation & Data Science'] }
  ];

  function classifyPaperDomains(paper) {
    const text = [
      paper.title || '',
      paper.snippet || '',
      paper.publication || '',
      paper.field || '',
      paper.theory || '',
      paper.methodology || '',
      (paper.features || []).join(' ')
    ]
      .join(' ')
      .toLowerCase();

    for (const rule of BRIDGE_RULES) {
      if (rule.re.test(text)) return [...rule.pair];
    }

    const scores = DOMAINS.map((domain) => {
      let score = 0;
      for (const kw of DOMAIN_KEYWORDS[domain]) {
        if (text.includes(kw)) score += kw.includes(' ') ? 2 : 1;
      }
      return { domain, score };
    }).sort((a, b) => b.score - a.score);

    const top = scores[0];
    const second = scores[1];
    if (!top || top.score === 0) return ['Linguistics'];
    if (second && second.score >= 2 && second.score >= top.score * 0.45) {
      return [top.domain, second.domain];
    }
    return [top.domain];
  }

  function ensurePaperDomains(paper, forceRecompute = false) {
    if (forceRecompute || !Array.isArray(paper.domains) || !paper.domains.length) {
      paper.domains = classifyPaperDomains(paper);
    }
    return paper.domains;
  }

  function renderLibrary(container) {
    const store = StudioStore.get();
    let changed = false;
    for (const p of store.papers || []) {
      if (!Array.isArray(p.domains) || !p.domains.length) {
        ensurePaperDomains(p, true);
        changed = true;
      }
    }
    if (changed) StudioStore.commit();

    container.innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:10px;">
          <div class="row" style="flex:1;">
            <label style="min-width:250px;">Academic Domain
              <select id="lib-domain" style="width:100%;margin-top:3px;">
                <option value="All">All 7 Domains (${(store.papers || []).length})</option>
                ${DOMAINS.map((d) => `<option value="${d}">${d}</option>`).join('')}
                <option value="INTERDISCIPLINARY">Interdisciplinary (2 Bordering Tags)</option>
              </select>
            </label>
            <label style="min-width:200px;">Theory / Approach
              <input id="lib-theory" placeholder="e.g., Econometrics, BFO, EEG..." style="width:100%;margin-top:3px;" />
            </label>
            <label style="min-width:200px;">Methodology
              <input id="lib-meth" placeholder="e.g., Regression, ERP, Corpus..." style="width:100%;margin-top:3px;" />
            </label>
          </div>
          <button type="button" class="btn secondary" id="lib-reclassify-all">🏷️ Auto-Classify All PDFs</button>
        </div>
        <div class="row">
          <input id="lib-search" placeholder="Search title, authors, abstract, domain tags, or quote notes..." style="flex:1;" />
        </div>
      </div>
      <div id="lib-list"></div>
    `;

    container.querySelector('#lib-reclassify-all').onclick = () => {
      for (const p of store.papers || []) ensurePaperDomains(p, true);
      StudioStore.saveNow();
      drawList();
    };

    function drawList() {
      const fDomain = container.querySelector('#lib-domain').value;
      const fTheory = container.querySelector('#lib-theory').value.toLowerCase();
      const fMeth = container.querySelector('#lib-meth').value.toLowerCase();
      const fQuery = container.querySelector('#lib-search').value.toLowerCase();
      const projects = store.projects || [];

      const filtered = (store.papers || []).filter((p) => {
        const doms = ensurePaperDomains(p);
        if (fDomain === 'INTERDISCIPLINARY') {
          if (doms.length < 2) return false;
        } else if (fDomain !== 'All' && !doms.includes(fDomain)) {
          return false;
        }
        if (fTheory && !(p.theory || '').toLowerCase().includes(fTheory)) return false;
        if (fMeth && !(p.methodology || '').toLowerCase().includes(fMeth)) return false;
        if (fQuery) {
          const hay = `${p.title} ${p.authors} ${p.snippet} ${doms.join(' ')} ${(p.features || []).join(' ')}`.toLowerCase();
          if (!hay.includes(fQuery)) return false;
        }
        return true;
      });

      const host = container.querySelector('#lib-list');
      if (!filtered.length) {
        host.innerHTML = `<div class="card">No saved papers match these filters.</div>`;
        return;
      }

      host.innerHTML = filtered
        .map((p) => {
          const doms = ensurePaperDomains(p);
          const linkedProjects = projects.filter(
            (pr) => Array.isArray(pr.bibliography) && pr.bibliography.some((e) => e.paperId === p.id)
          );
          return `
          <div class="card">
            <div class="row" style="justify-content:space-between;align-items:flex-start;">
              <strong style="font-size:15px;flex:1;">${p.title}</strong>
              <div class="row" style="gap:4px;">
                ${doms.map((d) => `<span class="pill" style="border-color:#0284c7;">🏷️ ${d}</span>`).join('')}
              </div>
            </div>
            <div style="font-size:12.5px;color:var(--muted);margin:4px 0;">${p.authors || 'Unknown Authors'} • ${p.publication || ''}</div>
            <p style="font-size:13px;margin:6px 0;">${p.snippet || ''}</p>
            <div style="margin:6px 0;">
              ${p.theory ? `<span class="pill">Theory: ${p.theory}</span>` : ''}
              ${p.methodology ? `<span class="pill">Method: ${p.methodology}</span>` : ''}
              <span class="pill">${(p.highlights || []).length} Quote Notes</span>
              ${linkedProjects.map((pr) => `<span class="pill" style="border-color:#38bdf8;">📁 ${pr.title}</span>`).join('')}
            </div>
            <div class="row" style="margin-top:8px;justify-content:space-between;">
              <div class="row">
                <button type="button" class="btn open-pdf-btn" data-pid="${p.id}">Open Scanned PDF & Quote/Note Drawer</button>
                <button type="button" class="btn danger del-paper-btn" data-pid="${p.id}">Remove</button>
              </div>
              <div class="row">
                ${
                  projects.length
                    ? `<select class="lib-proj-sel" data-pid="${p.id}" style="font-size:12px;padding:5px 7px;">
                        ${projects.map((pr) => `<option value="${pr.id}">${pr.title}</option>`).join('')}
                      </select>
                      <button type="button" class="btn secondary send-to-proj-btn" data-pid="${p.id}">Send to Project Bibliography</button>`
                    : ''
                }
              </div>
            </div>
          </div>`;
        })
        .join('');

      host.querySelectorAll('.open-pdf-btn').forEach((b) => (b.onclick = () => StudioPdfReader.openPaperModal(b.dataset.pid)));
      host.querySelectorAll('.send-to-proj-btn').forEach((b) => {
        b.onclick = () => {
          const pid = b.dataset.pid;
          const projId = host.querySelector(`.lib-proj-sel[data-pid="${pid}"]`)?.value;
          const targetProj = store.projects.find((pr) => pr.id === projId);
          if (!targetProj || !window.StudioProject?.addPaperToProject) return;
          const added = window.StudioProject.addPaperToProject(targetProj, pid);
          StudioStore.saveNow();
          b.textContent = added ? `Sent to ${targetProj.title} ✓` : `Already in ${targetProj.title} ✓`;
          setTimeout(() => drawList(), 900);
        };
      });
      host.querySelectorAll('.del-paper-btn').forEach((b) => {
        b.onclick = async () => {
          const pid = b.dataset.pid;
          store.papers = store.papers.filter((x) => x.id !== pid);
          for (const pr of store.projects || []) {
            if (Array.isArray(pr.bibliography)) pr.bibliography = pr.bibliography.filter((e) => e.paperId !== pid);
          }
          if (window.typologyDesktop?.deletePaper) await window.typologyDesktop.deletePaper(pid);
          else await StudioStore.saveNow();
          const badge = document.getElementById('badge-library');
          if (badge) badge.textContent = store.papers.length;
          drawList();
        };
      });
    }

    ['#lib-domain', '#lib-theory', '#lib-meth', '#lib-search'].forEach((sel) => {
      container.querySelector(sel).addEventListener('input', drawList);
    });
    drawList();
  }

  function renderFindPapers(container, options = {}) {
    const store = StudioStore.get();
    const targetProject = options.targetProjectId
      ? store.projects.find((p) => p.id === options.targetProjectId)
      : null;

    container.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0;">
          Structured Google Scholar Search & 7-Domain Auto-Categorized PDF Import
          ${targetProject ? `<span class="pill" style="margin-left:8px;">Target Project: ${targetProject.title}</span>` : ''}
        </h3>
        <div class="grid-3">
          <label>Keywords / Topic <input id="gs-q" placeholder="e.g., econometrics, formal ontology, N400..." /></label>
          <label>Author(s) <input id="gs-author" placeholder="e.g., Angrist, Bohnemeyer, Kutas" /></label>
          <label>Journal / Publication <input id="gs-pub" placeholder="e.g., Econometrica, Language, Nature" /></label>
          <label>From Year <input id="gs-y1" type="number" placeholder="1990" /></label>
          <label>To Year <input id="gs-y2" type="number" placeholder="2026" /></label>
          <label>Domain Override (or Auto-Detect)
            <select id="gs-domain-mode">
              <option value="AUTO" selected>Auto-Classify (1 or 2 Bordering Domains)</option>
              ${DOMAINS.map((d) => `<option value="${d}">${d}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="row" style="margin-top:12px;">
          <button type="button" class="btn" id="gs-open-btn">Search Google Scholar in Browser</button>
          <button type="button" class="btn secondary" id="gs-manual-add">
            ${targetProject ? `+ Add Paper / PDF Directly to "${targetProject.title}"` : '+ Add Paper Manually / Attach Local PDF'}
          </button>
        </div>
      </div>

      <div id="gs-manual-panel" style="display:${targetProject ? 'block' : 'none'};" class="card">
        <h4>Save Paper & Scanned PDF to Library (7-Domain Auto-Categorized)</h4>
        <div class="grid-2">
          <input id="mp-title" placeholder="Paper Title *" />
          <input id="mp-authors" placeholder="Authors" />
          <input id="mp-theory" placeholder="Theoretical Framework / Paradigm" />
          <input id="mp-meth" placeholder="Methodology (e.g., Econometric, Experimental, Formal)" />
        </div>
        <textarea id="mp-snip" rows="3" placeholder="Abstract or summary (used to auto-detect single or dual bordering domains)..." style="width:100%;margin-top:8px;"></textarea>
        ${targetProject ? `<textarea id="mp-proj-ann" rows="2" placeholder="Initial annotation for ${targetProject.title}..." style="width:100%;margin-top:8px;"></textarea>` : ''}
        <div class="row" style="margin-top:8px;">
          <label>Attach Local PDF: <input type="file" id="mp-file" accept="application/pdf" /></label>
          <button type="button" class="btn" id="mp-save">${targetProject ? `Save & Add to ${targetProject.title}` : 'Save to Library'}</button>
        </div>
      </div>
    `;

    container.querySelector('#gs-open-btn').onclick = () => {
      const parts = [container.querySelector('#gs-q').value.trim()];
      const auth = container.querySelector('#gs-author').value.trim();
      const pub = container.querySelector('#gs-pub').value.trim();
      const y1 = container.querySelector('#gs-y1').value.trim();
      const y2 = container.querySelector('#gs-y2').value.trim();
      if (auth) parts.push(`author:"${auth}"`);
      if (pub) parts.push(`source:"${pub}"`);
      const url = new URL('https://scholar.google.com/scholar');
      url.searchParams.set('q', parts.filter(Boolean).join(' '));
      if (y1) url.searchParams.set('as_ylo', y1);
      if (y2) url.searchParams.set('as_yhi', y2);
      window.open(url.toString(), '_blank');
    };

    container.querySelector('#gs-manual-add').onclick = () => {
      const p = container.querySelector('#gs-manual-panel');
      p.style.display = p.style.display === 'none' ? 'block' : 'none';
    };

    container.querySelector('#mp-save').onclick = async () => {
      const title = container.querySelector('#mp-title').value.trim();
      if (!title) return;
      const domChoice = container.querySelector('#gs-domain-mode').value;
      const rec = {
        id: `${Date.now()}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`,
        title,
        authors: container.querySelector('#mp-authors').value.trim(),
        theory: container.querySelector('#mp-theory').value.trim(),
        methodology: container.querySelector('#mp-meth').value.trim(),
        snippet: container.querySelector('#mp-snip').value.trim(),
        savedAt: new Date().toISOString(),
        pdfPath: null,
        highlights: []
      };

      rec.domains = domChoice === 'AUTO' ? classifyPaperDomains(rec) : [domChoice];
      rec.field = rec.domains[0];

      const fileInput = container.querySelector('#mp-file');
      if (fileInput.files && fileInput.files[0] && window.typologyDesktop?.saveAttachment) {
        const file = fileInput.files[0];
        const buf = await file.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
        const saved = await window.typologyDesktop.saveAttachment({
          folder: 'scholar_papers',
          filename: `${rec.id}.pdf`,
          base64: b64
        });
        if (saved.ok) rec.pdfPath = saved.path;
      }

      store.papers.unshift(rec);
      if (targetProject && window.StudioProject?.addPaperToProject) {
        window.StudioProject.addPaperToProject(targetProject, rec.id, container.querySelector('#mp-proj-ann')?.value.trim() || '');
      }
      await StudioStore.saveNow();

      if (typeof options.onPaperAttached === 'function') options.onPaperAttached(rec);
      else document.querySelector('[data-ws="library"]').click();
    };
  }

  return { DOMAINS, classifyPaperDomains, ensurePaperDomains, renderLibrary, renderFindPapers };
})();